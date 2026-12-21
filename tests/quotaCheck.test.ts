import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Access, Limits } from '../src/components/admin/control';
import { checkAIRequest, storeLimits } from '../src/components/admin/quotaCheck';

const free: Limits = {
  daily: null,
  monthly: null,
  total: null,
  tokens: null,
  analysis: null,
  generation: null,
};
function snapshot(values: Partial<Limits> = {}): Access {
  return {
    state: 'ok',
    now: new Date().toISOString(),
    limits: { ...free, ...values },
    used: { daily: 0, monthly: 0, total: 0, tokens: 0, analysis: 0, generation: 0 },
  };
}
test('each overall cap prevents chat, analysis, generation and OCR even if the daily cap is unlimited', () => {
  for (const name of ['daily', 'monthly', 'total', 'tokens'] as const) {
    const current = snapshot({ [name]: 1 });
    for (const action of ['chat', 'analysis', 'generation', 'ocr'] as const) {
      current.used[name] = 0;
      assert.doesNotThrow(() => checkAIRequest(current, action));
      current.used[name] = 1;
      assert.throws(() => checkAIRequest(current, action), /limit/);
    }
  }
});
test('only the applicable category blocks a request, and a restored quota takes effect', () => {
  const current = snapshot({ analysis: 0, generation: 1 });
  assert.throws(() => checkAIRequest(current, 'analysis'), /limit/);
  assert.throws(() => checkAIRequest(current, 'ocr'), /limit/);
  checkAIRequest(current, 'chat');
  checkAIRequest(current, 'generation');
  current.limits.analysis = null;
  current.limits.generation = 0;
  checkAIRequest(current, 'analysis');
  checkAIRequest(current, 'ocr');
  assert.throws(() => checkAIRequest(current, 'generation'), /limit/);
});
test('service pauses and block states override a quota, and missing counters never grant access', () => {
  const current = snapshot();
  current.services = { ai: { mode: 'off' } };
  assert.throws(() => checkAIRequest(current, 'chat'), /access/);
  checkAIRequest(current, 'ocr');
  current.services = { objection: { mode: 'paused' } };
  assert.throws(() => checkAIRequest(current, 'ocr'), /access/);
  for (const state of ['maintenance', 'blocked'] as const)
    assert.throws(() => checkAIRequest({ ...current, state }, 'chat'), /access/);
  assert.throws(() => checkAIRequest({ ...current, used: undefined }, 'chat'), /usage/);
});
test('write all six caps, verify the selected account and sync the actual daily limit once', async () => {
  for (const daily of [0, 6, null]) {
    const saved = { ...free, daily, monthly: 62, total: 125, tokens: 50000, generation: 9, analysis: 23 };
    let profile = { id: 'A', limits: free };
    const calls: string[] = [];
    await storeLimits('A', saved, {
      read: async () => {
        calls.push('read');
        return profile;
      },
      write: async () => {
        calls.push('save');
        profile = { id: 'A', limits: saved };
        return { ok: true };
      },
      syncDaily: async (n) => {
        calls.push('sync');
        assert.equal(n, daily);
      },
    });
    assert.deepEqual(calls, ['read', 'save', 'read', 'sync', 'read']);
  }
});
test('a stale profile, failed write, wrong account or rejected admin request never triggers a profile change', async () => {
  for (const error of ['wrong', 'stale', 'rejected', 'forbidden']) {
    let touched = false;
    await assert.rejects(
      storeLimits(
        'A',
        { ...free, daily: 9 },
        {
          read: async () => ({ id: error === 'wrong' ? 'B' : 'A', limits: free }),
          write: async () => {
            if (error === 'forbidden') throw Error('admin');
            return { ok: error !== 'rejected' };
          },
          syncDaily: async () => {
            touched = true;
          },
        },
      ),
    );
    assert.equal(touched, false);
  }
});
test('partial save is explicit and a retry does not create duplicate admin history', async () => {
  const next = { ...free, daily: 2 };
  let profile = { id: 'A', limits: free },
    writes = 0;
  const steps = {
    read: async () => profile,
    write: async () => {
      writes++;
      profile = { id: 'A', limits: next };
      return { ok: true };
    },
  };
  await assert.rejects(
    storeLimits('A', next, {
      ...steps,
      syncDaily: async () => {
        throw Error('offline');
      },
    }),
    /daily-unsynced/,
  );
  let repaired = false;
  await storeLimits('A', next, {
    ...steps,
    syncDaily: async (daily) => {
      repaired = daily === 2;
    },
  });
  assert.equal(repaired, true);
  assert.equal(writes, 1);
});
test('the current backend needs no separate profile write and invalid input never reaches the RPC', async () => {
  let reads = 0;
  const steps = {
    read: async () => {
      reads++;
      return { id: 'A', limits: free };
    },
    write: async () => ({ ok: false }),
  };
  for (const daily of [-1, 1.3, NaN, Infinity])
    await assert.rejects(storeLimits('A', { ...free, daily }, steps), /invalid-limit/);
  await assert.rejects(
    storeLimits('A', { ...free, daily: 2147483648 }, { ...steps, syncDaily: async () => {} }),
    /daily-range/,
  );
  assert.equal(reads, 0);
  await storeLimits('A', free, steps);
  assert.equal(reads, 1);
});

test('saving an older dialog does not replace a changed server limit', async () => {
  let written = false;
  await assert.rejects(
    storeLimits(
      'A',
      { ...free, daily: 12 },
      {
        initial: { id: 'A', limits: { ...free, daily: 6 } },
        read: async () => ({ id: 'A', limits: { ...free, daily: 6, monthly: 4 } }),
        write: async () => {
          written = true;
          return { ok: true };
        },
      },
    ),
    /changed/,
  );
  assert.equal(written, false);
});
