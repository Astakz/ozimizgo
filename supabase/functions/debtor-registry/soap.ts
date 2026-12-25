import { SaxesParser } from 'npm:saxes@6.0.0';
import type { Proceeding, Report, Search } from './contract.ts';

// The general registry and the travel restriction list have different catalogue keys.
// https://data.egov.kz/datasets/view?index=reestr_dolzh_po_isp_pr
// https://data.egov.kz/pages/portalpage?id=57238451
export const endpoint = 'https://data.egov.kz/egov-opendata-ws/ODWebServiceImpl';
const soap = 'http://schemas.xmlsoap.org/soap/envelope/';
const api = 'http://soap.opendata.egov.nitec.kz/';

function escapeXml(value: string) {
  return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
}

export function envelope(id: string, key: string, correlation: string, date: Date) {
  return `<?xml version="1.0" encoding="UTF-8"?>
<env:Envelope xmlns:env="${soap}" xmlns:od="${api}">
  <env:Header/>
  <env:Body>
    <od:request>
      <request>
        <requestInfo>
          <messageId>${escapeXml(correlation)}</messageId>
          <messageDate>${date.toISOString().replace('Z', '+00:00')}</messageDate>
          <indexName>reestr_dolzh_po_isp_pr</indexName>
          <apiKey>${escapeXml(key)}</apiKey>
        </requestInfo>
        <requestData>
          <data xmlns:r="http://bip.bee.kz/SyncChannel/v10/Types/Request"
                xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:type="r:RequestMessage">
            <iinOrBin>${escapeXml(id)}</iinOrBin>
          </data>
        </requestData>
      </request>
    </od:request>
  </env:Body>
</env:Envelope>`;
}

function invalid(): never {
  throw new Error('provider');
}
type Fields = Map<string, string>;
function dateOnly(value: string) {
  if (!value) return '';
  const day = /^(\d{4}-\d{2}-\d{2})(?:T[0-9:.+Z-]+)?$/.exec(value)?.[1];
  if (!day || !Number.isFinite(Date.parse(day)) || new Date(day).toISOString().slice(0, 10) !== day)
    invalid();
  return day;
}

// Check every row, even on a multi-row reply. An unexpected subject fails the entire lookup.
function proceeding(fields: Fields, search: Search): Proceeding {
  const read = (name: string) => fields.get(name) || '';
  const person = read('debtorIin'),
    company = read('debtorBin');
  const selected = search.kind === 'person' ? person : company;
  const alternative = search.kind === 'person' ? company : person;
  const common = read('iinOrBin');
  if ((selected || common) !== search.id || (common && common !== search.id) || (!selected && alternative))
    invalid();
  const safe = (key: string) => read(key).replace(/\d{12,}/g, '••••');
  const number = safe('execProcNum');
  const amount = read('recoveryAmount').replace(',', '.');
  if (!number || (amount && !/^\d{1,18}(?:\.\d{1,4})?$/.test(amount))) invalid();
  return {
    number,
    amount,
    started: dateOnly(read('ipStartDate')),
    ended: dateOnly(read('ipEndDate')),
    documentDate: dateOnly(read('ilDate')),
    officer: ['officerSurname', 'officerName', 'officerSecondname'].map(safe).filter(Boolean).join(' '),
    authorityRu: safe('ilOrganRu'),
    authorityKk: safe('ilOrganKz'),
    categoryRu: safe('categoryRu'),
    categoryKk: safe('categoryKz'),
    departmentRu: safe('disaDepartmentNameRu') || safe('disaNameRu'),
    departmentKk: safe('disaDepartmentNameKz') || safe('disaNameKz'),
    address: safe('disaDepartmentAddress'),
  };
}

export function parseReply(xml: string, search: Search, correlation: string): Report {
  const info = 'Envelope/Body/requestResponse/response/responseInfo';
  const data = 'Envelope/Body/requestResponse/response/responseData/data';
  const meta: Fields = new Map();
  const stack: string[] = [];
  const rows: Proceeding[] = [];
  let record: Fields | undefined;
  let text = '',
    seenData = false,
    extra = false;
  const parser = new SaxesParser({ xmlns: true });
  parser.on('doctype', invalid);
  parser.on('error', invalid);
  parser.on('opentag', (tag) => {
    stack.push(tag.local);
    const path = stack.join('/');
    if (
      stack.length > 16 ||
      (stack.length <= 2 && tag.uri !== soap) ||
      (path === 'Envelope/Body/requestResponse' && tag.uri !== api) ||
      tag.local === 'Fault'
    )
      invalid();
    if (path === data) {
      if (seenData) invalid();
      seenData = true;
    }
    if (path === data + '/rows') {
      if (rows.length >= 500) invalid();
      record = new Map();
    } else if (path.startsWith(data + '/') && !path.startsWith(data + '/rows/')) {
      extra = true;
    }
    text = '';
  });
  const append = (part: string) => {
    text += part;
    if (text.length > 8192) invalid();
  };
  parser.on('text', append);
  parser.on('cdata', append);
  parser.on('closetag', () => {
    const path = stack.join('/');
    const name = stack.pop()!;
    const parent = stack.join('/');
    const value = text.trim();
    if (parent === data + '/rows' && record) {
      if (record.has(name)) invalid();
      record.set(name, value);
    } else if (path === data + '/rows' && record) {
      rows.push(proceeding(record, search));
      record = undefined;
    } else if (parent === info + '/status' || (parent === info && name === 'correlationId')) {
      if (meta.has(name)) invalid();
      meta.set(name, value);
    } else if (path === data && value) {
      extra = true;
    }
    text = '';
  });
  parser.write(xml).close();
  if (!seenData || extra || meta.get('correlationId') !== correlation) invalid();
  const checkedAt = new Date().toISOString();
  if (meta.get('code') === 'SCSS001' && rows.length) return { checkedAt, result: 'found', rows };
  // SCSE001 is a generic business error. Never infer "no debt" from a code, timeout or empty XML alone.
  if (
    meta.get('code') === 'SCSE001' &&
    !rows.length &&
    /^(?:При обработке сообщения произошла бизнес ошибка\.\s*)?Не удалось найти информацию по входным данным\.?$/iu.test(
      meta.get('message') || '',
    )
  ) {
    return { checkedAt, result: 'no_match', rows: [] };
  }
  return invalid();
}
