import { PDFDocument } from 'pdf-lib';
import { paint, type Changes, type Source, type Sheet } from './model';
import { nativeBase } from './native';
import { drawChanges } from './pdfText';

export async function savePdf(source: Source, edits: Changes) {
  const { file, sheets } = source;
  const pdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
  if (pdf && !Object.keys(edits).length) return file;
  const input = pdf ? await PDFDocument.load(await file.arrayBuffer(), { updateMetadata: false }).catch(() => null) : null;
  const output = await PDFDocument.create();
  const changes = Object.values(edits);
  for (const sheet of sheets) {
    const items = changes.filter(c => c.page === sheet.pageNum);
    if (input && !items.length) {
      output.addPage((await output.copyPages(input, [sheet.pageNum - 1]))[0]);
      continue;
    }
    const erasures = Object.fromEntries(items.map(c => [c.after.id, { ...c, after: { ...c.after, text: '' } }]));
    const base = await paint(sheet, erasures);
    const keep = input && await nativeBase(input, sheet, items, base);
    const page = keep ? output.addPage((await output.copyPages(input!, [sheet.pageNum - 1]))[0])
      : output.addPage([sheet.width / sheet.units, sheet.height / sheet.units]);
    if (!keep) {
      const img = await output.embedPng(base.toDataURL('image/png'));
      page.drawImage(img, { x: 0, y: 0, width: page.getWidth(), height: page.getHeight() });
    }
    await drawChanges(output, page, sheet, items);
  }
  return new File([new Uint8Array(await output.save())], file.name.replace(/\.[^.]+$/, '') + '-edited.pdf', { type: 'application/pdf' });
}

export async function saveImage(sheet: Sheet, changes: Changes, name: string, format: 'png' | 'jpg') {
  const canvas = await paint(sheet, changes);
  if (format === 'jpg') {
    const ctx = canvas.getContext('2d')!;
    // Composite transparency on a copy, keeping the original image immutable.
    const copy = document.createElement('canvas');
    copy.width = canvas.width; copy.height = canvas.height;
    const out = copy.getContext('2d')!;
    out.fillStyle = '#ffffff'; out.fillRect(0,0,copy.width,copy.height); out.drawImage(ctx.canvas,0,0);
    return imageFile(copy, name, sheet.pageNum, format);
  }
  return imageFile(canvas, name, sheet.pageNum, format);
}

function imageFile(canvas: HTMLCanvasElement, name: string, page: number, format: string) {
  const mime = format === 'png' ? 'image/png' : 'image/jpeg';
  return new Promise<File>((resolve,reject) => canvas.toBlob(blob => blob ?
    resolve(new File([blob], name.replace(/\.[^.]+$/, '') + '-' + page + '.' + format, { type: mime })) : reject(Error('EXPORT')), mime, .98));
}
