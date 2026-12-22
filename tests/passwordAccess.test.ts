import { test, type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { createClient } from '@supabase/supabase-js';
import { loginWithAccess } from '../src/auth/passwordAccess.ts';

// Exercise the actual auth and RPC clients against local in-memory fixtures.
const url = 'https://login.example.invalid';
const key = 'example-publishable-key';
const credentials = { email: 'sample@example.invalid', password: 'synthetic-only' };
const user = { id: 'fixture-user', email: credentials.email };
const encoded = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');
const token = [encoded({ alg: 'HS256' }), encoded({ sub: user.id, exp: Math.floor(Date.now()/1000)+3600 }), 'ZGVtbw'].join('.');
const active = { state: 'ok', limits: {}, used: {} };
const permanent = { state: 'blocked', until: null };
const temporary = { state: 'blocked', now: '2026-12-01T00:00:00Z', until: '2026-12-02T00:00:00Z' };

function fixture(t: TestContext) {
  const events: string[] = [];
  const writes: string[] = [];
  const requests: string[] = [];
  const storage = new Map<string, string>();
  const policy = { snapshot: permanent as unknown, invalid: false, signOutFails: false };
  t.mock.method(globalThis, 'fetch', async (input: string, options: RequestInit) => {
    const endpoint = new URL(input);
    assert.equal(endpoint.origin, url);
    requests.push(endpoint.pathname);
    switch (endpoint.pathname) {
      case '/auth/v1/token':
        if (policy.invalid) return Response.json({ message: 'Invalid login credentials' }, {status: 400});
        return Response.json({ access_token: token, refresh_token: 'demo-only', token_type: 'bearer', expires_in: 3600, user });
      case '/rest/v1/rpc/oz_access':
        assert.equal(new Headers(options.headers).get('authorization'), 'Bearer ' + token);
        assert.equal(String(options.body || '').includes(credentials.email), false);
        if (!policy.snapshot) return Response.json({ message: 'unavailable' }, {status: 403});
        return Response.json(policy.snapshot);
      case '/auth/v1/user':
        return Response.json(user);
      case '/auth/v1/logout':
        assert.equal(endpoint.searchParams.get('scope'), 'local');
        assert.equal(new Headers(options.headers).get('authorization'), 'Bearer ' + token);
        return new Response(null, {status: policy.signOutFails ? 403 : 204});
      default:
        throw new Error('Unexpected request');
    }
  });
  const client = createClient(url, key, {
    auth: {
      storageKey: 'app-session',
      autoRefreshToken: false,
      detectSessionInUrl: false,
      storage: {
        getItem: k => storage.get(k) ?? null,
        setItem: (k,v) => { writes.push(k); storage.set(k,v); },
        removeItem: k => { storage.delete(k); },
      },
    },
  });
  const { data: { subscription } } = client.auth.onAuthStateChange(event => { events.push(event); });
  t.after(() => subscription.unsubscribe());
  const submit = async (signal = new AbortController().signal) => {
    const result = await loginWithAccess({url, key, destination: client.auth}, credentials, signal);
    await new Promise(resolve => setImmediate(resolve));
    return result;
  };
  return { events, writes, requests, policy, submit, auth: client.auth };
}

test('permanent ban never signs the app in, even if revoking the isolated session fails', async t => {
  const f = fixture(t);
  f.policy.signOutFails = true;
  assert.equal(await f.submit(), 'permanent');
  assert.deepEqual(f.requests, ['/auth/v1/token', '/rest/v1/rpc/oz_access', '/auth/v1/logout']);
  assert.deepEqual(f.writes, []);
  assert.equal(f.events.includes('SIGNED_IN'), false);
  assert.equal((await f.auth.getSession()).data.session, null);
});

test('a wrong password never queries or discloses block status', async t => {
  const f = fixture(t);
  f.policy.invalid = true;
  assert.equal(await f.submit(), 'invalid');
  assert.deepEqual(f.requests, ['/auth/v1/token']);
  assert.equal(f.events.includes('SIGNED_IN'), false);
});

test('an allowed login after a denied one transfers only the approved session', async t => {
  const f = fixture(t);
  assert.equal(await f.submit(), 'permanent');
  f.policy.snapshot = active;
  assert.equal(await f.submit(), 'ok');
  assert.equal(f.events.filter(e => e === 'SIGNED_IN').length, 1);
  assert.equal((await f.auth.getSession()).data.session?.user.id, user.id);
  assert.ok(f.writes.includes('app-session'));
  assert.equal(f.requests.filter(r => r.endsWith('logout')).length, 1);
});

test('a temporary restriction still enters the countdown gate', async t => {
  const f = fixture(t);
  f.policy.snapshot = temporary;
  assert.equal(await f.submit(), 'temporary');
  assert.equal(f.events.includes('SIGNED_IN'), true);
});

test('missing, guest, malformed, maintenance and cancelled checks do not sign in', async t => {
  const f = fixture(t);
  for (const snapshot of [null, {state:'ok'}, {state:'blocked',until:'oops'}, {state:'other'}]) {
    f.policy.snapshot = snapshot;
    assert.equal(await f.submit(), 'unavailable');
  }
  f.policy.snapshot = { state: 'maintenance' };
  assert.equal(await f.submit(), 'maintenance');
  f.policy.snapshot = active;
  assert.equal(await f.submit(AbortSignal.abort()), 'unavailable');
  assert.deepEqual(f.writes, []);
  assert.equal(f.events.includes('SIGNED_IN'), false);
});
