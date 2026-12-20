import type { Change, Line, Sheet } from './model';
import { parts } from './wordEdit';

const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const child = (el: Element, name: string) =>
  Array.from(el.children).find((x) => x.namespaceURI === W && x.localName === name);
const make = (el: Element, name: string) => el.ownerDocument.createElementNS(W, 'w:' + name);
function ancestor(el: Element, tag: string) {
  let p: Element | null = el;
  while (p && (p.namespaceURI !== W || p.localName !== tag)) p = p.parentElement;
  if (!p) throw Error('INVALID_WORD_PARENT');
  return p;
}

function set(el: Element, tag: string, values: Record<string, string>) {
  const name = el.localName === 'p' ? 'pPr' : 'rPr';
  const props = child(el, name) ?? el.insertBefore(make(el, name), el.firstChild);
  const prop = child(props, tag) ?? props.insertBefore(make(el, tag), child(props, 'sectPr') ?? null);
  for (const [attr, value] of Object.entries(values)) prop.setAttributeNS(W, 'w:' + attr, value);
}
function style(run: Element, before: Line, after: Line, units: number) {
  if (after.font !== before.font) set(run, 'rFonts', { ascii: after.font, hAnsi: after.font });
  if (after.bold !== before.bold) set(run, 'b', { val: after.bold ? '1' : '0' });
  if (after.italic !== before.italic) set(run, 'i', { val: after.italic ? '1' : '0' });
  if (after.underline !== before.underline) set(run, 'u', { val: after.underline ? 'single' : 'none' });
  if (after.color !== before.color) set(run, 'color', { val: after.color.slice(1) });
  if (after.size !== before.size) set(run, 'sz', { val: String(Math.round(2 * after.size / units)) });
}
function write(el: Element, text: string) {
  el.textContent = text;
  el.setAttributeNS('http://www.w3.org/XML/1998/namespace', 'xml:space', 'preserve');
}

// Split at a boundary, moving the existing following nodes (including other
// targets) into the tail. Don't clone drawings, bookmarks or section breaks.
function split(parent: Element, first: Node | null, properties?: string) {
  const tail = parent.cloneNode(false) as Element;
  const props = properties && child(parent, properties);
  if (props) tail.append(props.cloneNode(true));
  if (properties === 'pPr') {
    child(props || parent, 'sectPr')?.remove();
    for (const attr of Array.from(tail.attributes)) {
      if (['paraId', 'textId'].includes(attr.localName)) tail.removeAttributeNode(attr);
    }
  }
  while (first) {
    const next = first.nextSibling;
    tail.append(first);
    first = next;
  }
  parent.after(tail);
  return tail;
}
function paragraphBreak(run: Element) {
  let next = run;
  while (next.parentElement && next.parentElement.localName !== 'p') {
    if (!['hyperlink', 'smartTag'].includes(next.parentElement.localName)) throw Error('INVALID_WORD_PARENT');
    next = split(next.parentElement, next);
  }
  if (!next.parentElement) throw Error('INVALID_WORD_PARENT');
  split(next.parentElement, next, 'pPr');
}

export function writeWordChanges(doc: XMLDocument, items: Change[], sheets: Sheet[]) {
  const texts = Array.from(doc.getElementsByTagNameNS(W, 't'));
  const paragraphs = Array.from(doc.getElementsByTagNameNS(W, 'p'));
  const targets = items.map(({ before, after, page }) => {
    const t = before!.target!;
    let el = texts[t.index];
    if (t.emptyParagraph) {
      const p = paragraphs[t.index];
      if (!p || Array.from(p.getElementsByTagNameNS(W, 't')).some((t) => t.textContent)) {
        throw Error('STALE_TARGET');
      }
      const run = make(p, 'r');
      const pp = child(p, 'pPr');
      const props = pp && child(pp, 'rPr');
      if (props) run.append(props.cloneNode(true));
      el = run.appendChild(make(p, 't'));
      p.append(run);
    }
    if (
      !el || el.textContent !== before!.text || t.start !== 0 || t.length !== before!.text.length ||
      Array.from(after.text).some((c) => c < ' ' && !'\t\r\n'.includes(c))
    ) throw Error('STALE_TARGET');
    return { el, before: before!, after, units: sheets[page - 1].units };
  });
  for (const { el, before, after } of targets) {
    if (!after.joined) continue;
    const p = ancestor(el, 'p'), prev = p.previousElementSibling;
    if (!before.joinable || prev?.localName !== 'p' || prev.getElementsByTagNameNS(W, 'sectPr').length) {
      throw Error('INVALID_JOIN');
    }
    for (const node of Array.from(p.children)) if (node.localName !== 'pPr') prev.append(node);
    p.remove();
  }
  for (const { el, before, after, units } of targets) {
    const run = ancestor(el, 'r');
    if (after.align && after.align !== before.align) {
      set(ancestor(run, 'p'), 'jc', { val: after.align === 'justify' ? 'both' : after.align });
    }
    if (!after.pieces && !/[\r\n\t]/.test(after.text)) {
      write(el, after.text);
      style(run, before, after, units);
      continue;
    }
    // Isolate this w:t. A Word run may contain other text or a drawing.
    const tail = split(run, el.nextSibling, 'rPr');
    el.remove();
    for (const piece of parts(after)) {
      const segments = piece.text.split(/([\n\r\t])/);
      let out = make(run, 'r');
      const open = () => {
        out = make(run, 'r');
        const props = child(run, 'rPr');
        if (props) out.append(props.cloneNode(true));
        style(out, before, { ...after, ...piece.style }, units);
        tail.before(out);
      };
      open();
      for (const segment of segments) {
        if (segment === '\n') {
          paragraphBreak(tail);
          open();
        } else if (segment === '\r' || segment === '\t') {
          out.append(make(out, segment === '\r' ? 'br' : 'tab'));
        } else write(out.appendChild(make(out, 't')), segment);
      }
    }
    for (const part of [run, tail]) {
      if (Array.from(part.children).every((n) => n.localName === 'rPr')) part.remove();
    }
  }
}
