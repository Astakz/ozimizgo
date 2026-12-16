import JSZip from 'jszip';
import { loadPdf, pdfjsLib } from '@/utils/pdfjsLoader';
import { extractTextFromImage } from '@/utils/imageOcr';
import type { SourceFile } from '../../../supabase/functions/legal-case/schema';
import { maxChars } from '../../../supabase/functions/legal-case/schema';

type Page = SourceFile['pages'][number];
type Notify = (index: number, total: number, ocr: boolean) => void;
export const accepted =
  '.pdf,.docx,.xlsx,.txt,.csv,.png,.jpg,.jpeg,.webp,text/plain,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,image/png,image/jpeg,image/webp,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document';

async function recognize(canvas: HTMLCanvasElement, signal: AbortSignal) {
  signal.throwIfAborted();
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.92));
  if (!blob) throw Error('unreadable');
  let text = '';
  try {
    text = (await extractTextFromImage(new File([blob], 'scan.jpg', { type: 'image/jpeg' }))).trim();
  } catch (err) {
    if (err instanceof Error && /лимит|limit/i.test(err.message)) throw Error('limit');
    throw Error('ocr');
  }
  signal.throwIfAborted();
  if (!text || text === '[EMPTY]') throw Error('unreadable');
  return text;
}

async function photo(blob: Blob, signal: AbortSignal) {
  if (blob.size > 25 * 1024 * 1024) throw Error('size');
  const img = await createImageBitmap(blob, { imageOrientation: 'from-image' });
  const scale = Math.min(1, 2400 / Math.max(img.width, img.height));
  const canvas = document.createElement('canvas');
  try {
    canvas.width = Math.max(1, Math.round(img.width * scale));
    canvas.height = Math.max(1, Math.round(img.height * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) throw Error('unreadable');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return await recognize(canvas, signal);
  } finally {
    img.close();
    canvas.width = canvas.height = 0;
  }
}

async function pdf(file: File, notify: Notify, signal: AbortSignal) {
  const doc = await loadPdf(await file.arrayBuffer());
  const pages: Page[] = [];
  let length = 0;
  try {
    if (doc.numPages > 300) throw Error('size');
    for (let part = 1; part <= doc.numPages; part++) {
      signal.throwIfAborted();
      notify(part, doc.numPages, false);
      const page = await doc.getPage(part);
      const content = await page.getTextContent();
      const text = content.items.map((it) => 'str' in it ? it.str + (it.hasEOL ? '\n' : ' ') : '').join('')
        .trim();
      const ops = await page.getOperatorList();
      const raster = ops.fnArray.some((fn, i) => {
        if (fn === pdfjsLib.OPS.paintInlineImageXObject) return true;
        if (fn !== pdfjsLib.OPS.paintImageXObject) return false;
        const [, w, h] = ops.argsArray[i];
        return !w || !h || w * h > 160000;
      });
      const scan = raster || (!text && ops.fnArray.length > 0) || /\uFFFD/.test(text);
      if (scan) {
        notify(part, doc.numPages, true);
        const size = page.getViewport({ scale: 1 });
        const viewport = page.getViewport({ scale: Math.min(3, 2400 / Math.max(size.width, size.height)) });
        const canvas = document.createElement('canvas');
        canvas.width = Math.ceil(viewport.width);
        canvas.height = Math.ceil(viewport.height);
        try {
          await page.render({ canvas, canvasContext: canvas.getContext('2d')!, viewport }).promise;
          const visible = await recognize(canvas, signal);
          pages.push({ part, method: 'ocr', text: visible });
        } finally {
          canvas.width = canvas.height = 0;
        }
      } else {
        pages.push({ part, method: 'pdf', text });
      }
      page.cleanup();
      length += pages[pages.length - 1].text.length;
      if (length > maxChars) throw Error('size');
    }
    return pages;
  } finally {
    await doc.loadingTask.destroy();
  }
}

// Read WordprocessingML directly, including tables, notes, headers and embedded scans.
// Sections are labelled as parts, never presented as inferred Word page numbers.
async function word(file: File, notify: Notify, signal: AbortSignal) {
  const zip = await JSZip.loadAsync(await file.arrayBuffer());
  const base = 'word/document.xml';
  if (!zip.file(base)) throw Error('unreadable');
  const paths = [
    base,
    ...Object.keys(zip.files).filter((p) =>
      /^word\/(?:header\d*|footer\d*|footnotes|endnotes)\.xml$/i.test(p)
    ),
  ];
  const pages: Page[] = [];
  const images = new Set<string>();
  let length = 0;
  for (const path of paths) {
    signal.throwIfAborted();
    notify(pages.length + 1, paths.length, false);
    const xml = await zip.file(path)!.async('string');
    if (xml.length > 12000000 || /<!DOCTYPE/i.test(xml)) throw Error('size');
    const parse = (s: string) => new DOMParser().parseFromString(s, 'application/xml');
    const doc = parse(xml);
    if (doc.querySelector('parsererror') || doc.getElementsByTagNameNS('*', 'altChunk').length) {
      throw Error('unreadable');
    }
    const relPath = 'word/_rels/' + path.split('/')[1] + '.rels';
    const rel = zip.file(relPath);
    const links = new Map<string, string>();
    if (rel) {
      const relDoc = parse(await rel.async('string'));
      for (const entry of Array.from(relDoc.getElementsByTagNameNS('*', 'Relationship'))) {
        const target = entry.getAttribute('Target') ?? '';
        if (/^(?:\/word\/)?media\/[^/]+$/i.test(target)) {
          links.set(
            entry.getAttribute('Id') ?? '',
            target.startsWith('/') ? target.slice(1) : 'word/' + target,
          );
        }
      }
    }
    let buffer = '';
    const flush = () => {
      const value = buffer.trim();
      if (value) pages.push({ part: pages.length + 1, method: 'docx', text: value });
      buffer = '';
    };
    for (const el of Array.from(doc.getElementsByTagName('*'))) {
      if (['blip', 'imagedata'].includes(el.localName)) {
        const id = Array.from(el.attributes).find((a) => ['embed', 'id', 'link'].includes(a.localName))
          ?.value;
        if (!id || !links.has(id)) throw Error('unreadable');
        images.add(links.get(id)!);
      }
      if (el.localName === 'p') buffer += '\n';
      if (el.localName === 'tc' || el.localName === 'tab') buffer += '\t';
      if (el.localName === 'br') buffer += '\n';
      if (el.localName === 't' && el.prefix !== 'a') buffer += el.textContent;
      if (buffer.length >= 4200 && el.localName === 'p') flush();
    }
    length += xml.length;
    if (length > 24000000) throw Error('size');
    flush();
  }
  if (images.size > 60) throw Error('size');
  const total = pages.length + images.size;
  for (const path of images) {
    signal.throwIfAborted();
    const media = zip.file(path);
    if (!media || !/\.(?:jpe?g|png|webp|bmp)$/i.test(path)) throw Error('unreadable');
    const raw = await media.async('blob');
    notify(pages.length + 1, total, true);
    const text = await photo(raw, signal);
    pages.push({ part: pages.length + 1, method: 'ocr', text });
  }
  return pages;
}

export async function readFile(file: File, notify: Notify, signal: AbortSignal): Promise<SourceFile> {
  if (!file.size || file.size > 25 * 1024 * 1024) throw Error('size');
  const name = file.name;
  let pages: Page[];
  if (/\.pdf$/i.test(name)) pages = await pdf(file, notify, signal);
  else if (/\.docx$/i.test(name)) pages = await word(file, notify, signal);
  else if (/\.(png|jpe?g|webp)$/i.test(name)) {
    notify(1, 1, true);
    pages = [{ part: 1, method: 'ocr', text: await photo(file, signal) }];
  } else if (/\.xlsx$/i.test(name)) {
    notify(1, 1, false);
    const { sheetText } = await import('./tables');
    pages = await sheetText(await file.arrayBuffer(), signal);
  } else if (/\.(txt|csv)$/i.test(name)) {
    if (file.size > maxChars * 4) throw Error('size');
    notify(1, 1, false);
    const raw = new Uint8Array(await file.arrayBuffer());
    const charset = raw[0] === 255 && raw[1] === 254
      ? 'utf-16le'
      : raw[0] === 254 && raw[1] === 255
      ? 'utf-16be'
      : 'utf-8';
    const text = new TextDecoder(charset, { fatal: true }).decode(raw);
    if (text.includes('\0')) throw Error('unreadable');
    // v1 identifies non-paginated text parts with the docx method.
    pages = [{ part: 1, method: 'docx', text }];
  } else throw Error('type');
  if (!pages.some((p) => p.text.trim())) throw Error('unreadable');
  if (pages.length > 300 || pages.reduce((n, p) => n + p.text.length, 0) > maxChars) throw Error('size');
  return { name, pages };
}
