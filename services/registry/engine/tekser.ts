// Display only fields used by the checker. Never persist lookup payloads or identifiers.
export type Locale = 'ru' | 'kk' | 'en';
export type Localized = { ru: string; kk: string };
export type Entry = {
  number: string;
  date: string;
  amount: string;
  category: Localized;
  agency: Localized;
  contact: Localized;
  officer: string;
  banStart: string;
  banEnd: string;
};
export type Lookup = {
  state: 'records' | 'empty';
  rows: Entry[];
  requestNumber: string | null;
  total: number;
  restrictions: number | null;
  asOf: string;
};
export type Stats = {
  active: number;
  amount: string;
  accounts: number | null;
  registration: number | null;
  notarial: number | null;
  closed: number;
  travel: number;
  privateAgents: number;
  publicAgents: number;
  realEstate: number | null;
  vehicles: number | null;
  asOf: string;
};
export const egovURL = 'https://egov.kz/services/SR.14/';
export const statsURL = 'https://aisoip.adilet.gov.kz/rest/main/present_info';
export const checkURL = egovURL + 'rest/app/send';

type Dict = Record<string, unknown>;
function dict(x: unknown): x is Dict {
  return !!x && typeof x === 'object' && !Array.isArray(x);
}
function check(ok: unknown): asserts ok {
  if (!ok) throw new Error('Unexpected service response');
}
function text(v: unknown, max = 1200): string {
  if (v == null) return '';
  check(typeof v === 'string' || (typeof v === 'number' && Number.isFinite(v)));
  const str = String(v).trim();
  check(str.length <= max && !/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/u.test(str));
  return str;
}
function count(v: unknown) {
  const str = text(v, 32);
  check(/^(?:\d+|\d{1,3}(?:[ \u00a0\u202f]\d{3})+)$/.test(str));
  const n = Number(str.replace(/\s/g, ''));
  check(Number.isSafeInteger(n));
  return n;
}
function money(v: unknown) {
  const str = text(v, 48);
  check(/^(?:\d+|\d{1,3}(?:[ \u00a0\u202f]\d{3})+)(?:[.,]\d{1,2}0*)?$/.test(str));
  const value = str.replace(/\s/g, '').replace(',', '.').replace(/(\.\d\d)0+$/, '$1');
  check(value.split('.')[0].length <= 18);
  if (typeof v === 'number') check(Number.isSafeInteger(v) || v < 2 ** 45);
  return value;
}
function pair(ru: unknown, kk: unknown): Localized {
  const r = text(ru), k = text(kk);
  return { ru: r || k, kk: k || r };
}
function dateString(v: unknown) {
  if (typeof v === 'number') {
    check(Number.isSafeInteger(v) && v > 0 && v < 1e14);
    return new Date(v).toISOString();
  }
  const value = text(v, 60);
  if (!value) return '';
  const iso = value.replace(/^(\d\d)\.(\d\d)\.(\d{4})/, '$3-$2-$1');
  check(/^\d{4}-\d\d-\d\d(?:[ T]\d\d:\d\d(?::\d\d(?:\.\d+)?)?(?:Z|[+-]\d\d:?\d\d)?)?$/.test(iso));
  check(
    Number.isFinite(Date.parse(iso)) && new Date(iso.slice(0, 10)).toISOString().startsWith(iso.slice(0, 10)),
  );
  return value;
}

// Match entire messages. An ambiguous message, a CAPTCHA, HTTP 4xx/5xx or missing
// counters must never produce an empty register result.
const noRecords =
  /^(?:(?:при обработке сообщения произошла бизнес[- ]ошибка[.!]\s*)?(?:информация по (?:вашему )?запросу не найдена|по (?:вашему )?запросу (?:информация не найдена|сведения (?:не найдены|отсутствуют))|не удалось найти информацию по входным данным|(?:данные|сведения|записи) (?:не найдены|отсутствуют)|информация отсутствует|сведения в реестре отсутствуют)|(?:сіздің )?(?:сұрауыңыз бойынша )?мәліметтер (?:жоқ|табылмады)|information on your request is not found)[.!]?$/i;
export function parseLookup(data: unknown, status = 200, now = new Date(), requestedId?: string): Lookup {
  check(status === 200 && dict(data) && Array.isArray(data.rows) && data.rows.length <= 1000);
  check(!data.error && !data.errors && data.success !== false && !data.captcha && !data.captchaRequired);
  const code = text(data.errorCode, 100);
  const message = text(data.errorMessage);
  const total = count(data.ipCount), restrictions = count(data.banCount);
  const request = text(data.requestNumber, 128);
  const requestNumber = request && !request.includes(requestedId || '\0') ? request : null;
  const asOf = now.toISOString();
  if (code === 'err.code.048') {
    check(
      noRecords.test(message.replace(/\s+/g, ' ')) && total === 0 && restrictions === 0 &&
        data.rows.length === 0,
    );
    return { state: 'empty', rows: [], total, restrictions, asOf, requestNumber };
  }
  check(data.rows.length > 0 && total >= data.rows.length);
  check(
    ['', '0', '00', '000', '0000', '200', 'success', 'ok', 'scss001', 'err.code.000'].includes(
      code.toLowerCase(),
    ),
  );
  for (const msg of [message, text(data.message)]) check(!msg || /^(?:success|ok|успешно)[.!]?$/i.test(msg));
  const rows = data.rows.map((row): Entry => {
    check(dict(row));
    if (requestedId) {
      for (const key of ['debtorIin', 'debtorBin', 'debtorIinOrBin']) {
        const returned = text(row[key]);
        if (returned) check(returned === requestedId);
      }
    }
    const number = text(row.ipNum, 130);
    check(number);
    return {
      number,
      date: dateString(row.ipStartDate),
      amount: row.amount == null || row.amount === '' ? '' : money(row.amount),
      category: pair(row.categoryRus, row.categoryKaz),
      agency: pair(row.organRus, row.organKaz),
      contact: pair(row.disaInfoRus, row.disaInfoKaz),
      officer: text(row.officer),
      banStart: dateString(row.banStartDate),
      banEnd: dateString(row.banEndDate),
    };
  });
  check(new Set(rows.map((r) => r.number)).size === rows.length);
  return { state: 'records', rows, total, restrictions, asOf, requestNumber };
}

export function parseStats(data: unknown, now = new Date()): Stats {
  check(dict(data) && Array.isArray(data.listInfoBlock) && data.listInfoBlock.length <= 200);
  const counts = new Map<string, number>();
  for (const block of data.listInfoBlock) {
    check(dict(block) && dict(block.valueInfo));
    const key = text(block.key, 80);
    check(key && !counts.has(key));
    counts.set(key, count(block.valueInfo.value_data));
  }
  const travel = counts.get('BERKUT');
  check(travel != null);
  return {
    active: count(data.cntExecprocActive),
    closed: count(data.cntExecprocClosed),
    amount: money(data.amountExecprocActive),
    travel,
    privateAgents: count(data.cntChsi),
    publicAgents: count(data.cntGsi),
    realEstate: counts.get('RNAREST') ?? null,
    vehicles: counts.get('AUTOAREST') ?? null,
    accounts: counts.get('BVUAREST') ?? null,
    registration: counts.get('ZAPRET') ?? null,
    notarial: counts.get('NOTARIAT') ?? null,
    asOf: now.toISOString(),
  };
}

export class ServiceError extends Error {
  constructor(publicStatus: number) {
    super('Service unavailable');
    this.status = publicStatus;
  }
  status: number;
}

async function limitedJSON(response: Response, limit: number) {
  if (response.status !== 200) throw new ServiceError(response.status);
  if (
    !response.body || !/application\/(?:[\w-]+\+)?json\b/i.test(response.headers.get('content-type') || '')
  ) throw new ServiceError(502);
  const reader = response.body.getReader(), decoder = new TextDecoder('utf-8', { fatal: true });
  let body = '', n = 0;
  for (;;) {
    const part = await reader.read();
    if (part.done) break;
    n += part.value.byteLength;
    if (n > limit) {
      await reader.cancel();
      throw new ServiceError(502);
    }
    body += decoder.decode(part.value, { stream: true });
  }
  return JSON.parse(body + decoder.decode()) as unknown;
}

export async function requestLookup(
  id: string,
  send: typeof fetch = fetch,
  signal?: AbortSignal,
): Promise<Lookup> {
  check(/^\d{12}$/.test(id));
  const timeout = AbortSignal.timeout(23000);
  const res = await send(checkURL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Accept': 'application/json', 'Accept-Language': 'ru' },
    body: JSON.stringify({ requestedIinOrBin: id }),
    redirect: 'manual',
    signal: signal && typeof AbortSignal.any === 'function' ? AbortSignal.any([timeout, signal]) : timeout,
    cache: 'no-store',
  });
  const output = parseLookup(await limitedJSON(res, 1_600_000), res.status, new Date(), id);
  if (JSON.stringify(output.rows).includes(id)) throw new ServiceError(502);
  return output;
}

export async function requestStats(send: typeof fetch = fetch, signal?: AbortSignal): Promise<Stats> {
  const res = await send(statsURL, {
    method: 'GET',
    cache: 'no-store',
    headers: { 'Accept': 'application/json', 'Accept-Language': 'ru' },
    redirect: 'manual',
    signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(11000)]) : AbortSignal.timeout(11000),
  });
  if (!res.ok) throw new ServiceError(res.status);
  return parseStats(await limitedJSON(res, 1_600_000));
}
