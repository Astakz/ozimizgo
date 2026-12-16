import JSZip from 'jszip';
import { maxChars, type SourceFile } from '../../../supabase/functions/legal-case/schema';

// Limit inflated OOXML before passing it to the workbook decoder.
function checkSize(entry: JSZip.JSZipObject, remaining: number) {
  return new Promise<number>((resolve, reject) => {
    let size = 0;
    // JSZip exposes this on ZipObject, but omits it from the public declaration.
    const chunks = (entry as JSZip.JSZipObject & {
      internalStream(type: 'uint8array'): JSZip.JSZipStreamHelper<Uint8Array>;
    }).internalStream('uint8array');
    chunks.on('data', (bytes) => {
      size += bytes.length;
      if (size > remaining) {
        chunks.pause();
        reject(Error('size'));
      }
    }).on('end', () => resolve(size)).on('error', reject).resume();
  });
}

export async function sheetText(bytes: ArrayBuffer, signal: AbortSignal) {
  const zip = await JSZip.loadAsync(bytes);
  if (!zip.file('xl/workbook.xml')) throw Error('unreadable');
  const entries = Object.values(zip.files);
  if (entries.length > 1400) throw Error('size');
  let budget = 20_000_000;
  for (const entry of entries) {
    signal.throwIfAborted();
    if (!entry.dir) budget -= await checkSize(entry, budget);
  }
  const { read, utils } = await import('xlsx');
  const data = read(bytes, {
    type: 'array',
    cellHTML: false,
    cellFormula: true,
    cellStyles: true,
    bookVBA: false,
    cellText: true,
  });
  if (data.SheetNames.length > 300) throw Error('size');
  const pages: SourceFile['pages'] = [];
  let used = 0;
  for (const [i, name] of data.SheetNames.entries()) {
    signal.throwIfAborted();
    if (data.Workbook?.Sheets?.[i]?.Hidden) continue;
    const sheet = data.Sheets[name];
    // Work with materialized cells rather than allocating a possibly inflated !ref range.
    const cells: string[] = [];
    for (const key of Object.keys(sheet)) {
      if (!/^[A-Z]{1,3}\d+$/.test(key)) continue;
      const cell = sheet[key];
      const pos = utils.decode_cell(key);
      if (sheet['!rows']?.[pos.r]?.hidden || sheet['!cols']?.[pos.c]?.hidden) continue;
      const val = cell.w ?? (cell.v == null ? '' : String(cell.v));
      if (!val && cell.f) throw Error('unreadable');
      if (!val) continue;
      const line = key + ' · ' + val;
      used += line.length + 1;
      if (used > maxChars) throw Error('size');
      cells.push(line);
    }
    if (cells.length) pages.push({ part: i + 1, method: 'docx', text: name + '\n' + cells.join('\n') });
  }
  return pages;
}
