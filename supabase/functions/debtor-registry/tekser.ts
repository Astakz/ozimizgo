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
  total: number;
  restrictions: number | null;
  asOf: string;
};
export type Stats = {
  active: number;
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
const text = (v: unknown, size = 480) =>
  (typeof v === 'string' || typeof v === 'number') ? String(v).trim().slice(0, size) : '';
const count = (v: unknown) => {
  const digits = text(v).replace(/\s/g, '');
  if (!/^\d{1,14}$/.test(digits)) return null;
  return Number(digits);
};
const pair = (ru: unknown, kk: unknown): Localized => ({
  ru: text(ru) || text(kk),
  kk: text(kk) || text(ru),
});
function dateString(v: unknown) {
  if (typeof v === 'number' && Number.isFinite(v) && v > 0 && v < 1e14) {
    return new Date(v).toISOString();
  }
  return text(v, 60);
}

export function parseLookup(data: unknown, status = 200, now = new Date(), requestedId?: string): Lookup {
  check(dict(data));
  const code = text(data.errorCode, 100).toLowerCase();
  const error = text(data.errorMessage) || text(data.message);
  const rows = data.rows;
  const total = count(data.ipCount);
  const bans = count(data.banCount);
  const ok = status >= 200 && status < 300;
  const asOf = now.toISOString();
  const empty: Lookup = { state: 'empty', rows: [], total: 0, restrictions: null, asOf };
  check(!data.error && !data.errors && data.success !== false);
  check(data.ipCount == null || total !== null);
  check(data.banCount == null || bans !== null);
  // SR.14 uses a business code for a lookup with no matching information.
  // A failed or unrecognized response must never be interpreted as clearance.
  if (code === 'err.code.047' || code === 'err.code.048') {
    check(ok || (code === 'err.code.047' && status === 400));
    check(!total && !bans && (rows == null || (Array.isArray(rows) && !rows.length)));
    if (code === 'err.code.047' && error) {
      check(/not found|не найден|табылмады|не удалось найти информацию/i.test(error));
    }
    if (code === 'err.code.048') {
      check(Array.isArray(rows) && total === 0 && bans === 0);
      check(
        /information on your request is not found|информация по (?:вашему )?запросу не найдена|данные не найдены|сведения (?:не найдены|отсутствуют)|мәліметтер (?:жоқ|табылмады)/i
          .test(error),
      );
    }
    return empty;
  }
  check(ok && Array.isArray(rows) && rows.length <= 1000);
  const success = !code ||
    ['0', '00', '000', '0000', '200', 'success', 'ok', 'scss001', 'err.code.000'].includes(code);
  check(success && (!error || /^(?:success|ok|успешно)[.!]?$/i.test(error)));
  if (!rows.length) {
    check(total === 0 && bans === 0 && !!text(data.requestNumber));
    return empty;
  }
  check(total === null || total >= rows.length);
  const entries = rows.map((row): Entry => {
    check(dict(row));
    if (requestedId) {
      for (const key of ['debtorIin', 'debtorBin', 'debtorIinOrBin']) {
        const returned = text(row[key]);
        if (returned) check(returned === requestedId);
      }
    }
    const number = text(row.ipNum, 130), date = dateString(row.ipStartDate);
    check(number || (date && (text(row.categoryRus) || text(row.categoryKaz))));
    return {
      number,
      date,
      amount: text(row.amount, 55),
      category: pair(row.categoryRus, row.categoryKaz),
      agency: pair(row.organRus, row.organKaz),
      contact: pair(row.disaInfoRus || row.disaDepartmentName, row.disaInfoKaz || row.disaDepartmentName),
      officer: text(row.officer),
      banStart: dateString(row.banStartDate),
      banEnd: dateString(row.banEndDate),
    };
  });
  return { state: 'records', rows: entries, total: total ?? entries.length, restrictions: bans, asOf };
}

export function parseStats(data: unknown, now = new Date()): Stats {
  check(dict(data) && Array.isArray(data.listInfoBlock));
  const counts = new Map<string, number | null>();
  for (const block of data.listInfoBlock) {
    if (dict(block) && dict(block.valueInfo)) counts.set(text(block.key), count(block.valueInfo.value_data));
  }
  const active = count(data.cntExecprocActive), closed = count(data.cntExecprocClosed);
  const privateAgents = count(data.cntChsi), publicAgents = count(data.cntGsi), travel = counts.get('BERKUT');
  check(
    active !== null && closed !== null && privateAgents !== null && publicAgents !== null && travel != null,
  );
  return {
    active,
    closed,
    travel,
    privateAgents,
    publicAgents,
    realEstate: counts.get('RNAREST') ?? null,
    vehicles: counts.get('AUTOAREST') ?? null,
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
  if (response.status >= 300 && response.status < 400) throw new ServiceError(502);
  if (response.status === 429 || response.status === 403 || response.status === 401) {
    throw new ServiceError(response.status);
  }
  if (
    !response.body || !/application\/(?:[\w-]+\+)?json\b/i.test(response.headers.get('content-type') || '')
  ) throw new ServiceError(502);
  const reader = response.body.getReader(), decoder = new TextDecoder();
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
    headers: { 'Accept': 'application/json', 'Accept-Language': 'ru' },
    redirect: 'manual',
    signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(11000)]) : AbortSignal.timeout(11000),
  });
  if (!res.ok) throw new ServiceError(res.status);
  return parseStats(await limitedJSON(res, 1_600_000));
}
