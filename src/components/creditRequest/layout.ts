import fontkit, { type Font } from '@pdf-lib/fontkit';
import {
  clean,
  displayDate,
  letter,
  legacy,
  type Details,
  type LetterLanguage,
  type Selection,
} from './letter';

export const paper = { width: 595.3, height: 841.9 };
const { width, height } = paper;
const margin = 48;
const lineWidth = 121;
export type FaceName = 'regular' | 'bold' | 'sans' | 'heading';
type Face = { bytes: Uint8Array; metrics: Font };
export type Fonts = Record<FaceName, Face>;

export function makeFonts(regular: Uint8Array, bold: Uint8Array, sans = regular, heading = bold): Fonts {
  const face = (bytes: Uint8Array) => ({ bytes, metrics: fontkit.create(bytes) });
  return { regular: face(regular), bold: face(bold), sans: face(sans), heading: face(heading) };
}

export async function loadFonts() {
  async function get(path: string) {
    const response = await fetch('/fonts/' + path + '.ttf');
    if (!response.ok) throw Error('Font unavailable');
    return new Uint8Array(await response.arrayBuffer());
  }
  const files = await Promise.all(['legal/Regular', 'legal/Bold', 'report/Regular', 'report/Bold'].map(get));
  return makeFonts(files[0], files[1], files[2], files[3]);
}
function supports(value: string, font: Font) {
  return Array.from(value).every((c) => font.hasGlyphForCodePoint(c.codePointAt(0)!));
}
export function printable(value: string, fonts: Fonts) {
  return supports(clean(value), fonts.regular.metrics);
}

export const color = {
  ink: '#101827',
  black: '#000000',
  blue: '#0000ff',
  navy: '#172e52',
  accent: '#1f59c4',
  pale: '#eef4ff',
  line: '#becfe6',
};
type Tone = keyof typeof color;
type Line = {
  text: string;
  x: number;
  y: number;
  size: number;
  face: FaceName;
  length: number;
  tone: Tone;
  italic?: boolean;
};
type Box = { x: number; y: number; w: number; h: number; tone: Tone };
export type Sheet = {
  lines: Line[];
  boxes: Box[];
  background?: 1 | 2;
  signature?: { x: number; y: number; width: number; printed?: boolean };
};
const blank = (): Sheet => ({ lines: [], boxes: [] });
type Letter = ReturnType<typeof letter>;

function measure(font: Font, text: string, size: number) {
  let units = 0;
  for (const char of text) units += font.glyphForCodePoint(char.codePointAt(0)!).advanceWidth;
  return (units * size) / font.unitsPerEm;
}
export function wrap(text: string, max: number, size: number, font: Font, first = max) {
  const lines: string[] = [];
  let line = '';
  const fits = (s: string) => measure(font, s, size) <= (lines.length ? max : first);
  for (const word of text.split(' ')) {
    const next = line ? line + ' ' + word : word;
    if (fits(next)) {
      line = next;
      continue;
    }
    if (line) lines.push(line);
    line = '';
    if (fits(word)) {
      line = word;
      continue;
    }
    for (const c of word) {
      if (!fits(line + c)) {
        lines.push(line);
        line = '';
      }
      line += c;
    }
  }
  if (line) lines.push(line);
  return lines;
}

export function typesetter(fonts: Fonts) {
  function faceFor(text: string, face: FaceName): FaceName {
    return (face === 'heading' || face === 'sans') && !supports(text, fonts[face].metrics) ? 'regular' : face;
  }
  function put(
    page: Sheet,
    text: string,
    x: number | 'center',
    y: number,
    size: number,
    face: FaceName = 'regular',
    tone: Tone = 'black',
    italic = false,
  ) {
    face = faceFor(text, face);
    const length = measure(fonts[face].metrics, text, size);
    const left = x === 'center' ? (width - length) / 2 : x;
    page.lines.push({ text, x: left, y, size, face, length, tone, italic });
    if (tone === 'blue') page.boxes.push({ x: left, y: y + 1, w: length, h: 0.66, tone });
  }
  // A short first line can share a baseline with a printed label.
  function slot(
    page: Sheet,
    text: string,
    firstX: number,
    x: number,
    y: number,
    right: number,
    space: number,
    face: FaceName = 'sans',
    pt = 12,
    tone: Tone = 'black',
    italic = false,
    leading = 13.8,
  ) {
    face = faceFor(text, face);
    for (let size = pt; size >= 4; size -= 0.25) {
      const rows = wrap(text, right - x, size, fonts[face].metrics, right - firstX);
      const gap = (leading * size) / pt;
      if ((rows.length - 1) * gap + size > space) continue;
      rows.forEach((row, i) => put(page, row, i ? x : firstX, y + i * gap, size, face, tone, italic));
      return;
    }
    throw new Error('Field too large');
  }
  return { put, slot, faceFor };
}

// Only field values are drawn here. All fixed labels, the text and the signature
// line are already in the blank PDF. PNGs are renders of those same two pages.
function originalForm(data: Details, fonts: Fonts) {
  const { slot, put } = typesetter(fonts);
  const first = blank(),
    last = blank();
  first.background = 1;
  last.background = 2;
  const value = (s: string) => clean(s) || '__________';
  slot(first, value(data.company), 301.4, 301.4, 72.67, 534.62, 39);
  slot(first, value(data.name), 345.86, 301.4, 115.22, 534.62, 39);
  slot(first, value(data.iin), 332.81, 301.4, 157.49, 534.62, 25, 'regular', 13, 'black', true);
  slot(first, value(data.email), 367.64, 301.4, 187.39, 534.62, 26, 'regular', 13, 'blue', true);
  const contract = clean(data.contract) || '______';
  // Keep the hyphen on the first line, as in the printed form.
  const split = contract.indexOf('-') + 1;
  const prefix = contract.slice(0, split);
  if (
    split > 1 &&
    split < contract.length &&
    measure(fonts.sans.metrics, prefix, 12) <= 48 &&
    measure(fonts.sans.metrics, contract, 12) > 48
  ) {
    put(first, prefix, 486.42, 217.21, 12, 'sans');
    slot(first, contract.slice(split), 301.4, 301.4, 233.2, 534.62, 38, 'sans', 12);
  } else slot(first, contract, 486.42, 301.4, 217.21, 534.62, 48, 'sans', 12, 'black', false, 15.99);
  put(last, (displayDate(data.date) || '__.__.____') + ' ж.', 88.64, 121.44, 12);
  slot(last, value(data.email), 236.15, 56.7, 163.09, 538.6, 54, 'regular', 12, 'blue');
  last.signature = { x: 94.5, y: 248.5, width: 120, printed: true };
  return [first, last];
}

// The translated form and the other two requests can also use the original
// two-page composition, with centred paragraphs and the reply on page two.
function centered(doc: Letter, fonts: Fonts) {
  const first = blank(),
    last = blank();
  const { slot, put, faceFor } = typesetter(fonts);
  const header = [56.8, 115.22, 157.49, 187.39, 217.21];
  doc.header.forEach((text, i) => {
    const italic = i === 2 || i === 3;
    slot(
      first,
      text,
      301.4,
      301.4,
      header[i],
      534.62,
      (header[i + 1] ?? 277) - header[i] - 3,
      italic ? 'regular' : 'sans',
      italic ? 13 : 12,
      'black',
      italic,
    );
  });
  put(first, doc.title, 'center', 295, 12, 'sans');
  const headerLength = first.lines.length;
  for (let size = 12; size >= 8; size -= 0.25) {
    first.lines.length = headerLength;
    let y = 386;
    const center = (s: string, face: FaceName = 'regular') => {
      face = faceFor(s, face);
      for (const line of wrap(s, 482, size, fonts[face].metrics)) {
        put(first, line, 'center', y, size, face);
        y += size * 1.16;
      }
    };
    center(doc.opening);
    y += size * 2.6;
    doc.requests.forEach((text, i) => {
      y += size * 1.15;
      center(text, doc.reminder && (i === 3 || i === 7) ? 'sans' : 'regular');
    });
    if (doc.reminder) {
      y += size * 2.65;
      center(doc.reminder, 'sans');
    }
    if (y <= 810) break;
  }
  let y = 39.55;
  for (const text of [doc.note, doc.reply + ' ' + doc.end].filter(Boolean)) {
    for (const line of wrap(text, 482, 12, fonts.regular.metrics)) {
      put(last, line, 56.7, y, 12);
      y += 13.8;
    }
    y += 12;
  }
  last.boxes.push({ x: 56.7, y, w: 432, h: 1.5, tone: 'line' });
  y += 29;
  put(last, doc.date, 56.7, y, 12, 'bold');
  if (doc.address) {
    y += 41.65;
    const rows = wrap(doc.address, 482, 12, fonts.regular.metrics);
    for (const row of rows) {
      put(last, row, 56.7, y, 12);
      y += 13.8;
    }
    y -= 13.8;
  }
  y += 83.4;
  put(last, doc.signature, 56.7, y, 12, 'bold');
  last.signature = { x: 118, y: y + 2, width: lineWidth };
  return [first, last];
}

function flowing(doc: Letter, fonts: Fonts, modern: boolean) {
  const { put, faceFor } = typesetter(fonts);
  const body = width - 2 * margin;
  const base = modern ? 'sans' : 'regular';
  const strong = modern ? 'heading' : 'bold';
  const ink = modern ? 'navy' : 'ink';
  function compose(size: number) {
    const pages: Sheet[] = [];
    let y = 0;
    function addPage() {
      const sheet = blank();
      pages.push(sheet);
      y = margin + size;
      if (modern) sheet.boxes.push({ x: margin, y: 32, w: body, h: 2.5, tone: 'accent' });
      return sheet;
    }
    let page = addPage();
    const lineHeight = size * (modern ? 1.39 : 1.42);
    const paragraphGap = size * 0.62;
    function reserve(space: number) {
      if (y + space > height - margin) page = addPage();
    }
    if (modern) {
      put(page, doc.title, margin, y + 8, 21, 'heading', 'navy');
      y += size * 2.7;
    }
    const headerStart = y - size - 9;
    for (const [i, field] of doc.header.entries()) {
      const face = faceFor(field, i === 0 ? strong : base);
      const x = modern ? margin + 14 : width * 0.48;
      for (const line of wrap(field, width - margin - x - (modern ? 14 : 0), size, fonts[face].metrics)) {
        put(page, line, x, y, size, face, ink);
        y += lineHeight;
      }
    }
    if (modern) {
      page.boxes.push(
        { x: margin, y: headerStart, w: body, h: y - headerStart + 7, tone: 'pale' },
        { x: margin, y: headerStart, w: 3, h: y - headerStart + 7, tone: 'accent' },
      );
      y += size * 2.35;
    } else {
      y += size * 1.67;
      put(page, doc.title, 'center', y, size + 3, 'bold', ink);
      y += size * 2.1;
    }
    function paragraph(text: string, n?: number) {
      const indent = n ? (modern ? 27 : 20) : 0;
      const face = faceFor(text, base);
      const rows = wrap(text, body - indent, size, fonts[face].metrics);
      reserve((rows.length - 1) * lineHeight + 4);
      if (n)
        put(
          page,
          modern ? String(n).padStart(2, '0') : n + '.',
          margin,
          y,
          size,
          strong,
          modern ? 'accent' : ink,
        );
      for (const row of rows) {
        put(page, row, margin + indent, y, size, face, ink);
        y += lineHeight;
      }
      y += paragraphGap;
    }
    paragraph(doc.opening);
    doc.requests.forEach((q, i) => paragraph(q, i + 1));
    if (doc.reminder) paragraph(doc.reminder);
    if (doc.note) paragraph(doc.note);
    const closing = [doc.reply, doc.end, doc.address].filter(Boolean);
    const space = closing.reduce(
      (acc, s) =>
        acc + wrap(s, body, size, fonts[faceFor(s, base)].metrics).length * lineHeight + paragraphGap,
      0,
    );
    reserve(space + 56);
    closing.forEach((x) => paragraph(x));
    if (modern) page.boxes.push({ x: margin, y: y - 5, w: body, h: 0.75, tone: 'line' });
    y += 44;
    put(page, doc.date, margin, y, size, strong, ink);
    put(page, doc.signature, width - margin - lineWidth - 65, y, size, strong, ink);
    page.signature = { x: width - margin - lineWidth, y: y + 2, width: lineWidth };
    return pages;
  }
  for (const size of modern ? [11.5, 11, 10.5, 10] : [13, 12.5, 12, 11.5, 11]) {
    const pages = compose(size);
    if (pages.length === 1) return pages;
  }
  return compose(modern ? 11 : 12);
}

export function layout(
  data: Details,
  language: LetterLanguage,
  fonts: Fonts,
  selection: Selection = legacy,
): Sheet[] {
  const { template, design } = selection;
  if (design === 'original' && language === 'kk' && template === 'sample') return originalForm(data, fonts);
  const doc = letter(data, language, template);
  return design === 'original' ? centered(doc, fonts) : flowing(doc, fonts, design === 'modern');
}
