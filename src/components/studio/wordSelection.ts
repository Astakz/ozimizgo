import type { Line } from './model';
import type { Point, SelectionRange } from './wordEdit';

type Boundary = Pick<Range, 'startContainer' | 'endContainer' | 'startOffset' | 'endOffset'>;
const startOf = (el: HTMLElement) => Number(el.dataset.ozOffset || 0);

export function readRange(section: HTMLElement, lines: Line[], given?: Boundary): SelectionRange | undefined {
  const selection = window.getSelection();
  const range = given ?? (selection?.rangeCount ? selection.getRangeAt(0) : undefined);
  if (!range || !section.contains(range.startContainer) || !section.contains(range.endContainer)) return;
  function point(node: Node, offset: number, preferLast: boolean): Point | undefined {
    const parent = node instanceof HTMLElement ? node : node.parentElement;
    let run = parent?.closest<HTMLElement>('[data-oz-run]');
    let pos = 0;
    if (run) {
      const sub = document.createRange();
      sub.selectNodeContents(run);
      sub.setEnd(node, offset);
      pos = sub.toString().length;
    } else {
      // Browsers can put a caret on the paragraph itself or between two spans.
      const within = parent?.closest('p') ?? section;
      const candidates = Array.from(within.querySelectorAll<HTMLElement>('[data-oz-run]'));
      if (!candidates.length) return;
      const at = document.createRange();
      at.setStart(node, offset);
      at.collapse(true);
      const i = candidates.findIndex((el) => at.comparePoint(el, 0) >= 0);
      if (i === -1 || (i > 0 && preferLast)) {
        run = candidates[i === -1 ? candidates.length - 1 : i - 1];
        pos = run.textContent!.length;
      } else run = candidates[i];
    }
    const index = lines.findIndex((l) => l.id === run?.dataset.ozRun);
    if (index < 0) return;
    return { index, offset: Math.min(lines[index].text.length, startOf(run) + pos) };
  }
  const start = point(range.startContainer, range.startOffset, false);
  const end = range.startContainer === range.endContainer && range.startOffset === range.endOffset
    ? start
    : point(range.endContainer, range.endOffset, true);
  if (start && end && (start.index < end.index || start.index === end.index && start.offset <= end.offset)) {
    return { start, end };
  }
}

export function restoreRange(section: HTMLElement, lines: Line[], selection: SelectionRange) {
  const locate = (point: Point) => {
    const line = lines[point.index];
    if (!line) return;
    const fragments = Array.from(section.querySelectorAll<HTMLElement>('[data-oz-run="' + line.id + '"]'));
    const el = fragments.find((e) => startOf(e) + e.textContent!.length >= point.offset) ??
      fragments[fragments.length - 1];
    if (!el) return;
    const node = el.firstChild instanceof Text ? el.firstChild : el;
    return { node, offset: Math.max(0, Math.min(el.textContent!.length, point.offset - startOf(el))) };
  };
  const a = locate(selection.start), b = locate(selection.end);
  if (!a || !b) return;
  const range = document.createRange();
  range.setStart(a.node, a.offset);
  range.setEnd(b.node, b.offset);
  const s = window.getSelection();
  section.focus({ preventScroll: true });
  s?.removeAllRanges();
  s?.addRange(range);
  const rect = range.getBoundingClientRect();
  const scroll = section.closest('.oz-scroll');
  if (scroll && rect.height) {
    const bounds = scroll.getBoundingClientRect();
    if (rect.bottom > bounds.bottom - 10) scroll.scrollTop += rect.bottom - bounds.bottom + 20;
    if (rect.top < bounds.top + 10) scroll.scrollTop += rect.top - bounds.top - 20;
    if (rect.left < bounds.left) scroll.scrollLeft += rect.left - bounds.left - 16;
    if (rect.right > bounds.right) scroll.scrollLeft += rect.right - bounds.right + 16;
  }
}
