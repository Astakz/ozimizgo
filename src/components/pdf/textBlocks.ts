import type { WebViewerInstance } from '@pdftron/webviewer';

export interface Span {
  text: string;
  paragraphIndex: number;
  fontFamily?: string;
  fontSize?: string;
  fontWeight?: string;
  fontStyle?: string;
  color?: string;
  underlineStart?: number;
  underlineEnd?: number;
}
export type Paragraph = Span[];
export type Format = Partial<Pick<Span, 'fontFamily' | 'fontSize' | 'fontWeight' | 'fontStyle' | 'color'>>;
export const plainText = (row: Paragraph) => row.map(span => span.text).join('');

export function paragraphs(spans: Span[]): Paragraph[] {
  const result: Paragraph[] = [];
  for (const span of spans) {
    if (typeof span.text !== 'string') throw new Error('INVALID_CONTENT');
    const last = result[result.length - 1];
    if (last && last[0].paragraphIndex === span.paragraphIndex) last.push({ ...span });
    else result.push([{ ...span }]);
  }
  if (!result.length) throw new Error('EMPTY_BLOCK');
  return result;
}

// Same UTF-16 offsets as textarea.selectionStart and selectionEnd.
function slice(row: Paragraph, from: number, to: number) {
  const parts: Paragraph = [];
  let pos = 0;
  for (const span of row) {
    const a = Math.max(0, from - pos), b = Math.min(span.text.length, to - pos);
    if (a < b) {
      const part = { ...span, text: span.text.slice(a, b) };
      if (span.underlineStart != null && span.underlineEnd != null && (a || b < span.text.length)) {
        const start = Math.max(span.underlineStart, a), end = Math.min(span.underlineEnd, b);
        if (start < end) { part.underlineStart = start - a; part.underlineEnd = end - a; }
        else { delete part.underlineStart; delete part.underlineEnd; }
      }
      parts.push(part);
    }
    pos += span.text.length;
  }
  return parts;
}

export function restyle(row: Paragraph, start: number, end: number, format: Format) {
  if (start === end) return row.map(s => ({ ...s, ...format }));
  return [...slice(row, 0, start), ...slice(row, start, end).map(s => ({ ...s, ...format })), ...slice(row, end, Infinity)];
}

// Keep unaffected characters in their original font runs, including on paste.
export function editParagraph(row: Paragraph, value: string): Paragraph {
  const old = plainText(row);
  if (old === value) return row;
  let start = 0, tail = 0;
  const limit = Math.min(value.length, old.length);
  while (start < limit && old[start] === value[start]) start++;
  if (start && /[\uD800-\uDBFF]/.test(old[start - 1])) start--;
  while (tail < limit - start && old[old.length - 1 - tail] === value[value.length - 1 - tail]) tail++;
  if (tail && /[\uDC00-\uDFFF]/.test(old[old.length - tail])) tail--;
  const before = slice(row, 0, start), after = slice(row, old.length - tail, Infinity);
  const inserted = value.slice(start, value.length - tail);
  const template = start < old.length - tail ? slice(row, start, start + 1)[0] : before[before.length - 1] || after[0];
  if (inserted || !value) {
    const part = { ...(template || row[0]), text: inserted };
    delete part.underlineStart;
    delete part.underlineEnd;
    before.push(part);
  }
  const result: Span[] = [];
  for (const part of [...before, ...after]) {
    const prev = result[result.length - 1];
    if (prev && prev.underlineStart == null && JSON.stringify({ ...prev, text: '' }) === JSON.stringify({ ...part, text: '' })) {
      prev.text += part.text;
    } else result.push(part);
  }
  return result;
}

export function packParagraphs(groups: Paragraph[], base: number) {
  const output: Span[] = [];
  let index = base;
  for (const group of groups) {
    for (const span of group) {
      span.text.split(/\r\n?|\n/).forEach((text, i) => {
        if (i) index++;
        output.push({ ...span, text, paragraphIndex: index });
      });
    }
    index++;
  }
  return output;
}

export type Box = ReturnType<WebViewerInstance['Core']['annotationManager']['getAnnotationsList']>[number];
export function textBoxes(sdk: WebViewerInstance) {
  const { annotationManager, documentViewer, ContentEdit } = sdk.Core;
  const selected = annotationManager.getSelectedAnnotations();
  const page = documentViewer.getCurrentPage();
  const boxes = annotationManager.getAnnotationsList().filter(box =>
    box.PageNumber === page && box.isContentEditPlaceholder?.() &&
    ContentEdit?.Types?.TEXT != null && box.getContentEditType?.() === (ContentEdit.Types.TEXT as unknown as string)
  ).sort((a, b) => a.Y - b.Y || a.X - b.X);
  return { boxes, index: Math.max(0, boxes.findIndex(box => selected.includes(box))) };
}

// WebViewer 12.x exposes these operations through the iframe's ContentEdit API.
interface ContentAPI {
  getContent(box: Box): Promise<{ spanObjects: Span[] }>;
  setContent(box: Box, spans: Span[], inherit: boolean): Promise<void>;
  getContentEditingFonts(): Promise<string[]> | string[];
  addNewParagraph(text: string, options: {
    pageNumber: number; position: { left: number; top: number; right: number; bottom: number };
    font?: string; fontSize: string; isAddingHTMLContent: boolean;
  }): Promise<void>;
}
export function textApi(sdk: WebViewerInstance) {
  return sdk.Core.ContentEdit as unknown as ContentAPI;
}

export async function addText(sdk: WebViewerInstance, value: string, font: string, size: string, x: number, y: number) {
  const { documentViewer: viewer } = sdk.Core;
  const pageNumber = viewer.getCurrentPage();
  const { width, height } = viewer.getDocument().getPageInfo(pageNumber);
  const left = width * x / 100, top = height * (1 - y / 100);
  const right = Math.min(width - 4, left + width * .65);
  const bottom = Math.max(4, top - Math.max(36, Number(size) * 1.6 * value.split('\n').length));
  if (right - left < 21 || top - bottom < 11) throw new Error('OUT_OF_PAGE');
  await textApi(sdk).addNewParagraph(value, {
    pageNumber, position: { left, top, right, bottom }, font: font || undefined,
    fontSize: size, isAddingHTMLContent: false,
  });
}
