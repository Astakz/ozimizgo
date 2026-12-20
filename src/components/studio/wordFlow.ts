import type { RenderedPage } from '@/utils/documentLoader';
import { type Changes, defaults, hex, type Line, type Sheet, type Target } from './model';
import { wordFonts } from './wordLayout';

function splitRows(node: Text, base: DOMRect, scale: number) {
  const range = document.createRange();
  const result: { text: string; x: number; y: number; width: number; height: number }[] = [];
  let start = 0;
  const text = node.data;
  while (start < text.length) {
    range.setStart(node, start);
    let end = text.length, low = start + 1;
    // DOCX runs can wrap across several lines. Locate each line without changing the DOM.
    while (low < end) {
      const mid = Math.ceil((low + end) / 2);
      range.setEnd(node, mid);
      if (range.getClientRects().length > 1) end = mid - 1;
      else low = mid;
    }
    range.setEnd(node, end);
    const r = range.getBoundingClientRect();
    if (r.width && r.height && text.slice(start, end).trim()) {
      result.push({
        text: text.slice(start, end),
        x: (r.left - base.left) * scale,
        y: (r.top - base.top) * scale,
        width: r.width * scale,
        height: r.height * scale,
      });
    }
    start = end;
  }
  return result;
}

// Preserve the renderer's paragraph/table/run hierarchy. One w:t can span
// many visual rows. Row boundaries change with each keystroke and are never
// identifiers for editing, erasing, or patching the Office package.
function measure(
  section: HTMLElement,
  pageNum: number,
  width: number,
  targetFor?: (node: Text) => Target | undefined,
) {
  const base = section.getBoundingClientRect();
  const walker = document.createTreeWalker(section, NodeFilter.SHOW_TEXT);
  const nodes: Text[] = [];
  const lines: Line[] = [], rows: Line[] = [];
  // The bitmap rounds fractional CSS page sizes up. Keep the section's
  // measured physical width instead of turning that rounding into a new page size.
  const scale = width / base.width;
  while (walker.nextNode()) {
    const node = walker.currentNode as Text;
    const parent = node.parentElement!;
    if (!node.data.trim() || parent.closest('style,script,svg,math')) continue;
    const target = targetFor?.(node);
    const parts = splitRows(node, base, scale);
    if (!parts.length) continue;
    const style = getComputedStyle(parent);
    const size = parseFloat(style.fontSize) * scale;
    const rgb = style.color.match(/\d+/g)?.map(Number);
    const first = parts[0];
    const run: Line = {
      ...defaults,
      target,
      id: pageNum + ':w' + lines.length,
      kind: 'word',
      text: node.data,
      size,
      x: first.x,
      y: first.y + first.height / 2 + size * .34,
      width: Math.max(...parts.map((r) => r.width)),
      bold: Number(style.fontWeight) >= 600,
      italic: style.fontStyle === 'italic',
      font: style.fontFamily.split(',')[0].replace(/['"]/g, '') || defaults.font,
      color: rgb ? hex(rgb[0], rgb[1], rgb[2]) : defaults.color,
    };
    lines.push(run);
    nodes.push(node);
    for (const row of parts) {
      rows.push({
        ...run,
        id: pageNum + ':row' + rows.length,
        text: row.text,
        x: row.x,
        y: row.y + row.height / 2 + size * .34,
        width: row.width,
      });
    }
  }
  if (targetFor) {
    nodes.forEach((node, i) => {
      let el = node.parentElement!;
      if (el.tagName !== 'SPAN' || el.childNodes.length !== 1) {
        const wrapper = document.createElement('span');
        node.replaceWith(wrapper);
        wrapper.appendChild(node);
        el = wrapper;
      }
      el.dataset.ozRun = lines[i].id;
    });
  }
  return { lines, rows, scale };
}

export function indexWordPage(page: RenderedPage, targetFor: (node: Text) => Target | undefined): Sheet {
  const section = page.sourceElement!.querySelector('section')!;
  const { lines, rows, scale } = measure(section, page.pageNum, page.width, targetFor);
  return { ...page, lines, wordRows: rows, units: scale * 96 / 72 };
}

// Shared by the live page and the clean copy rendered for export. Never
// replace the focused text node if the browser has already applied this input.
export function bindWordRuns(root: HTMLElement, sheet: Sheet) {
  const runs = new Map(sheet.lines.map((line) => [line.id, line]));
  return Array.from(root.querySelectorAll<HTMLElement>('[data-oz-run]'), (el) => {
    const base = runs.get(el.dataset.ozRun!)!;
    const initial = el.style.cssText;
    let previous = base;
    return {
      el,
      base,
      update(changes: Changes) {
        const next = changes[base.id]?.after ?? base;
        if (el.textContent !== next.text) el.textContent = next.text;
        if (next === previous) return;
        previous = next;
        const style = el.style;
        style.cssText = initial;
        if (next.font !== base.font) style.fontFamily = wordFonts(next.font);
        if (next.bold !== base.bold) style.fontWeight = next.bold ? '700' : '400';
        if (next.italic !== base.italic) style.fontStyle = next.italic ? 'italic' : 'normal';
        if (next.color !== base.color) style.color = next.color;
        if (next.size !== base.size) style.fontSize = next.size / sheet.units + 'pt';
        if (next.x !== base.x || next.y !== base.y) {
          style.position = 'relative';
          style.left = (next.x - base.x) / 2 + 'px';
          style.top = (next.y - base.y) / 2 + 'px';
        }
      },
    };
  });
}

export function exceedsPage(section: HTMLElement, height: number) {
  return Math.max(section.scrollHeight, section.offsetHeight) > height / 2 + 1 ||
    section.scrollWidth > section.offsetWidth + 1;
}

export async function renderWordEdits(sheet: Sheet, changes: Changes): Promise<Sheet> {
  if (
    !sheet.wordRows ||
    !Object.values(changes).some((c) => c.page === sheet.pageNum && c.after.kind === 'word')
  ) {
    return sheet;
  }
  const { default: html2canvas } = await import('html2canvas');
  const root = sheet.sourceElement!.cloneNode(true) as HTMLElement;
  root.style.cssText =
    'position:absolute;left:-100000px;top:0;color:black;background:white;pointer-events:none';
  root.style.width = sheet.width / 2 + 'px';
  for (const run of bindWordRuns(root, sheet)) run.update(changes);
  document.body.appendChild(root);
  try {
    const section = root.querySelector('section')!;
    await Promise.all(
      Array.from(section.querySelectorAll('img'), (img) => img.decode().catch(() => undefined)),
    );
    await document.fonts.ready;
    if (exceedsPage(section, sheet.height)) throw Error('WORD_OVERFLOW');
    const { rows } = measure(section, sheet.pageNum, sheet.width);
    const canvas = await html2canvas(section, {
      scale: 2,
      width: sheet.width / 2,
      height: sheet.height / 2,
      logging: false,
      useCORS: true,
    });
    return { ...sheet, canvas, wordRows: rows };
  } finally {
    root.remove();
  }
}
