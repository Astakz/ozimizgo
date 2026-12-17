import { degrees, PageSizes, PDFDocument, PDFName, type PDFPage, PDFString } from 'pdf-lib';
import { dossier, grounds, individualReview, preparation } from './dossier';
import { lawQr, qr } from './qr';
import { guidance, type Schedule, schedules } from './analysis';
import fontkit from '@pdf-lib/fontkit';
import { budget, law, type Summary } from './content';
import { printDate } from './assessment';
import { reportIin, type ReportOptions } from './reportOptions';
import { azure, color, line as rule, modernCover, navy, quiet } from './modern';

interface Assets {
  normal: Uint8Array;
  bold: Uint8Array;
  mark: string;
  cover?: Uint8Array;
  serif?: Uint8Array;
}
async function loadAssets(modern: boolean): Promise<Assets> {
  const get = async (path: string) => {
    const res = await fetch(path);
    if (!res.ok) throw Error(path);
    return res;
  };
  const font = async (weight: string) =>
    new Uint8Array(await (await get('/fonts/report/' + weight + '.ttf')).arrayBuffer());
  const [normal, bold, mark, cover, serif] = await Promise.all([
    font('Regular'),
    font('Bold'),
    get('/ozimiz.svg').then((x) => x.text()),
    modern
      ? get('/bankruptcy-cover.pdf').then(async (res) => new Uint8Array(await res.arrayBuffer()))
      : undefined,
    modern ? font('serif/Bold') : undefined,
  ]);
  return { normal, bold, mark, cover, serif };
}
export async function makeReport(s: Summary, demo = false, assets?: Assets, options?: ReportOptions) {
  const modern = options?.design === 'modern';
  const ink = modern ? navy : '111315', blue = modern ? azure : '2058C2';
  const { l, t, data, r, day } = s;
  const id = reportIin(data.iin, options?.showFullIin);
  const { normal, bold, mark, cover, serif } = assets ?? await loadAssets(modern);
  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit);
  const reg = await pdf.embedFont(normal, { subset: true });
  const heavy = await pdf.embedFont(bold, { subset: true });
  if (modern && (!cover || !serif)) throw Error('Missing modern report assets');
  const titleFont = modern && serif ? await pdf.embedFont(serif, { subset: true }) : heavy;
  const paths = [...mark.matchAll(/<path\s+[^>]*?d="([^"]+)"/g)].map((x) => x[1]);
  if (!paths.length) throw Error('No OzimizGO logo');
  pdf.setTitle(l.name + ' · OzimizGO');
  pdf.setCreator('OzimizGO');
  pdf.setAuthor(data.author);
  const [W, H] = PageSizes.A4,
    L = modern ? 39 : 74,
    R = W - (modern ? 39 : 20),
    B = H - (modern ? 59 : 42),
    A = R - L;
  const glyphs = new Set(reg.getCharacterSet());
  const safe = (v: string) =>
    Array.from(v.normalize('NFC').replace(/\s+/gu, ' ').trim()).map((c) =>
      glyphs.has(c.codePointAt(0)!) ? c : '?'
    ).join('');
  const measure = (v: string, size: number, b = false) => (b ? heavy : reg).widthOfTextAtSize(safe(v), size);
  let page: PDFPage, y = 0;
  function box(x: number, top: number, w: number, h: number, fill = ink) {
    page.drawRectangle({ x, y: H - top - h, width: w, height: h, color: color(fill) });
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
  function logo(inverted: boolean) {
    const x = L + 30, top = inverted ? 25 : 20;
    for (const p of paths) {
      page.drawSvgPath(p, { x: L, y: H - top, scale: .56, color: color(inverted ? 'FFFFFF' : blue) });
    }
    text('Ozimiz', x, top, 17.5, inverted ? 'FFFFFF' : ink, true);
    text('GO', x + measure('Ozimiz', 17.5, true), top, 17.5, inverted ? '91D8FF' : blue, true);
  }
  const a = dossier(s), g = guidance(s), v = schedules(s);
  const continuation = t('жалғасы', 'продолжение', 'continued');
  const qrPath = (modern ? lawQr : qr).flatMap((row, j) =>
    Array.from(
      row.matchAll(/1+/g),
      (m) => 'M' + m.index + ' ' + j + 'h' + m[0].length + 'v1h-' + m[0].length + 'Z',
    )
  ).join(' ');
  let section = '';
  function start(title = section) {
    section = title;
    page = pdf.addPage(PageSizes.A4);
    if (modern) {
      logo(false);
      text(printDate(day), R, 26, 9.4, quiet, true, true);
      box(L, 53, A, .7, rule);
      y = 68;
      return;
    }
    y = 26;
    // The margin is the same on all sheets. The QR contains only the public form URL.
    const vertical = (str: string, x: number, top: number, size: number, b = false, fill = ink) => {
      page.drawText(safe(str), {
        x,
        y: H - top,
        rotate: degrees(90),
        size,
        font: b ? heavy : reg,
        color: color(fill),
      });
    };
    vertical('Ozimiz', 39, 139, 17, true);
    vertical('GO', 39, 139 - measure('Ozimiz', 17, true), 17, true, blue);
    for (const p of paths) {
      page.drawSvgPath(p, { x: 20, y: H - 181, rotate: degrees(90), scale: .68, color: color(blue) });
    }
    if (demo) vertical(t('ОҚУ ҮЛГІСІ', 'ОБРАЗЕЦ', 'SAMPLE'), 37, 297, 9, true, blue);
    page.drawSvgPath(qrPath, { x: 11, y: 81, scale: 1.45, color: color(ink) });
  }
  function room(h: number) {
    if (y + h <= B) return;
    start();
    text(section + ' · ' + continuation, L, y, 8, ink, true);
    y += 19;
  }
  function paragraph(
    str: string,
    size = 9.4,
    bold = false,
    gap = 3,
    center = false,
    indent = 0,
    leading = size * 1.22,
  ) {
    const parts = wrap(str, A - indent, size, bold);
    if (parts.length * leading < 680) room(parts.length * leading);
    for (const line of parts) {
      room(leading);
      text(line, L + (center ? (A - measure(line, size, bold)) / 2 : indent), y, size, ink, bold);
      y += leading;
    }
    y += gap;
  }
  function heading(str: string, size = 10.3, center = false) {
    y += 5;
    room(wrap(str, A - 21, size, true).length * size * 1.22 + 29);
    if (modern) {
      paragraph(str, Math.max(10.2, size), true, 4);
    } else paragraph(str, size, true, 2, center, center ? 0 : 21);
  }
  function inset(items: [string, boolean][], size = 9.1, warning = false) {
    const left = modern ? 0 : 27, pad = modern ? 10 : 7, leading = size * 1.23;
    const blocks = items.flatMap(([str, b]) => {
      const lines = wrap(str, A - left - 2 * pad, size, b);
      return Array.from(
        { length: Math.ceil(lines.length / 36) },
        (_, i) => ({ b, lines: lines.slice(i * 36, (i + 1) * 36) }),
      );
    });
    const height = ({ lines }: { lines: string[] }) => lines.length * leading + 3;
    const all = blocks.reduce((tot, x) => tot + height(x), 2 * pad);
    room(all <= 688 ? all : height(blocks[0]) + 2 * pad);
    for (let i = 0; i < blocks.length; i++) {
      const item = blocks[i],
        h = height(item) + (i === 0 ? pad : 0) + (i === blocks.length - 1 ? pad - 2 : 0);
      room(h);
      box(L + left, y, A - left, h, modern ? (warning ? 'FFF6E8' : 'F2F6FD') : 'F6F6F6');
      box(L + left, y, 1.3, h, modern ? (warning ? 'BE7517' : blue) : ink);
      item.lines.forEach((line, j) =>
        text(line, L + left + pad, y + (i === 0 ? pad : 0) + j * leading, size, ink, item.b)
      );
      y += h;
    }
    y += 8;
  }
  function numbered(table: Schedule, widths: number[]): Schedule {
    return {
      ...table,
      headings: ['№', ...table.headings],
      widths,
      rows: table.rows.map((row, i) => [String(i + 1), row[0].replace(/^\d+\. /, ''), ...row.slice(1)]),
    };
  }
  // Keep headers with the first record and repeat them on continuations. Large records
  // are split by wrapped line, never cropped to a fixed row height.
  function table(table: Schedule, title = '', size = 8, pad = 1.65) {
    let stripe = 0;
    if (modern) pad += .85;
    const lead = size * 1.2;
    const widths = table.widths.map((n) => A * n / 100);
    const split = (row: string[], bold = false) =>
      row.map((cell, i) => cell.split('\n').flatMap((v) => wrap(v, widths[i] - 7, size, bold)));
    const height = (cells: string[][]) => Math.max(...cells.map((c) => c.length)) * lead + 2 * pad;
    function draw(cells: string[][], bold = false, head = false) {
      let x = L;
      const h = height(cells);
      if (modern) box(L, y, A, h, head ? navy : bold ? 'E6EFFF' : stripe++ % 2 ? 'F4F8FD' : 'FFFFFF');
      else box(L, y - .28, A, .56);
      cells.forEach((cell, i) => {
        const w = widths[i];
        if (!modern) box(x, y, .55, h);
        cell.forEach((str, j) => {
          const dx = head || w < 32 ? (w - measure(str, size, bold)) / 2 : 3.5;
          text(
            str,
            x + dx,
            y + pad + j * lead,
            size,
            modern && head ? 'FFFFFF' : modern && bold ? blue : ink,
            bold,
          );
        });
        x += w;
      });
      if (!modern) box(x - .55, y, .55, h);
      y += h;
      box(L, y - .28, A, .56, modern ? rule : ink);
    }
    const head = split(table.headings, true);
    const rows = table.rows.map((row) => split(row));
    const total = table.total
      ? split(
        ['', t('Барлығы', 'Итого', 'Total'), table.total, ...table.headings.slice(3).map(() => ' ')],
        true,
      )
      : null;
    if (total) { for (let i = 0; i < total.length; i++) if (i !== 1 && i !== 2) total[i] = []; }
    const titleHeight = title ? wrap(title, A, 9.4, true).length * 11.5 + 2 : 0;
    room(
      height(head) + titleHeight + (rows.length ? Math.min(height(rows[0]), lead * 24 + 2 * pad) : 0) +
        (total && rows.length === 1 ? height(total) : 0),
    );
    if (title) paragraph(title, 9.4, true, 2);
    draw(head, true, true);
    for (const [i, cells] of rows.entries()) {
      while (cells.some((c) => c.length)) {
        const part = cells.map((c) => c.splice(0, 24));
        const last = i === rows.length - 1 && total && !cells.some((c) => c.length);
        const h = height(part) + (last ? height(total) : 0);
        if (y + h > B) {
          room(h);
          paragraph((title || table.title) + ' · ' + continuation, 9.4, true, 3);
          draw(head, true, true);
        }
        draw(part);
      }
    }
    if (total) draw(total, true);
    y += 9;
  }
  function chapter(kicker: string, title: string) {
    start(title);
    text(kicker.toUpperCase(), L, y, 8.5, blue, true);
    const size = Math.min(22, A / titleFont.widthOfTextAtSize(title, 1));
    page.drawText(title, { x: L, y: H - y - 37, size, font: titleFont, color: color(navy) });
    y += 54;
  }
  function guide() {
    if (modern) {
      chapter(
        t('Анықтама', 'Справка', 'Reference'),
        t('Банкроттық рәсімдері', 'Процедуры банкротства', 'Bankruptcy procedures'),
      );
    } else start(a.title);
    paragraph(a.title, 10.9, true, 1, true);
    paragraph(a.subtitle, 9.8, false, 7, true, 38);
    const fs = modern ? 8.95 : s.lang === 'ru' ? 9 : 9.45;
    const list = (arr: string[]) =>
      arr.forEach((str, i) => paragraph((i + 1) + ') ' + str, fs, false, .7, false, 21));
    heading(t('КІРІСПЕ', 'ВВЕДЕНИЕ', 'INTRODUCTION'));
    paragraph(a.intro, fs, true, 3);
    heading(a.kinds);
    paragraph('– ' + l.outside, fs, false, 0, false, 21);
    paragraph('– ' + l.court, fs, false, 0, false, 21);
    paragraph(l.recovery + '. ' + g.overview[4][1], fs, false, 2, false, 21);
    heading(a.applies);
    list(a.common);
    heading(a.outsideHeading);
    list(a.outside);
    y += 3;
    paragraph(a.exception, fs);
    heading(a.courtHeading);
    list(a.court);
    y += 4;
    paragraph(a.warning + '. ' + g.house, fs, true);
    heading(a.stageTitle);
    list(g.stages);
    y += 6;
    paragraph(a.manager, fs, true);
  }
  if (modern && cover) {
    page = pdf.addPage(PageSizes.A4);
    const [art] = await pdf.embedPdf(cover, [0]);
    page.drawPage(art, { x: 0, y: H - 226, width: W, height: 226 });
    modernCover(s, id, { page, serif: titleFont, logo, measure, text, box, wrap });
    chapter(
      t('Қаржылық жағдай', 'Финансовое положение', 'Financial profile'),
      t('Клиент және кредиторлар', 'Клиент и кредиторы', 'Client and creditors'),
    );
  } else {
    guide();
    start(a.profileHeading);
    paragraph(a.profileHeading, 11, true, 10, true, 133);
    const person = data.client + (id ? '   ·   ' + t('ЖСН', 'ИИН', 'IIN') + '  ' + id : '');
    paragraph(t('Банкроттыққа үміткер', 'Заявитель', 'Applicant') + ' — ' + person, 9.8, true, 9);
  }
  table(v.profile, '', 8.5, 1.5);
  heading(a.evidenceHeading, 10.6, true);
  y += 6;
  const loans = numbered(v.loans, [4.5, 22, 14.5, 11, 13, 17, 18]);
  loans.headings[2] = t('Берешек сомасы (теңге)', 'Сумма долга (тенге)', 'Debt (tenge)');
  loans.headings[4] = t(
    '12 ай төлем болмады ма? Кезең, басы',
    '12 мес. без оплаты? Срок, начало',
    '12 months unpaid? Period, start',
  );
  table(loans, '1) ' + v.loans.title, 8, 1.95);
  table(
    numbered(v.receivables, [5, 38, 32, 25]),
    '2) ' + v.receivables.title +
      t(' (Сізге қарыз тұлғалар)', ' (лица, которые должны вам)', ' (who owes you money)'),
    8.15,
  );
  table(numbered(v.collateral, [5, 32, 32, 31]), '3) ' + v.collateral.title, 8.15);
  table(
    v.holdings,
    '4) ' + v.holdings.title +
      t(
        ' (жұбайыңызбен ортақ мүлікті қоса алғанда)',
        ' (включая общее имущество супругов)',
        ' (including marital property)',
      ),
    8.15,
  );
  if (modern) {
    chapter(l.titleCheck, t('Қорытындының негіздері', 'Основания для вывода', 'Assessment details'));
  } else start(a.explanation);
  table(
    v.disposed,
    '5) ' + v.disposed.title +
      t(
        ' (жұбайыңызбен ортақ мүлікті де көрсетіңіз)',
        ' (включая совместное имущество супругов)',
        ' (including marital property)',
      ),
    8,
  );
  inset(
    [[a.warning + '. ' + a.transfer, true], [a.risk[0], false], [a.risk[1], false], [a.risk[2], false]],
    9.6,
    true,
  );
  paragraph(a.legal, 9.3, true, 8);
  table(grounds(s), '', 8.8, 2.9);
  heading(a.explanation, 10.6, true);
  y += 4;
  paragraph(a.facts, 9.5, false, 6);
  for (const line of individualReview(s)) paragraph(line, 9.5, false, 5);
  paragraph(l.preliminary + ' — ' + l.decision[r.overall] + '. ' + a.conclusion, 9.8, true, 7);
  for (const [label, state, desc] of s.paths) {
    room(13 + wrap(desc, A, 9.1).length * 11.1);
    paragraph(label + ' — ' + l.decision[state], 9.2, true, 0);
    paragraph(desc, 9.1, false, 4);
  }
  if (modern) {
    chapter(l.next, t('Өтініш беруге дайындық', 'Подготовка к подаче заявления', 'Preparing an application'));
  } else {
    start(a.warning);
    heading(a.warning.toUpperCase(), 10.8, true);
  }
  inset([
    [a.costHeading, true],
    ...a.duties.map((d): [string, boolean] => ['– ' + d, false]),
    [g.stages[4], false],
    [g.fee, true],
    [a.funding, false],
    [a.social, false],
    [g.effects, false],
    [l.note, true],
  ], 9.7);
  paragraph(l.warning, 9.45, true, 5);
  for (const [label, note] of s.notes) paragraph(label + '. ' + note, 9.2, false, 4);
  heading(a.offer, 10, true);
  for (const [i, action] of s.actions.entries()) paragraph((i + 1) + ') ' + action, 9.55, false, 4);
  const offers = preparation(s);
  if (offers.length) {
    y += 8;
    table(
      {
        title: a.offer,
        headings: offers.map((o) => o.title),
        widths: offers.map(() => 100 / offers.length),
        rows: [offers.map((o) => o.details.trim() + (o.price.trim() ? '\n' + o.price.trim() : ''))],
      },
      '',
      8.8,
      5,
    );
  }
  y += 14;
  const who = [data.author, data.contact].filter(Boolean).join('  ·  ');
  if (modern) {
    room(69 + wrap(who, A - 100, 10, true).length * 13);
    box(L, y, A, .7, rule);
    page.drawSvgPath(qrPath, { x: R - 67, y: H - y - 15, scale: 2.18, color: color(navy) });
    text(a.sign, L, y + 11, 9, blue, true);
    const lines = wrap(who, A - 100, 10, true);
    lines.forEach((v, i) => text(v, L, y + 26 + i * 13, 10, ink, true));
    y += 31 + lines.length * 13;
    text(l.date + '  ' + printDate(day), L, y, 9.5, quiet);
    link(l.law, law, L, y + 20);
    link(l.rates, budget(day), L + measure(l.law, 9, true) + 24, y + 20);
    guide();
  } else {
    room(74 + wrap(who, A - 21, 9.8).length * 12);
    paragraph(a.sign, 9.6, true, 1, false, 21);
    paragraph(who, 9.8, false, 8, false, 21);
    paragraph(l.date + '  ' + printDate(day), 9.6, true, 13, false, 21);
    link(l.law, law, L, y);
    link(l.rates, budget(day), R - measure(l.rates, 9, true), y);
  }
  for (const [i, p] of pdf.getPages().entries()) {
    page = p;
    if (modern) {
      box(L, H - 46, A, .7, rule);
      text(
        demo
          ? t(
            'ОҚУ ҮЛГІСІ   ·   Деректер ойдан алынған',
            'ОБРАЗЕЦ   ·   Данные вымышлены',
            'SAMPLE   ·   Fictional client data',
          )
          : l.name,
        L,
        H - 32,
        8.5,
        quiet,
        true,
      );
      const count = pdf.getPageCount();
      const n = Math.min(count, 10);
      for (let j = 0; j < n; j++) {
        box(R - 61 - 12 * (n - j), H - 28, 9, 2.5, j === Math.floor(i * n / count) ? blue : rule);
      }
      text(
        String(i + 1).padStart(2, '0') + '  /  ' + String(count).padStart(2, '0'),
        R,
        H - 33,
        9,
        ink,
        true,
        true,
      );
      continue;
    }
    text(
      t(
        'Құжат OzimizGO платформасында әзірленген',
        'Документ подготовлен на платформе OzimizGO',
        'Prepared on the OzimizGO platform',
      ) + '    ·    ' + printDate(day),
      L,
      H - 27,
      7.6,
    );
    text((i + 1) + ' / ' + pdf.getPageCount(), R, H - 28, 8.3, ink, true, true);
  }
  const bytes = await pdf.save();
  return new Blob([new Uint8Array(bytes)], { type: 'application/pdf' });
}
