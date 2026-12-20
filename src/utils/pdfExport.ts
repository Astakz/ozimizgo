import {
  concatTransformationMatrix,
  PDFDocument,
  type PDFPage,
  popGraphicsState,
  pushGraphicsState,
  rgb,
  rotateDegrees,
  scale,
  translate,
} from 'pdf-lib';
import type { RenderedPage } from './documentLoader';
import type { PlacedSig } from '@/components/documents/PlacedSignature';
import { signatureImage } from './signatureDraw';

type Frame = Pick<RenderedPage, 'width' | 'height' | 'pageNum'>;

// Map the top-left of the PDF.js view to unrotated PDF user space. The visible
// box is the intersection of MediaBox and CropBox, not necessarily at (0,0).
export function viewMatrix(page: PDFPage, frame: Frame): [number, number, number, number, number, number] {
  const m = page.getMediaBox(), c = page.getCropBox();
  let x = Math.max(m.x, c.x), y = Math.max(m.y, c.y);
  let w = Math.min(m.x + m.width, c.x + c.width) - x, h = Math.min(m.y + m.height, c.y + c.height) - y;
  if (w <= 0 || h <= 0) ({ x, y, width: w, height: h } = m);
  const a = frame.width, b = frame.height;
  switch ((page.getRotation().angle % 360 + 360) % 360) {
    case 90:
      return [0, h / a, w / b, 0, x, y];
    case 180:
      return [-w / a, 0, 0, h / b, x + w, y];
    case 270:
      return [0, -h / a, -w / b, 0, x + w, y + h];
    default:
      return [w / a, 0, 0, -h / b, x, y + h];
  }
}

export async function stampSignatures(doc: PDFDocument, frames: Frame[], signatures: PlacedSig[]) {
  for (const s of signatures) {
    const frame = frames.find((f) => f.pageNum === s.pageNum);
    if (!frame) throw Error('INVALID_PAGE');
    const page = doc.getPage(s.pageNum - 1);
    page.pushOperators(
      pushGraphicsState(),
      concatTransformationMatrix(...viewMatrix(page, frame)),
      translate(s.x + s.w / 2, s.y + s.h / 2),
      rotateDegrees(s.rotation),
      translate(-s.w / 2, -s.h / 2),
    );
    if (s.ink) {
      const { width, height, x, y, color, paths } = s.ink;
      const n = parseInt(color.slice(1), 16);
      const fill = rgb((n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
      page.pushOperators(scale(s.w / width, s.h / height), translate(-x, -y), scale(1, -1));
      for (const path of paths) page.drawSvgPath(path, { x: 0, y: 0, color: fill });
    } else {
      const img = await doc.embedPng(s.dataUrl);
      page.pushOperators(translate(0, s.h), scale(1, -1));
      page.drawImage(img, { x: 0, y: 0, width: s.w, height: s.h });
    }
    page.pushOperators(popGraphicsState());
  }
}

// Start with the original object graph. Do not flatten fonts, links or forms.
export async function exportToPdf(file: File, pages: Frame[], sigs: PlacedSig[]) {
  const data = await file.arrayBuffer();
  if (!sigs.length) return new Uint8Array(data);
  const pdf = await PDFDocument.load(data, { updateMetadata: false });
  if (pdf.getPageCount() !== pages.length) throw Error('PAGE_MISMATCH');
  await stampSignatures(pdf, pages, sigs);
  return pdf.save({ updateFieldAppearances: false });
}

export async function composePage(page: RenderedPage, sigs: PlacedSig[]) {
  const out = document.createElement('canvas');
  out.width = page.width;
  out.height = page.height;
  const ctx = out.getContext('2d')!;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(page.canvas, 0, 0);
  for (const s of sigs.filter((s) => s.pageNum === page.pageNum)) {
    const image = await signatureImage(s.dataUrl);
    ctx.save();
    ctx.translate(s.x + s.w / 2, s.y + s.h / 2);
    ctx.rotate(s.rotation * Math.PI / 180);
    ctx.drawImage(image, -s.w / 2, -s.h / 2, s.w, s.h);
    ctx.restore();
  }
  return out;
}

export async function exportPageToImage(
  page: RenderedPage,
  sigs: PlacedSig[],
  mime: 'image/png' | 'image/jpeg' = 'image/png',
): Promise<Blob> {
  const c = await composePage(page, sigs);
  return new Promise<Blob>((resolve, reject) =>
    c.toBlob((b) => b ? resolve(b) : reject(Error('EXPORT')), mime, 0.98)
  );
}

export function downloadBlob(data: Uint8Array | Blob, filename: string, mime: string) {
  const blob = data instanceof Blob ? data : new Blob([new Uint8Array(data)], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
