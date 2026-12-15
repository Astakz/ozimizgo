import type { RenderedPage } from '@/utils/documentLoader';

export type ScanWord = { text: string; bbox: { x0: number; y0: number; x1: number; y1: number } };
type Block = { paragraphs: { lines: (ScanWord & { words: ScanWord[] })[] }[] };
type WorkerAPI = {
  recognize(image: HTMLCanvasElement, options: object, output: { text: true; blocks: boolean }): Promise<{ data: { text: string; blocks?: Block[] } }>;
  terminate(): Promise<void>;
};

// Only fixed runtime assets and language models are fetched. No document goes into a network request.
async function ocrAsset(name: string, digest: string, signal: AbortSignal) {
  const response = await fetch('https://cdn.jsdelivr.net/npm/tesseract.js@7.0.0/dist/' + name, {
    integrity: 'sha384-' + digest, credentials: 'omit', referrerPolicy: 'no-referrer', signal,
  });
  if (!response.ok) throw new Error('OCR_ASSET');
  return URL.createObjectURL(new Blob([await response.arrayBuffer()], { type: 'text/javascript' }));
}

export async function recognize(pages: RenderedPage[], language: string, signal: AbortSignal, progress: (i: number) => void, collect?: (word: ScanWord) => void) {
  const urls: string[] = [];
  let worker: WorkerAPI | undefined;
  let closed = false;
  const stop = () => {
    closed = true;
    if (worker) { void worker.terminate(); worker = undefined; }
  };
  signal.addEventListener('abort', stop, { once: true });
  try {
    urls.push(await ocrAsset('tesseract.esm.min.js', 'fDdNU3AFf+hEiUiSjD96lSEFawtCYOWQFSrFyHZOkX2jhwuUQKiSOAgWNfuKg4B6', signal));
    urls.push(await ocrAsset('worker.min.js', 'iUyp1FxLBc4DYaSwxT1/G6elMdSh3vvQffNSmMiySoXDpk2XfS9ZcM4RjPSiqiw3', signal));
    const { default: engine } = await import(/* @vite-ignore */ urls[0]);
    signal.throwIfAborted();
    const task = (async () => {
      const created: WorkerAPI = await engine.createWorker(language, 1, {
        workerPath: urls[1], workerBlobURL: false,
        corePath: 'https://cdn.jsdelivr.net/npm/tesseract.js-core@7.0.0',
        langPath: 'https://cdn.jsdelivr.net/gh/tesseract-ocr/tessdata_fast@4.1.0',
        gzip: false, errorHandler: () => {},
      });
      if (closed) { await created.terminate(); throw new Error('CANCELLED'); }
      worker = created;
      const results: string[] = [];
      for (const page of pages) {
        signal.throwIfAborted();
        progress(results.length + 1);
        const { data } = await created.recognize(page.canvas, {}, { text: true, blocks: !!collect });
        if (collect) for (const block of data.blocks ?? []) {
          for (const paragraph of block.paragraphs) for (const line of paragraph.lines) {
            if (line.words?.length) line.words.forEach(collect);
            else collect(line);
          }
        }
        results.push(data.text.trim());
      }
      return results;
    })();
    const cancelled = new Promise<never>((_, reject) => {
      signal.addEventListener('abort', () => reject(new Error('CANCELLED')), { once: true });
    });
    return await Promise.race([task, cancelled]);
  } finally {
    signal.removeEventListener('abort', stop);
    stop();
    urls.forEach(url => URL.revokeObjectURL(url));
  }
}

export function layerText(page: RenderedPage) {
  if (!page.sourceElement?.classList.contains('textLayer')) return '';
  let text = '';
  page.sourceElement.querySelectorAll('span[role="presentation"], br').forEach(node => {
    if (node.tagName === 'BR') text += '\n';
    else text += node.textContent || '';
  });
  return text.trim();
}

export async function readPages(pages: RenderedPage[], language: string, forceOcr: boolean, signal: AbortSignal, progress: (page: number) => void) {
  const lines = pages.map(page => forceOcr ? '' : layerText(page));
  const scans = pages.filter((_, i) => !lines[i]);
  if (scans.length) {
    const results = await recognize(scans, language, signal, progress);
    let index = 0;
    return lines.map(text => text || results[index++]);
  }
  return lines;
}

// Explicit text-only derivatives are separate DOCX files, never HTML reconstructions of an upload.
export async function textDocument(name: string, pages: string[]) {
  const { Document, Paragraph, Packer, TextRun } = await import('docx');
  const doc = new Document({ sections: [{ children: pages.flatMap((text, page) =>
    text.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, '').split(/\r\n?|\n/).map((line, i) => new Paragraph({
      pageBreakBefore: page > 0 && i === 0,
      children: [new TextRun({ text: line, size: 24, font: 'Times New Roman' })],
    }))),
  }] });
  const blob = await Packer.toBlob(doc);
  return new File([blob], name.replace(/\.[^.]+$/, '') + '-text.docx', {
    type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  });
}
