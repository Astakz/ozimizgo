import { createClient } from '@supabase/supabase-js';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { formLifetime, recoveryFlow, sendRecovery } from '../src/recovery/actions';
import { parseRecovery, type RecoveryLink } from '../src/recovery/entry';

const registered = { id: 'fixture-1', email: 'fixture@example.invalid' };
const ok = { data: { user: registered }, error: null };
const otp: RecoveryLink = { kind: 'hash', token_hash: 'fixture' };
const pass = 'Сынама';
function setup() {
  let now = 0;
  const writes: string[] = [];
  const closed: string[] = [];
  const auth: Parameters<typeof recoveryFlow>[0] = {
    verifyOtp: async (params) => {
      assert.deepEqual(params, { type: 'recovery', token_hash: 'fixture' });
      return ok;
    },
    setSession: async (params) => {
      assert.deepEqual(params, { access_token: 'fixture', refresh_token: 'fixture2' });
      return ok;
    },
    getUser: async () => ok,
    updateUser: async ({ password }) => {
      writes.push(password);
      return ok;
    },
    signOut: async ({ scope }) => {
      closed.push(scope);
    },
  };
  const start = (link: RecoveryLink = otp) => recoveryFlow(auth, link, () => now);
  return {
    auth,
    writes,
    closed,
    start,
    expire: () => {
      now += formLifetime;
    },
  };
}
const parse = (path: string) => parseRecovery(new URL(path, 'https://example.invalid'));

test('a recovery email goes only to the selected account after rechecking its profile', async () => {
  const deliveries: string[] = [];
  const send = (email: string, opts: { redirectTo: string }) => {
    assert.equal(opts.redirectTo, 'https://ozimizgo.lovable.app/reset-password');
    deliveries.push(email);
    return Promise.resolve({ error: null });
  };
  for (const account of [
    { ...registered, id: 'other' },
    { ...registered, email: 'other@example.invalid' },
    { ...registered, email: '' },
  ]) {
    assert.equal(await sendRecovery(registered, async () => account, send), 'stale');
  }
  assert.equal(
    await sendRecovery(
      registered,
      async () => {
        throw new Error('forbidden');
      },
      send,
    ),
    'failed',
  );
  assert.deepEqual(deliveries, []);
  assert.equal(
    await sendRecovery(
      registered,
      async (id) => {
        assert.equal(id, registered.id);
        return registered;
      },
      send,
    ),
    'requested',
  );
  assert.deepEqual(deliveries, [registered.email]);
});

test('mail quotas and failed sends are not successes', async () => {
  for (const error of [{ status: 429 }, { code: 'over_email_send_rate_limit' }]) {
    assert.equal(
      await sendRecovery(
        registered,
        async () => registered,
        async () => ({ error }),
      ),
      'limited',
    );
  }
  assert.equal(
    await sendRecovery(
      registered,
      async () => registered,
      async () => ({ error: { status: 503 } }),
    ),
    'failed',
  );
});

test('registration, invitations, and ordinary visits do not enter recovery', () => {
  for (const path of [
    '/',
    '/login',
    '/register#invite=fixture',
    '/#type=signup&access_token=fixture',
    '/auth?code=fixture',
  ])
    assert.equal(parse(path), null);
});

test('direct and root redirects accept recovery callbacks only, never normal session credentials from the query', async () => {
  for (const path of ['/reset-password', '/']) {
    const link = parse(path + '#access_token=fixture&refresh_token=fixture2&type=recovery');
    assert.equal(link?.kind, 'session');
    assert.equal(await setup().start(link!).open(), 'ready');
  }
  assert.deepEqual(parse('/reset-password?type=recovery&token_hash=fixture'), otp);
  for (const path of [
    '/reset-password',
    '/reset-password/#type=recovery',
    '/reset-password?type=recovery&access_token=fixture&refresh_token=fixture2',
    '/#error=access_denied&error_code=otp_expired',
    '/reset-password?type=recovery&token_hash=a&token_hash=b',
    '/reset-password#type=signup&access_token=a&refresh_token=b',
  ]) {
    assert.deepEqual(parse(path), { kind: 'invalid' });
  }
});

test('a used or expired link cannot silently authorize the current browser account', async () => {
  const { auth, start, writes } = setup();
  auth.verifyOtp = async () => ({ data: { user: null }, error: { status: 403, code: 'otp_expired' } });
  for (const link of [otp, { kind: 'invalid' } as const]) {
    const flow = start(link);
    assert.equal(await flow.open(), 'expired');
    assert.equal(await flow.save(registered.email, pass, pass), 'expired');
  }
  assert.deepEqual(writes, []);
});

test('require the email for this link, six letters and matching passwords before writing', async () => {
  const { start, writes, closed } = setup();
  const flow = start();
  assert.equal(await flow.open(), 'ready');
  assert.equal(await flow.save('invalid', pass, pass), 'email');
  assert.equal(await flow.save('another@example.invalid', pass, pass), 'wrong');
  assert.equal(await flow.save(registered.email, 'abc12@', 'abc12@'), 'minimum');
  assert.equal(await flow.save(registered.email, pass, pass + '!'), 'mismatch');
  assert.deepEqual(writes, []);
  assert.equal(await flow.save('  ' + registered.email.toUpperCase(), pass, pass), 'saved');
  assert.equal(await flow.save(registered.email, pass, pass), 'expired');
  assert.equal(await flow.open(), 'expired');
  assert.deepEqual(writes, [pass]);
  assert.deepEqual(closed, ['local']);
});

test('a changed identity or a timeout during verification prevents a write', async () => {
  for (const change of ['id', 'timeout', 'closed']) {
    const { auth, start, writes, expire } = setup();
    const flow = start();
    await flow.open();
    auth.getUser = async () => {
      if (change === 'timeout') expire();
      if (change === 'closed') await flow.close();
      return change === 'id' ? { data: { user: { ...registered, id: 'other' } }, error: null } : ok;
    };
    assert.equal(await flow.save(registered.email, pass, pass), 'expired');
    assert.deepEqual(writes, []);
  }
});

test('the form expires at its deadline and a double submit only writes once', async () => {
  const { start, expire, writes } = setup();
  const flow = start();
  await flow.open();
  const submit = () => flow.save(registered.email, pass, pass);
  assert.deepEqual(await Promise.all([submit(), submit()]), ['saved', 'busy']);
  const later = start();
  await later.open();
  expire();
  assert.equal(await later.save(registered.email, pass, pass), 'expired');
  assert.deepEqual(writes, [pass]);
});

test('a transient connection failure can be retried and provider rejections keep the form open', async () => {
  const { auth, start } = setup();
  const verify = auth.verifyOtp;
  const flow = start();
  auth.verifyOtp = async () => ({ data: { user: null }, error: { status: 503 } });
  assert.equal(await flow.open(), 'network');
  auth.verifyOtp = verify;
  assert.equal(await flow.open(), 'ready');
  for (const [code, status, reason] of [
    ['same_password', 422, 'same'],
    ['weak_password', 422, 'weak'],
    ['rate_limit', 429, 'limited'],
  ] as const) {
    auth.updateUser = async () => ({ data: { user: null }, error: { code, status } });
    assert.equal(await flow.save(registered.email, pass, pass), reason);
  }
});

test('native recovery client uses the dedicated session with mocked transport only', { timeout: 5000 }, async () => {
  const base = 'https://unit-test.invalid';
  const account = { id: 'test-account', email: 'test@example.invalid' };
  const calls: string[] = [];
  const encode = (data: object) => Buffer.from(JSON.stringify(data)).toString('base64url');
  const access = [
    encode({ alg: 'HS256', typ: 'JWT' }),
    encode({ sub: account.id, exp: Math.floor(Date.now() / 1000) + 3600 }),
    encode({ fixture: true }),
  ].join('.');
  const password = 'Көркем';
  const client = createClient(base, 'fixture-publishable', {
    auth: {
      storageKey: 'ozimizgo-password-recovery',
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
    global: {
      fetch: async (url, init) => {
        const { origin, pathname, searchParams } = new URL(String(url));
        assert.equal(origin, base);
        calls.push(init?.method + ' ' + pathname);
        if (pathname === '/auth/v1/recover') {
          assert.equal(searchParams.get('redirect_to'), 'https://ozimizgo.lovable.app/reset-password');
          assert.equal(JSON.parse(String(init.body)).email, account.email);
          return Response.json({});
        }
        assert.equal(new Headers(init.headers).get('authorization'), 'Bearer ' + access);
        if (pathname === '/auth/v1/logout') {
          assert.equal(searchParams.get('scope'), 'local');
          return new Response(null, { status: 204 });
        }
        assert.equal(pathname, '/auth/v1/user');
        if (init.method === 'PUT') assert.equal(JSON.parse(String(init.body)).password, password);
        return Response.json(account);
      },
    },
  });
  assert.equal(
    await sendRecovery(account, async () => account, client.auth.resetPasswordForEmail.bind(client.auth)),
    'requested',
  );
  const link = parseRecovery(
    new URL(base + '/reset-password#type=recovery&access_token=' + access + '&refresh_token=fixture'),
  );
  assert.ok(link);
  const flow = recoveryFlow(client.auth, link);
  assert.equal(await flow.open(), 'ready');
  // save() queues local sign-out. Observe its actual completion before checking
  // storage, independent of whether the SDK serializes getSession() calls.
  const signedOut = new Promise<void>((resolve) => {
    const { data } = client.auth.onAuthStateChange(event => {
      if (event === 'SIGNED_OUT') {
        data.subscription.unsubscribe();
        resolve();
      }
    });
  });
  assert.equal(await flow.save(account.email, password, password), 'saved');
  await signedOut;
  assert.equal((await client.auth.getSession()).data.session, null);
  assert.deepEqual(calls, [
    'POST /auth/v1/recover',
    'GET /auth/v1/user',
    'GET /auth/v1/user',
    'PUT /auth/v1/user',
    'POST /auth/v1/logout',
  ]);
});
