import { test } from 'node:test';
import assert from 'node:assert/strict';
import { blockDays, blockDuration } from '../src/components/admin/blockDuration.ts';
import { displayReason } from '../src/components/admin/accessCopy.ts';

test('only the explicit permanent choice sends a block without expiry', () => {
  const future = '2030-05-02T01:00:00Z';
  const now = Date.parse(future) - 1000;
  for (const days of blockDays) {
    assert.deepEqual(blockDuration(String(days), future, now), { days, until: null });
  }
  assert.deepEqual(blockDuration('forever', future, now), { days: null, until: null });
  assert.deepEqual(blockDuration('custom', future, now), { days: null, until: future });
  for (const invalid of [null, '', 'bad', new Date(now).toISOString()]) {
    assert.equal(blockDuration('custom', invalid, now), null);
  }
  for (const unknown of ['unknown', '', '0', '-1', '31']) assert.equal(blockDuration(unknown, null), null);
});

test('existing reasons remain bilingual without modifying custom notes', () => {
  assert.equal(displayReason('Ережелерді бұзу', true, 'kk'), 'Сайт ережелерін бұзу');
  assert.equal(displayReason('Ережелерді бұзу', true, 'ru'), 'Нарушение правил');
  assert.equal(displayReason('Нарушение правил', true, 'kk'), 'Сайт ережелерін бұзу');
  assert.equal(displayReason('Сайт ережелерін бұзу', true, 'ru'), 'Нарушение правил');
  assert.equal(displayReason('Site update', false, 'kk'), 'Сайтты жаңарту');
  assert.equal(displayReason('111', false, 'kk'), '111');
  assert.equal(displayReason('Жеке түсіндірме', true, 'ru'), 'Жеке түсіндірме');
});
