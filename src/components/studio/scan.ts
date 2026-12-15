import { recognize } from '../editor/textCopy';
import { colours, defaults, makeCanvas, type Line, type Sheet } from './model';

export async function recogniseWords(sheet: Sheet, languages: string, signal: AbortSignal) {
  const lines: Line[] = [];
  const measure = makeCanvas(1,1).getContext('2d')!;
  measure.font = '100px Arial';
  await recognize([sheet], languages, signal, () => {}, word => {
    const { x0, x1, y0, y1 } = word.bbox, h = y1 - y0;
    if (!word.text.trim() || x1 <= x0 || h < 1) return;
    const metrics = measure.measureText(word.text.trim());
    const ink = metrics.actualBoundingBoxAscent + metrics.actualBoundingBoxDescent;
    const size = ink > 0 ? h * 100 / ink : h * 1.25;
    const baseline = ink > 0 ? y0 + metrics.actualBoundingBoxAscent * size / 100 : y1;
    lines.push(colours(sheet.canvas, {
      ...defaults, kind: 'scan', text: word.text.trim(), id: sheet.pageNum + ':s' + lines.length,
      x: x0, y: baseline, width: x1 - x0, font: 'Arial', size, bounds: [x0, y0, x1 - x0, h],
    }));
  });
  return lines;
}
