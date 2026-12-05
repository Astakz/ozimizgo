import mammoth from 'mammoth';
import DOMPurify from 'dompurify';
import { loadPdf } from './pdfjsLoader';
import { escapeText, pdfRunsToHtml, type PdfTextRun } from './editorModel';
import { Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell, ImageRun, Header, WidthType, AlignmentType, ShadingType, LevelFormat } from 'docx';
import html2canvas from 'html2canvas';
import { jsPDF } from 'jspdf';

export async function importEditable(file: File): Promise<string> {
  if (/\.docx$/i.test(file.name)) {
    const holder = document.createElement('div');
    holder.style.cssText = 'position:fixed;left:-10000px;top:0;width:794px';
    document.body.appendChild(holder);
    try {
      const { renderAsync } = await import('docx-preview');
      await renderAsync(await file.arrayBuffer(), holder, undefined, { inWrapper: false, useBase64URL: true, renderHeaders: false, renderFooters: false, ignoreLastRenderedPageBreak: false });
      const articles = Array.from(holder.querySelectorAll<HTMLElement>('section.docx > article'));
      const html = articles.map(article => {
        for (const el of Array.from(article.querySelectorAll<HTMLElement>('p,span,td,th'))) {
          const css = getComputedStyle(el);
          if (el.tagName === 'SPAN') {
            el.style.fontFamily = css.fontFamily; el.style.fontSize = css.fontSize;
            el.style.fontWeight = css.fontWeight; el.style.fontStyle = css.fontStyle;
            el.style.color = css.color; el.style.textDecoration = css.textDecoration;
          } else if (el.tagName === 'P') {
            el.style.textAlign = css.textAlign; el.style.marginBottom = css.marginBottom;
            el.style.textIndent = css.textIndent;
          }
        }
        return `<section data-editor-page="true">${DOMPurify.sanitize(article.innerHTML, { ADD_ATTR: ['style'] }) || '<p></p>'}</section>`;
      }).join('');
      if (html) return html;
    } catch { /* Fall back to semantic DOCX import when layout rendering fails. */ }
    finally { holder.remove(); }
    const result = await mammoth.convertToHtml({ arrayBuffer: await file.arrayBuffer() }, { styleMap: ['u => u'] });
    return `<section data-editor-page="true">${DOMPurify.sanitize(result.value, { ADD_ATTR: ['style'] }) || '<p></p>'}</section>`;
  }
  const pdf = await loadPdf(await file.arrayBuffer());
  const pages: string[] = [];
  let textCount = 0;
  try {
    for (let i = 1; i <= pdf.numPages; i++) {
      const page = await pdf.getPage(i);
      const content = await page.getTextContent();
      const runs = content.items.filter((item): item is typeof item & PdfTextRun => 'str' in item);
      const html = pdfRunsToHtml(runs);
      textCount += runs.filter(r => r.str.trim()).length;
      pages.push(`<section data-editor-page="true">${html || '<p></p>'}</section>`);
    }
  } finally { pdf.cleanup(); }
  if (!textCount) throw new Error('SCANNED_PDF');
  return pages.join('');
}

export async function editorPdf(root: HTMLElement): Promise<Blob> {
  await document.fonts.ready;
  const sections = Array.from(root.querySelectorAll<HTMLElement>('[data-editor-page]'));
  const pdf = new jsPDF({ unit: 'mm', format: 'a4', compress: true });
  let count = 0;
  for (const section of sections) {
    const clone = section.cloneNode(true) as HTMLElement;
    clone.classList.add('editor-export');
    clone.style.width = '794px';
    const holder = document.createElement('div');
    holder.className = 'document-editor';
    holder.style.cssText = 'position:fixed;left:-10000px;top:0;width:794px';
    holder.appendChild(clone);
    document.body.appendChild(holder);
    try {
      await Promise.all(Array.from(clone.querySelectorAll('img')).map(img => img.decode().catch(() => undefined)));
      const canvas = await html2canvas(clone, { scale: 2, useCORS: true, logging: false });
      const pageHeight = Math.round(canvas.width * 297 / 210);
      // Prefer block boundaries to avoid cutting a paragraph or table row in half.
      const origin = clone.getBoundingClientRect().top;
      const boundaries = Array.from(clone.querySelectorAll('p,h1,h2,h3,li,tr,img')).map(el => Math.round((el.getBoundingClientRect().bottom - origin) * 2));
      let offset = 0;
      while (offset < canvas.height) {
        const limit = Math.min(offset + pageHeight, canvas.height);
        const candidates = boundaries.filter(y => y > offset + pageHeight * 0.5 && y <= limit);
        const end = limit === canvas.height ? limit : candidates.at(-1) || limit;
        const slice = document.createElement('canvas');
        slice.width = canvas.width; slice.height = pageHeight;
        const ctx = slice.getContext('2d');
        if (!ctx) throw new Error('Canvas unavailable');
        ctx.fillStyle = getComputedStyle(clone).backgroundColor;
        ctx.fillRect(0, 0, slice.width, slice.height);
        ctx.drawImage(canvas, 0, offset, canvas.width, end - offset, 0, 0, canvas.width, end - offset);
        if (count++) pdf.addPage();
        pdf.addImage(slice.toDataURL('image/png'), 'PNG', 0, 0, 210, 297);
        offset = end;
      }
    } finally { holder.remove(); }
  }
  return pdf.output('blob');
}

function runs(node: Node, inherited: Record<string, string | boolean | number> = {}): TextRun[] {
  if (node.nodeType === Node.TEXT_NODE) return [new TextRun({ text: node.textContent || '', ...inherited })];
  if (!(node instanceof HTMLElement)) return [];
  const style = { ...inherited };
  if (['STRONG', 'B'].includes(node.tagName)) style.bold = true;
  if (['EM', 'I'].includes(node.tagName)) style.italics = true;
  if (node.tagName === 'U') style.underline = true;
  if (node.style.fontFamily) style.font = node.style.fontFamily.replace(/['"]/g, '').split(',')[0];
  if (node.style.fontSize) style.size = Math.round(parseFloat(node.style.fontSize) * (node.style.fontSize.endsWith('px') ? 1.5 : 2));
  if (node.style.color) {
    const match = node.style.color.match(/\d+/g);
    if (match?.length === 3) style.color = match.map(v => Number(v).toString(16).padStart(2, '0')).join('');
  }
  if (node.tagName === 'BR') return [new TextRun({ break: 1 })];
  // docx uses an underline configuration rather than a boolean.
  const normalized: any = { ...style, ...(style.underline ? { underline: {} } : {}) };
  return Array.from(node.childNodes).flatMap(child => runs(child, normalized));
}
async function blocks(parent: HTMLElement, width = 9026): Promise<(Paragraph | Table)[]> {
  const result: (Paragraph | Table)[] = [];
  for (const el of Array.from(parent.children)) {
    if (!(el instanceof HTMLElement)) continue;
    if (el.tagName === 'TABLE') {
      const rows = Array.from(el.querySelectorAll('tr'));
      const columns = Math.max(1, ...rows.map(r => r.children.length));
      const widths = Array.from({ length: columns }, (_, i) => Math.floor(width / columns) + (i === columns - 1 ? width % columns : 0));
      result.push(new Table({ width: { size: width, type: WidthType.DXA }, columnWidths: widths,
        rows: await Promise.all(rows.map(async row => new TableRow({ children: await Promise.all(Array.from(row.children).map(async (cell, i) => new TableCell({
          width: { size: widths[i] || widths[0], type: WidthType.DXA },
          margins: { top: 80, bottom: 80, left: 120, right: 120 },
          shading: { type: ShadingType.CLEAR, fill: cell.tagName === 'TH' ? 'EEEEEE' : 'FFFFFF' },
          children: await blocks(cell as HTMLElement, widths[i]) .then(items => items.length ? items : [new Paragraph({ children: runs(cell) })]),
        }))) }))) }));
    } else if (el.tagName === 'IMG') {
      const img = el as HTMLImageElement;
      await img.decode();
      const canvas = document.createElement('canvas');
      canvas.width = img.naturalWidth; canvas.height = img.naturalHeight;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas unavailable');
      ctx.drawImage(img, 0, 0);
      const imageWidth = Math.min(550, Number(img.getAttribute('width')) || img.naturalWidth);
      const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob(b => b ? resolve(b) : reject(new Error('Image unavailable')), 'image/png'));
      result.push(new Paragraph({ children: [new ImageRun({ type: 'png', data: await blob.arrayBuffer(), transformation: { width: imageWidth, height: imageWidth * img.naturalHeight / img.naturalWidth }, altText: { title: img.alt || 'Image', description: img.alt || 'Image', name: 'Image' } })] }));
    } else if (['UL', 'OL'].includes(el.tagName)) {
      for (const item of Array.from(el.children)) result.push(new Paragraph({ children: runs(item), numbering: { reference: el.tagName === 'UL' ? 'bullets' : 'numbers', level: 0 } }));
    } else if (['P', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'LI'].includes(el.tagName)) {
      const alignment = ({ left: AlignmentType.LEFT, center: AlignmentType.CENTER, right: AlignmentType.RIGHT, justify: AlignmentType.JUSTIFIED } as Record<string, typeof AlignmentType[keyof typeof AlignmentType]>)[el.style.textAlign] || AlignmentType.LEFT;
      result.push(new Paragraph({ children: runs(el, el.tagName.startsWith('H') ? { bold: true, size: 32 } : {}), alignment,
        spacing: { line: Math.round(Number(el.style.lineHeight || 1.8) * 240), after: Math.round(parseFloat(el.style.marginBottom || '8') * 15) },
        indent: { firstLine: Math.round(parseFloat(el.style.textIndent || '0') * 15) },
      }));
    } else result.push(...await blocks(el, width));
  }
  return result;
}
export async function editorDocx(root: HTMLElement): Promise<Blob> {
  const pages = Array.from(root.querySelectorAll<HTMLElement>('[data-editor-page]'));
  const sections = await Promise.all(pages.map(async page => ({
    properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: 1440, bottom: 1440, left: 1440, right: 1440 } } },
    children: await blocks(page),
  })));
  const doc = new Document({ styles: { default: { document: { run: { font: 'Times New Roman', size: 28 } } } },
    numbering: { config: [
      { reference: 'bullets', levels: [{ level: 0, format: LevelFormat.BULLET, text: '•', alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 720, hanging: 360 } } } }] },
      { reference: 'numbers', levels: [{ level: 0, format: LevelFormat.DECIMAL, text: '%1.', alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 720, hanging: 360 } } } }] },
    ] }, sections });
  return Packer.toBlob(doc);
}
export function sanitizeEditable(html: string): string { return DOMPurify.sanitize(html, { ADD_ATTR: ['data-editor-page', 'style'] }); }
