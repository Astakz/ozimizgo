import { PageSizes, PDFDocument, PDFName, type PDFPage, PDFString, rgb } from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';
import { budget, law, settlementText, type Summary } from './content';
import { type Answer, money, printDate, tenge } from './assessment';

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
    y = 132;
  }
  function room(h: number) {
    if (y + h > B) start(section, num, true);
  }
  function note(str: string, shade = light, fg = muted) {
    const parts = wrap(str, A - 30, 10);
    const h = parts.length * 15 + 21;
    room(h);
    box(L, y, A, h, shade, 9);
    lines(parts, L + 15, y + 9, 10, fg);
    y += h + 14;
  }
  function row(a: string, b: string, idx: number, split = 205) {
    const left = wrap(a, split - 20, 10), right = wrap(b, A - split - 18, 10, true);
    while (right.length) {
      const chunk = right.splice(0, 35);
      const h = Math.max(left.length, chunk.length) * 15 + 15;
      room(h);
      if (idx % 2 === 0) box(L, y, A, h, light, 4);
      lines(left, L + 10, y + 6, 10, muted);
      lines(chunk, L + split, y + 6, 10, ink, true);
      y += h;
    }
  }
  function title(name: string) {
    room(57);
    text(name, L, y, 13, ink, true);
    y += 27;
  }
  const person = data.client + (data.suffix ? '  /  •••• ' + data.suffix : '');
  const decision = l.decision[r.overall];
  const signed = (compact = false) => {
    const content = wrap(data.author + (data.contact ? '   ·   ' + data.contact : ''), A - 12, 10, true);
    const h = content.length * 15 + 24;
    room(h);
    if (!compact) y = Math.max(y, B - h - 12);
    text(l.author, L, y, 9, muted);
    lines(content, L, y + 15, 10, ink, true);
    y += h;
  };

  start(l.name, '01');
  const names = wrap(person, A - 76, 11, true);
  text(l.client, L, y, 10, muted);
  lines(names, L + 72, y, 11, ink, true, 16);
  y += names.length * 16 + 13;
  const desc = wrap(
    s.target ||
      t(
        'Екі рәсім бойынша негіздер төменде берілген.',
        'Основания по обеим процедурам приведены ниже.',
        'See both bankruptcy routes below.',
      ),
    A - 120,
    11,
  );
  const hero = 104 + desc.length * 16;
  box(L, y, A, hero, navy, 15);
  for (const path of paths) {
    page.drawSvgPath(path, { x: R - 96, y: H - y - 20, scale: 1.83, color: color('204681') });
  }
  text(l.preliminary.toUpperCase(), L + 20, y + 17, 9.4, 'ACC9FF', true);
  text(decision, L + 20, y + 35, 25, white, true);
  lines(desc, L + 20, y + 76, 11, 'DFECFF', false, 16);
  y += hero + 12;
  const metrics = [[l.sum, r.debt ? tenge(r.debt) : '—'], [l.threshold, s.limit], [
    t('Шарт саны', 'Договоров', 'Agreements'),
    String(data.loans.length),
  ]];
  const widths = [.412, .36, .228];
  let x = L;
  metrics.forEach(([label, val], i) => {
    const w = widths[i] * (A + 9) - 9;
    box(x, y, w, 61, light, 9);
    text(label, x + 12, y + 10, 8.8, muted, true);
    text(val, x + 12, y + 27, Math.min(14, 14 * (w - 22) / measure(val, 14, true)), ink, true);
    x += w + 9;
  });
  y += 81;
  title(t('Рәсімдер бойынша бағалау', 'Оценка по процедурам', 'Comparison of procedures'));
  for (const [name, status, why] of s.paths) {
    const para = wrap(why, A - 160, 10), h = 35 + 15 * para.length;
    room(h);
    box(L, y, A, .7, border);
    text(name, L, y + 10, 11.3, ink, true);
    tag(status, R, y + 10);
    lines(para, L, y + 29, 10, muted);
    y += h + 7;
  }
  y += 6;
  note(l.warning);
  signed();
  start(l.details, '02');
  row(l.client, person, 0);
  s.who.forEach(([k, v], i) => row(k, v, i + 1));
  y += 18;
  note(
    t(
      'Талдауға клиенттің өзі берген деректер қолданылды. Қарыздар мен ортақ мүлікті растайтын құжаттарды өтініш бермес бұрын салыстырыңыз.',
      'В отчёте используются сведения клиента. До обращения сверьте документы о долгах и общей собственности.',
      'This report uses information supplied by the client. Verify the debts and joint property records before applying.',
    ),
  );
  start(l.loans, '03');
  box(L, y, A, 55, navy, 9);
  text(l.sum, L + 16, y + 17, 11, white, true);
  text(r.debt ? tenge(r.debt) : '—', R - 16, y + 14, 15, white, true, true);
  y += 74;
  for (const [i, d] of data.loans.entries()) {
    const amount = money(d.amount) ?? 0;
    const name = wrap((i + 1) + '.  ' + d.name, A - 187, 11.6, true);
    const fields = [
      l.types[d.kind],
      l.contract + ' · ' + printDate(d.contract) + '     /     ' + l.since + ' · ' + printDate(d.since),
      '12 ' + t('ай', 'мес.', 'months') + ' · ' + l.choice[r.rows[i].twelve] + '    /    ' + l.settlement +
      ' · ' + settlementText(d, s, i),
      d.secured && l.secured + ' · ' + d.secured,
      d.enforcement && l.enforcement + ' · ' + d.enforcement,
    ].filter(Boolean).flatMap((v) => wrap(v, A - 30, 9.6));
    const h = name.length * 17 + fields.length * 14 + 45;
    room(h);
    box(L, y, A, h, light, 10);
    lines(name, L + 14, y + 11, 11.6, ink, true, 17);
    text(tenge(amount), R - 14, y + 11, 11.4, blue, true, true);
    const top = y + name.length * 17 + 16;
    lines(fields, L + 14, top, 9.6, muted, false, 14);
    box(L + 14, y + h - 15, A - 28, 4, 'DDE7F7', 2);
    if (r.debt) box(L + 14, y + h - 15, (A - 28) * amount / r.debt, 4, blue, 2);
    y += h + 11;
  }
  note(
    t(
      'Жолақ әр шарттың жалпы қарыздағы үлесін көрсетеді. Мерзім соңғы елеулі төлемнен есептеледі. Өтеу ретінде төлем жасалған күнгі 1 АЕК-тен асатын сома ескеріледі.',
      'Полоса показывает долю долга. Для расчёта учитывается последний платёж свыше 1 МРП на дату платежа.',
      'The bar shows each balance as a share of the total. Use the last payment above one MCI on the payment date.',
    ),
  );
  start(l.titleCheck, '04');
  s.checks.forEach(([k, v], i) => row(k, v, i, 320));
  y += 12;
  note(
    t(
      'Соңғы екі жол арнайы жағдайларға қатысты. Бұл жеңілдіктерді қолданбау жалпы тәртіппен өтініш беруге кедергі емес.',
      'Последние две строки относятся к исключениям. Их отсутствие не мешает обращению на общих основаниях.',
      'The last two checks are exceptions and are not required for the general route.',
    ),
  );
  title(l.next);
  for (const [i, action] of s.actions.entries()) {
    const body = wrap(action, A - 35, 10.2);
    while (body.length) {
      const parts = body.splice(0, 35);
      room(parts.length * 15 + 12);
      box(L, y, 20, 20, 'E6EEFF', 6);
      text(String(i + 1), L + 6, y + 3, 9.5, blue, true);
      lines(parts, L + 30, y + 1, 10.2, ink, false, 15);
      y += parts.length * 15 + 13;
    }
  }
  y += 5;
  note(l.note, 'FFF4DB', '745109');
  room(102);
  box(L, y, A, 46, light, 9);
  text(l.preliminary, L + 12, y + 13, 11, ink, true);
  tag(r.overall, R - 13, y + 11);
  y += 59;
  link(l.law, law, L, y);
  link(l.rates, budget(day), R - measure(l.rates, 9, true), y);
  y += 20;
  text(l.disclaimer, L, y, 9, muted);
  for (const [i, p] of pdf.getPages().entries()) {
    page = p;
    box(L, H - 48, A, .8, border);
    text('OzimizGO', L, H - 36, 9, blue, true);
    text(t('Банкроттықты талдау', 'Анализ банкротства', 'Bankruptcy assessment'), L + 59, H - 36, 9, muted);
    text((i + 1) + '   /   ' + pdf.getPageCount(), R, H - 36, 9, muted, true, true);
  }
  const bytes = await pdf.save();
  return new Blob([new Uint8Array(bytes)], { type: 'application/pdf' });
}
