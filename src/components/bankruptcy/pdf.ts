import { PageSizes, PDFDocument, PDFName, type PDFPage, PDFString, rgb } from 'pdf-lib';
import { comparison, guidance, type Schedule, schedules } from './analysis';
import fontkit from '@pdf-lib/fontkit';
import { budget, law, type Summary } from './content';
import { type Answer, printDate, tenge } from './assessment';

interface Assets {
  normal: Uint8Array;
  bold: Uint8Array;
  mark: string;
}
async function loadAssets(): Promise<Assets> {
  const get = async (path: string) => {
    const res = await fetch(path);
    if (!res.ok) throw Error(path);
    return res;
  };
  const font = async (weight: string) =>
    new Uint8Array(await (await get('/fonts/report/' + weight + '.ttf')).arrayBuffer());
  const [normal, bold, mark] = await Promise.all([
    font('Regular'),
    font('Bold'),
    get('/ozimiz.svg').then((x) => x.text()),
  ]);
  return { normal, bold, mark };
}
const color = (hex: string) =>
  rgb(...[0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as [number, number, number]);
const ink = '13294A',
  muted = '506582',
  blue = '215DE0',
  light = 'F2F6FD',
  border = 'DDE6F2',
  white = 'FFFFFF',
  navy = '102951';
const colors = { yes: ['D7F6EB', '00664B'], no: ['FFE5EC', 'A32045'], unknown: ['FFF0CF', '875006'] };
export async function makeReport(s: Summary, demo = false, assets?: Assets) {
  const { l, t, data, r, day } = s;
  const { normal, bold, mark } = assets ?? await loadAssets();
  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit);
  const reg = await pdf.embedFont(normal, { subset: true });
  const heavy = await pdf.embedFont(bold, { subset: true });
  const paths = [...mark.matchAll(/<path\s+[^>]*?d="([^"]+)"/g)].map((x) => x[1]);
  if (!paths.length) throw Error('No OzimizGO logo');
  pdf.setTitle(l.name + ' · OzimizGO');
  pdf.setCreator('OzimizGO');
  pdf.setAuthor(data.author);
  const [W, H] = PageSizes.A4, L = 39, R = W - L, B = H - 61, A = R - L;
  const glyphs = new Set(reg.getCharacterSet());
  const safe = (v: string) =>
    Array.from(v.normalize('NFC').replace(/\s+/gu, ' ').trim()).map((c) =>
      glyphs.has(c.codePointAt(0)!) ? c : '?'
    ).join('');
  const measure = (v: string, size: number, b = false) => (b ? heavy : reg).widthOfTextAtSize(safe(v), size);
  let page: PDFPage, y = 0;
  function box(x: number, top: number, w: number, h: number, fill: string, radius = 0) {
    if (!radius) {
      page.drawRectangle({ x, y: H - top - h, width: w, height: h, color: color(fill) });
      return;
    }
    const a = Math.min(radius, w / 2, h / 2), b = w - a, c = h - a;
    page.drawSvgPath(
      'M ' + a + ' 0 H ' + b + ' Q ' + w + ' 0 ' + w + ' ' + a + ' V ' + c + ' Q ' + w + ' ' + h + ' ' + b +
        ' ' + h + ' H ' + a + ' Q 0 ' + h + ' 0 ' + c + ' V ' + a + ' Q 0 0 ' + a + ' 0 Z',
      { x, y: H - top, color: color(fill) },
    );
  }
  function text(str: string, x: number, top: number, size = 10, fill = ink, b = false, right = false) {
    const value = safe(str);
    page.drawText(value, {
      x: right ? x - measure(value, size, b) : x,
      y: H - top - size,
      font: b ? heavy : reg,
      size,
      color: color(fill),
    });
  }
  function wrap(str: string, width: number, size: number, b = false) {
    const lines: string[] = [];
    let line = '';
    for (const word of safe(str).split(' ')) {
      const candidate = line ? line + ' ' + word : word;
      if (measure(candidate, size, b) <= width) {
        line = candidate;
        continue;
      }
      if (line) lines.push(line);
      line = '';
      for (const c of word) {
        if (measure(line + c, size, b) > width) {
          lines.push(line);
          line = '';
        }
        line += c;
      }
    }
    if (line) lines.push(line);
    return lines.length ? lines : ['—'];
  }
  function lines(arr: string[], x: number, top: number, size = 10, fill = ink, b = false, lead = 15) {
    arr.forEach((v, i) => text(v, x, top + i * lead, size, fill, b));
  }
  function tag(value: Answer, x: number, top: number) {
    const name = l.decision[value], w = measure(name, 9.4, true) + 25;
    const [bg, fg] = colors[value];
    box(x - w, top, w, 23, bg, 11.5);
    text(name, x - w + 12.5, top + 4.8, 9.4, fg, true);
  }
  function link(label: string, url: string, x: number, top: number) {
    const w = measure(label, 9, true);
    text(label, x, top, 9, blue, true);
    box(x, top + 13, w, .5, blue);
    page.node.addAnnot(
      pdf.context.register(
        pdf.context.obj({
          Type: 'Annot',
          Subtype: 'Link',
          Rect: [x, H - top - 16, x + w, H - top + 2],
          Border: [0, 0, 0],
          A: { S: PDFName.of('URI'), URI: PDFString.of(url) },
        }),
      ),
    );
  }
  let section = '', num = '';
  function start(title: string, index: string, continued = false) {
    section = title;
    num = index;
    page = pdf.addPage(PageSizes.A4);
    for (const p of paths) page.drawSvgPath(p, { x: L, y: H - 31, scale: .66, color: color(blue) });
    text('Ozimiz', L + 34, 31, 17, ink, true);
    text('GO', L + 34 + measure('Ozimiz', 17, true), 31, 17, blue, true);
    const label = demo
      ? t('ОҚУ ҮЛГІСІ', 'ОБРАЗЕЦ', 'SAMPLE')
      : t('ЖЕКЕ ЕСЕП', 'ЛИЧНЫЙ ОТЧЁТ', 'PRIVATE REPORT');
    text(label + '   /   ' + printDate(day), R, 37, 9, muted, true, true);
    box(L, 68, A, .9, border);
    box(L, 67.5, 50, 2, blue);
    box(L, 88, 29, 24, 'E6EEFF', 6);
    text(index, L + 8, 92, 10, blue, true);
    const heading = title + (continued ? t(' · жалғасы', ' · продолжение', ' · continued') : '');
    text(heading, L + 40, 85, Math.min(20, 20 * (A - 40) / measure(heading, 20, true)), ink, true);
    y = 125;
  }
  function room(h: number) {
    if (y + h > B) start(section, num, true);
  }
  const g = guidance(s), u = g.u, tables = schedules(s);
  const person = data.client + (data.suffix ? '  /  •••• ' + data.suffix : '');
  function paragraph(value: string, size = 10, shade = ink, offset = 0, bold = false) {
    const rows = wrap(value, A - offset, size, bold);
    const lead = size * 1.39;
    while (rows.length) {
      const batch = rows.splice(0, 34);
      room(batch.length * lead + 6);
      lines(batch, L + offset, y, size, shade, bold, lead);
      y += batch.length * lead + 6;
    }
  }
  function note(value: string, warn = false) {
    const ps = wrap(value, A - 30, 9.5), h = ps.length * 13.7 + 18;
    room(h + 6);
    box(L, y, A, h, warn ? 'FFF5E2' : light, 7);
    box(L, y + 7, 2.4, h - 14, warn ? 'C9821B' : blue);
    lines(ps, L + 14, y + 8, 9.5, warn ? '734608' : muted, false, 13.7);
    y += h + 8;
  }
  function heading(label: string, reserve = 32) {
    room(24 + reserve);
    text(label, L, y + 2, Math.min(12, 12 * (A - 5) / measure(label, 12, true)), ink, true);
    y += 24;
  }
  function table(table: Schedule, size = 9.1, showTitle = true) {
    const widths = table.widths.map((n) => A * n / 100);
    const leading = size * 1.31;
    const prepare = (row: string[], head = false) =>
      row.map((v, i) => v.split('\n').flatMap((piece) => wrap(piece, widths[i] - 11, size, head || i === 0)));
    const height = (cells: string[][]) => Math.max(...cells.map((c) => c.length)) * leading + 7;
    const header = prepare(table.headings, true);
    const draw = (cells: string[][], i: number) => {
      const h = height(cells), head = i < 0;
      box(L, y, A, h, head ? navy : i % 2 === 0 ? light : white);
      let x = L;
      for (const [j, col] of cells.entries()) {
        if (j) box(x, y, .5, h, head ? '394E72' : border);
        lines(col, x + 5.5, y + 3, size, head ? white : j === 0 ? ink : '263D5E', head || j === 0, leading);
        x += widths[j];
      }
      if (!head) box(L, y + h - .45, A, .45, border);
      y += h;
    };
    const body = table.rows.map((row) => prepare(row));
    function top(continued = false) {
      if (showTitle) {
        heading(
          table.title + (continued ? t(' · жалғасы', ' · продолжение', ' · continued') : ''),
          height(header) + 25,
        );
      }
      draw(header, -1);
    }
    const first = body.length ? Math.min(30 * leading + 7, height(body[0])) : 20;
    room(height(header) + first + (showTitle ? 24 : 0));
    top();
    for (const [i, row] of body.entries()) {
      while (row.some((cell) => cell.length)) {
        const part = row.map((col) => col.splice(0, 30));
        const last = i === body.length - 1 && !row.some((cell) => cell.length);
        if (y + height(part) + (last && table.total ? 25 : 0) > B) {
          start(section, num, true);
          top(true);
        }
        draw(part, i);
      }
    }
    if (table.total) {
      box(L, y, A, 24, 'DFEBFF');
      text(l.sum, L + 7, y + 4.5, 10, navy, true);
      text(table.total, R - 7, y + 4.5, 10, blue, true, true);
      y += 24;
    }
    y += 9;
  }
  function personLine() {
    const names = wrap(person, A - 75, 10.2, true);
    text(l.client, L, y, 10, muted);
    lines(names, L + 68, y, 10.2, ink, true, 14);
    y += names.length * 14 + 10;
  }
  function sign() {
    const names = wrap([data.author, data.contact].filter(Boolean).join(' · '), A - 119, 10, true);
    const h = names.length * 14 + 15;
    room(h);
    y = Math.max(y, B - h);
    box(L, y, A, .75, border);
    text(l.author, L, y + 7, 9, muted);
    lines(names, L + 103, y + 6, 10, ink, true, 14);
    y += h;
  }
  function list(values: string[]) {
    for (const [i, item] of values.entries()) {
      const groups = wrap(item, A - 29, 9.7);
      while (groups.length) {
        const body = groups.splice(0, 35), h = Math.max(19, body.length * 13.5) + 4;
        room(h);
        box(L, y, 19, 18, 'E6EEFF', 5);
        const label = String(i + 1);
        text(label, L + (19 - measure(label, 8.5, true)) / 2, y + 3, 8.5, blue, true);
        lines(body, L + 26, y + 1, 9.7, ink, false, 13.5);
        y += h;
      }
    }
    y += 4;
  }

  start(t('Жеке тұлғаның банкроттығы', 'Банкротство физического лица', 'Personal bankruptcy'), '01');
  personLine();
  box(L, y, A, 59, navy, 9);
  text(l.sum, L + 15, y + 8, 9, 'C0D4F8', true);
  text(r.debt ? tenge(r.debt) : '—', L + 15, y + 23, 14.4, white, true);
  text(l.threshold, L + 235, y + 8, 9, 'C0D4F8', true);
  text(s.limit, L + 235, y + 23, 14.4, white, true);
  for (const path of paths) {
    page.drawSvgPath(path, { x: R - 55, y: H - y - 10, scale: 1.02, color: color('2D5184') });
  }
  y += 71;
  paragraph(g.intro, 10, muted);
  for (const [label, body] of g.overview) {
    room(24 + wrap(body, A, 9.85).length * 14);
    text(label, L, y + 3, 10.7, blue, true);
    y += 20;
    paragraph(body, 9.85);
  }
  heading(g.procedure, 55);
  list(g.stages);
  sign();

  start(t('Клиенттің жағдайын талдау', 'Анализ ситуации клиента', 'Client assessment'), '02');
  personLine();
  table(tables.profile, 9.1, false);
  table(tables.loans, 8.3);
  note(g.period);
  if (data.remarks.trim()) paragraph(l.extra + ' · ' + data.remarks, 9.6, muted);

  start(t('Мүлік пен міндеттемелер', 'Имущество и обязательства', 'Assets and obligations'), '03');
  table(tables.receivables);
  table(tables.collateral);
  table(tables.holdings, 8.7);
  table(tables.disposed, 8.7);
  heading(u.risk, 60);
  note(g.review, true);
  paragraph(g.house, 9.8);
  heading(u.costs, 65);
  paragraph(g.fee, 9.8);
  heading(t('Банкроттықтың салдары', 'Последствия банкротства', 'Consequences of bankruptcy'), 56);
  paragraph(g.effects, 9.55);
  note(l.note);
  for (const [a, b] of s.notes) {
    if (a === l.extra) continue;
    heading(a);
    paragraph(b, 9.6, muted);
  }

  start(l.titleCheck, '04');
  table(comparison(s), 8.9, false);
  paragraph(
    t(
      '5 және 6-баптар бойынша бағалау. Мүлік не өзге кредитор болса, сотқа жүгінуге сома шегі кедергі болмайды. Сызықша бұл шарттың қолданылмайтынын білдіреді.',
      'Оценка по ст. 5 и 6. При наличии имущества или иных кредиторов сумма ниже порога не препятствует обращению в суд. Прочерк означает, что критерий не применяется.',
      'Arts. 5 and 6. Assets or other creditors may permit a court application below the threshold. A dash marks an inapplicable test.',
    ),
    9.2,
    muted,
  );
  room(104);
  box(L, y, A, 54, navy, 8);
  text(l.preliminary, L + 13, y + 7, 9.5, 'BFD5FC', true);
  text(l.decision[r.overall], L + 13, y + 21, 15.5, white, true);
  const brief = wrap(g.result, A - 230, 9.5);
  lines(brief, L + 216, y + (52 - 13 * brief.length) / 2, 9.5, white, false, 13);
  y += 63;
  for (const [label, state, desc] of s.paths) {
    const why = wrap(desc, A - 146, 9.1);
    const h = 21 + why.length * 12.4;
    room(h);
    text(label, L, y, 10.2, ink, true);
    lines(why, L, y + 14, 9.1, muted, false, 12.4);
    tag(state, R, y + 1);
    box(L, y + h - 3, A, .55, border);
    y += h;
  }

  heading(l.next);
  list(s.actions);
  room(40 + wrap(l.warning, A - 30, 9.5).length * 13.7);
  note(l.warning, true);
  room(25);
  link(l.law, law, L, y);
  link(l.rates, budget(day), R - measure(l.rates, 9, true), y);
  y += 21;
  for (const [i, p] of pdf.getPages().entries()) {
    page = p;
    box(L, H - 48, A, .8, border);
    text('OzimizGO', L, H - 36, 9, blue, true);
    const by = i === 0 ? l.name : l.author + ' · ' + data.author;
    text(by, L + 60, H - 36, Math.min(8.6, 8.6 * (A - 127) / measure(by, 8.6)), muted);
    text((i + 1) + '   /   ' + pdf.getPageCount(), R, H - 36, 9, muted, true, true);
  }
  const bytes = await pdf.save();
  return new Blob([new Uint8Array(bytes)], { type: 'application/pdf' });
}
