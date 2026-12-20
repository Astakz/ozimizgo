import type { RenderedPage } from '@/utils/documentLoader';
import { type Changes, defaults, hex, type Line, type Sheet, type Target } from './model';
import { parts } from './wordEdit';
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
  const blocks = Array.from(section.querySelectorAll('p'));
  if (targetFor) {
    for (const p of blocks) {
      if (
        p.textContent || p.dataset.ozParagraph == null || p.querySelector('img,svg,math,a,table') ||
        p.querySelectorAll('br').length !== 1 || p.lastElementChild?.tagName !== 'BR'
      ) continue;
      const blank = document.createElement('span');
      blank.dataset.ozBlank = p.dataset.ozParagraph;
      blank.append(document.createTextNode(''));
      p.lastElementChild!.before(blank);
    }
  }
  const walker = document.createTreeWalker(section, NodeFilter.SHOW_TEXT);
  const nodes: Text[] = [];
  const lines: Line[] = [], rows: Line[] = [];
  // The bitmap rounds fractional CSS page sizes up. Keep the section's
  // measured physical width instead of turning that rounding into a new page size.
  const scale = width / base.width;
  while (walker.nextNode()) {
    const node = walker.currentNode as Text;
    const parent = node.parentElement!;
    if (parent.closest('style,script,svg,math')) continue;
    const p = parent.closest('p');
    const blank = parent.dataset.ozBlank;
    if (!node.data.trim() && (!p || !targetFor || (!node.data && blank == null))) continue;
    const target: Target | undefined = blank != null
      ? { file: 'word/document.xml', index: Number(blank), start: 0, length: 0, emptyParagraph: true }
      : targetFor?.(node);
    const parts = splitRows(node, base, scale);
    if (!parts.length) {
      if (!p || !targetFor || (blank == null && !target)) continue;
      const r = parent.getBoundingClientRect();
      parts.push({
        text: node.data,
        x: (r.left - base.left) * scale,
        y: (r.top - base.top) * scale,
        width: r.width * scale,
        height: r.height * scale,
      });
    }
    const block = p ? blocks.indexOf(p) : -1;
    const prev = blocks[block - 1];
    const joinable =
      !!(p && prev && lines[lines.length - 1]?.block === block - 1 && p.previousElementSibling === prev &&
        !prev.dataset.ozSection && !prev.querySelector('img,svg,math,table') &&
        !p.querySelector('img,svg,math,table'));
    const align = p && getComputedStyle(p).textAlign;
    const style = getComputedStyle(parent);
    const size = parseFloat(style.fontSize) * scale;
    const rgb = style.color.match(/\d+/g)?.map(Number);
    const first = parts[0];
    const run: Line = {
      ...defaults,
      target,
      id: pageNum + ':w' + lines.length,
      kind: 'word',
      block,
      joinable,
      align: align === 'right' || align === 'center' || align === 'justify' ? align : 'left',
      underline: style.textDecorationLine.includes('underline'),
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
    if (node.data.trim()) {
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
      if (el.dataset.ozBlank != null) el.nextElementSibling?.remove();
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
    return bindWordRunsForPiece(el, runs.get(el.dataset.ozRun!)!, sheet);
  });
}

function bindWordRunsForPiece(el: HTMLElement, base: Line, sheet: Sheet) {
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
      if (next.underline !== base.underline) style.textDecorationLine = next.underline ? 'underline' : 'none';
      if (next.color !== base.color) style.color = next.color;
      if (next.size !== base.size) style.fontSize = next.size / sheet.units + 'pt';
      if (next.x !== base.x || next.y !== base.y) {
        style.position = 'relative';
        style.left = (next.x - base.x) / 2 + 'px';
        style.top = (next.y - base.y) / 2 + 'px';
      }
    },
  };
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
  layoutEdits(root, sheet, changes);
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

// Apply exactly the same edits to a fresh clone in the editor and for PDF.
// Split only the affected inline wrappers, retaining the surrounding structure.
export function layoutEdits(root: HTMLElement, sheet: Sheet, changes: Changes) {
  const runs = bindWordRuns(root, sheet);
  for (const { el, base } of runs) {
    const next = changes[base.id]?.after;
    if (!next?.joined) continue;
    const p = el.closest('p'), previous = p?.previousElementSibling;
    if (!p || previous?.tagName !== 'P' || !base.joinable) throw Error('INVALID_JOIN');
    previous.append(...Array.from(p.childNodes));
    p.remove();
  }
  for (const { el, base, update } of runs) {
    const next = changes[base.id]?.after;
    if (!next) continue;
    if (next.align && next.align !== base.align) {
      const p = el.closest('p');
      if (p) p.style.textAlign = next.align;
    }
    if (!next.pieces && !/[\r\n]/.test(next.text)) {
      update(changes);
      continue;
    }
    let offset = 0;
    for (const piece of parts(next)) {
      const segments = piece.text.split(/([\r\n])/);
      for (let i = 0; i < segments.length; i++) {
        const text = segments[i];
        if (i % 2) {
          const p = el.closest('p');
          if (text === '\n' && p) {
            const tail = p.cloneNode(false) as HTMLElement;
            tail.removeAttribute('id');
            const range = document.createRange();
            range.setStartBefore(el);
            range.setEnd(p, p.childNodes.length);
            tail.append(range.extractContents());
            p.after(tail);
          } else el.before(document.createElement('br'));
          offset++;
        } else {
          const fragment = el.cloneNode(false) as HTMLElement;
          fragment.dataset.ozOffset = String(offset);
          el.before(fragment);
          const after = { ...next, ...piece.style, text };
          const patch = bindWordRunsForPiece(fragment, base, sheet);
          patch.update({ [base.id]: { page: sheet.pageNum, before: base, after } });
          offset += text.length;
        }
      }
    }
    el.remove();
  }
  for (const p of root.querySelectorAll('p')) {
    if (!p.textContent && p.querySelector('[data-oz-run]') && !p.querySelector('img,br,svg,math')) {
      p.querySelector('[data-oz-run]')!.append(document.createElement('br'));
    }
  }
}
