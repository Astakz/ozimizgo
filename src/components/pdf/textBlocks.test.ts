import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { WebViewerInstance } from '@pdftron/webviewer';
import { addText, editParagraph, packParagraphs, paragraphs, plainText, restyle, textBoxes } from './textBlocks';

const runs = [
  { paragraphIndex: 0, text: 'Құжат ', fontFamily: 'Arial' },
  { paragraphIndex: 0, text: '1200', fontFamily: 'Tinos', fontWeight: 'bold' },
  { paragraphIndex: 0, text: ' теңге', fontFamily: 'Arial' },
];
test('editing a number retains the surrounding styled text', () => {
  const edited = editParagraph(runs, 'Құжат 700 теңге');
  assert.equal(plainText(edited), 'Құжат 700 теңге');
  assert.deepEqual(edited.map(s => s.fontFamily), ['Arial', 'Tinos', 'Arial']);
  assert.equal(edited[1].fontWeight, 'bold');
  assert.equal(plainText(runs), 'Құжат 1200 теңге');
});

test('erase, continue and split into native paragraphs', () => {
  const empty = editParagraph(runs, '');
  assert.equal(plainText(empty), '');
  const next = editParagraph(empty, 'Алматы\nАстана');
  assert.deepEqual(packParagraphs([next], 0).map(s => [s.paragraphIndex, s.text]), [[0, 'Алматы'], [1, 'Астана']]);
  assert.equal(plainText(editParagraph(runs, plainText(runs) + ' ✅')), 'Құжат 1200 теңге ✅');
});

test('moving and formatting keep the other paragraphs intact', () => {
  const rows = paragraphs([...runs, { paragraphIndex: 1, text: 'Итого' }]);
  rows[0] = restyle(rows[0], 6, 10, { fontFamily: 'Arimo', fontSize: '16px' });
  const out = packParagraphs(rows.reverse(), 0);
  assert.equal(out[0].text, 'Итого');
  assert.deepEqual(out.map(s => s.paragraphIndex), [0, 1, 1, 1]);
  assert.deepEqual(out.map(s => s.fontFamily), [undefined, 'Arial', 'Arimo', 'Arial']);
});

test('only editable text on this page is offered, preserving the selected box', async () => {
  const box = (page: number, y: number, type: string) => ({ PageNumber: page, Y: y, X: 10, isContentEditPlaceholder: () => true, getContentEditType: () => type });
  const selected = box(2, 40, 'text');
  const first = box(2, 20, 'text');
  const added: unknown[] = [];
  const sdk = { Core: {
    annotationManager: { getAnnotationsList: () => [selected, box(2, 2, 'object'), first, box(1, 4, 'text')], getSelectedAnnotations: () => [selected] },
    documentViewer: { getCurrentPage: () => 2, getDocument: () => ({ getPageInfo: () => ({ width: 600, height: 800 }) }) },
    ContentEdit: { Types: { TEXT: 'text' }, addNewParagraph: async (...args: unknown[]) => added.push(args) },
  } } as unknown as WebViewerInstance;
  assert.deepEqual(textBoxes(sdk), { boxes: [first, selected], index: 1 });
  await addText(sdk, 'Өтініш', 'Tinos', '12', 20, 25);
  assert.deepEqual(added[0], ['Өтініш', { pageNumber: 2, position: { left: 120, top: 600, right: 510, bottom: 564 }, font: 'Tinos', fontSize: '12', isAddingHTMLContent: false }]);
});
