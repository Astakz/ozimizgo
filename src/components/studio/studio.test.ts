import { test } from 'node:test';
import assert from 'node:assert/strict';
import { defaults, revise, visible, canSaveOffice, type Sheet, type Line } from './model';
import { textRanges, compact } from './streams';

const line: Line = {
  ...defaults, id: '1:w0', text: 'Өтініш 1200', kind: 'word', x: 11, y: 45, width: 96, size: 18,
  target: { file: 'word/document.xml', index: 0, start: 0, length: 11 },
};
const sheet = { lines: [line], pageNum: 1 } as Sheet;

test('write before and after the cursor without modifying the original', () => {
  const a = revise({}, sheet, { ...line, text: 'Жаңа Өтініш 1200 тг' });
  const b = revise(a, sheet, { ...a[line.id].after, text: 'Жаңа Өтініш 120 тг' });
  assert.equal(visible(sheet, a)[0].text, 'Жаңа Өтініш 1200 тг');
  assert.equal(visible(sheet, b)[0].text, 'Жаңа Өтініш 120 тг');
  assert.equal(visible(sheet, {})[0].text, 'Өтініш 1200');
  assert.deepEqual(revise(b, sheet, line), {});
  assert.ok(canSaveOffice(b));
});
test('position changes and formulas cannot be silently lost on a native download', () => {
  assert.ok(!canSaveOffice(revise({},sheet,{...line, x: 32})));
  const cell: Line = { ...line, kind: 'cell', target: undefined };
  assert.ok(!canSaveOffice(revise({}, { ...sheet, lines: [cell] }, { ...cell, text: '0' })));
});
test('adding, deleting and switching pages never changes other pages', () => {
  const extra: Line = { ...line, id: 'new', kind: 'new', text: '123' };
  const a = revise({}, sheet, extra);
  assert.equal(visible(sheet, a).length, 2);
  assert.deepEqual(visible({ ...sheet, pageNum: 2, lines: [] }, a), []);
  assert.deepEqual(revise(a, sheet, { ...extra, text: '' }), {});
  assert.equal(visible(sheet, revise({},sheet,{...line, text:''}))[0].text, '');
});
test('operator parser skips comments and nested or escaped PDF strings', () => {
  const stream = 'BT % (misleading) Tj\n[(A\\)B) -2 <3333>] TJ (a(Tj)b) Tj ET';
  assert.deepEqual(textRanges(stream).map(([a,b]) => stream.slice(a,b)), ['[(A\\)B) -2 <3333>] TJ','(a(Tj)b) Tj']);
  assert.equal(compact('Ө т і н і ш 12'), 'Өтініш12');
  assert.throws(() => textRanges('BI /W 20 ID 12345 EI'));
  assert.throws(() => textRanges('(abc'));
});

test('Word edits never paint paper rectangles or a second copy of the run on the source bitmap', async () => {
  const { paint } = await import('./model');
  const canvas = {} as HTMLCanvasElement;
  const page = { ...sheet, canvas };
  for (const text of ['', 'Өтініш', 'Жауап беруді сұраймын. '.repeat(10)]) {
    const change = revise({}, page, { ...line, text });
    assert.equal(await paint(page, change), canvas);
    assert.ok(canSaveOffice(change));
  }
});

test('Word reflow updates the original run, leaves siblings alone and restores the original on undo', async () => {
  const { bindWordRuns } = await import('./wordFlow');
  const second = { ...line, id: '1:w1', text: 'Күні' };
  const page = { ...sheet, units: 2.667, lines: [line, second] };
  const nodes = page.lines.map(item => ({
    dataset: { ozRun: item.id }, textContent: item.text, style: { cssText: 'color:blue' },
  }));
  const host = { querySelectorAll: () => nodes } as unknown as HTMLElement;
  const runs = bindWordRuns(host, page);
  for (const text of ['Құжатты тексеру. '.repeat(12), 'Өтініш', '']) {
    const changes = revise({}, page, { ...line, text });
    runs.forEach(r => r.update(changes));
    assert.deepEqual(nodes.map(n => n.textContent), [text, second.text]);
    assert.equal(nodes[0].style.cssText, 'color:blue');
  }
  runs.forEach(r => r.update({}));
  assert.equal(nodes[0].textContent, line.text);
});
