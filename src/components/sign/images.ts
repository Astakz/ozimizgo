import { signatureImage, type SignatureResult } from '@/utils/signatureDraw';

function result(canvas: HTMLCanvasElement): SignatureResult {
  const dataUrl = canvas.toDataURL();
  if (!dataUrl.startsWith('data:image/png')) throw Error('PNG');
  return { dataUrl, naturalWidth: canvas.width, naturalHeight: canvas.height, vector: false };
}

// Use actual ink extents, including italic overhangs and Cyrillic descenders.
// The preview and the exported image therefore use exactly the same glyphs.
export function nameImage(value: string, color: string) {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d')!;
  const font = 'italic 140px "Segoe Script", "Brush Script MT", "Times New Roman", serif';
  ctx.font = font;
  const m = ctx.measureText(value);
  const left = Math.max(0, m.actualBoundingBoxLeft), top = m.actualBoundingBoxAscent;
  const width = left + Math.max(m.actualBoundingBoxRight, m.width) + 20,
    height = top + m.actualBoundingBoxDescent + 20;
  const scale = Math.min(4, 3200 / width);
  canvas.width = Math.ceil(width * scale);
  canvas.height = Math.ceil(height * scale);
  ctx.scale(scale, scale);
  ctx.font = font;
  ctx.fillStyle = color;
  ctx.fillText(value, left + 10, top + 10);
  return result(canvas);
}

export async function uploadImage(file: File, transparent: boolean) {
  if (file.size > 10 * 1024 * 1024 || !/^image\/(jpeg|png)$/.test(file.type)) throw Error('IMAGE');
  const url = URL.createObjectURL(file);
  try {
    const img = await signatureImage(url);
    const scale = Math.min(1, 3200 / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement('canvas');
    const w = canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
    const h = canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
    const ctx = canvas.getContext('2d')!;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, w, h);
    const pixels = ctx.getImageData(0, 0, w, h), data = pixels.data;
    let left = w, top = h, right = -1, bottom = -1;
    for (let i = 0; i < data.length; i += 4) {
      if (transparent) {
        const alpha = Math.max(0, Math.min(1, (245 - Math.min(data[i], data[i + 1], data[i + 2])) / 105));
        data[i + 3] *= alpha;
      }
      if (data[i + 3] < 12) continue;
      const x = (i / 4) % w, y = Math.floor(i / 4 / w);
      left = Math.min(left, x);
      top = Math.min(top, y);
      right = Math.max(right, x);
      bottom = Math.max(bottom, y);
    }
    if (right < left) throw Error('EMPTY');
    canvas.width = right - left + 1;
    canvas.height = bottom - top + 1;
    ctx.putImageData(pixels, -left, -top);
    return result(canvas);
  } finally {
    URL.revokeObjectURL(url);
  }
}
