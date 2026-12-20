import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { parseHTML } from 'linkedom';
import { readResult } from './results.mjs';
import { checkService, makeService } from './server.mjs';
import { searchPortal } from './portal.mjs';

function fixture() {
  const doc = parseHTML('<html><body><main><h1>Реестр должников</h1><input></main></body></html>').document;
  const before = readResult(null, doc);
  return (markup) => {
    doc.querySelector('main').insertAdjacentHTML('beforeend', markup);
    return readResult(before, doc);
  };
}

const rows = `<table><thead><tr><th>Производство</th><th>Сумма долга</th><th>Новая колонка</th></tr></thead>
  <tbody><tr><td>Тест A</td><td>12 000 ₸</td><td>Комментарий</td></tr>
  <tr><td>Тест Б</td><td>10 ₸</td><td>Текст &lt;b&gt;</td></tr></tbody></table>`;

test('all rows, unknown columns and literal untrusted text survive', () => {
  const result = fixture()(rows);
  assert.equal(result.status, 'records');
  assert.equal(result.partial, false);
  assert.equal(result.records.length, 2);
  assert.deepEqual(result.records[1][2], { label: 'Новая колонка', value: 'Текст <b>' });
  assert.deepEqual(result.records[0][1], { label: 'Сумма долга', value: '12 000 ₸' });
});

test('details, non-table fields and additional information are retained', () => {
  const result = fixture()(
    rows.replace('</tbody>', '<tr><td colspan="3">Дополнительная информация</td></tr></tbody>'),
  );
  assert.equal(result.records.length, 2);
  assert.equal(result.records[1].at(-1).value, 'Дополнительная информация');
  const kazakh = fixture()('<dl><dt>Борышкер</dt><dd>Мысал</dd><dt>Сот орындаушысы</dt><dd>Тест</dd></dl>');
  assert.equal(kazakh.records[0][1].value, 'Тест');
  const pairs = fixture()(
    '<table><tbody><tr><th>Взыскатель</th><td>Пример</td></tr><tr><th>Дата</th><td>Тест</td></tr></tbody></table>',
  );
  assert.deepEqual(pairs.records[0][1], { label: 'Дата', value: 'Тест' });
  const more = fixture()(rows + '<button>Подробнее</button>');
  assert.equal(more.partial, true);
});

test('only explicit official negative replies indicate no matches', () => {
  for (const msg of ['Сұрату бойынша табылған жоқ', 'По вашему запросу ничего не найдено.']) {
    assert.deepEqual(fixture()('<div role="status">' + msg + '</div>'), { status: 'empty' });
  }
  for (const markup of [
    '',
    '<div>?</div>',
    '<div role="progressbar"></div>',
    '<span hidden role="status">По запросу ничего не найдено</span>',
  ]) {
    assert.equal(fixture()(markup).status, 'waiting');
  }
  assert.equal(
    fixture()(rows + '<div role="status">Сұрату бойынша табылған жоқ</div>').status,
    'unavailable',
  );
});

test('validation, verification and service errors stay distinct', () => {
  for (const [msg, status] of [
    ['Қате ЖСН', 'invalid'],
    ['Неверный ИИН', 'invalid'],
    ['Сервис недоступен', 'unavailable'],
    ['Слишком много запросов', 'busy'],
    ['Я не робот', 'challenge'],
  ]) {
    assert.equal(fixture()('<p role="alert">' + msg + '</p>').status, status);
  }
  assert.equal(fixture()('<iframe src="/captcha"></iframe>').status, 'challenge');
});

const body = { actor: 'a'.repeat(64), iin: '000000000000', language: 'kk' };
const key = 'test-only-key-'.repeat(4);
async function service(t, lookup) {
  let closed = 0;
  const server = makeService({
    key,
    launch: async () => ({
      close: async () => {
        closed++;
      },
    }),
    lookup,
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => server.close());
  const origin = 'http://127.0.0.1:' + server.address().port;
  const request = async (payload = body, token = key) => {
    const res = await fetch(origin + '/lookup', {
      method: 'POST',
      body: JSON.stringify(payload),
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
    });
    assert.equal(res.headers.get('cache-control'), 'private, no-store');
    return { code: res.status, result: await res.json() };
  };
  return { request, closed: () => closed };
}
test('worker requires server credential, validates input, keeps leading zeros and limits repeated lookups', async (t) => {
  assert.throws(() => makeService({ key: 'too-short' }));
  const { request, closed } = await service(t, async (browser, data) => {
    assert.deepEqual(data, { iin: body.iin, language: 'kk' });
    return { status: 'empty' };
  });
  assert.equal((await request(body, 'wrong')).code, 403);
  assert.deepEqual((await request({ action: 'ready', actor: body.actor })).result, { status: 'ready' });
  for (const iin of [123, '123', '1'.repeat(13), 'a'.repeat(12)]) {
    assert.equal((await request({ ...body, iin })).code, 400);
  }
  assert.equal(closed(), 0);
  for (let i = 0; i < 3; i++) assert.deepEqual((await request()).result, { status: 'empty' });
  assert.deepEqual((await request()).result, { status: 'busy' });
  assert.deepEqual((await request({ action: 'ready', actor: body.actor })).result, { status: 'busy' });
  assert.equal(closed(), 3);
});

test('worker discards browser exception text, always closes and never queues identifiers', async (t) => {
  let release;
  const wait = new Promise((resolve) => {
    release = resolve;
  });
  let started;
  const ready = new Promise((resolve) => {
    started = resolve;
  });
  const { request, closed } = await service(t, async (browser, { iin }) => {
    started();
    await wait;
    throw Error('test error ' + iin);
  });
  const first = request();
  await ready;
  try {
    assert.deepEqual((await request()).result, { status: 'busy' });
  } finally {
    release();
  }
  assert.deepEqual((await first).result, { status: 'unavailable' });
  assert.equal(closed(), 1);
});

test('form adapter uses one public search and combines two result pages in order', async () => {
  let searches = 0,
    pageNo = 1,
    closed = false,
    typed = '';
  const field = {
    waitFor: async () => {},
    inputValue: async () => typed,
    pressSequentially: async (value) => {
      typed = value;
    },
  };
  const submit = {
    waitFor: async () => {},
    isVisible: async () => true,
    isEnabled: async () => true,
    click: async () => {
      searches++;
    },
  };
  const next = {
    count: async () => 1,
    isEnabled: async () => pageNo === 1,
    click: async () => {
      pageNo++;
    },
  };
  const page = {
    setDefaultTimeout() {},
    goto: async () => ({ ok: () => true }),
    url: () => 'https://aisoip.adilet.gov.kz/debtors',
    getByRole: (role, { name }) => (role === 'textbox' ? field : name.test('Іздеу') ? submit : next),
    locator: () => ({ count: async () => 0 }),
    evaluate: async (fn, initial) =>
      !initial
        ? { status: 'baseline', screen: [], messages: [] }
        : !searches
          ? { status: 'waiting' }
          : fixture()(rows.replace('Тест A', 'Тест ' + pageNo)),
  };
  const context = {
    newPage: async () => page,
    route: async () => {},
    close: async () => {
      closed = true;
    },
  };
  const result = await searchPortal({ newContext: async () => context }, body, new AbortController().signal);
  assert.equal(result.records.length, 4);
  assert.equal(result.records[2][0].value, 'Тест 2');
  assert.equal(searches, 1);
  assert.equal(typed, body.iin);
  assert.equal(closed, true);
});

test('deployment check opens only the blank form and cannot receive lookups', async (t) => {
  let opened = 0,
    submitted = 0;
  const page = {
    setDefaultTimeout() {},
    goto: async () => {
      opened++;
      return { ok: () => true };
    },
    url: () => 'https://aisoip.adilet.gov.kz/debtors',
    getByRole: () => ({
      waitFor: async () => {},
      isVisible: async () => true,
      pressSequentially: async () => {
        submitted++;
      },
      click: async () => {
        submitted++;
      },
    }),
    evaluate: async () => ({ status: 'baseline', screen: [], messages: [] }),
  };
  const service = checkService(async () => ({
    newContext: async () => ({ newPage: async () => page, route: async () => {}, close: async () => {} }),
    close: async () => {},
  }));
  service.listen(0, '127.0.0.1');
  await once(service, 'listening');
  t.after(() => service.close());
  const base = 'http://127.0.0.1:' + service.address().port;
  for (let n = 0; n < 2; n++)
    assert.deepEqual(await (await fetch(base + '/health')).json(), { mode: 'check', status: 'form_ready' });
  assert.equal((await fetch(base + '/lookup', { method: 'POST' })).status, 404);
  assert.equal(opened, 1);
  assert.equal(submitted, 0);
});

test('an upstream refusal or redirect ends a probe before a field is used', async () => {
  for (const [code, url, expected] of [
    [403, 'https://aisoip.adilet.gov.kz/debtors', 'portal_http_403'],
    [200, 'https://aisoip.adilet.gov.kz/', 'redirected'],
    [429, 'https://aisoip.adilet.gov.kz/debtors', 'busy'],
  ]) {
    const page = {
      setDefaultTimeout() {},
      goto: async () => ({ ok: () => code === 200, status: () => code }),
      url: () => url,
    };
    const browser = {
      newContext: async () => ({ newPage: async () => page, route: async () => {}, close: async () => {} }),
    };
    assert.equal(
      (await searchPortal(browser, { language: 'kk' }, new AbortController().signal)).status,
      expected,
    );
    assert.equal(
      (await searchPortal(browser, body, new AbortController().signal)).status,
      code === 429 ? 'busy' : 'unavailable',
    );
  }
});

test('a deep-link error uses only the official header link and never types during a probe', async () => {
  const root = 'https://aisoip.adilet.gov.kz/';
  const target = root + 'debtors';
  for (const [homeStatus, href, expected] of [
    [200, '/debtors', 'form_ready'],
    [500, '/debtors', 'home_http_500'],
    [200, 'https://example.invalid/debtors', 'unexpected_link'],
    [403, '/debtors', 'home_http_403'],
  ]) {
    let here = '',
      clicked = 0;
    const navigated = [];
    const page = {
      setDefaultTimeout() {},
      waitForLoadState: async () => {},
      goto: async (url) => {
        navigated.push(url);
        here = url;
        const code = url === root ? homeStatus : 500;
        return { ok: () => code === 200, status: () => code };
      },
      url: () => here,
      getByRole: (role) =>
        role === 'banner'
          ? {
              getByRole: () => ({
                waitFor: async () => {},
                getAttribute: async () => href,
                click: async () => {
                  clicked++;
                  here = target;
                },
              }),
            }
          : {
              waitFor: async () => {
                if (here === target && !clicked) throw Error('Still unavailable');
              },
            },
      waitForURL: async (match) => assert.ok(match(new URL(here))),
      on() {},
      off() {},
      evaluate: async () => ({ status: 'baseline' }),
    };
    const browser = {
      newContext: async () => ({ newPage: async () => page, route: async () => {}, close: async () => {} }),
    };
    const answer = await searchPortal(browser, { language: 'kk' }, new AbortController().signal);
    assert.equal(answer.status, expected);
    assert.equal(clicked, expected === 'form_ready' ? 1 : 0);
    assert.deepEqual(navigated, [target, root]);
  }
});

test('explicit restrictions on a portal error page stop navigation and never imply an empty result', async () => {
  const doc = parseHTML('<html><body><main>Request rejected</main></body></html>').document;
  assert.equal(readResult(null, doc).status, 'restricted');
  assert.equal(fixture()('<span role="alert">Доступ запрещён</span>').status, 'unavailable');
  let count = 0;
  const page = {
    setDefaultTimeout() {},
    waitForLoadState: async () => {},
    goto: async () => {
      count++;
      return { ok: () => false, status: () => 500 };
    },
    url: () => 'https://aisoip.adilet.gov.kz/debtors',
    evaluate: async (fn) => fn(null, doc),
  };
  const browser = {
    newContext: async () => ({ newPage: async () => page, route: async () => {}, close: async () => {} }),
  };
  assert.equal(
    (await searchPortal(browser, { language: 'kk' }, new AbortController().signal)).status,
    'portal_access_restricted',
  );
  assert.equal(count, 1);
});

test('a partially rendered form on an error document cannot accept input', async () => {
  const page = {
    setDefaultTimeout() {},
    waitForLoadState: async () => {},
    goto: async () => ({ ok: () => false, status: () => 500 }),
    url: () => 'https://aisoip.adilet.gov.kz/debtors',
    evaluate: async () => ({ status: 'baseline' }),
    getByRole: () => ({ waitFor: async () => {} }),
  };
  const browser = {
    newContext: async () => ({ newPage: async () => page, route: async () => {}, close: async () => {} }),
  };
  assert.equal(
    (await searchPortal(browser, { language: 'kk' }, new AbortController().signal)).status,
    'portal_http_500_with_form',
  );
  assert.equal((await searchPortal(browser, body, new AbortController().signal)).status, 'unavailable');
});
