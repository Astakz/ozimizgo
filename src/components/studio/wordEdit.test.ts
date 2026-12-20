import { test } from 'node:test';
import assert from 'node:assert/strict';
import { defaults, type Line, type Sheet } from './model';
import { caret, changeText, deletion, inkAt, styleRange, writeLines } from './wordEdit';

const run = (id: string, text: string, block = 1, joinable = false): Line => ({
  ...defaults,
  kind: 'word',
  id,
  text,
  block,
  joinable,
  x: 0,
  y: 40,
  size: 32,
  width: 150,
});
const lines = [
  run('1', 'Бір '),
  { ...run('2', 'екі'), bold: true },
  run('3', ' үш'),
  run('4', 'Жол', 2, true),
  run('5', 'Кесте', 3),
];
const span = (a: number, b: number, c: number, d: number) => ({
  start: { index: a, offset: b },
  end: { index: c, offset: d },
});

test('replace one selection across normal and bold without losing the suffix', () => {
  const result = changeText(lines, span(0, 3, 2, 1), ' немесе ');
  assert.equal(result.next.map((l) => l.text).join(''), 'Бір немесе үш');
  assert.equal(result.next[1].bold, true);
  assert.equal(lines[1].text, 'екі');
  assert.deepEqual(result.selection, caret(0, 11));
});
test('Backspace and Delete move across formatting and empty runs', () => {
  assert.deepEqual(deletion(lines, { index: 1, offset: 0 }, true), span(0, 3, 0, 4));
  assert.deepEqual(deletion(lines, { index: 1, offset: 3 }, false), span(2, 0, 2, 1));
  const erased = [lines[0], run('2', ''), lines[2]];
  assert.deepEqual(deletion(erased, { index: 2, offset: 0 }, true), span(0, 3, 0, 4));
});
test('paragraph joins work in both directions and stop at a table boundary', () => {
  const join = span(2, 3, 3, 0);
  assert.deepEqual(deletion(lines, join.start, false), join);
  assert.deepEqual(deletion(lines, join.end, true), join);
  assert.ok(changeText(lines, join, '').next[1].joined);
  assert.equal(deletion(lines, { index: 4, offset: 0 }, true), null);
  assert.equal(deletion(lines, { index: 3, offset: 3 }, false), null);
});
test('hard and soft breaks retain text and caret, including an empty paragraph', () => {
  const r = changeText([run('1', '')], caret(0, 0), 'а\nб\rв');
  assert.equal(r.next[0].text, 'а\nб\rв');
  assert.deepEqual(r.selection, caret(0, 5));
  const again = changeText(r.next, span(0, 1, 0, 2), '');
  assert.equal(again.next[0].text, 'аб\rв');
});
test('format just the selection, keep other styles and original references for undo', () => {
  const updated = styleRange(lines, span(0, 2, 1, 2), { underline: true });
  assert.deepEqual(inkAt(updated[0], 1), {});
  assert.deepEqual(inkAt(updated[0], 3), { underline: true });
  assert.equal(updated[1].bold, true);
  assert.deepEqual(inkAt(updated[1], 3), {});
  const sheet = { lines, pageNum: 1 } as Sheet;
  const first = writeLines(sheet, {}, updated);
  assert.equal(first['1'].before, lines[0]);
  assert.deepEqual(writeLines(sheet, first, lines), {});
  assert.ok(first['2'].after.pieces);
});
test('deleting one visible character does not leave half of an emoji or a combining accent', () => {
  const line = run('1', 'и\u0306👏🏽');
  assert.deepEqual(deletion([line], { index: 0, offset: 2 }, true), span(0, 0, 0, 2));
  assert.deepEqual(deletion([line], { index: 0, offset: 2 }, false), span(0, 2, 0, 6));
});
