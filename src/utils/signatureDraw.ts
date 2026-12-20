import { getStroke } from 'perfect-freehand';

export type Point = [number, number, number];
export interface PenOptions {
  size: number;
  color: string;
  simulatePressure?: boolean;
}

export interface Ink {
  paths: string[];
  color: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface SignatureResult {
  dataUrl: string;
  naturalWidth: number;
  naturalHeight: number;
  vector: boolean;
  ink?: Ink;
}

// Interpolate sparse pointer samples before computing pen width. Keep the actual
// endpoints, including quick flicks that finish between two animation frames.
function interpolate(points: Point[]) {
  if (points.length < 3) return points;
  const samples = [points[0]];
  for (let i = 1; i < points.length - 1; i++) {
    const a = samples[samples.length - 1], b = points[i], c = points[i + 1];
    const end = i === points.length - 2 ? c : b.map((v, k) => (v + c[k]) / 2);
    const steps = Math.max(1, Math.min(32, Math.ceil(Math.hypot(end[0] - a[0], end[1] - a[1]) / 2)));
    for (let j = 1; j <= steps; j++) {
      const t = j / steps;
      samples.push(a.map((v, k) => v * (1 - t) ** 2 + 2 * b[k] * t * (1 - t) + end[k] * t * t) as Point);
    }
  }
  return samples;
}

// Use the same closed cubic curves in the pad, the placed SVG and the PDF.
// PDF's "v" operator does not represent a general quadratic Bézier.
export function strokeToPathString(points: Point[], opts: PenOptions) {
  const outline = getStroke(interpolate(points), {
    size: opts.size,
    thinning: .32,
    smoothing: .64,
    streamline: .42,
    simulatePressure: opts.simulatePressure ?? true,
    last: true,
  });
  if (!outline.length) return '';
  const coord = (value: number) => Math.round(value * 100) / 100;
  const first = outline[0], last = outline[outline.length - 1];
  let x = (first[0] + last[0]) / 2, y = (first[1] + last[1]) / 2;
  const path = ['M', coord(x), coord(y)];
  outline.forEach(([u, v], i) => {
    const next = outline[(i + 1) % outline.length];
    const ex = (next[0] + u) / 2, ey = (next[1] + v) / 2;
    path.push(
      'C',
      coord((x + 2 * u) / 3),
      coord((y + 2 * v) / 3),
      coord((ex + 2 * u) / 3),
      coord((ey + 2 * v) / 3),
      coord(ex),
      coord(ey),
    );
    x = ex;
    y = ey;
  });
  return path.join(' ') + ' Z';
}

export function drawnSignature(paths: string[], color: string): SignatureResult {
  let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity;
  for (const path of paths) {
    const values = path.match(/-?[\d.]+/g)?.map(Number) ?? [];
    for (let i = 0; i < values.length; i += 2) {
      left = Math.min(left, values[i]);
      top = Math.min(top, values[i + 1]);
      right = Math.max(right, values[i]);
      bottom = Math.max(bottom, values[i + 1]);
    }
  }
  if (!Number.isFinite(left + top + right + bottom)) throw Error('EMPTY_SIGNATURE');
  const x = left - 3, y = top - 3, width = right - left + 6, height = bottom - top + 6;
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="' + [x, y, width, height].join(' ') +
    '" width="' + width + '" height="' + height + '" fill="' + color + '">' +
    paths.map((path) => '<path d="' + path + '"/>').join('') + '</svg>';
  return {
    dataUrl: 'data:image/svg+xml;base64,' + btoa(svg),
    naturalWidth: width,
    naturalHeight: height,
    vector: true,
    ink: { paths, color, x, y, width, height },
  };
}

export async function signatureImage(src: string) {
  const img = new Image();
  img.src = src;
  await img.decode();
  return img;
}

export async function pngSignature(result: SignatureResult) {
  if (!result.vector) return result;
  const factor = 1800 / Math.max(result.naturalWidth, result.naturalHeight);
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(result.naturalWidth * factor));
  canvas.height = Math.max(1, Math.round(result.naturalHeight * factor));
  const ctx = canvas.getContext('2d')!;
  ctx.drawImage(await signatureImage(result.dataUrl), 0, 0, canvas.width, canvas.height);
  return {
    dataUrl: canvas.toDataURL(),
    naturalWidth: canvas.width,
    naturalHeight: canvas.height,
    vector: false,
  };
}
