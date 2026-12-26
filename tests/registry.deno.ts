// deno test tests/registry*.deno.ts. Transport fixtures only, no user data or network.
import { registryHandler } from '../supabase/functions/debtor-registry/handler.ts';
import { checkURL, statsURL } from '../supabase/functions/debtor-registry/tekser.ts';

function assert(b: unknown) {
  if (!b) throw Error('failed assertion');
}
const sample = { action: 'search', id: '000000000001', kind: 'person', confirmed: true, source: 'sr14' };
const empty = {
  requestNumber: 'REQ-1',
  errorCode: 'err.code.048',
  errorMessage: 'Информация по Вашему запросу не найдена.',
  ipCount: 0,
  banCount: 0,
  rows: [],
};
const row = {
  ipNum: 'TEST/1',
  debtorIin: sample.id,
  debtor: 'PrivateName',
  ipStartDate: '01.05.2026',
  amount: '1 240,05',
  categoryRus: 'Тест',
  categoryKaz: 'Сынақ',
  organRus: 'Орган',
  organKaz: 'Орган',
  officer: 'TEST',
  disaInfoRus: 'Контакт',
  disaInfoKaz: 'Байланыс',
  banStartDate: '2026-06-01',
  banEndDate: null,
};
const found = {
  requestNumber: 'REQ-2',
  errorCode: null,
  errorMessage: null,
  ipCount: 1,
  banCount: 1,
  rows: [row],
};
const stats = {
  cntExecprocActive: '1 234',
  cntExecprocClosed: '20',
  amountExecprocActive: '10 234 567,10',
  cntGsi: 50,
  cntChsi: 90,
  listInfoBlock: [{ key: 'BERKUT', valueInfo: { value_data: '91' } }, {
    key: 'AUTOAREST',
    valueInfo: { value_data: 0 },
  }],
};
function fixture(reply: unknown, grant: unknown = 'ok', account = true) {
  let checks = 0, charges = 0, auths = 0, reads = 0;
  const transport: typeof fetch = async (url, init) => {
    const opts = init as RequestInit;
    const headers = new Headers(opts?.headers), body = String(opts?.body);
    assert(!String(url).includes(sample.id));
    if (String(url).startsWith('https://app.invalid/')) {
      assert(headers.get('authorization') === 'Bearer fixture' && !body.includes(sample.id));
      if (String(url).endsWith('/auth/v1/user')) {
        auths++;
        return Response.json({ id: '00000000-0000-4000-8000-000000000000' }, { status: account ? 200 : 401 });
      }
      if (String(url).endsWith('/oz_use_service')) {
        charges++;
        assert(body === '{"p_feature":"debtors"}');
      } else assert(String(url).endsWith('/oz_feature') && body === '{"feature_key":"debtors"}');
      return Response.json(grant);
    }
    assert(!headers.has('authorization') && !headers.has('apikey') && !headers.has('cookie'));
    assert(opts?.redirect === 'manual' && opts.cache === 'no-store');
    assert(headers.get('accept-language') === 'ru' && headers.get('accept') === 'application/json');
    if (url === checkURL) {
      checks++;
      assert(opts.method === 'POST' && headers.get('content-type') === 'application/json');
      assert(body === JSON.stringify({ requestedIinOrBin: sample.id }));
    } else {
      reads++;
      assert(url === statsURL && opts.method === 'GET' && !opts.body);
    }
    if (reply instanceof Error) throw reply;
    return reply instanceof Response ? reply.clone() : Response.json(reply);
  };
  const handler = registryHandler({ projectUrl: 'https://app.invalid', anonKey: 'fixture' }, transport);
  return {
    counters: () => ({ checks, charges, auths, reads }),
    invoke: async (input: unknown = sample, query = '', auth = true, method = 'POST') => {
      const res = await handler(
        new Request('https://local.invalid/' + query, {
          method,
          headers: {
            ...(auth ? { authorization: 'Bearer fixture' } : {}),
            'Content-Type': 'application/json',
          },
          body: method === 'POST' ? JSON.stringify(input) : undefined,
        }),
      );
      const json = await res.text();
      assert(
        res.headers.get('cache-control')?.includes('no-store') &&
          ![sample.id, 'PrivateName', 'fixture', 'raw fault'].some((v) => json.includes(v)),
      );
      return { status: res.status, data: JSON.parse(json) };
    },
  };
}
Deno.test('auth, correct endpoint, confirmation and exact format required before service use', async () => {
  const f = fixture(found);
  for (
    const bad of [
      null,
      [sample],
      { ...sample, id: '01234' },
      { ...sample, confirmed: false },
      { ...sample, id: 123456789123 },
      { ...sample, kind: 'bad' },
      { ...sample, id: '000000000000' },
      { ...sample, source: 'soap' },
      { ...sample, extra: 1 },
      { action: 'statistics', id: sample.id },
      { ...sample, id: 'X'.repeat(520) },
    ]
  ) {
    assert((await f.invoke(bad)).status === 400);
  }
  assert((await f.invoke(sample, '?extra=1')).status === 400);
  assert((await f.invoke(sample, '', false)).status === 401);
  assert((await f.invoke(sample, '', true, 'GET')).status === 405);
  assert(!f.counters().auths);
  const bad = fixture(found, 'ok', false);
  assert((await bad.invoke()).status === 403 && !bad.counters().charges);
});
Deno.test('account, disabled service and daily quota enforced', async () => {
  for (const [grant, status] of [['access', 403], ['exhausted', 429], ['unknown', 503], [false, 403]]) {
    const f = fixture(found, grant);
    assert((await f.invoke()).status === status && !f.counters().checks);
  }
});
Deno.test('SR.14 serializes leading zeroes, returns only matched display fields in both languages', async () => {
  const f = fixture(found);
  const { data, status } = await f.invoke();
  const r = data.rows[0];
  assert(
    status === 200 && data.requestNumber === 'REQ-2' && data.total === 1 && data.restrictions === 1 &&
      data.state === 'records',
  );
  assert(
    r.number === row.ipNum && r.category.kk === 'Сынақ' && r.contact.ru === 'Контакт' &&
      r.agency.kk === 'Орган' && r.amount === '1240.05' && r.banStart && r.date && r.officer,
  );
  assert(f.counters().charges === 1 && f.counters().checks === 1);
  const bin = fixture({ ...found, rows: [{ ...row, debtorIin: null, debtorBin: sample.id }] });
  assert((await bin.invoke({ ...sample, kind: 'company' })).status === 200);
});
Deno.test('only HTTP 200 + err.code.048 with confirmed absence and two zero counts is empty', async () => {
  for (
    const msg of [
      empty.errorMessage,
      'Сведения отсутствуют',
      'Information on your request is not found',
      'При обработке сообщения произошла бизнес ошибка. Не удалось найти информацию по входным данным.',
    ]
  ) {
    const r = await fixture({ ...empty, errorMessage: msg }).invoke();
    assert(r.status === 200 && r.data.state === 'empty' && r.data.rows.length === 0);
  }
  for (
    const patch of [
      { errorCode: 'err.code.047' },
      { errorCode: null },
      { errorCode: 'unknown' },
      { errorMessage: 'unknown' },
      { errorMessage: '' },
      { errorMessage: 'Сведения отсутствуют. Ошибка.' },
      { errorMessage: null },
      { ipCount: null },
      { banCount: null },
      { banCount: 1 },
      { ipCount: 1 },
      { rows: null },
      { rows: [row] },
      { captchaRequired: true },
    ]
  ) {
    assert((await fixture({ ...empty, ...patch }).invoke()).status === 502);
  }
  for (const status of [201, 302, 400, 403, 429, 500, 503]) {
    assert((await fixture(Response.json(empty, { status })).invoke()).status === 502);
  }
});
Deno.test('rejects unknown or inconsistent records, HTML challenges, invalid JSON, identifiers and faults', async () => {
  for (
    const v of [
      {},
      { ...found, errorCode: 'failed' },
      { ...found, ipCount: 0 },
      { ...found, banCount: '?' },
      { ...found, rows: [{ ...row, ipNum: sample.id }] },
      { ...found, rows: [{ ...row, debtorIin: '000000000002' }] },
      { ...found, rows: [{ ...row, ipStartDate: '31.02.2026' }] },
      { ...found, rows: [{ ...row, amount: '1 2' }] },
      { ...found, rows: [{ ...row, disaInfoKaz: {} }] },
      new Response('<html>CAPTCHA</html>'),
      new Response('raw fault', { headers: { 'content-type': 'application/json' } }),
      new Error('raw fault'),
    ]
  ) {
    const f = fixture(v);
    assert((await f.invoke()).status === 502 && f.counters().checks === 1);
  }
  assert((await fixture(new DOMException('deadline', 'TimeoutError')).invoke()).status === 504);
});
Deno.test('sixth request is rate limited prior to quota charge and government POST', async () => {
  const f = fixture(empty);
  for (let i = 0; i < 5; i++) assert((await f.invoke()).status === 200);
  const r = await f.invoke();
  assert(
    r.status === 429 && r.data.error === 'rate' && f.counters().checks === 5 && f.counters().charges === 5,
  );
});
Deno.test('statistics validate amounts, enforce access, coalesce requests and avoid lookup charges', async () => {
  const f = fixture(stats, true), body = { action: 'statistics' };
  assert((await f.invoke({ action: 'availability' })).data.sr14);
  const results = await Promise.all([f.invoke(body), f.invoke(body), f.invoke(body)]);
  for (const { data: d } of results) {
    assert(d.active === 1234 && d.amount === '10234567.10' && d.vehicles === 0 && d.travel === 91 && d.asOf);
  }
  assert(f.counters().reads === 1 && !f.counters().charges);
  assert((await fixture(stats, false).invoke(body)).status === 403);
  assert((await fixture({ ...stats, amountExecprocActive: null }, true).invoke(body)).status === 502);
  assert((await fixture({ ...stats, listInfoBlock: [{}] }, true).invoke(body)).status === 502);
});
