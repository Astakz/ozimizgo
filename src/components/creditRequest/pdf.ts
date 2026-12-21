import fontkit, { type Font } from '@pdf-lib/fontkit';
import { PDFDocument, PageSizes, rgb } from 'pdf-lib';
import { clean, fields, letter, validField, type Details, type LetterLanguage } from './letter';

const [width, height] = PageSizes.A4;
const margin = 48;
export const paper = { width, height };
export const lineWidth = 121;
type Face = { bytes: Uint8Array; metrics: Font };
type Fonts = { regular: Face; bold: Face };
export function makeFonts(regular: Uint8Array, bold: Uint8Array): Fonts {
  const face = (bytes: Uint8Array) => ({ bytes, metrics: fontkit.create(bytes) });
  return { regular: face(regular), bold: face(bold) };
}
export async function loadFonts() {
  async function get(weight: string) {
    const response = await fetch('/fonts/legal/' + weight + '.ttf');
    if (!response.ok) throw Error('Font unavailable');
    return new Uint8Array(await response.arrayBuffer());
  }
  const [regular, bold] = await Promise.all([get('Regular'), get('Bold')]);
  return makeFonts(regular, bold);
}
export function printable(value: string, fonts: Fonts) {
  return Array.from(clean(value)).every((c) => fonts.regular.metrics.hasGlyphForCodePoint(c.codePointAt(0)!));
}
type Line = { text: string; x: number; y: number; size: number; bold: boolean; length: number };
type Page = { lines: Line[]; signature?: { x: number; y: number } };
// Both bundled Ozimiz Serif faces use additive advances. Avoid shaping each
// candidate line on every keystroke, especially on mobile.
function measure(font: Font, text: string, size: number) {
  let units = 0;
  for (const char of text) units += font.glyphForCodePoint(char.codePointAt(0)!).advanceWidth;
  return (units * size) / font.unitsPerEm;
}
function wrap(text: string, max: number, size: number, font: Font) {
  const lines: string[] = [];
  let line = '';
  const fits = (s: string) => measure(font, s, size) <= max;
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

// The preview and the downloaded PDF use the very same baselines and line breaks.
export function layout(data: Details, language: LetterLanguage, fonts: Fonts) {
  const doc = letter(data, language);
  const body = width - margin * 2;
  function compose(size: number): Page[] {
    const pages: Page[] = [{ lines: [] }];
    let page = pages[0];
    let y = margin + size;
    const lineHeight = size * 1.42;
    const paragraphGap = size * 0.62;
    function reserve(space: number) {
      if (y + space <= height - margin) return;
      page = { lines: [] };
      pages.push(page);
      y = margin + size;
    }
    function put(text: string, x: number, pt = size, bold = false) {
      page.lines.push({
        text,
        x,
        y,
        size: pt,
        bold,
        length: measure(bold ? fonts.bold.metrics : fonts.regular.metrics, text, pt),
      });
    }
    for (const [i, field] of doc.header.entries()) {
      const x = width * 0.48;
      const font = i === 0 ? fonts.bold : fonts.regular;
      for (const row of wrap(field, width - margin - x, size, font.metrics)) {
        put(row, x, size, i === 0);
        y += lineHeight;
      }
    }
    y += size * 1.67;
    const titleSize = size + 3;
    put(doc.title, (width - measure(fonts.bold.metrics, doc.title, titleSize)) / 2, titleSize, true);
    y += size * 2.1;
    function paragraph(text: string, n?: number) {
      const indent = n ? 20 : 0;
      const rows = wrap(text, body - indent, size, fonts.regular.metrics);
      reserve((rows.length - 1) * lineHeight + 3);
      if (n) put(n + '.', margin, size, true);
      for (const row of rows) {
        put(row, margin + indent);
        y += lineHeight;
      }
      y += paragraphGap;
    }
    paragraph(doc.opening);
    doc.requests.forEach((q, i) => paragraph(q, i + 1));
    if (doc.note) paragraph(doc.note);
    const closing = [doc.reply, doc.end];
    const closingHeight = closing.reduce(
      (acc, s) => acc + wrap(s, body, size, fonts.regular.metrics).length * lineHeight + paragraphGap,
      0,
    );
    reserve(closingHeight + 52);
    closing.forEach((x) => paragraph(x));
    y += 42;
    put(doc.date, margin, size, true);
    put(doc.signature, width - margin - lineWidth - 65, size, true);
    page.signature = { x: width - margin - lineWidth, y: y + 2 };
    return pages;
  }
  for (const size of [13, 12.5, 12, 11.5, 11]) {
    const pages = compose(size);
    if (pages.length === 1) return pages;
  }
  return compose(12);
}

export async function signedLetter(data: Details, language: LetterLanguage, signature: string, fonts: Fonts) {
  if (!signature || fields.some((key) => !validField(key, data[key]) || !printable(data[key], fonts)))
    throw new Error('Incomplete request');
  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit);
  const regular = await pdf.embedFont(fonts.regular.bytes, { subset: true });
  const bold = await pdf.embedFont(fonts.bold.bytes, { subset: true });
  const ink = await pdf.embedPng(signature);
  pdf.setTitle(language === 'kk' ? 'Кредит бойынша өтініш' : 'Заявление по кредиту');
  for (const sheet of layout(data, language, fonts)) {
    const page = pdf.addPage(PageSizes.A4);
    for (const row of sheet.lines) {
      page.drawText(row.text, {
        x: row.x,
        y: height - row.y,
        size: row.size,
        font: row.bold ? bold : regular,
        color: rgb(0.06, 0.07, 0.11),
      });
    }
    if (sheet.signature) {
      const { x, y } = sheet.signature;
      page.drawLine({
        start: { x, y: height - y },
        end: { x: x + lineWidth, y: height - y },
        thickness: 0.65,
      });
      page.drawImage(ink, { x, y: height - y - 4, width: lineWidth, height: lineWidth * 0.4 });
    }
  }
  return pdf.save();
}
