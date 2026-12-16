import type { Language, LegalDocument } from '../../../supabase/functions/legal-case/schema';
import { PageSizes, PDFDocument, type PDFFont, rgb } from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';
import { AlignmentType, Document, Footer, ImageRun, Packer, PageNumber, Paragraph, TextRun } from 'docx';

export const titles = {
  kk: [
    'Алушы',
    'Тараптар',
    'Іс нөмірі',
    'Құжат атауы',
    'Істің мән-жайы',
    'Құқықтық негіздеме',
    'Өтініштер',
    'Қосымшалар',
    'Күні',
    'Қолы',
  ],
  ru: [
    'Адресат',
    'Стороны',
    'Номер дела',
    'Название документа',
    'Обстоятельства дела',
    'Правовые основания',
    'Прошу',
    'Приложения',
    'Дата',
    'Подпись',
  ],
  en: [
    'To',
    'Parties',
    'Case number',
    'Document title',
    'Facts of the case',
    'Legal grounds',
    'Requests',
    'Attachments',
    'Date',
    'Signature',
  ],
};
export const order = [
  'recipient',
  'parties',
  'caseNumber',
  'title',
  'circumstances',
  'grounds',
  'requests',
  'attachments',
  'date',
  'signature',
] as const;
interface Block {
  text: string;
  align: 'left' | 'center' | 'right';
  title?: boolean;
  heading?: boolean;
  indent?: boolean;
  sign?: boolean;
  date?: boolean;
  enclosure?: boolean;
}
export function paragraphs(d: LegalDocument, lang: Language): Block[] {
  const parts: Block[] = [];
  order.forEach((key, i) => {
    if (!d[key].trim() || (d.translation && i !== 3 && i !== 4)) return;
    if (i >= 4 && i <= 7 && !d.translation) {
      parts.push({ text: titles[lang][i], align: 'left', heading: true });
    }
    d[key].split(/\r?\n/).forEach((line, index) =>
      parts.push({
        text: line.trimEnd(),
        align: i < 3 ? 'right' : i === 3 ? 'center' : 'left',
        title: i === 3,
        indent: i === 4 || i === 5,
        sign: i === 9 && index === 0,
        date: i === 8,
        enclosure: i === 7,
      })
    );
  });
  return parts;
}

export async function makeWord(d: LegalDocument, lang: Language, signature?: string) {
  const children = paragraphs(d, lang).flatMap((p) => {
    const content = new Paragraph({
      alignment: p.align === 'center'
        ? AlignmentType.CENTER
        : p.align === 'right'
        ? AlignmentType.RIGHT
        : AlignmentType.LEFT,
      keepNext: !!p.heading || !!p.title || !!p.date || !!p.enclosure,
      widowControl: true,
      spacing: { before: p.title ? 240 : p.heading ? 160 : 0, after: 100, line: 320 },
      indent: p.align === 'right' ? { left: 3800 } : p.indent ? { firstLine: 600 } : undefined,
      children: [
        new TextRun({
          text: p.text,
          font: 'Times New Roman',
          size: p.title ? 30 : 26,
          bold: !!(p.title || p.heading),
        }),
      ],
    });
    if (!p.sign || !signature) return [content];
    return [
      new Paragraph({
        keepNext: true,
        children: [
          new ImageRun({ type: 'png', data: signature, transformation: { width: 185, height: 44 } }),
        ],
      }),
      content,
    ];
  });
  return Packer.toBlob(
    new Document({
      creator: 'OzimizGO',
      title: d.title,
      sections: [{
        properties: {
          page: {
            size: { width: 11906, height: 16838 },
            margin: { left: 1417, right: 1134, top: 1134, bottom: 1134 },
          },
        },
        footers: {
          default: new Footer({
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [
                  new TextRun({
                    children: [PageNumber.CURRENT, ' / ', PageNumber.TOTAL_PAGES],
                    size: 20,
                    font: 'Times New Roman',
                  }),
                ],
              }),
            ],
          }),
        },
        children,
      }],
    }),
  );
}

let fonts: Promise<ArrayBuffer[]> | undefined;
async function loadFonts() {
  if (!fonts) {
    fonts = Promise.all(['Regular', 'Bold'].map(async (style) => {
      const res = await fetch('/fonts/legal/' + style + '.ttf');
      if (!res.ok) throw Error('font');
      return res.arrayBuffer();
    })).catch((err) => {
      fonts = undefined;
      throw err;
    });
  }
  return fonts;
}

function lines(text: string, font: PDFFont, size: number, width: number) {
  const measure = (s: string) => font.widthOfTextAtSize(s, size);
  const result: string[] = [];
  let line = '';
  for (const word of text.split(/\s+/u)) {
    const candidate = line ? line + ' ' + word : word;
    if (measure(candidate) <= width) {
      line = candidate;
      continue;
    }
    if (line) result.push(line);
    line = '';
    if (measure(word) <= width) {
      line = word;
      continue;
    }
    for (const letter of word) {
      if (measure(line + letter) > width) {
        result.push(line);
        line = '';
      }
      line += letter;
    }
  }
  result.push(line);
  return result;
}

export async function makePdf(
  d: LegalDocument,
  lang: Language,
  signature?: string,
  fontFiles?: ArrayBuffer[],
) {
  const doc = await PDFDocument.create();
  doc.setTitle(d.title);
  doc.setAuthor('OzimizGO');
  doc.registerFontkit(fontkit);
  const [regular, bold] = await Promise.all(
    (fontFiles ?? await loadFonts()).map((file) => doc.embedFont(file.slice(0), { subset: true })),
  );
  const chars = [regular, bold].map((font) => new Set(font.getCharacterSet()));
  const [width, height] = PageSizes.A4;
  const left = 71, right = 57, top = height - 68, bottom = 63;
  let page = doc.addPage(PageSizes.A4), y = top;
  const ensure = (needed: number) => {
    if (y - needed < bottom) {
      page = doc.addPage(PageSizes.A4);
      y = top;
    }
  };
  const ink = signature && d.signature.trim() && !d.translation ? await doc.embedPng(signature) : null;
  const blocks = paragraphs(d, lang).map((part) => {
    const strong = part.title || part.heading;
    const font = strong ? bold : regular;
    const size = part.title ? 15 : 13, spacing = part.title ? 21 : 18;
    const content = part.text.normalize('NFC').replace(/[\u200B-\u200F\uFEFF\u00ad]/g, '').replace(
      /\s+/g,
      ' ',
    );
    if ([...content].some((c) => !chars[strong ? 1 : 0].has(c.codePointAt(0)!))) throw Error('font');
    const available = width - left - right - (part.align === 'right' ? 165 : part.indent ? 28 : 0);
    const wrapped = lines(content, font, size, available);
    const image = part.sign ? ink : null;
    const extra = image ? 48 : 0;
    const gap = part.title ? 16 : part.heading ? 9 : 0;
    const after = part.align === 'right' ? 1 : 5;
    const extent = gap + extra + spacing * wrapped.length + after;
    return { part, font, size, spacing, wrapped, image, extra, gap, after, extent, strong };
  });
  // Keep the closing lines together. Bring a short attachment list or the last
  // request with them when possible instead of isolating a signature on page 2.
  let closing = blocks.findIndex(({ part }) => part.date || part.sign);
  let reserve = closing < 0 ? 0 : blocks.slice(closing).reduce((sum, b) => sum + b.extent, 0);
  if (closing > 0 && reserve < (top - bottom) / 3) {
    const cap = (top - bottom) / 3;
    do {
      const previous = blocks[closing - 1];
      if (reserve + previous.extent > cap) break;
      reserve += previous.extent;
      closing--;
      if (!previous.part.enclosure) break;
    } while (closing > 0);
    if (closing > 0 && blocks[closing - 1].part.heading) reserve += blocks[--closing].extent;
  }
  for (const [j, block] of blocks.entries()) {
    const { part, font, size, spacing, wrapped, image, extra, gap, after, strong } = block;
    if (j === closing && reserve <= top - bottom) ensure(reserve);
    ensure(gap + extra + spacing * Math.min(wrapped.length, 2) + (strong ? 38 : 0));
    y -= gap;
    if (image) {
      const dims = image.scaleToFit(155, 44);
      page.drawImage(image, { x: left, y: y - 38, ...dims });
      y -= extra;
    }
    wrapped.forEach((line, i) => {
      ensure(spacing);
      const w = font.widthOfTextAtSize(line, size);
      const x = part.align === 'right'
        ? width - right - w
        : part.align === 'center'
        ? (width - w) / 2
        : left + (part.indent && !i ? 28 : 0);
      if (line) page.drawText(line, { font, size, x, y, color: rgb(0.06, 0.07, 0.09) });
      y -= spacing;
    });
    y -= after;
  }
  doc.getPages().forEach((p, i) => {
    const number = (i + 1) + ' / ' + doc.getPageCount();
    p.drawText(number, {
      x: (width - regular.widthOfTextAtSize(number, 10)) / 2,
      y: 31,
      size: 10,
      font: regular,
    });
  });
  return new Blob([await doc.save() as BlobPart], { type: 'application/pdf' });
}
