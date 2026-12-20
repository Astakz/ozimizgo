import type JSZip from 'jszip';
import { defaults, makeCanvas, setFont, type Sheet, type Line } from './model';

type ReadPart = (zip: JSZip, part: string) => Promise<XMLDocument>;
const all = (el: Document | Element | undefined, tag: string) => el ? Array.from(el.getElementsByTagNameNS('*', tag)) : [];
const first = (el: Document | Element | undefined, tag: string) => all(el, tag)[0];
const attr = (el: Element | undefined, name: string, fallback = '') => el?.getAttribute(name) ?? fallback;
const n = (el: Element | undefined, name: string, fallback = 0) => Number(attr(el, name, String(fallback)));
const rid = (el: Element) => el.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id') || attr(el, 'r:id');
function colour(el: Element | undefined, fallback: string, theme: string[]) {
  const rgb = attr(el, 'rgb').slice(-6);
  return /^[\da-f]{6}$/i.test(rgb) ? '#' + rgb : theme[n(el, 'theme', -1)] || fallback;
}
async function links(zip: JSZip, name: string, read: ReadPart) {
  const rel = name.replace(/([^/]+)$/, '_rels/$1.rels');
  const targets = new Map<string, string>();
  if (zip.file(rel)) for (const item of all(await read(zip, rel), 'Relationship')) {
    if (attr(item, 'TargetMode') === 'External') continue;
    const target = new URL(attr(item, 'Target'), 'https://package.invalid/' + name);
    if (target.origin === 'https://package.invalid') targets.set(attr(item, 'Id'), decodeURIComponent(target.pathname.slice(1)));
  }
  return targets;
}

function offsets(count: number, getSize: (i: number) => number) {
  const positions = [0];
  for (let i = 0; i < count; i++) positions.push(positions[i] + Math.max(0, Math.round(getSize(i))));
  return positions;
}

export async function excel(zip: JSZip, file: File, read: ReadPart): Promise<Sheet[]> {
  const XLSX = await import('xlsx');
  const wb = XLSX.read(await file.arrayBuffer(), { type: 'array', cellStyles: true, cellHTML: false });
  const styles = zip.file('xl/styles.xml') ? await read(zip, 'xl/styles.xml') : undefined;
  const book = await read(zip, 'xl/workbook.xml');
  const relations = await links(zip, 'xl/workbook.xml', read);
  const xf = all(first(styles, 'cellXfs'), 'xf'), fonts = all(first(styles, 'fonts'), 'font');
  const fills = all(first(styles, 'fills'), 'fill'), borders = all(first(styles, 'borders'), 'border');
  const theme = ['#ffffff', '#000000', '#eeeeee', '#203864', '#4472c4', '#ed7d31', '#a5a5a5', '#ffc000', '#5b9bd5', '#70ad47'];
  if (zip.file('xl/theme/theme1.xml')) {
    const scheme = first(await read(zip, 'xl/theme/theme1.xml'), 'clrScheme');
    ['lt1','dk1','lt2','dk2','accent1','accent2','accent3','accent4','accent5','accent6'].forEach((key, i) => {
      const value = attr(first(first(scheme, key), 'srgbClr'), 'val');
      if (/^[a-f0-9]{6}$/i.test(value)) theme[i] = '#' + value;
    });
  }
  const sheets: Sheet[] = [];
  for (const tab of all(book, 'sheet')) {
    if (['hidden', 'veryHidden'].includes(attr(tab, 'state'))) continue;
    const label = attr(tab, 'name'), ws = wb.Sheets[label];
    const path = relations.get(rid(tab));
    if (!path || !ws) continue;
    const doc = await read(zip, path);
    const nodes = all(doc, 'c');
    const cells = nodes.map((cell, index) => ({ cell, index, ...XLSX.utils.decode_cell(attr(cell, 'r')) }));
    const columns = ws['!cols'] ?? [], rows = ws['!rows'] ?? [];
    const merged = new Map((ws['!merges'] ?? []).map(m => [XLSX.utils.encode_cell(m.s), m.e]));
    let maxCol = 0, maxRow = 0;
    for (const pos of [...cells, ...merged.values()]) {
      maxCol = Math.max(maxCol, pos.c); maxRow = Math.max(maxRow, pos.r);
    }
    if (maxCol > 16383 || maxRow > 100000 || nodes.length > 200000) throw Error('PAGE_SIZE');
    const rowHeight = n(first(doc, 'sheetFormatPr'), 'defaultRowHeight', 15);
    const x = offsets(maxCol + 1, i => columns[i]?.hidden ? 0 : columns[i]?.wpx ?? 64);
    const y = offsets(maxRow + 1, i => rows[i]?.hidden ? 0 : (rows[i]?.hpt ?? rowHeight) * 4 / 3);
    const grid = attr(first(doc, 'sheetView'), 'showGridLines') !== '0';
    const scale = 2, pad = 24;
    const pictures: { img: HTMLImageElement; x: number; y: number; w: number; h: number }[] = [];
    const drawing = first(doc, 'drawing');
    const drawPath = drawing && (await links(zip, path, read)).get(rid(drawing));
    if (drawPath && zip.file(drawPath)) {
      const assets = await links(zip, drawPath, read);
      const anchors = await read(zip, drawPath);
      for (const pic of all(anchors, 'pic')) {
        const anchor = pic.parentElement!;
        const ref = first(pic, 'blip')?.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships','embed') ?? '';
        const blob = zip.file(assets.get(ref) || '');
        if (!blob || !/\.(png|jpe?g|gif|webp)$/i.test(blob.name)) continue;
        const pos = (where: string, axis: string, points: number[]) => {
          const at = first(anchor, where);
          const idx = Number(first(at, axis)?.textContent || 0);
          return (points[idx] ?? points[points.length - 1]) + Number(first(at, axis + 'Off')?.textContent || 0) / 9525;
        };
        const left = pos('from', 'col', x), top = pos('from', 'row', y);
        const img = new Image();
        const url = URL.createObjectURL(await blob.async('blob'));
        try { img.src = url; await img.decode(); } catch { continue; } finally { URL.revokeObjectURL(url); }
        pictures.push({ img, x: left, y: top, w: n(first(anchor, 'ext'), 'cx') / 9525 || pos('to','col', x) - left,
          h: n(first(anchor, 'ext'), 'cy') / 9525 || pos('to','row', y) - top });
      }
    }
    // Tile large sheets on cell boundaries. Avoid clipping rightmost columns into A4.
    for (let r0 = 0; r0 <= maxRow;) {
      let r1 = r0 + 1;
      while (r1 <= maxRow && y[r1 + 1] - y[r0] <= 1800) r1++;
      for (let c0 = 0; c0 <= maxCol;) {
        let c1 = c0 + 1;
        while (c1 <= maxCol && x[c1 + 1] - x[c0] <= 1600) c1++;
        const width = (Math.max(240, x[c1] - x[c0]) + 2 * pad) * scale;
        const height = (Math.max(120, y[r1] - y[r0]) + 2 * pad) * scale;
        if (sheets.length > 120 || sheets.reduce((sum,p) => sum + p.width*p.height, width*height) > 96e6) throw Error('PAGE_SIZE');
        const canvas = makeCanvas(width, height), ctx = canvas.getContext('2d')!;
        ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, width, height);
        const lines: Line[] = [];
        let missingFormula = false;
        const pageNum = sheets.length + 1;
        const px = (i: number) => (pad + x[i] - x[c0]) * scale;
        const py = (i: number) => (pad + y[i] - y[r0]) * scale;
        if (grid) {
          ctx.strokeStyle = '#d4d4d4'; ctx.beginPath();
          for (let c = c0; c <= c1; c++) { ctx.moveTo(px(c), py(r0)); ctx.lineTo(px(c), py(r1)); }
          for (let r = r0; r <= r1; r++) { ctx.moveTo(px(c0), py(r)); ctx.lineTo(px(c1), py(r)); }
          ctx.stroke();
        }
        for (const { cell, index, c, r } of cells) {
          if (c < c0 || c >= c1 || r < r0 || r >= r1 || rows[r]?.hidden || columns[c]?.hidden) continue;
          const key = attr(cell, 'r'), value = ws[key], end = merged.get(key);
          const left = px(c), top = py(r), right = px((end?.c ?? c) + 1), bottom = py((end?.r ?? r) + 1);
          const style = xf[n(cell,'s')], align = first(style, 'alignment'), font = fonts[n(style, 'fontId')];
          const fill = first(fills[n(style, 'fillId')], 'patternFill');
          const paper = colour(first(fill, 'fgColor'), '#ffffff', theme);
          ctx.fillStyle = paper;
          ctx.fillRect(left + 1, top + 1, right - left - 2, bottom - top - 2);
          const border = borders[n(style, 'borderId')];
          const edges = [[left, top, right, top], [left,bottom,right,bottom], [left,top,left,bottom], [right,top,right,bottom]];
          ['top','bottom','left','right'].forEach((tag, i) => {
            const side = first(border, tag);
            if (!attr(side, 'style')) return;
            const [x1,y1,x2,y2] = edges[i];
            ctx.strokeStyle = colour(first(side,'color'), '#000000', theme);
            ctx.lineWidth = attr(side, 'style') === 'thin' ? 2 : 3;
            ctx.beginPath(); ctx.moveTo(x1,y1); ctx.lineTo(x2,y2); ctx.stroke();
          });
          // Some producers write an empty cached value. SheetJS treats this
          // as zero, which must not appear as a calculated amount in a signed copy.
          const formula = first(cell, 'f');
          const missingResult = formula && !first(cell, 'v')?.textContent;
          if (missingResult) missingFormula = true;
          const text = missingResult ? '—' : String(value?.w ?? value?.v ?? '');
          if (!text) continue;
          const size = n(first(font, 'sz'), 'val', 11) * 4 / 3 * scale;
          const line: Line = {
            ...defaults, kind: 'cell', id: pageNum + ':c' + index, text, size, paper,
            target: first(cell, 'f') ? undefined : { file: path, index, start: 0, length: text.length },
            x: left + 5, y: bottom - 5 - size * .12, width: right - left - 10,
            font: attr(first(font,'name'), 'val', 'Calibri'), color: colour(first(font,'color'), '#000000', theme),
            bold: !!first(font, 'b'), italic: !!first(font,'i'), bounds: [left + 2, top + 2, right - left - 4, bottom - top - 4],
          };
          setFont(ctx, line);
          const horizontal = attr(align, 'horizontal', value?.t === 'n' ? 'right' : 'left');
          const vertical = attr(align, 'vertical');
          const measured = ctx.measureText(text).width;
          if (horizontal === 'center') line.x = Math.max(left + 3, (left + right - measured) / 2);
          if (horizontal === 'right') line.x = Math.max(left + 3, right - 5 - measured);
          if (vertical === 'center') line.y = (top + bottom) / 2 + size * .35;
          if (vertical === 'top') line.y = top + size;
          ctx.save(); ctx.beginPath(); ctx.rect(left+1,top+1,right-left-2,bottom-top-2); ctx.clip();
          ctx.fillText(text, line.x, line.y); ctx.restore();
          if (!missingResult) lines.push(line);
        }
        for (const p of pictures) ctx.drawImage(p.img, (p.x - x[c0]+pad)*scale, (p.y-y[r0]+pad)*scale, p.w*scale, p.h*scale);
        sheets.push({ canvas, width, height, lines, label, pageNum, missingFormula, units: scale * 4 / 3 });
        c0 = c1;
      }
      r0 = r1;
    }
  }
  return sheets;
}
