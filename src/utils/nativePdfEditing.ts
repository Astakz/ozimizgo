import type { WebViewerInstance } from '@pdftron/webviewer';

type Quad = { p1x: number; p1y: number; p2x: number; p2y: number; p3x: number; p3y: number; p4x: number; p4y: number };

/** Only the matched word is given to ContentReplacer; adjacent text is never included. */
export function wordBounds(quads: Quad[]) {
  if (quads.length !== 1) throw new Error('MULTILINE_MATCH');
  const q = quads[0];
  if (!q) throw new Error('NO_COORDINATES');
  const xs = [q.p1x, q.p2x, q.p3x, q.p4x];
  const ys = [q.p1y, q.p2y, q.p3y, q.p4y];
  if (![...xs, ...ys].every(Number.isFinite)) throw new Error('NO_COORDINATES');
  return { x1: Math.min(...xs) - 0.5, y1: Math.min(...ys) - 0.5, x2: Math.max(...xs) + 0.5, y2: Math.max(...ys) + 0.5 };
}

/** Apryse removes and replaces actual text objects, retaining the surrounding PDF content. */
export async function replaceNativePdfWord(instance: WebViewerInstance, source: string, replacement: string) {
  if (!source.trim() || /\s/.test(source)) throw new Error('SINGLE_WORD_REQUIRED');
  const { PDFNet, documentViewer } = instance.Core;
  const document = documentViewer.getDocument();
  if (!document) throw new Error('NO_DOCUMENT');
  const pageNumber = documentViewer.getCurrentPage();
  await PDFNet.initialize();
  const doc = await document.getPDFDoc();
  await PDFNet.runWithCleanup(async () => {
    await doc.lock();
    const search = await PDFNet.TextSearch.create();
    const mode = PDFNet.TextSearch.Mode.e_case_sensitive | PDFNet.TextSearch.Mode.e_whole_word | PDFNet.TextSearch.Mode.e_highlight;
    await search.begin(doc, source, mode, pageNumber, pageNumber);
    const match = await search.run();
    if (match.code !== PDFNet.TextSearch.ResultCode.e_found) throw new Error('WORD_NOT_FOUND');
    // Ambiguous matches are not changed silently: select a different word or edit inline.
    const next = await search.run();
    if (next.code === PDFNet.TextSearch.ResultCode.e_found) throw new Error('AMBIGUOUS_WORD');
    // Search again because native search objects may reuse highlight buffers.
    await search.begin(doc, source, mode, pageNumber, pageNumber);
    const selected = await search.run();
    await selected.highlights.begin(doc);
    if (!await selected.highlights.hasNext()) throw new Error('NO_COORDINATES');
    const bounds = wordBounds(await selected.highlights.getCurrentQuads());
    const rect = await PDFNet.Rect.init(bounds.x1, bounds.y1, bounds.x2, bounds.y2);
    const replacer = await PDFNet.ContentReplacer.create();
    await replacer.addText(rect, replacement);
    await replacer.process(await doc.getPage(pageNumber));
  }, ''); // Empty license selects the SDK's official demo mode; never fabricate a key.
  documentViewer.refreshAll();
  documentViewer.updateView();
  await document.refreshTextData();
}