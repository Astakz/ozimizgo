import { PDFDocument, type PDFFont, type PDFPage, rgb } from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';
import type { Locale, Lookup } from '../../../supabase/functions/debtor-registry/tekser';
import { copy } from './copy';
import { displayDate, recordFields, totalDebt, travelStatus } from './display';

// Generate a searchable document locally, using only the last four digits.
export async function makeReport(result: Lookup, lang: Locale, kind: 'iin' | 'bin', suffix: string) {
  const pdf = await PDFDocument.create(), t = copy[lang];
  pdf.registerFontkit(fontkit);
  const font = async (face: string) => {
    const res = await fetch('/fonts/report/' + face + '.ttf', { credentials: 'omit', redirect: 'error' });
    if (!res.ok) throw Error('font');
    return pdf.embedFont(await res.arrayBuffer());
  };
  const [regular, bold] = await Promise.all([font('Regular'), font('Bold')]);
  const blue = rgb(.07, .32, .78),
    ink = rgb(.05, .12, .23),
    muted = rgb(.3, .38, .48),
    line = rgb(.86, .9, .96);
  let page: PDFPage, y = 0;
  const title = result.state === 'records' ? t.results : t.empty;
  pdf.setTitle('OzimizGO · ' + t.registry);
  pdf.setAuthor('OzimizGO');
  function next() {
    page = pdf.addPage([595, 842]);
    y = 754;
    page.drawText('OzimizGO', { font: bold, size: 17, x: 40, y: 789, color: blue });
    page.drawText('eGov SR.14    /    ' + displayDate(result.asOf, lang, true) + '  UTC+5', {
      font: regular,
      size: 10,
      x: 315,
      y: 792,
      color: muted,
    });
    for (const pos of [776, 49]) {
      page.drawLine({ start: { x: 40, y: pos }, end: { x: 555, y: pos }, color: line, thickness: 1 });
    }
    page.drawText(t.registry + '    ·    egov.kz    /    aisoip.adilet.gov.kz', {
      font: regular,
      size: 9,
      x: 40,
      y: 31,
      color: muted,
    });
    page.drawText(String(pdf.getPageCount()), { font: bold, size: 10, x: 525, y: 31, color: blue });
  }
  function write(str: string, font: PDFFont = regular, size = 11, color = ink, x = 40) {
    let text = '';
    const flush = () => {
      if (y < 67) next();
      page.drawText(text, { font, size, color, x, y });
      y -= size * 1.45;
      text = '';
    };
    const width = (v: string) => font.widthOfTextAtSize(v, size);
    for (const word of str.replace(/\s+/g, ' ').trim().split(' ')) {
      const candidate = (text ? text + ' ' : '') + word;
      if (width(candidate) <= 550 - x) {
        text = candidate;
        continue;
      }
      if (text) flush();
      for (const c of word) {
        if (width(text + c) > 550 - x) flush();
        text += c;
      }
    }
    if (text) flush();
  }
  next();
  write(title, bold, 18);
  write(t[kind] + ' •••• ' + suffix.slice(-4), regular, 11, muted);
  if (result.requestNumber) write(t.requestId + '   ' + result.requestNumber, regular, 10, muted);
  y -= 10;
  if (result.state === 'records') {
    write(t.debt + '    ' + (totalDebt(result) ?? t.missingTotal), bold, 13, blue);
    write(t.travel + '    ' + travelStatus(result, lang), bold, 11);
    write(t.entries + ' ' + result.rows.length + ' ' + t.of + ' ' + result.total);
    write(t.notice, regular, 10, muted);
  } else write(t.emptyHint, regular, 11, muted);
  write(t.infoText, regular, 10, muted);
  for (const [i, row] of result.rows.entries()) {
    if (y < 157) next();
    y -= 16;
    write((i + 1) + '   /   № ' + row.number, bold, 13, blue);
    for (const [label, value] of recordFields(row, lang).slice(1)) {
      if (y < 95) next();
      write(label, bold, 9, muted);
      write(value, regular, 11);
      y -= 4;
    }
  }
  return pdf.save();
}
