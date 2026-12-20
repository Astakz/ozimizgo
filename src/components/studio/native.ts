import { PDFArray, PDFDocument, PDFName, PDFRawStream, decodePDFRawStream } from 'pdf-lib';
import CompatWorker from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?worker';
import { pdfjsLib } from '@/utils/pdfjsLoader';
import { makeCanvas, type Change, type Sheet } from './model';
import { compact, textRanges } from './streams';

export function openPdf(data: ArrayBuffer | Uint8Array) {
  const assets = typeof window === 'undefined' ? '' : new URL('/lib/oz-pdf/', window.location.origin).href;
  // Legacy workers include the embedded-font polyfills needed on mobile WebViews.
  const port = 'sumPrecise' in Math ? undefined : new CompatWorker();
  const worker = port ? pdfjsLib.PDFWorker.create({ port }) : undefined;
  const task = pdfjsLib.getDocument({ data, worker, ...(assets && {
    standardFontDataUrl: assets + 'standard_fonts/', cMapUrl: assets + 'cmaps/',
    cMapPacked: true, wasmUrl: assets + 'wasm/', iccUrl: assets + 'iccs/',
  }) });
  return { promise: task.promise, async destroy() {
    try { await task.destroy(); }
    finally { worker?.destroy(); port?.terminate(); }
  } };
}

function selectedOps(sheet: Sheet, edits: Change[]) {
  const ops = sheet.ops;
  if (!ops || sheet.lines.map(l => compact(l.text)).join('') !== ops.join('')) throw Error('NON_LINEAR');
  const removed = new Set(edits.map(e => e.before?.id));
  const mask = sheet.lines.map(l => (removed.has(l.id) ? '1' : '0').repeat(compact(l.text).length)).join('');
  let at = 0;
  return ops.map(part => {
    const segment = mask.slice(at, at += part.length);
    if (segment.includes('1') && segment.includes('0')) throw Error('SPLIT');
    return segment.includes('1');
  });
}

// Keep vector content when the edited rows have a unique mapping to PDF text
// operators. Validate the resulting rendering before accepting the rewrite.
export async function nativeBase(source: PDFDocument, sheet: Sheet, edits: Change[], expected: HTMLCanvasElement) {
  const page = source.getPage(sheet.pageNum - 1);
  if (edits.every(c => !c.before)) return true;
  if (edits.some(c => c.before && c.before.kind !== 'pdf')) return false;
  try {
    const selected = selectedOps(sheet, edits);
    const contents = page.node.Contents();
    const streams = contents instanceof PDFArray ? contents.asArray().map(ref => source.context.lookup(ref)) : [contents];
    let op = 0;
    const parts = streams.map(stream => {
      if (!(stream instanceof PDFRawStream)) throw Error('STREAM');
      const bytes = decodePDFRawStream(stream).decode();
      if (bytes.length > 16000000) throw Error('STREAM_SIZE');
      let data = '';
      for (let i = 0; i < bytes.length; i += 16384) data += String.fromCharCode(...bytes.subarray(i, i + 16384));
      const ranges = textRanges(data).filter(() => selected[op++]);
      if (!ranges.length) return source.context.getObjectRef(stream) ?? source.context.register(stream);
      const copy = bytes.slice();
      for (const [a,b] of ranges) copy.fill(32,a,b);
      return source.context.register(source.context.flateStream(copy));
    });
    if (op !== selected.length || !selected.includes(true)) return false;
    page.node.set(PDFName.of('Contents'), source.context.obj(parts));
    const test = await PDFDocument.create();
    test.addPage((await test.copyPages(source, [sheet.pageNum - 1]))[0]);
    const task = openPdf(new Uint8Array(await test.save()));
    try {
      const probe = await (await task.promise).getPage(1);
      const canvas = makeCanvas(sheet.width, sheet.height);
      await probe.render({ canvas, canvasContext: canvas.getContext('2d')!, viewport: probe.getViewport({ scale: sheet.units }) }).promise;
      const a = canvas.getContext('2d')!.getImageData(0,0,sheet.width,sheet.height).data;
      const b = expected.getContext('2d')!.getImageData(0,0,sheet.width,sheet.height).data;
      let difference = 0;
      for (let i = 0; i < a.length; i++) if (Math.abs(a[i] - b[i]) > 10 && ++difference > 60) return false;
      return true;
    } finally { void task.destroy().catch(() => {}); }
  } catch { return false; }
}
