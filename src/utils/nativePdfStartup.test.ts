import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { prepareNativePdfEditing, withPdfStartupTimeout } from './nativePdfStartup';

describe('native PDF startup', () => {
  test('reveals the uploaded document before the content-edit worker resolves', async () => {
    let visible = false;
    let finish: (() => void) | undefined;
    const worker = new Promise<void>(resolve => { finish = resolve; });
    const startup = prepareNativePdfEditing(() => { visible = true; }, () => worker);
    assert.equal(visible, true);
    finish?.();
    await startup;
  });
  test('a stalled worker reports failure rather than loading indefinitely', async () => {
    await assert.rejects(withPdfStartupTimeout(new Promise<void>(() => {}), 5), { message: 'PDF_STARTUP_TIMEOUT' });
  });
  test('preserves SDK startup failures', async () => {
    await assert.rejects(withPdfStartupTimeout(Promise.reject(new Error('WORKER_FAILED')), 100), { message: 'WORKER_FAILED' });
  });
});