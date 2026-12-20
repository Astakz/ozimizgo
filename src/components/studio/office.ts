import JSZip from 'jszip';
import { applyWordLayout } from './wordLayout';
import { renderDocx } from '@/utils/documentLoader';
import { canSaveOffice, colours, defaults, type Changes, type Line, type Sheet } from './model';
import { excel } from './sheet';

const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const space = 'http://www.w3.org/XML/1998/namespace';
const parse = async (zip: JSZip, name: string) => {
  const xml = await zip.file(name)?.async('string');
  if (!xml || /<!DOCTYPE/i.test(xml)) throw Error('INVALID_OFFICE');
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  if (doc.querySelector('parsererror')) throw Error('INVALID_XML');
  return doc;
};
function splitRows(node: Text, base: DOMRect, scale: number) {
  const range = document.createRange();
  const result: { start: number; text: string; x: number; y: number; width: number; height: number }[] = [];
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
      result.push({ start, text: text.slice(start, end), x: (r.left - base.left) * scale,
        y: (r.top - base.top) * scale, width: r.width * scale, height: r.height * scale });
    }
    start = end;
  }
  return result;
}

async function word(file: File, zip: JSZip): Promise<Sheet[]> {
  const xml = await parse(zip, 'word/document.xml');
  const runs = Array.from(xml.getElementsByTagNameNS(W, 't'));
  const byValue = new Map<string, number[]>();
  runs.forEach((run, i) => {
    const key = run.textContent || '';
    if (!byValue.has(key)) byValue.set(key, []);
    byValue.get(key)!.push(i);
  });
  const styles = zip.file('word/styles.xml') ? await parse(zip, 'word/styles.xml') : undefined;
  const raw = await renderDocx(file, root => applyWordLayout(root, xml, styles));
  const sheets: Sheet[] = [];
  const host = document.createElement('div');
  host.style.cssText = 'position:absolute;left:-100000px;top:0;color:#000;pointer-events:none;background:white';
  document.body.appendChild(host);
  let cursor = 0;
  try {
    for (const page of raw) {
      const layer = page.sourceElement!;
      host.style.width = page.width / 2 + 'px';
      host.replaceChildren(layer);
      await Promise.all(Array.from(layer.querySelectorAll('img')).map(img => img.decode().catch(() => {})));
      await document.fonts.ready;
      const section = layer.querySelector('section')!;
      const base = section.getBoundingClientRect();
      const scale = page.width / base.width;
      const walker = document.createTreeWalker(section, NodeFilter.SHOW_TEXT);
      const lines: Line[] = [];
      while (walker.nextNode()) {
        const node = walker.currentNode as Text;
        const parent = node.parentElement!;
        if (!node.data.trim() || parent.closest('style,script,svg')) continue;
        const style = getComputedStyle(parent);
        const size = parseFloat(style.fontSize) * scale;
        const index = parent.closest('header,footer') ? undefined : byValue.get(node.data)?.find(i => i >= cursor);
        if (index != null) cursor = index + 1;
        for (const row of splitRows(node, base, scale)) {
          const target = index == null ? undefined : { file: 'word/document.xml', index, start: row.start, length: row.text.length };
          const line: Line = {
            ...defaults, target, id: page.pageNum + ':w' + lines.length, kind: 'word',
            x: row.x, y: row.y + row.height / 2 + size * .34, width: row.width, text: row.text, size,
            bold: Number(style.fontWeight) >= 600, italic: style.fontStyle === 'italic',
            font: style.fontFamily.split(',')[0].replace(/['"]/g, '') || defaults.font,
            bounds: [row.x, row.y, row.width, row.height],
          };
          lines.push(colours(page.canvas, line));
        }
      }
      sheets.push({ ...page, lines, units: 96 / 72 * scale });
    }
  } finally { host.remove(); }
  return sheets;
}

async function unpack(file: File) {
  const zip = await JSZip.loadAsync(file);
  const files = Object.values(zip.files);
  const bytes = files.reduce((sum, item) => sum + ((item as unknown as { _data?: { uncompressedSize: number } })._data?.uncompressedSize || 0), 0);
  if (files.length > 8000 || bytes > 200e6) throw Error('PAGE_SIZE');
  return zip;
}

export async function officePages(file: File, isWord: boolean) {
  if (/\.xls$/i.test(file.name)) {
    const XLSX = await import('xlsx');
    const book = XLSX.read(await file.arrayBuffer(), { type: 'array', cellStyles: true });
    file = new File([XLSX.write(book, { type: 'array', bookType: 'xlsx', cellStyles: true })], 'converted.xlsx');
  }
  const zip = await unpack(file);
  return isWord ? word(file, zip) : excel(zip, file, parse);
}

// Only patch identified text nodes/cells in the original OPC package. Unrelated
// styles, drawings, formulas, page setup and all other ZIP entries stay intact.
export async function officeCopy(file: File, changes: Changes, sheets: Sheet[]) {
  if (!canSaveOffice(changes)) throw Error('FIXED_LAYOUT_ONLY');
  if (!Object.keys(changes).length) return file;
  const zip = await unpack(file);
  const parts = new Map<string, { doc: XMLDocument; nodes: Element[] }>();
  const ordered = Object.values(changes).sort((a, b) => b.before!.target!.start - a.before!.target!.start);
  for (const { before, after, page } of ordered) {
    const target = before!.target!;
    const isWord = before!.kind === 'word';
    if (!parts.has(target.file)) {
      const doc = await parse(zip, target.file);
      parts.set(target.file, { doc, nodes: Array.from(doc.getElementsByTagNameNS(isWord ? W : '*', isWord ? 't' : 'c')) });
    }
    const { doc, nodes } = parts.get(target.file)!;
    const el = nodes[target.index];
    if (!el || Array.from(after.text).some(c => c < ' ' && !'\t\n\r'.includes(c))) throw Error('INVALID_TARGET');
    if (isWord) {
      const old = el.textContent || '';
      if (old.slice(target.start, target.start + target.length) !== before!.text) throw Error('STALE_TARGET');
      el.textContent = old.slice(0, target.start) + after.text + old.slice(target.start + target.length);
      el.setAttributeNS(space, 'xml:space', 'preserve');
      const run = el.parentElement!;
      const set = (tag: string, values: Record<string, string>) => {
        let props = Array.from(run.children).find(child => child.localName === 'rPr');
        if (!props) props = run.insertBefore(doc.createElementNS(W, 'w:rPr'), run.firstChild);
        let prop = Array.from(props.children).find(child => child.localName === tag);
        if (!prop) prop = props.appendChild(doc.createElementNS(W, 'w:' + tag));
        for (const [attr, value] of Object.entries(values)) prop.setAttributeNS(W, 'w:' + attr, value);
      };
      if (after.font !== before!.font) set('rFonts', { ascii: after.font, hAnsi: after.font });
      if (after.bold !== before!.bold) set('b', { val: after.bold ? '1' : '0' });
      if (after.italic !== before!.italic) set('i', { val: after.italic ? '1' : '0' });
      if (after.color !== before!.color) set('color', { val: after.color.slice(1) });
      if (after.size !== before!.size) set('sz', { val: String(Math.round(2 * after.size / sheets[page - 1].units)) });
    } else {
      if (el.getElementsByTagNameNS('*', 'f').length) throw Error('FORMULA');
      const numeric = (!el.hasAttribute('t') || el.getAttribute('t') === 'n') && /^-?(0|[1-9]\d*)(\.\d+)?$/.test(after.text);
      const value = doc.createElementNS(el.namespaceURI, numeric ? 'v' : 'is');
      if (numeric) value.textContent = after.text;
      else {
        const text = doc.createElementNS(el.namespaceURI, 't');
        text.setAttributeNS(space, 'xml:space', 'preserve');
        text.textContent = after.text;
        value.appendChild(text);
      }
      el.setAttribute('t', numeric ? 'n' : 'inlineStr');
      el.replaceChildren(value);
    }
  }
  for (const [name, part] of parts) zip.file(name, new XMLSerializer().serializeToString(part.doc));
  const data = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE', mimeType: file.type });
  return new File([data], file.name.replace(/(\.[^.]+)$/, '-edited$1'), { type: file.type });
}
