import type { Ink, SignatureResult } from '../../utils/signatureDraw';

export interface PlacedSig {
  id: string;
  pageNum: number;
  x: number;
  y: number;
  w: number;
  h: number;
  rotation: number;
  dataUrl: string;
  ink?: Ink;
}
interface Bounds {
  width: number;
  height: number;
}
const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(n, max));

export function constrain(s: PlacedSig, page: Bounds): PlacedSig {
  const rad = s.rotation * Math.PI / 180;
  const a = Math.abs(Math.cos(rad)), b = Math.abs(Math.sin(rad));
  const spanX = s.w * a + s.h * b, spanY = s.w * b + s.h * a;
  const factor = Math.min(1, page.width / spanX, page.height / spanY);
  const dx = spanX * factor / 2, dy = spanY * factor / 2;
  const w = s.w * factor, h = s.h * factor;
  return {
    ...s,
    w,
    h,
    x: clamp(s.x + s.w / 2, dx, page.width - dx) - w / 2,
    y: clamp(s.y + s.h / 2, dy, page.height - dy) - h / 2,
  };
}

export function place(
  result: SignatureResult,
  page: Bounds & { pageNum: number },
  cx = page.width / 2,
  cy = page.height / 2,
) {
  const ratio = result.naturalHeight / result.naturalWidth;
  const w = Math.min(page.width * .27, page.height * .16 / ratio), h = w * ratio;
  return constrain({
    id: crypto.randomUUID(),
    pageNum: page.pageNum,
    x: cx - w / 2,
    y: cy - h / 2,
    w,
    h,
    rotation: 0,
    dataUrl: result.dataUrl,
    ink: result.ink,
  }, page);
}
