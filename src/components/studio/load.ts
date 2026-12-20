import { pdfjsLib } from '@/utils/pdfjsLoader';
import { detectKind } from '@/utils/documentLoader';
import { compact } from './streams';
import { openPdf } from './native';
import { colours, defaults, makeCanvas, type Line, type Sheet, type Source } from './model';

async function pdfSource(file: File): Promise<Source> {
  const task = openPdf(await file.arrayBuffer());
  const sheets: Sheet[] = [];
  const release = () => { void task.destroy().catch(() => {}); };
  try {
    const pdf = await task.promise;
    for (let n = 1; n <= pdf.numPages; n++) {
      const page = await pdf.getPage(n);
      if (pdf.numPages > 500) throw Error('PAGE_SIZE');
      const basic = page.getViewport({ scale: 1 });
      const units = Math.min(2.5, Math.sqrt(Math.min(10e6, 95e6 / pdf.numPages) / (basic.width * basic.height)));
      const viewport = page.getViewport({ scale: units });
      const canvas = makeCanvas(viewport.width, viewport.height);
      await page.render({ canvas, canvasContext: canvas.getContext('2d', { willReadFrequently: true })!, viewport }).promise;
      const content = await page.getTextContent();
      const operators = await page.getOperatorList();
      const ops: string[] = [];
      operators.fnArray.forEach((fn: number, i: number) => {
        if (fn !== pdfjsLib.OPS.showText) return;
        const chars = operators.argsArray[i]?.[0] || [];
        if (!Array.isArray(chars)) return;
        ops.push(compact(chars.map((g: { unicode?: string }) => g?.unicode ?? '').join('')));
      });
      const lines: Line[] = [];
      for (const item of content.items) {
        if (!('str' in item) || !item.str.trim()) continue;
        const [a, b, c, d, x, y] = pdfjsLib.Util.transform(viewport.transform, item.transform);
        const size = Math.hypot(c, d);
        if (a <= 0 || Math.abs(b) > .03 * a || size < 1 || item.width <= 0) continue;
        const style = content.styles[item.fontName];
        const meta = page.commonObjs.has(item.fontName) ? page.commonObjs.get(item.fontName) : null;
        const name = String(meta?.name || style?.fontFamily || '');
        const font = /mono|Courier/i.test(name) ? 'Courier New' : /Times|Cambria|Georgia|^serif$/i.test(name) ? 'Times New Roman' : 'Arial';
        const line: Line = {
          ...defaults, id: n + ':p' + lines.length, kind: 'pdf', text: item.str,
          font, size, x, y, width: item.width * viewport.scale,
          bold: !!meta?.bold || /bold|black/i.test(name), italic: !!meta?.italic || /italic|oblique/i.test(name),
        };
        const last = lines[lines.length - 1];
        const gap = last ? line.x - last.x - last.width : 0;
        if (last && Math.abs(last.y - y) < size * .08 && gap >= -size * .08 && gap < size * .45 &&
            last.font === font && last.bold === line.bold && last.italic === line.italic && Math.abs(last.size - size) < .1) {
          if (gap > size * .13 && !/\s$/.test(last.text) && !/^\s/.test(line.text)) last.text += ' ';
          last.text += line.text;
          last.width = x + line.width - last.x;
        } else lines.push(line);
      }
      lines.forEach(l => colours(canvas, l));
      // Render the same page without glyphs. Backgrounds, rules, seals, paths
      // and pictures survive edits, including on tinted paper.
      let clean: Promise<HTMLCanvasElement> | undefined;
      const withoutGlyphs = async () => {
        const ops = await page.getOperatorList();
        const textOps = new Set<number>([pdfjsLib.OPS.showText, pdfjsLib.OPS.showSpacedText,
          pdfjsLib.OPS.nextLineShowText, pdfjsLib.OPS.nextLineSetSpacingShowText]);
        const blank = makeCanvas(canvas.width, canvas.height);
        await page.render({ canvas: blank, canvasContext: blank.getContext('2d')!, viewport,
          operationsFilter: (i: number) => !textOps.has(ops.fnArray[i]) }).promise;
        return blank;
      };
      sheets.push({ canvas, width: canvas.width, height: canvas.height, pageNum: n, units, lines, ops,
        async detail(width, signal) {
          const ratio = Math.min(width / basic.width, Math.sqrt(14e6 / (basic.width * basic.height)));
          const view = page.getViewport({ scale: ratio });
          const target = makeCanvas(view.width, view.height);
          const render = page.render({ canvas: target, canvasContext: target.getContext('2d')!, viewport: view });
          signal.addEventListener('abort', () => render.cancel(), { once: true });
          await render.promise;
          return target;
        },
        background: () => clean ??= withoutGlyphs().catch(e => { clean = undefined; throw e; }) });
    }
    return { sheets, release, file };
  } catch (e) { release(); throw e; }
}

export async function openSource(file: File): Promise<Source> {
  const kind = detectKind(file);
  if (kind === 'pdf') return pdfSource(file);
  if (kind === 'image') {
    const url = URL.createObjectURL(file);
    try {
      const image = new Image();
      image.src = url;
      await image.decode();
      const width = image.naturalWidth, height = image.naturalHeight;
      const canvas = makeCanvas(width, height);
      canvas.getContext('2d', { willReadFrequently: true })!.drawImage(image, 0, 0);
      return { file, sheets: [{ pageNum: 1, width, height, canvas, lines: [], units: width / 595 }] };
    } finally { URL.revokeObjectURL(url); }
  }
  const { officePages } = await import('./office');
  return { file, sheets: await officePages(file, kind === 'docx') };
}
