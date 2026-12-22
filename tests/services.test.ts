import test from 'node:test';
import assert from 'node:assert/strict';
import { services, serviceRoute, recentlyActive } from '../src/components/admin/services.ts';

test('each controlled route matches the router, including alternate entry points', () => {
  for (const item of services) {
    assert.equal(serviceRoute(item.path, true)?.key, item.key);
    assert.equal(serviceRoute(item.path.toUpperCase() + '/', true)?.key, item.key);
    assert.equal(serviceRoute(item.path, false), undefined);
  }
  assert.equal(serviceRoute('/sign-builder', true)?.key, 'signing');
  assert.equal(serviceRoute('/sign/fixture', false)?.key, 'signing');
  assert.equal(serviceRoute('/bankruptcy/upload', false)?.key, 'bankruptcy');
  assert.equal(serviceRoute('/%61i-lawyer', true)?.key, 'ai');
  for (const p of ['/history', '/profile', '/login', '/register', '/admin', '/terms', '/debtors-extra']) {
    assert.equal(serviceRoute(p, true), undefined);
  }
});
test('presence uses server time and a strict 90 second cutoff', () => {
  const now = '2026-12-21T13:00:00+05:00';
  assert.equal(recentlyActive('2026-12-21T07:58:31Z', now), true);
  assert.equal(recentlyActive('2026-12-21T07:58:30Z', now), false);
  assert.equal(recentlyActive(undefined, now), false);
});

test('8 distinct services and hidden shortcuts cover deep links', async () => {
  const { showService } = await import('../src/components/admin/services.ts');
  assert.equal(new Set(services.map((s) => s.key)).size, 8);
  assert.equal(serviceRoute('/alimony', true)?.key, 'alimony');
  assert.equal(serviceRoute('/credit-request', true)?.key, 'credit');
  for (const s of services) {
    assert.equal(showService(s.path, { [s.key]: { mode: 'hidden' } }), false);
    for (const mode of ['paused', 'off'] as const)
      assert.equal(showService(s.path, { [s.key]: { mode } }), true);
  }
  for (const path of ['/sign-builder', '/sign-requests', '/sign/fixture'])
    assert.equal(showService(path, { signing: { mode: 'hidden' } }), false);
  assert.equal(showService('/bankruptcy/upload', { bankruptcy: { mode: 'hidden' } }), false);
  assert.equal(showService('/history', { objection: { mode: 'hidden' } }), true);
});
