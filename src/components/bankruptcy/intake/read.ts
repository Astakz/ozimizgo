import CompatWorker from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?worker';
import { pdfjsLib } from '@/utils/pdfjsLoader';
import { readFile } from '@/components/legal/reader';
import type { Cell, Source } from './extract';
import { validate } from './packet';

type Notify = (index: number, page: number, total: number, ocr: boolean) => void;
type Piece = { x: number; y: number; right: number; text: string };
// Restore physical rows even when PDF producers emit a complete column first.
function rows(pieces: Piece[]) {
  const lines: Piece[][] = [];
  for (const item of pieces.sort((a, b) => b.y - a.y)) {
    const current = lines[lines.length - 1];
    if (!current || Math.abs(item.y - current[0].y) > 2.5) lines.push([item]);
    else current.push(item);
  }
  return lines.map((row) => {
    let result = '', right = 0;
    for (const item of row.sort((a, b) => a.x - b.x)) {
      const gap = item.x - right;
      result += (result ? (gap >= 12 ? ' | ' : gap >= 1 ? ' ' : '') : '') + item.text;
      right = item.right;
    }
    return result;
  }).join('\n');
}
// PDF.js needs Math.sumPrecise for embedded fonts. Use its compatibility
// worker on older WebViews without changing the app-wide worker or editor.
async function pdf(file: File) {
  const data = await file.arrayBuffer();
  const port = 'sumPrecise' in Math ? undefined : new CompatWorker();
  const worker = port ? pdfjsLib.PDFWorker.create({ port }) : undefined;
  const task = pdfjsLib.getDocument({
    data,
    worker,
    enableXfa: false,
    maxImageSize: 25000000,
    stopAtErrors: true,
    standardFontDataUrl: '/lib/oz-pdf/standard_fonts/',
    cMapUrl: '/lib/oz-pdf/cmaps/',
    cMapPacked: true,
    wasmUrl: '/lib/oz-pdf/wasm/',
    iccUrl: '/lib/oz-pdf/iccs/',
  });
  async function close() {
    try {
      await task.destroy();
    } finally {
      worker?.destroy();
      port?.terminate();
    }
  }
  try {
    return { doc: await task.promise, close };
  } catch (error) {
    await close();
    throw error;
  }
}
type Page = Awaited<ReturnType<Awaited<ReturnType<typeof pdf>>['doc']['getPage']>>;
async function render(page: Page) {
  const size = page.getViewport({ scale: 1 });
  const viewport = page.getViewport({ scale: Math.min(3, 2200 / Math.max(size.width, size.height)) });
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(viewport.width);
  canvas.height = Math.ceil(viewport.height);
  try {
    await page.render({ canvas, viewport, canvasContext: canvas.getContext('2d')! }).promise;
    const image = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', .93));
    if (!image) throw Error('unreadable');
    return new File([image], 'scan.jpg', { type: 'image/jpeg' });
  } finally {
    canvas.width = canvas.height = 0;
  }
}
export async function preview(file: File, page: number) {
  if (!/\.pdf$/i.test(file.name)) return file;
  const { doc, close } = await pdf(file);
  try {
    return await render(await doc.getPage(page));
  } finally {
    await close();
  }
}
export async function read(
  files: File[],
  useAI: boolean,
  notify: Notify,
  signal: AbortSignal,
  primary = files.length,
) {
  await validate(files.slice(0, primary));
  if (primary < files.length) await validate(files.slice(primary));
  const sources: Source[] = [];
  const failures: { file: number; page: number; reason: string }[] = [];
  let scans = 0, chars = 0;
  for (const [file, input] of files.entries()) {
    let page = 1;
    signal.throwIfAborted();
    try {
      const reader = /\.pdf$/i.test(input.name) ? await pdf(input) : null;
      const doc = reader?.doc;
      try {
        const count = doc?.numPages || 1;
        if (count > 100) throw Error('size');
        for (page = 1; page <= count; page++) {
          signal.throwIfAborted();
          notify(file, page, count, false);
          let sheet: Page | undefined;
          try {
            sheet = await doc?.getPage(page);
            let text = '';
            let cells: Cell[] | undefined;
            if (sheet) {
              const content = await sheet.getTextContent();
              const pieces = content.items.flatMap((it) =>
                'str' in it && it.str.trim()
                  ? [{
                    x: it.transform[4],
                    y: it.transform[5],
                    right: it.transform[4] + it.width,
                    text: it.str,
                  }]
                  : []
              );
              const { width, height } = sheet.getViewport({ scale: 1 });
              cells = pieces.map((b) => ({
                x: Math.round(1000 * b.x / width),
                right: Math.round(1000 * b.right / width),
                y: Math.round(1000 * (1 - b.y / height)),
                text: b.text.trim().replace(/\s+/g, ' '),
              }));
              text = rows(pieces);
            }
            const ocr = !text.trim() || /\uFFFD/.test(text) ||
              (text.length < 75 && sheet &&
                (await sheet.getOperatorList()).fnArray.some((fn) =>
                  fn === pdfjsLib.OPS.paintImageXObject || fn === pdfjsLib.OPS.paintInlineImageXObject
                ));
            if (ocr) {
              if (!useAI) throw Error('disabled');
              if (++scans > 10) throw Error('limit');
              notify(file, page, count, true);
              signal.throwIfAborted();
              const image = sheet ? await render(sheet) : input;
              text = (await readFile(image, () => {}, signal)).pages[0].text;
            }
            signal.throwIfAborted();
            chars += text.length;
            if (chars > 500000) throw Error('size');
            sources.push({ file, page, text, ocr, cells: ocr ? undefined : cells });
          } catch (err) {
            signal.throwIfAborted();
            failures.push({ file, page, reason: err instanceof Error ? err.message : 'read' });
          } finally {
            sheet?.cleanup();
          }
        }
      } finally {
        await reader?.close();
      }
    } catch (err) {
      signal.throwIfAborted();
      failures.push({ file, page, reason: err instanceof Error ? err.message : 'read' });
    }
  }
  return { sources, failures };
}
