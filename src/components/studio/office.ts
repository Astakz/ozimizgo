import JSZip from 'jszip';
import { applyWordLayout } from './wordLayout';
import { renderDocx } from '@/utils/documentLoader';
import { canSaveOffice, type Changes, type Sheet } from './model';
import { indexWordPage } from './wordFlow';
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
      sheets.push(indexWordPage(page, node => {
        if (!node.parentElement?.closest('article')) return;
        const index = byValue.get(node.data)?.find(i => i >= cursor);
        if (index == null) return;
        cursor = index + 1;
        return { file: 'word/document.xml', index, start: 0, length: node.length };
      }));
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
