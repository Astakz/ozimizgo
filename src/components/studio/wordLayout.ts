// docx-preview handles runs, sections, tables and page breaks. Reconcile the
// remaining Word dimensions before taking either the image or text positions.
const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const VML = 'urn:schemas-microsoft-com:vml';
const OFFICE = 'urn:schemas-microsoft-com:office:office';
const child = (node: Element | undefined, name: string) =>
  node && Array.from(node.children).find((c) => c.namespaceURI === W && c.localName === name);
const attr = (node: Element | undefined, name = 'val') => node?.getAttributeNS(W, name) ?? '';
const on = (value: string) => /^(1|true|on|t)$/i.test(value);
const size = (value: string) => /^-?\d+$/.test(value) ? Number(value) : undefined;

// w:tblInd stores w:w (twips), not the w:left of a paragraph indentation.
// Floating, centred and right-aligned tables have their own positioning rules.
export function tableOffset(value: string, unit: string, align: string, floating: boolean) {
  const twips = size(value);
  if (twips == null || floating || (unit && unit !== 'dxa') || !['', 'left', 'start'].includes(align)) return;
  return twips / 20;
}

function placeTable(table: HTMLTableElement, source: Element) {
  const props = child(source, 'tblPr');
  const ind = child(props, 'tblInd');
  const offset = tableOffset(
    attr(ind, 'w'),
    attr(ind, 'type'),
    attr(child(props, 'jc')),
    !!child(props, 'tblpPr'),
  );
  if (offset == null || table.style.marginLeft === 'auto') return;
  table.style.marginInlineStart = offset + 'pt';
  // An auto-width table should not grow to fill the entire text area when
  // Word already supplies a grid, or the rightmost cell may be clipped.
  const width = child(props, 'tblW');
  if (!offset || (width && attr(width, 'type') !== 'auto')) return;
  const grid = child(source, 'tblGrid');
  if (!grid) return;
  const columns = Array.from(grid.children).filter((c) => c.localName === 'gridCol').map((c) =>
    Number(attr(c, 'w'))
  );
  if (columns.length && columns.every((v) => v > 0 && Number.isFinite(v))) {
    table.style.width = columns.reduce((sum, n) => sum + n, 0) / 20 + 'pt';
    table.style.maxWidth = 'calc(100% - ' + offset + 'pt)';
  }
}

// VML horizontal rules become empty SVG placeholders in some browser builds.
function rule(paragraph: HTMLParagraphElement, props: Element) {
  const rect = props.getElementsByTagNameNS(VML, 'rect')[0];
  if (!rect || !on(rect.getAttributeNS(OFFICE, 'hr') || '') || paragraph.textContent?.trim()) return false;
  const style = rect.getAttribute('style') || '';
  const value = (name: string) =>
    style.split(';').map((x) => x.split(':')).find(([k]) => k.trim() === name)?.[1]?.trim();
  const length = (name: string, fallback: string) => {
    const units = value(name);
    return units && /^\d+(\.\d+)?(pt|px|%)$/.test(units) ? units : fallback;
  };
  const bar = document.createElement('span');
  paragraph.style.paddingTop = '3pt';
  bar.style.display = 'block';
  bar.style.width = length('width', '100%');
  bar.style.maxWidth = '100%';
  bar.style.height = length('height', '1pt');
  bar.style.backgroundColor = rect.getAttribute('fillcolor') || '#aaaaaa';
  const align = rect.getAttributeNS(OFFICE, 'hralign');
  if (align === 'right') bar.style.marginLeft = 'auto';
  if (align === 'center') bar.style.marginInline = 'auto';
  paragraph.replaceChildren(bar);
  return true;
}

export function wordLineHeight(line: string, rule: string) {
  const amount = size(line);
  if (!amount || amount < 0) return;
  if (rule === 'exact') return amount / 20 + 'pt';
  if (rule === 'atLeast') return 'max(1.15em, ' + (amount / 20) + 'pt)';
  // "240" means one natural line of the font, not one em. Empty lines
  // otherwise collapse to docx-preview's fallback 1em regardless of their size.
  return amount === 240 ? 'normal' : String(1.15 * amount / 240);
}

function paragraphStyle(p: HTMLParagraphElement, source: Element, styles: Map<string, Element>) {
  const props = child(source, 'pPr');
  const style = styles.get(attr(child(props, 'pStyle')) || '');
  const base = child(style, 'pPr');
  const spacing = child(props, 'spacing'), inherited = child(base, 'spacing');
  const setting = (key: string) => attr(spacing, key) || attr(inherited, key);
  const height = wordLineHeight(setting('line'), setting('lineRule'));
  if (height) p.style.lineHeight = height;
  const empty = !p.textContent?.trim();
  if (empty && rule(p, source)) return;
  if (empty && !p.querySelector('img,svg,br,math')) {
    const mark = child(props, 'rPr');
    const halfPoints = size(attr(child(mark, 'sz')) || attr(child(child(style, 'rPr'), 'sz')));
    if (halfPoints && halfPoints > 0) p.style.fontSize = halfPoints / 2 + 'pt';
    // Let the paragraph mark occupy its own line without inserting text into Word.
    if (!p.textContent) p.appendChild(document.createElement('br'));
    p.style.minHeight = '1lh';
  }
  // Auto spacing on imported web paragraphs is a distinct Word setting, even
  // if w:before and w:after are both zero. Adjacent CSS margins collapse.
  if (on(setting('beforeAutospacing'))) p.style.marginTop = '2pt';
  if (on(setting('afterAutospacing'))) p.style.marginBottom = '2pt';
}

// Keep supplied fonts first. Without a family fallback, a missing Tahoma or
// Verdana can silently become the browser's default serif font on a phone.
export function wordFonts(stack: string) {
  const name = stack.split(',')[0].trim().replace(/["']/g, '').toLowerCase();
  if (/^(tahoma|verdana|arial|aptos|calibri|segoe ui|open sans)$/.test(name)) {
    const substitute = name === 'calibri' ? 'Carlito, ' : '';
    return stack + ', ' + substitute + 'Arial, "Liberation Sans", sans-serif';
  }
  if (/^(times new roman|times|cambria|georgia)$/.test(name)) {
    return stack + ', "Liberation Serif", serif';
  }
  return stack;
}

function preserveType(root: HTMLElement) {
  const nodes = root.querySelectorAll<HTMLElement>('section p,section span,section a');
  // Read computed values once before writes to avoid a layout pass per run.
  const families = Array.from(nodes, (el) => getComputedStyle(el).fontFamily);
  nodes.forEach((el, i) => {
    const family = wordFonts(families[i]);
    if (family !== families[i]) el.style.fontFamily = family;
  });
  root.querySelectorAll<HTMLElement>('section').forEach((el) => {
    el.style.setProperty('-webkit-text-size-adjust', '100%');
    el.style.setProperty('text-size-adjust', '100%');
  });
}

export function applyWordLayout(root: HTMLElement, xml: XMLDocument, definitions?: XMLDocument) {
  preserveType(root);
  const styles = new Map<string, Element>();
  for (const style of Array.from(definitions?.getElementsByTagNameNS(W, 'style') ?? [])) {
    if (attr(style, 'type') !== 'paragraph') continue;
    styles.set(attr(style, 'styleId'), style);
    if (on(attr(style, 'default'))) styles.set('', style);
  }
  const sourceTables = Array.from(xml.getElementsByTagNameNS(W, 'tbl'));
  const tables = root.querySelectorAll<HTMLTableElement>('section > article table');
  if (sourceTables.length === tables.length) tables.forEach((table, i) => placeTable(table, sourceTables[i]));

  const paragraphs = root.querySelectorAll<HTMLParagraphElement>('section > article p');
  const sourceParagraphs = Array.from(xml.getElementsByTagNameNS(W, 'p'));
  // A manual page break may split a paragraph in two. Never transfer a later
  // paragraph's settings to the wrong text run in such a document.
  if (paragraphs.length === sourceParagraphs.length) {
    paragraphs.forEach((p, i) => {
      p.dataset.ozParagraph = String(i);
      if (sourceParagraphs[i].getElementsByTagNameNS(W, 'sectPr').length) p.dataset.ozSection = 'true';
      paragraphStyle(p, sourceParagraphs[i], styles);
    });
  }
}
