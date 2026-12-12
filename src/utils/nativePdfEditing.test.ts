import { test } from 'node:test';
import assert from 'node:assert/strict';
import { wordBounds, replaceNativePdfWord } from './nativePdfEditing';
import type { WebViewerInstance } from '@pdftron/webviewer';

test('precise replacement uses only the original word coordinates, not the paragraph', () => {
  assert.deepEqual(wordBounds([{ p1x: 150, p1y: 740, p2x: 185, p2y: 740, p3x: 185, p3y: 754, p4x: 150, p4y: 754 }]), { x1: 149.5, y1: 739.5, x2: 185.5, y2: 754.5 });
});

test('multiline matches cannot silently delete adjacent text', () => {
  const q = { p1x: 10, p1y: 10, p2x: 20, p2y: 10, p3x: 20, p3y: 20, p4x: 10, p4y: 20 };
  assert.throws(() => wordBounds([q, q]), { message: 'MULTILINE_MATCH' });
});

test('replacement of 10000 with 7500 goes to native ContentReplacer on the current page', async () => {
  let searches = 0;
  const calls: unknown[] = [];
  const quads = [{ p1x: 150, p1y: 740, p2x: 185, p2y: 740, p3x: 185, p3y: 754, p4x: 150, p4y: 754 }];
  const document = { getPDFDoc: async () => doc, refreshTextData: async () => calls.push('refreshText') };
  const doc = { lock: async () => calls.push('lock'), getPage: async (page: number) => ({ page }) };
  const search = { begin: async (...args: unknown[]) => calls.push(args.slice(1)), run: async () => ({ code: ++searches === 2 ? 0 : 2, highlights: { begin: async () => {}, hasNext: async () => true, getCurrentQuads: async () => quads } }) };
  const sdk = { Core: { documentViewer: { getDocument: () => document, getCurrentPage: () => 2, refreshAll: () => {}, updateView: () => {} }, PDFNet: { initialize: async () => {}, runWithCleanup: async (fn: () => Promise<void>) => fn(), TextSearch: { create: async () => search, Mode: { e_case_sensitive: 1, e_whole_word: 2, e_highlight: 4 }, ResultCode: { e_found: 2 } }, Rect: { init: async (...args: number[]) => args }, ContentReplacer: { create: async () => ({ addText: async (...args: unknown[]) => calls.push(args), process: async (page: unknown) => calls.push(page) }) } } } } as unknown as WebViewerInstance;
  await replaceNativePdfWord(sdk, '10000', '7500');
  assert.ok(calls.some(call => JSON.stringify(call) === JSON.stringify([[149.5, 739.5, 185.5, 754.5], '7500'])));
  assert.ok(calls.some(call => JSON.stringify(call) === JSON.stringify(['10000', 7, 2, 2])));
  assert.ok(calls.some(call => JSON.stringify(call) === '{"page":2}'));
});