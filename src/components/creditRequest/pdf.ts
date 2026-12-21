import fontkit from '@pdf-lib/fontkit';
import { PDFDocument, degrees, rgb, type PDFFont } from 'pdf-lib';
import { color, layout, paper, printable, type FaceName, type Fonts } from './layout';
import {
  legacy,
  requiredFields,
  validField,
  type Details,
  type Field,
  type LetterLanguage,
  type Selection,
} from './letter';

export { layout, loadFonts, makeFonts, paper, printable } from './layout';

export function fieldIssue(data: Details, key: Field, fonts?: Fonts) {
  const text = data[key] ?? '';
  if (!validField(key, text)) return 'invalid';
  if (key === 'expected' && data.reported && Number(data.reported) === Number(text)) return 'same';
  if (key === 'reportDate' && data.date && text > data.date) return 'future';
  if (fonts && !printable(text, fonts)) return 'glyph';
}

const { width, height } = paper;
function tone(name: keyof typeof color) {
  const n = parseInt(color[name].slice(1), 16);
  return rgb((n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
}

async function blankPDF() {
  const response = await fetch('/credit/request-kk.pdf');
  if (!response.ok) throw new Error('Template unavailable');
  return response.arrayBuffer();
}

export async function signedLetter(
  data: Details,
  language: LetterLanguage,
  signature: string,
  fonts: Fonts,
  selection: Selection = legacy,
  getBlank: () => Promise<ArrayBuffer> = blankPDF,
) {
  if (!signature || requiredFields(selection.template).some((key) => fieldIssue(data, key, fonts)))
    throw new Error('Incomplete request');
  const sheets = layout(data, language, fonts, selection);
  const placed = sheets[0].background !== undefined;
  const pdf = placed ? await PDFDocument.load(await getBlank()) : await PDFDocument.create();
  if (placed && pdf.getPageCount() !== 2) throw new Error('Unexpected template');
  pdf.registerFontkit(fontkit);
  const faces: Partial<Record<FaceName, PDFFont>> = {};
  for (const face of new Set(sheets.flatMap((s) => s.lines.map((l) => l.face)))) {
    faces[face] = await pdf.embedFont(fonts[face].bytes, { subset: true });
  }
  const ink = await pdf.embedPng(signature);
  pdf.setTitle(language === 'kk' ? 'Кредит бойынша өтініш' : 'Заявление по кредиту');
  for (const [i, sheet] of sheets.entries()) {
    const page = placed ? pdf.getPage(i) : pdf.addPage([width, height]);
    for (const box of sheet.boxes)
      page.drawRectangle({
        x: box.x,
        y: height - box.y - box.h,
        width: box.w,
        height: box.h,
        color: tone(box.tone),
      });
    for (const row of sheet.lines) {
      page.drawText(row.text, {
        x: row.x,
        y: height - row.y,
        size: row.size,
        font: faces[row.face]!,
        ySkew: degrees(row.italic ? 12 : 0),
        color: tone(row.tone),
      });
    }
    if (sheet.signature) {
      const { x, y, width: span, printed } = sheet.signature;
      if (!printed)
        page.drawLine({
          start: { x, y: height - y },
          end: { x: x + span, y: height - y },
          thickness: 0.65,
        });
      page.drawImage(ink, { x, y: height - y - 4, width: span, height: span * 0.4 });
    }
  }
  return pdf.save();
}
