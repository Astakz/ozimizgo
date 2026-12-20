import type { RenderedPage } from '@/utils/documentLoader';

export type Target = { file: string; index: number; start: number; length: number; emptyParagraph?: boolean };
export type Ink = Partial<Pick<Line, 'font' | 'size' | 'color' | 'bold' | 'italic' | 'underline'>>;
export type Alignment = 'left' | 'center' | 'right' | 'justify';
export type Piece = { text: string; style: Ink };
export interface Line {
  id: string;
  text: string;
  x: number; y: number; width: number; size: number;
  font: string; color: string; bold: boolean; italic: boolean;
  kind: 'pdf' | 'word' | 'cell' | 'scan' | 'new';
  target?: Target;
  paper?: string;
  // Extra information used only for native Word runs.
  block?: number;
  joinable?: boolean;
  joined?: boolean;
  underline?: boolean;
  align?: Alignment;
  pieces?: Piece[];
  // Optional tight ink bounds for OCR and formatted cells.
  bounds?: [number, number, number, number];
}
export interface Sheet extends RenderedPage {
  lines: Line[];
  // Word edits address whole text runs. Only PDF search uses the wrapped rows.
  wordRows?: Line[];
  units: number; // canvas pixels per typographic point
  label?: string;
  missingFormula?: boolean;
  ops?: string[];
  detail?: (width: number, signal: AbortSignal) => Promise<HTMLCanvasElement>;
  background?: () => Promise<HTMLCanvasElement>;
}
export interface Source {
  file: File;
  sheets: Sheet[];
  release?: () => void;
}
export type Change = { page: number; before?: Line; after: Line };
export type Changes = Record<string, Change>;

export const defaults = { font: 'Times New Roman', bold: false, italic: false, color: '#141414' };
export const visible = (sheet: Sheet, changes: Changes) => [
  ...sheet.lines.map(line => changes[line.id]?.after ?? line),
  ...Object.values(changes).filter(c => !c.before && c.page === sheet.pageNum).map(c => c.after),
];
export function revise(prev: Changes, sheet: Sheet, line: Line) {
  const before = sheet.lines.find(item => item.id === line.id);
  const next = { ...prev };
  if (before ? JSON.stringify(before) === JSON.stringify(line) : !line.text) delete next[line.id];
  else next[line.id] = { page: sheet.pageNum, before, after: line };
  return next;
}
export const canSaveOffice = (changes: Changes) => Object.values(changes).every(({ before, after }) =>
  !!before?.target && before.x === after.x && before.y === after.y &&
  (before.kind === 'word' || (before.font === after.font && before.size === after.size &&
    before.bold === after.bold && before.italic === after.italic && before.color === after.color))
);
export const makeCanvas = (width: number, height: number) => {
  const c = document.createElement('canvas');
  if (width < 1 || height < 1 || width > 30000 || height > 30000 || width * height > 48e6) throw Error('PAGE_SIZE');
  c.width = Math.ceil(width); c.height = Math.ceil(height);
  return c;
};
export function setFont(ctx: CanvasRenderingContext2D, line: Line) {
  ctx.font = (line.italic ? 'italic ' : '') + (line.bold ? '700 ' : '') + line.size + 'px "' +
    line.font.replace(/["\\]/g, '') + '", ' + (/Times|Cambria|Georgia|Serif|Tinos/i.test(line.font) ? 'serif' : 'sans-serif');
  ctx.fillStyle = line.color;
  ctx.textBaseline = 'alphabetic';
}
export const box = (l: Line): [number, number, number, number] => l.bounds ??
  [l.x, l.y - l.size * .88, l.width, l.size * 1.12];
export function originalScale(ctx: CanvasRenderingContext2D, line: Line, old?: Line) {
  if (!old || !old.text || old.font !== line.font || old.size !== line.size ||
      old.bold !== line.bold || old.italic !== line.italic || old.kind === 'cell') return 1;
  const ratio = old.width / Math.max(1, ctx.measureText(old.text).width);
  return Math.max(.55, Math.min(1.8, ratio));
}
export function inkWidth(line: Line, old?: Line) {
  const ctx = makeCanvas(1, 1).getContext('2d')!;
  setFont(ctx, line);
  return Math.max(...line.text.split('\n').map(s => ctx.measureText(s).width)) * originalScale(ctx, line, old);
}
export function hex(r: number, g: number, b: number) {
  return '#' + [r, g, b].map(v => v.toString(16).padStart(2, '0')).join('');
}

// Estimate the paper from the most frequent edge colour, not a hard-coded white patch.
export function colours(canvas: HTMLCanvasElement, line: Line) {
  const [x, y, w, h] = box(line);
  const left = Math.max(0, Math.floor(x - 1)), top = Math.max(0, Math.floor(y - 1));
  const width = Math.min(canvas.width - left, Math.ceil(w) + 2), height = Math.min(canvas.height - top, Math.ceil(h) + 2);
  if (width < 1 || height < 1) return line;
  const data = canvas.getContext('2d')!.getImageData(left, top, width, height).data;
  const counts = new Map<number, number>();
  let paper = 0, ink = 0, max = 0, contrast = 0;
  for (let i = 0; i < data.length; i += 4) {
    const code = (data[i] >> 3) * 1024 + (data[i + 1] >> 3) * 32 + (data[i + 2] >> 3);
    const n = 1 + (counts.get(code) || 0);
    counts.set(code, n);
    if (n > max) { max = n; paper = i; }
  }
  for (let i = 0; i < data.length; i += 4) {
    const d = Math.abs(data[i] - data[paper]) + Math.abs(data[i + 1] - data[paper + 1]) + Math.abs(data[i + 2] - data[paper + 2]);
    if (d > contrast) { contrast = d; ink = i; }
  }
  line.paper = hex(data[paper], data[paper + 1], data[paper + 2]);
  if (contrast > 60) line.color = hex(data[ink], data[ink + 1], data[ink + 2]);
  return line;
}

// Source canvases are immutable. Always erase from the original locations before
// painting changes so moving A over B cannot accidentally delete A.
export async function paint(sheet: Sheet, changes: Changes, hide?: string, transparent = false) {
  const items = Object.values(changes).filter(c => c.page === sheet.pageNum && c.after.kind !== 'word');
  if (!items.length && !transparent) return sheet.canvas;
  const canvas = makeCanvas(sheet.width, sheet.height), ctx = canvas.getContext('2d')!;
  if (!transparent) ctx.drawImage(sheet.canvas, 0, 0);
  const clean = items.some(c => c.before?.kind === 'pdf') ? await sheet.background?.() : undefined;
  for (const { before: old } of items) {
    if (!old) continue;
    const [x, y, w, h] = box(old);
    const bleed = old.kind === 'cell' ? 0 : 1;
    const a = Math.floor(x) - bleed, b = Math.floor(y) - bleed;
    const width = Math.ceil(x + w) + bleed - a, height = Math.ceil(y + h) + bleed - b;
    if (width < 1 || height < 1) continue;
    if (old.kind === 'pdf' && clean) {
      // OCR PDFs may have an invisible text layer over a scan. Removing the
      // invisible glyphs alone leaves the photographed word on the page.
      const base = clean.getContext('2d')!.getImageData(a,b,width,height).data;
      const src = sheet.canvas.getContext('2d')!.getImageData(a,b,width,height).data;
      if (src.some((v,i) => Math.abs(v-base[i]) > 4)) {
        ctx.drawImage(clean, a,b,width,height,a,b,width,height);
        continue;
      }
    }
    ctx.fillStyle = old.paper || '#ffffff';
    ctx.fillRect(a, b, width, height);
  }
  for (const { before, after } of items) {
    if (after.id === hide || !after.text) continue;
    ctx.save();
    setFont(ctx, after);
    ctx.translate(after.x, after.y);
    ctx.scale(originalScale(ctx, after, before), 1);
    after.text.split('\n').forEach((line, i) => ctx.fillText(line, 0, i * after.size * 1.22));
    ctx.restore();
  }
  return canvas;
}
