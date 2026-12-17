import fontkit from '@pdf-lib/fontkit';
import { PageSizes, PDFDocument, rgb, type PDFFont, type PDFPage } from 'pdf-lib';

export type Design = 'original' | 'classic' | 'modern';
type Style = Exclude<Design, 'original'>;
type Fonts = { regular: Uint8Array; bold: Uint8Array };

async function loadFonts(style: Style): Promise<Fonts> {
  const family = style === 'classic' ? 'legal' : 'report';
  async function get(weight: string) {
    const file = await fetch('/fonts/' + family + '/' + weight + '.ttf');
    if (!file.ok) throw new Error('Font unavailable');
    return new Uint8Array(await file.arrayBuffer());
  }
  const [regular, bold] = await Promise.all([get('Regular'), get('Bold')]);
  return { regular, bold };
}

// Only lay out lines supplied by the existing generator. Never reconstruct case details.
export function sections(text: string) {
  const lines = text.split(/\r?\n/).map(s => s.trim()).filter(Boolean);
  const title = lines.indexOf('ВОЗРАЖЕНИЕ');
  const request = lines.indexOf('ПРОШУ ВАС:', title + 1);
  const signature = lines.findIndex((s, index) => index > request && /^Подпись:\s*_/.test(s));
  // Unknown formats still print in full, without guessing which fields can be dropped.
  if (title < 0 || request < title + 3 || signature <= request + 1) {
    return { header: [], heading: [], body: lines, closing: [] };
  }
  return {
    header: lines.slice(0, title), heading: lines.slice(title, title + 3),
    body: lines.slice(title + 3, signature - 1), closing: lines.slice(signature - 1),
  };
}

function wrap(text: string, width: number, measure: (s: string) => number) {
  const lines: string[] = [];
  let line = '';
  for (const token of text.split(/\s+/u)) {
    const next = line ? line + ' ' + token : token;
    if (measure(next) <= width) { line = next; continue; }
    if (line) lines.push(line);
    line = '';
    // A continuous e-mail address or registration number must fit inside the margin.
    for (const letter of token) {
      if (line && measure(line + letter) > width) { lines.push(line); line = ''; }
      line += letter;
    }
  }
  if (line) lines.push(line);
  return lines;
}

export async function designPdf(text: string, signature: string | null, style: Style, fonts?: Fonts) {
  const [W, H] = PageSizes.A4;
  const modern = style === 'modern';
  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit);
  const assets = fonts ?? await loadFonts(style);
  const regular = await pdf.embedFont(assets.regular, { subset: true });
  const bold = await pdf.embedFont(assets.bold, { subset: true });
  const ink = modern ? rgb(.07, .14, .24) : rgb(.10, .10, .11);
  const accent = modern ? rgb(.09, .31, .77) : ink;
  const quiet = modern ? rgb(.29, .36, .46) : rgb(.28, .28, .28);
  const hair = modern ? rgb(.80, .85, .92) : rgb(.54, .54, .54);
  const margin = modern ? 52 : 63;
  const right = W - margin, width = right - margin;
  const size = modern ? 11.6 : 13;
  const leading = modern ? 18 : 19;
  const bottom = H - 78;
  const parts = sections(text);
  const sign = signature ? await pdf.embedPng(signature) : null;
  pdf.setCreator('OzimizGO');
  pdf.setTitle(parts.heading.join(' ') || 'Возражение');
  let page: PDFPage;
  let y = 0;

  function put(s: string, x: number, baseline: number, pt = size, font = regular, color = ink,
    align: 'left' | 'right' | 'center' = 'left') {
    const len = font.widthOfTextAtSize(s, pt);
    const offset = align === 'left' ? 0 : align === 'center' ? len / 2 : len;
    page.drawText(s, { x: x - offset, y: H - baseline, font, size: pt, color });
  }
  function line(x: number, x2: number, top: number, thickness = .6, color = hair) {
    page.drawLine({ start: { x, y: H - top }, end: { x: x2, y: H - top }, thickness, color });
  }
  function start() {
    page = pdf.addPage(PageSizes.A4);
    line(margin, right, 41, modern ? .8 : 1, modern ? hair : ink);
    if (modern) line(margin, margin + 54, 41, 3, accent);
    else line(margin, right, 44, .45, ink);
    y = 69;
  }
  function reserve(height: number) {
    if (y + height > bottom && y > 69) start();
  }
  const rows = (value: string, span: number, pt: number, font: PDFFont) =>
    wrap(value, span, s => font.widthOfTextAtSize(s, pt));

  start();
  const sender = parts.header.findIndex(s => s.startsWith('от:'));
  const header = parts.header.map((s, i) => {
    const font = i === 1 || i === sender ? bold : regular;
    const pt = modern ? 10.6 : 12.5;
    return { font, pt, lines: rows(s, modern ? width / 2 - 18 : width * .78, pt, font) };
  });
  const paired = modern && sender > 0 && header.flatMap(h => h.lines).length < 22;
  let leftEnd = y;
  for (const [i, h] of header.entries()) {
    if (paired && i === sender) { leftEnd = y; y = 69; }
    if (!modern && i === sender) y += 5;
    for (const s of h.lines) {
      reserve(18);
      const x = modern ? (paired && i >= sender ? W / 2 + 12 : margin) : right;
      put(s, x, y, h.pt, h.font, h.font === bold ? ink : quiet, modern ? 'left' : 'right');
      y += modern ? 16.5 : 17;
    }
  }
  y = Math.max(y, leftEnd);
  if (parts.heading.length) {
    const [title, subtitle, ref] = parts.heading;
    const numbered = rows(ref, width - 80, 12, bold);
    const inline = modern && bold.widthOfTextAtSize(ref, 12) < 172;
    reserve(98 + (inline ? 0 : 18 * numbered.length));
    y += 25;
    put(title, modern ? margin : W / 2, y, modern ? 24 : 20, bold, ink, modern ? 'left' : 'center');
    if (inline) put(ref, right, y - 2, 12, bold, accent, 'right');
    y += 21;
    put(subtitle, modern ? margin : W / 2, y, modern ? 12 : 13, regular, quiet, modern ? 'left' : 'center');
    if (!inline) {
      for (const s of numbered) {
        reserve(36);
        y += 18;
        put(s, modern ? margin : W / 2, y, 12, bold, accent, modern ? 'left' : 'center');
      }
    }
    if (modern) line(margin, right, y + 16);
    y += modern ? 44 : 32;
  }

  function paragraph(value: string) {
    const prefix = value.match(/^\d+\.(?=\s)/)?.[0];
    const indent = prefix ? 23 : 0;
    const span = width - indent;
    const lines = rows(prefix ? value.slice(prefix.length).trim() : value, span, size, regular);
    if (!lines.length) return;
    reserve(Math.min(lines.length, 2) * leading);
    if (prefix) put(prefix, margin, y, size, bold, accent);
    for (const [i, s] of lines.entries()) {
      // Break between baselines, keeping the last two lines of a paragraph together.
      reserve(i === lines.length - 2 ? leading * 2 : leading);
      const x = margin + indent;
      const words = s.split(' ');
      const extra = (span - regular.widthOfTextAtSize(s, size)) / (words.length - 1);
      if (!modern && i < lines.length - 1 && words.length > 1 && extra > 0 && extra < 4) {
        let pos = x;
        for (const word of words) {
          put(word, pos, y);
          pos += regular.widthOfTextAtSize(word + ' ', size) + extra;
        }
      } else put(s, x, y);
      y += leading;
    }
    y += 10;
  }

  for (const [i, s] of parts.body.entries()) {
    if (parts.body[i + 1] === 'ПРОШУ ВАС:') reserve(leading * 6 + 30);
    if (s === 'ПРОШУ ВАС:') {
      reserve(leading * 4 + 25);
      y += 9;
      put(s, modern ? margin : W / 2, y, 15, bold, accent, modern ? 'left' : 'center');
      if (modern) line(margin + 123, right, y - 5);
      y += 28;
    } else paragraph(s);
  }

  // Keep the name, signature image, signature line and date on the same page.
  const closing = parts.closing.map((s, i) => rows(s, width, size, i === 0 ? bold : regular));
  const signSize = sign?.scaleToFit(134, 54);
  if (closing.length || sign) {
    reserve(46 + closing.flat().length * leading + (signSize?.height ?? 10));
    y += 24;
    if (modern) line(margin, right, y - 22);
    for (const [i, lines] of closing.entries()) {
      if (i === 1) {
        if (sign && signSize) {
          const startX = margin + regular.widthOfTextAtSize('Подпись: ', size);
          page.drawImage(sign, { x: startX, y: H - y - signSize.height, ...signSize });
        }
        y += (signSize?.height ?? 10) + 3;
      }
      for (const s of lines) {
        reserve(leading);
        put(s, margin, y, size, i === 0 ? bold : regular);
        y += leading;
      }
    }
    if (!closing.length && sign && signSize) page.drawImage(sign, { x: margin, y: H - y - signSize.height, ...signSize });
  }

  const pages = pdf.getPages();
  for (const [i, sheet] of pages.entries()) {
    page = sheet;
    line(margin, right, H - 55);
    if (modern) {
      put('Ozimiz', margin, H - 36, 9, bold);
      put('GO', margin + bold.widthOfTextAtSize('Ozimiz', 9), H - 36, 9, bold, accent);
      put(String(i + 1).padStart(2, '0') + '   /   ' + String(pages.length).padStart(2, '0'),
        right, H - 36, 9, bold, quiet, 'right');
    } else {
      put('—  ' + (i + 1) + '  —', W / 2, H - 35, 11, regular, quiet, 'center');
    }
  }
  return pdf.save();
}
