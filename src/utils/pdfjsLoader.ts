// PDF.js loader with worker configured for Vite
// Polyfill: pdf.js v5 uses the very new Map/WeakMap.getOrInsert* proposal,
// which is missing in Safari/iOS and most current browsers -> PDFs failed to render.
function installMapPolyfills() {
  const protos: any[] = [Map.prototype, WeakMap.prototype];
  for (const p of protos) {
    if (typeof p.getOrInsert !== 'function') {
      p.getOrInsert = function (key: any, value: any) {
        if (!this.has(key)) this.set(key, value);
        return this.get(key);
      };
    }
    if (typeof p.getOrInsertComputed !== 'function') {
      p.getOrInsertComputed = function (key: any, fn: (k: any) => any) {
        if (!this.has(key)) this.set(key, fn(key));
        return this.get(key);
      };
    }
  }
}
installMapPolyfills();

import * as pdfjsLib from 'pdfjs-dist';
// @ts-ignore - vite worker import
import PdfWorker from 'pdfjs-dist/build/pdf.worker.min.mjs?worker';


// Initialize worker once
if (typeof window !== 'undefined' && !(pdfjsLib as any).GlobalWorkerOptions.workerPort) {
  (pdfjsLib as any).GlobalWorkerOptions.workerPort = new PdfWorker();
}

export { pdfjsLib };

export async function loadPdf(source: ArrayBuffer | string) {
  const task = pdfjsLib.getDocument(typeof source === 'string' ? { url: source } : { data: source });
  return await task.promise;
}

export async function renderPageToCanvas(
  pdf: any,
  pageNum: number,
  scale = 1.5,
): Promise<HTMLCanvasElement> {
  const page = await pdf.getPage(pageNum);
  const viewport = page.getViewport({ scale });
  const canvas = document.createElement('canvas');
  canvas.width = viewport.width;
  canvas.height = viewport.height;
  const ctx = canvas.getContext('2d')!;
  await page.render({ canvas, canvasContext: ctx, viewport } as any).promise;
  return canvas;
}
