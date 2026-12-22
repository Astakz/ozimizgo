import fontkit from '@pdf-lib/fontkit';
import { PDFDocument, rgb, type PDFFont } from 'pdf-lib';
import {
  color,
  paper,
  typesetter,
  wrap,
  type Fonts,
  type Sheet,
  type FaceName,
} from '../creditRequest/layout';
import type { Petition } from './document';
import type { Style } from './model';

const { width, height } = paper;
const margin = 51,
  right = width - margin,
  span = right - margin,
  bottom = height - 55;
const empty = (): Sheet => ({ boxes: [], lines: [] });
type Tone = keyof typeof color;

export function paginate(doc: Petition, style: Style, fonts: Fonts) {
  const modern = style === 'modern',
    classic = style === 'classic';
  const font = modern ? 'sans' : 'regular',
    bold = modern ? 'heading' : 'bold';
  const accent = modern ? 'accent' : classic ? 'navy' : 'black';
  const pt = modern ? 10.8 : classic ? 12 : 12.5;
  const pages: Sheet[] = [];
  const { put, faceFor } = typesetter(fonts);
  let page = empty(),
    y = 0;
  function line(x: number, top: number, w: number, h: number, tone: Tone) {
    page.boxes.push({ x, y: top, w, h, tone });
  }
  function newPage() {
    page = empty();
    pages.push(page);
    y = 54;
    if (modern) {
      line(margin, 30, span, 2, 'line');
      line(margin, 29, 112, 4, 'accent');
    } else if (classic) {
      line(margin, 29, span, 1, 'navy');
      line(margin, 32, span, 0.45, 'navy');
    }
  }
  const space = (n: number) => {
    if (y + n > bottom) newPage();
  };
  function para(
    text: string,
    opts: {
      face?: FaceName;
      size?: number;
      x?: number | 'center';
      tone?: Tone;
      gap?: number;
      keep?: number;
      leading?: number;
    } = {},
  ) {
    const { size = pt, x = margin, tone = 'ink', gap = 6, keep = 0, leading = size * 1.34 } = opts;
    const face = faceFor(text, opts.face || font);
    const rows = wrap(text, x === 'center' ? span : right - x, size, fonts[face].metrics);
    // Avoid single lines of a paragraph at either edge and keep headings with the first lines.
    const block = rows.length * leading + keep;
    space(block < 245 ? block : 2 * leading);
    rows.forEach((row, j) => {
      const left = rows.length - j;
      space(leading * (left === 2 ? 2 : 1) + (left <= 2 ? keep : 0));
      put(page, row, x, y, size, face, tone);
      y += leading;
    });
    y += gap;
  }
  newPage();
  const addr = modern ? margin : width * 0.44;
  para(doc.court, { x: addr, face: bold, tone: accent, size: pt + 0.6, keep: 36 });
  for (const group of doc.groups) {
    group.forEach((s, i) =>
      para(s, {
        x: addr,
        face: i === 0 ? bold : font,
        size: pt - 0.55,
        gap: 0,
        leading: pt * 1.21,
        keep: i ? 0 : 15,
      }),
    );
    y += 6;
  }
  space(104);
  y += 13;
  if (modern) line(margin - 11, y - 14, 4, 39, 'accent');
  para(doc.title, {
    x: modern ? margin : 'center',
    size: modern ? 16 : 15,
    face: bold,
    tone: accent,
    gap: 0,
    keep: 48,
  });
  para(doc.subject, {
    x: modern ? margin : 'center',
    face: classic ? bold : font,
    size: pt + 0.3,
    gap: 12,
    keep: 26,
  });
  if (classic) line(width / 2 - 37, y - 12, 74, 0.9, 'navy');
  for (const p of doc.body) para(p);
  para(doc.basis, { keep: 65 });
  function heading(text: string) {
    space(57);
    if (modern) line(margin, y - 13, span, 19, 'pale');
    para(text, {
      x: modern ? margin + 7 : classic ? 'center' : margin,
      tone: accent,
      face: bold,
      gap: 5,
      keep: 30,
    });
  }
  heading(doc.requestTitle);
  doc.requests.forEach((s, i) => para(i + 1 + '. ' + s));
  if (doc.files.length) {
    // Try to keep short attachment lists together with the signature.
    space(105 + Math.min(doc.files.length, 6) * (pt * 1.34 + 1));
    heading(doc.fileTitle);
    doc.files.forEach((s, i) =>
      para(i + 1 + '. ' + s, { size: pt - 0.45, gap: 1, keep: i === doc.files.length - 1 ? 72 : 0 }),
    );
  }
  const signerLines = wrap(doc.signer, span - 239, pt, fonts[font].metrics);
  const rise = Math.max(46, signerLines.length * 16);
  space(rise + 12);
  y += rise;
  put(page, doc.date, margin, y, pt, font, 'ink');
  signerLines.forEach((s, i) =>
    put(page, s, margin + 101, y - 16 * (signerLines.length - 1 - i), pt, font, 'ink'),
  );
  page.signature = { x: right - 110, y, width: 110 };
  line(right - 110, y + 2, 110, 0.6, 'ink');
  put(page, doc.signature, right - 107, y + 14, 9, font, 'ink');
  pages.forEach((sheet, i) => {
    if (classic) sheet.boxes.push({ x: margin, y: height - 34, w: span, h: 0.6, tone: 'navy' });
    if (pages.length > 1) put(sheet, i + 1 + ' / ' + pages.length, 'center', height - 20, 9, font, accent);
  });
  return pages;
}
function shade(tone: Tone) {
  const n = Number.parseInt(color[tone].slice(1), 16);
  return rgb((n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
}
export function canPrint(pages: Sheet[], fonts: Fonts) {
  return pages.every((page) =>
    page.lines.every((l) =>
      Array.from(l.text).every((c) => fonts[l.face].metrics.hasGlyphForCodePoint(c.codePointAt(0)!)),
    ),
  );
}
export async function makePDF(pages: Sheet[], fonts: Fonts, title: string, signature: string | null) {
  if (!pages.length || !canPrint(pages, fonts)) throw Error('Invalid text');
  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit);
  pdf.setTitle(title);
  const faces = new Map<FaceName, PDFFont>();
  const ink = signature ? await pdf.embedPng(signature) : null;
  for (const sheet of pages) {
    const page = pdf.addPage([width, height]);
    for (const b of sheet.boxes)
      page.drawRectangle({ x: b.x, y: height - b.y - b.h, width: b.w, height: b.h, color: shade(b.tone) });
    for (const l of sheet.lines) {
      if (!faces.has(l.face)) faces.set(l.face, await pdf.embedFont(fonts[l.face].bytes, { subset: true }));
      page.drawText(l.text, {
        x: l.x,
        y: height - l.y,
        size: l.size,
        font: faces.get(l.face),
        color: shade(l.tone),
      });
    }
    if (ink && sheet.signature) {
      const { x, y, width: w } = sheet.signature;
      page.drawImage(ink, { x, y: height - y - 2, width: w, height: w * 0.4 });
    }
  }
  return pdf.save();
}
