import { viewMatrix } from '@/utils/pdfExport';
import { concatTransformationMatrix, setTextRenderingMode, TextRenderingMode, pushGraphicsState, popGraphicsState, PDFDocument, PDFName, PDFHexString, beginText, endText, setFontAndSize, setTextMatrix, showText, type PDFPage } from 'pdf-lib';
import { makeCanvas, originalScale, setFont, type Change, type Sheet } from './model';

const code = (n: number) => n.toString(16).padStart(2, '0');
const unicode = (s: string) => s.split('').map(ch => ch.charCodeAt(0).toString(16).padStart(4, '0')).join('');

// Package the glyphs the browser actually displayed as a small, self-contained
// PDF Type 3 font with ToUnicode. No font downloads or WinAnsi substitutions.
async function makeFont(doc: PDFDocument, page: PDFPage, chars: string[], line: Change['after'], searchOnly: boolean) {
  const ctx = doc.context;
  const height = 96;
  const work = makeCanvas(height * 3, height * 2);
  const pen = work.getContext('2d')!;
  setFont(pen, { ...line, size: height });
  const procedures: Record<string, ReturnType<typeof ctx.register>> = {};
  const images: Record<string, ReturnType<typeof ctx.register>> = {};
  const widths: number[] = [];
  const names: string[] = [];
  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    const width = pen.measureText(ch).width * 1000 / height;
    const key = 'g' + (i + 1);
    names.push(key);
    widths.push(width);
    let stream = width.toFixed(4) + ' 0 d0\n';
    if (!searchOnly && ch.trim()) {
      pen.clearRect(0, 0, work.width, work.height);
      pen.fillText(ch, height / 2, height * 1.4);
      const image = await doc.embedPng(work.toDataURL('image/png'));
      images[key] = image.ref;
      stream += 'q 3000 0 0 2000 -500 -600 cm /' + key + ' Do Q';
    }
    procedures[key] = ctx.register(ctx.flateStream(stream));
  }
  const mappings = chars.map((ch,i) => '<' + code(i + 1) + '> <' + unicode(ch) + '>').join('\n');
  const cmap = [
    '/CIDInit /ProcSet findresource begin 12 dict begin begincmap',
    '/CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def',
    '/CMapName /LocalText def /CMapType 2 def',
    '1 begincodespacerange <00> <FF> endcodespacerange',
    chars.length + ' beginbfchar', mappings, 'endbfchar',
    'endcmap CMapName currentdict /CMap defineresource pop end end',
  ].join('\n');
  const font = ctx.register(ctx.obj({
    Type: 'Font', Subtype: 'Type3', FontBBox: [-500,-600,2500,1400], FontMatrix: [.001,0,0,.001,0,0],
    CharProcs: procedures, Resources: { XObject: images },
    Encoding: { Type: 'Encoding', Differences: [1,...names] },
    FirstChar: 1, LastChar: chars.length, Widths: widths, ToUnicode: ctx.register(ctx.flateStream(cmap)),
  }));
  return page.node.newFontDictionary('OzText', font);
}

export async function drawChanges(doc: PDFDocument, page: PDFPage, sheet: Sheet, items: Change[], searchOnly = false) {
  if (!items.length) return;
  const ctx = makeCanvas(1, 1).getContext('2d')!;
  const [a,b,c,d,e,f] = viewMatrix(page,sheet);
  // Text baselines point up in PDF, down in the preview.
  page.pushOperators(pushGraphicsState(),concatTransformationMatrix(a,b,-c,-d,e+c*sheet.height,f+d*sheet.height));
  const pool = new Map<string, { name: PDFName; chars: string[] }[]>();
  const key = (l: Change['after']) => JSON.stringify([l.font, l.bold, l.italic, l.color]);
  for (const { after } of items) {
    if (!after.text || pool.has(key(after))) continue;
    const letters = [...new Set(Array.from(items.filter(c => key(c.after) === key(after)).map(c => c.after.text).join('').replace(/[\r\n]/g, '')))];
    const fonts = [];
    for (let i = 0; i < letters.length; i += 96) {
      const chars = letters.slice(i, i + 96);
      fonts.push({ name: await makeFont(doc, page, chars, after, searchOnly), chars });
    }
    pool.set(key(after), fonts);
  }
  for (const { after, before } of items) {
    if (!after.text) continue;
    setFont(ctx, after);
    const h = after.size, stretch = originalScale(ctx, after, before);
    const fonts = pool.get(key(after))!;
    for (const [i, row] of after.text.split(/\r?\n/).entries()) {
      if (!row) continue;
      const y = sheet.height - after.y - h * 1.22 * i;
      const glyphs = Array.from(row);
      let from = 0;
      while (from < glyphs.length) {
        const font = fonts.find(f => f.chars.includes(glyphs[from]))!;
        let to = from, value = '';
        while (to < glyphs.length && font.chars.includes(glyphs[to])) value += code(1 + font.chars.indexOf(glyphs[to++]));
        const x = after.x + ctx.measureText(glyphs.slice(0,from).join('')).width * stretch;
        const raw = glyphs.slice(from, to).reduce((sum, ch) => sum + ctx.measureText(ch).width, 0);
        const fit = raw ? ctx.measureText(glyphs.slice(from, to).join('')).width / raw : 1;
        page.pushOperators(beginText(), setTextRenderingMode(searchOnly ? TextRenderingMode.Invisible : TextRenderingMode.Fill), setFontAndSize(font.name, h), setTextMatrix(stretch * fit, 0, 0, 1, x, y),
          showText(PDFHexString.of(value)), endText());
        from = to;
      }
    }
  }
  page.pushOperators(popGraphicsState());
}
