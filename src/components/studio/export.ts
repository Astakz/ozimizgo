import { PDFDocument } from 'pdf-lib';
import { paint, type Changes, type Source, type Sheet } from './model';
import { composePage, exportToPdf, stampSignatures } from '@/utils/pdfExport';
import type { PlacedSig } from '../documents/placement';
import { nativeBase } from './native';
import { renderWordEdits } from './wordFlow';
import { drawChanges } from './pdfText';

export async function savePdf(source: Source, edits: Changes, signatures: PlacedSig[] = []) {
  const { file, sheets } = source;
  const pdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
  const baseName = file.name.replace(/\.[^.]+$/, '');
  const name = baseName + (signatures.length ? '-signed.pdf' : '-edited.pdf');
  if (pdf && !Object.keys(edits).length) {
    if (!signatures.length) return file;
    const bytes = await exportToPdf(file, sheets, signatures);
    return new File([new Uint8Array(bytes)], name, { type: 'application/pdf' });
  }
  const input = pdf ? await PDFDocument.load(await file.arrayBuffer(), { updateMetadata: false }) : null;
  const changes = Object.values(edits);
  // Pure additions can use the original page tree, even on rotated pages.
  const append = input && changes.every(change => !change.before);
  const output = append ? input : await PDFDocument.create();
  for (const original of sheets) {
    const sheet = await renderWordEdits(original, edits);
    const items = changes.filter(c => c.page === sheet.pageNum && c.after.kind !== 'word');
    if (append) {
      await drawChanges(output, output.getPage(sheet.pageNum - 1), sheet, items);
      continue;
    }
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
      // Keep searchable text aligned to the exact rendered layout. Exclude
      // replaced/deleted rows and OCR guesses, which can differ from the image.
      const search = (sheet.wordRows ?? sheet.lines).filter(line => !edits[line.id] && line.kind !== 'scan' && line.text)
        .map(line => ({page:sheet.pageNum, before:line, after:line}));
      await drawChanges(output, page, sheet, search, true);
    }
    await drawChanges(output, page, sheet, items);
  }
  await stampSignatures(output, sheets, signatures);
  return new File([new Uint8Array(await output.save({ updateFieldAppearances: false }))], name, { type: 'application/pdf' });
}

export async function saveImage(sheet: Sheet, changes: Changes, name: string, format: 'png' | 'jpg', signatures: PlacedSig[] = []) {
  const raw = await paint(await renderWordEdits(sheet, changes), changes);
  const canvas = signatures.some(sig => sig.pageNum === sheet.pageNum) ?
    await composePage({ ...sheet, canvas: raw }, signatures) : raw;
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
