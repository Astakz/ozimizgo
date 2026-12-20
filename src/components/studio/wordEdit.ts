/// <reference lib="es2022.intl" />
import type { Changes, Ink, Line, Piece, Sheet } from './model';

// Positions count UTF-16 units, like DOM ranges. Paragraph and soft breaks
// have different representations so both survive a Word round trip.
export type Point = { index: number; offset: number };
export type SelectionRange = { start: Point; end: Point };
export const collapsed = (r: SelectionRange) =>
  r.start.index === r.end.index && r.start.offset === r.end.offset;
export const caret = (index: number, offset: number): SelectionRange => ({
  start: { index, offset },
  end: { index, offset },
});
export const parts = (l: Line): Piece[] => l.pieces || [{ text: l.text, style: {} }];

export function inkAt(line: Line, offset: number) {
  let cursor = 0;
  for (const part of parts(line)) {
    cursor += part.text.length;
    if (offset <= cursor) return part.style;
  }
  return {};
}

function slice(line: Line, start: number, end = line.text.length): Piece[] {
  const result: Piece[] = [];
  let pos = 0;
  for (const { text, style } of parts(line)) {
    const a = Math.max(0, start - pos), b = Math.min(text.length, end - pos);
    if (b > a) result.push({ text: text.slice(a, b), style });
    pos += text.length;
  }
  return result;
}
function replace(line: Line, from: number, to: number, insert: Piece[]) {
  const result: Piece[] = [];
  for (const piece of [...slice(line, 0, from), ...insert, ...slice(line, to)]) {
    if (!piece.text) continue;
    const last = result[result.length - 1];
    if (last && JSON.stringify(last.style) === JSON.stringify(piece.style)) last.text += piece.text;
    else result.push({ ...piece });
  }
  const next = { ...line, text: result.map((x) => x.text).join('') };
  if (result.some((x) => Object.keys(x.style).length)) next.pieces = result;
  else delete next.pieces;
  return next;
}

export function writeLines(sheet: Sheet, prev: Changes, lines: Line[]) {
  const changes = { ...prev };
  const originals = new Map(sheet.lines.map((l) => [l.id, l]));
  for (const after of lines) {
    const before = originals.get(after.id)!;
    if (JSON.stringify(after) === JSON.stringify(before)) delete changes[after.id];
    else changes[after.id] = { page: sheet.pageNum, before, after };
  }
  return changes;
}

export function changeText(lines: Line[], range: SelectionRange, content: string, typing: Ink = {}) {
  const { start: a, end: b } = range;
  const next: Line[] = [];
  for (let i = a.index; i <= b.index; i++) {
    const line = lines[i], first = i === a.index;
    const insert = first && content
      ? [{ text: content, style: { ...inkAt(line, a.offset), ...typing } }]
      : [];
    const changed = replace(line, first ? a.offset : 0, i === b.index ? b.offset : line.text.length, insert);
    // Only join actual sibling paragraphs. Never flatten tables, fields or page breaks.
    if (!first && line.joinable) changed.joined = true;
    next.push(changed);
  }
  return { next, selection: caret(a.index, a.offset + content.length) };
}

export function styleRange(lines: Line[], range: SelectionRange, patch: Ink) {
  const { start: a, end: b } = range;
  const result: Line[] = [];
  for (let i = a.index; i <= b.index; i++) {
    const line = lines[i],
      from = i === a.index ? a.offset : 0,
      to = i === b.index ? b.offset : line.text.length;
    if (from >= to) continue;
    result.push(replace(
      line,
      from,
      to,
      slice(line, from, to).map((item) => ({
        text: item.text,
        style: { ...item.style, ...patch },
      })),
    ));
  }
  return result;
}

// Respect graphemes such as a letter plus a combining mark or a family emoji.
const segmenter = typeof Intl.Segmenter === 'function'
  ? new Intl.Segmenter(undefined, { granularity: 'grapheme' })
  : null;
function boundary(text: string, offset: number, back: boolean) {
  const item = segmenter?.segment(text).containing(back ? offset - 1 : offset);
  if (item) return item.index + (back ? 0 : item.segment.length);
  const remaining = Array.from(back ? text.slice(0, offset) : text.slice(offset));
  return offset + (back ? -remaining[remaining.length - 1].length : remaining[0].length);
}

export function deletion(lines: Line[], point: Point, back: boolean): SelectionRange | null {
  let { index, offset } = point;
  while (back ? offset === 0 : offset === lines[index].text.length) {
    const other = index + (back ? -1 : 1);
    if (!lines[other]) return null;
    const right = Math.max(index, other), line = lines[right];
    if (line.block !== lines[right - 1].block && !line.joined) {
      if (!line.joinable) return null;
      return {
        start: { index: right - 1, offset: lines[right - 1].text.length },
        end: { index: right, offset: 0 },
      };
    }
    index = other;
    offset = back ? lines[index].text.length : 0;
  }
  const dest = boundary(lines[index].text, offset, back);
  return { start: { index, offset: Math.min(dest, offset) }, end: { index, offset: Math.max(dest, offset) } };
}
