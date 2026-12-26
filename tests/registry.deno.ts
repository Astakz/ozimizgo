// deno test tests/registry.deno.ts — no network or real identifiers.
import { registryHandler } from '../supabase/functions/debtor-registry/handler.ts';
import { endpoint } from '../supabase/functions/debtor-registry/soap.ts';

function assert(b: unknown) {
  if (!b) throw Error('failed assertion');
}
const sample = { action: 'search', kind: 'person', id: '000000000001', confirmed: true };
const row = (subject = 'debtorIin', id = sample.id) =>
  `<rows>
  <${subject}>${id}</${subject}><execProcNum>TEST/1</execProcNum>
  <debtorName>PrivateName</debtorName><recovererIin>000000000002</recovererIin>
  <categoryKz>Сынақ</categoryKz><recoveryAmount>100.50</recoveryAmount>
  <ipStartDate>2026-07-01T00:00:00.000+05:00</ipStartDate>
  <officerSurname>A &amp; B</officerSurname><ipEndDate xsi:nil="true"/>
  </rows>`;
const none =
  'При обработке сообщения произошла бизнес ошибка. Не удалось найти информацию по входным данным.';
type Override = {
  key?: string;
  grant?: string;
  code?: string;
  message?: string;
  data?: string;
  mismatch?: boolean;
  raw?: string;
};
async function run(input: unknown, o: Override = {}, token = true) {
  let calls = 0,
    paid = 0,
    clean = true;
  const fake: typeof fetch = async (url, init) => {
    const body = String(init?.body);
    if (String(url).startsWith('https://fixture.invalid/rest/v1/rpc/')) {
      clean &&= !body.includes(sample.id) &&
        !body.includes('fixture-key') &&
        new Headers(init?.headers).get('authorization') === 'Bearer fixture-session';
      if (String(url).endsWith('/oz_feature')) return Response.json(true);
      paid++;
      return Response.json(o.grant ?? 'ok');
    }
    calls++;
    clean &&= url === endpoint &&
      !new Headers(init?.headers).has('authorization') &&
      init?.redirect === 'error' &&
      body.includes('<apiKey>fixture-key&amp;K</apiKey>') &&
      body.includes('<indexName>reestr_dolzh_po_isp_pr</indexName>') &&
      body.includes('<iinOrBin>' + sample.id + '</iinOrBin>');
    const id = o.mismatch ? 'foreign' : body.match(/<messageId>(.+?)<\/messageId>/)?.[1];
    return new Response(
      o.raw ??
        `<a:Envelope xmlns:a="http://schemas.xmlsoap.org/soap/envelope/"
     xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><a:Body>
     <x:requestResponse xmlns:x="http://soap.opendata.egov.nitec.kz/"><response>
     <responseInfo><correlationId>${id}</correlationId>
     <status><code>${o.code ?? 'SCSS001'}</code><message>${o.message ?? ''}</message></status></responseInfo>
     <responseData><data>${o.data ?? row()}</data></responseData>
     </response></x:requestResponse></a:Body></a:Envelope>`,
    );
  };
  const handler = registryHandler(
    { projectUrl: 'https://fixture.invalid', anonKey: 'public', registryKey: o.key ?? 'fixture-key&K' },
    fake,
  );
  const r = await handler(
    new Request('https://demo.invalid/', {
      method: 'POST',
      body: JSON.stringify(input),
      headers: token ? { authorization: 'Bearer fixture-session' } : {},
    }),
  );
  assert(clean && r.headers.get('cache-control')?.includes('no-store'));
  const text = await r.text();
  assert(!/00000000000|PrivateName|fixture-key|fixture-session|<rows>/.test(text));
  return { data: JSON.parse(text), calls, paid, status: r.status };
}
Deno.test('readiness and missing key never charge or contact the provider', async () => {
  const off = await run({ action: 'availability' }, { key: '' });
  assert(off.data.ready === false && off.calls === 0 && off.paid === 0);
  const on = await run({ action: 'availability' });
  assert(on.data.ready === true && on.calls === 0 && on.paid === 0);
  const r = await run(sample, { key: '' });
  assert(r.status === 503 && !r.paid && !r.calls);
});
Deno.test(
  'reject malformed identifiers, arrays, missing confirmation and unauthenticated calls',
  async () => {
    for (
      const body of [
        null,
        [sample],
        { ...sample, confirmed: false },
        { ...sample, id: '000000000000' },
        { ...sample, id: '<x>' },
        { ...sample, id: 123456789101 },
        { ...sample, kind: 'all' },
      ]
    ) {
      const r = await run(body);
      assert(r.status === 400 && !r.paid && !r.calls);
    }
    assert((await run(sample, {}, false)).status === 401);
  },
);
Deno.test('block, limit and unexpected permission replies fail closed', async () => {
  for (const grant of ['access', 'exhausted', 'unknown']) {
    const r = await run(sample, { grant });
    assert(r.status === { access: 403, exhausted: 429, unknown: 503 }[grant] && !r.calls);
  }
});
Deno.test('map multiple rows, dates, Cyrillic and XML entities without disclosing party data', async () => {
  const r = await run(sample, { data: row() + row().replace('TEST/1', 'TEST/2') });
  assert(r.paid === 1 && r.calls === 1 && r.status === 200 && r.data.rows.length === 2);
  const rec = r.data.rows[1];
  assert(
    rec.number === 'TEST/2' &&
      rec.amount === '100.50' &&
      rec.categoryKk === 'Сынақ' &&
      rec.started === '2026-07-01' &&
      rec.ended === '' &&
      rec.officer === 'A & B',
  );
  assert((await run({ ...sample, kind: 'company' }, { data: row('debtorBin') })).status === 200);
});
Deno.test('only documented no-match responses count as empty', async () => {
  const r = await run(sample, { data: '', code: 'SCSE001', message: none });
  assert(r.status === 200 && r.data.result === 'no_match' && r.data.rows.length === 0);
});
Deno.test('no false negatives on fault, truncated XML, unsafe data or unrelated matches', async () => {
  for (
    const o of [
      { raw: '<html>offline</html>' },
      { raw: '<bad>' },
      { raw: '<!DOCTYPE a><a/>' },
      { data: '' },
      { data: '', code: 'SCSE001', message: 'service failure' },
      { code: 'SCSE001', message: none },
      { mismatch: true },
      { data: row('debtorBin') },
      { data: row() + row('debtorIin', '000000000002') },
      { data: row().replace('2026-07-01', '2026-02-31') },
      { data: '<other/>' },
    ]
  ) {
    const r = await run(sample, o);
    assert(r.status === 502 && r.data.error === 'provider' && !r.data.rows);
  }
});

import { checkURL, statsURL } from '../supabase/functions/debtor-registry/tekser.ts';

function tekserFixture(grant: string | boolean, reply: unknown, status = 200) {
  const calls: string[] = [];
  const transport: typeof fetch = async (url, opts) => {
    const request = String(url);
    const body = String(opts?.body);
    const headers = new Headers(opts?.headers);
    calls.push(request);
    if (request.startsWith('https://fixture.invalid/rest/v1/rpc/')) {
      assert(headers.get('authorization') === 'Bearer fixture-session' && !body.includes(sample.id));
      return Response.json(grant);
    }
    assert(!headers.has('authorization') && !headers.has('apikey'));
    assert(!request.includes(sample.id) && opts?.redirect === 'manual');
    if (request === checkURL) {
      assert(opts?.method === 'POST' && opts.cache === 'no-store');
      assert(body === JSON.stringify({ requestedIinOrBin: sample.id }));
    } else assert(request === statsURL && !opts?.body);
    return Response.json(reply, { status });
  };
  const handle = registryHandler(
    { projectUrl: 'https://fixture.invalid', anonKey: 'public', sr14: true },
    transport,
  );
  return {
    calls,
    invoke: async (input: unknown) => {
      const res = await handle(
        new Request('https://fixture.invalid/', {
          method: 'POST',
          headers: { authorization: 'Bearer fixture-session' },
          body: JSON.stringify(input),
        }),
      );
      const text = await res.text();
      assert(
        res.headers.get('cache-control')?.includes('no-store') && !text.includes(sample.id) &&
          !text.includes('PrivateName'),
      );
      return { status: res.status, data: JSON.parse(text) };
    },
  };
}
const search = { ...sample, source: 'sr14' };
const example = {
  ipCount: 1,
  banCount: 1,
  rows: [{
    ipNum: 'TEST',
    debtorIin: sample.id,
    debtor: 'PrivateName',
    amount: 0,
    categoryKaz: 'Сынақ',
    banStartDate: '2026-08-21',
  }],
};
Deno.test('SR.14 keeps authorisation, consent and single-use accounting', async () => {
  for (const grant of ['access', 'exhausted', 'unexpected']) {
    const f = tekserFixture(grant, example);
    assert(
      (await f.invoke(search)).status !== 200 && f.calls.length === 1 &&
        f.calls[0].endsWith('/oz_use_service'),
    );
  }
  const f = tekserFixture('ok', example);
  assert((await f.invoke({ ...search, confirmed: false })).status === 400 && !f.calls.length);
  const { data, status } = await f.invoke(search);
  assert(
    status === 200 && data.state === 'records' && data.restrictions === 1 && data.rows[0].amount === '0',
  );
  assert(data.rows[0].banStart === '2026-08-21' && f.calls.length === 2 && f.calls[1] === checkURL);
});
Deno.test('SR.14 rejects uncertain replies, other subjects, provider errors and leaked identifiers', async () => {
  const none = { ipCount: 0, banCount: 0, rows: [], requestNumber: 'TEST' };
  for (
    const reply of [{}, { ...none, ipCount: 1 }, { ...none, errorMessage: 'failed' }, {
      ...example,
      rows: [{ ipNum: 'TEST', debtorIin: '000000000002' }],
    }, { ...example, rows: [{ ipNum: sample.id }] }]
  ) {
    assert((await tekserFixture('ok', reply).invoke(search)).status === 502);
  }
  assert((await tekserFixture('ok', none, 403).invoke(search)).status === 502);
  assert((await tekserFixture('ok', none).invoke({ ...search, kind: 'company' })).data.state === 'empty');
});
Deno.test('availability and national statistics check access without consuming quota', async () => {
  const counts = {
    cntExecprocActive: '1 200',
    cntExecprocClosed: 200,
    cntChsi: 80,
    cntGsi: 30,
    listInfoBlock: [{ key: 'BERKUT', valueInfo: { value_data: 44 } }],
  };
  const f = tekserFixture(true, counts);
  assert((await f.invoke({ action: 'availability' })).data.sr14);
  assert((await f.invoke({ action: 'statistics' })).data.active === 1200);
  assert((await f.invoke({ action: 'statistics' })).data.travel === 44);
  assert(
    f.calls.filter((x) => x.endsWith('oz_feature')).length === 3 &&
      f.calls.filter((x) => x === statsURL).length === 1,
  );
  const blocked = tekserFixture(false, counts);
  assert((await blocked.invoke({ action: 'statistics' })).status === 403 && blocked.calls.length === 1);
});
