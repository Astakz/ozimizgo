import { blankLoan, money, tenge, todayKZ, yearRates } from '../assessment';
import { type Cell, date, extract, type Finding, kind, type Source } from './extract';

export type Report = {
  file: number;
  issuer: 'gkb' | 'pkb';
  issued: string;
  items: Finding[];
  expected?: number;
  declared?: number;
  current?: number;
  arrears?: number;
  warnings: Set<'layout' | 'count' | 'money' | 'role' | 'partial' | 'total' | 'identity' | 'payment'>;
};
type Info = NonNullable<Finding['bureau']>;
const norm = (s: string) => s.replace(/\s+/gu, ' ').trim();
const plain = (s: string) => s.toLowerCase().replace(/[^\p{L}\d]/gu, '');
const decimal = (n: number) => Math.floor(n / 100) + '.' + String(n % 100).padStart(2, '0');
function kzt(value: string) {
  const s = norm(value);
  if (!/^(?:\d+|\d{1,3}(?: \d{3})+)(?:[.,]\d{1,2})? *(?:KZT|₸|тг\.?|тенге|теңге)$/iu.test(s)) {
    return undefined;
  }
  return money(s.replace(/ *(?:KZT|₸|тг\.?|тенге|теңге)$/iu, '')) ?? undefined;
}
const nDays = (s: string) => /^\d{1,5}$/.test(s) ? Number(s) : undefined;
const text = (cells: Cell[]) =>
  norm(
    [...cells].sort((a, b) => Math.abs(a.y - b.y) < 3 ? a.x - b.x : a.y - b.y).map((c) => c.text).join(' '),
  );
const band = (cells: Cell[], x: number, right: number, y: number, dy = 3) =>
  text(cells.filter((b) => b.x >= x && b.x < right && Math.abs(b.y - y) <= dy));
const origin = (s: Source) => ({ file: s.file, page: s.page, ocr: s.ocr });
const title = /персональный кредитный отч[её]т/iu;
function identify(s: Source) {
  const t = norm(s.text.replace(/\|/g, ' '));
  if (
    /действующие обязательства\s*:\s*\d+/iu.test(t) && /задолженности\s*\/\s*валюта/iu.test(t) ||
    title.test(t) && /краткая форма|персональный БФЛ|государственное кредитное бюро/iu.test(t)
  ) return 'gkb';
  if (
    title.test(t) && /1cb\.kz|первое кредитное бюро|ИИН\s*\/\s*БИН|непогашенная сумма по/iu.test(t) ||
    /источник информации/iu.test(t) && /фаза договора/iu.test(t) && /просроченных взносов/iu.test(t)
  ) return 'pkb';
  if (/номер договора/iu.test(t) && /произведенного/iu.test(t) && /платежа\s*\/\s*валюта/iu.test(t)) {
    return 'gkb';
  }
}
function identity(report: Report, first: Source, day: string) {
  const cells = first.cells || [];
  const raw = norm(first.text.replace(/\|/g, ' '));
  const isGkb = report.issuer === 'gkb';
  const id = raw.match(
    isGkb ? /(?:^| )ИИН\s*:?\s*(\d{12})(?!\d)/iu : /ИИН\s*\/\s*БИН\s*:?\s*(\d{12})(?!\d)/iu,
  )?.[1];
  const nameParts = ['Фамилия', 'Имя', 'Отчество'].map((label) => {
    const b = cells.find((c) => c.x < 200 && c.text.toLowerCase().startsWith(label.toLowerCase() + ':'));
    if (!b) return '';
    const v = band(cells, 60, 369, b.y).replace(/^[^:]+:\s*/, '');
    return /^(нет данных|-)$/iu.test(v) ? '' : v;
  });
  const footer = raw.match(/персональный кредитный отч[её]т\s*[-–]\s*([\p{L} .’'-]+?)\s*[-–] ID\s*/iu)?.[1];
  const name = isGkb
    ? (nameParts[0] && nameParts[1] ? norm(nameParts.join(' ')) : '')
    : footer || cells.find((b) => b.x < 120 && /\(\d\d\.\d\d\.\d{4}/.test(b.text))?.text.split('(')[0].trim();
  const issued = raw.match(
    isGkb ? /Дата выдачи\s*:\s*(\d{2}\.\d{2}\.\d{4})/iu : /ID\s*\d+\s*[-–]?\s*(\d{2}\.\d{2}\.\d{4})/iu,
  )?.[1];
  report.issued = date(issued || '', day);
  if (name && /^[\p{L} .’'-]{3,85}$/u.test(name)) {
    report.items.push({ ...origin(first), field: 'client', value: name, quote: name });
  }
  if (id) report.items.push({ ...origin(first), field: 'iin', value: id, quote: 'ИИН · ' + id });
  if (!id || !report.items.some((t) => t.field === 'client')) report.warnings.add('identity');
}
function addLoan(
  report: Report,
  page: Source,
  name: string,
  amount: number,
  contract: string,
  info: Info,
  quote: string,
) {
  if (!name || name.length > 90 || !money(decimal(amount))) {
    report.warnings.add('money');
    return;
  }
  const rate = yearRates[Number(info.lastDate.slice(0, 4))];
  // Never use a report date, arrears duration, or a zero entry as the last payment.
  // A non-zero candidate still needs the specialist's explicit confirmation.
  const payment =
    info.lastDate && (info.lastAmount ?? 0) > 100 * (rate || 0) && (!contract || info.lastDate >= contract)
      ? info.lastDate
      : '';
  if (!payment) report.warnings.add('payment');
  const debt = blankLoan();
  debt.name = name;
  debt.kind = kind(name);
  debt.amount = decimal(amount);
  debt.contract = contract;
  debt.snapshot = { bureau: report.issuer === 'gkb' ? 'ГКБ' : '1CB', asOf: info.asOf, days: info.days };
  report.items.push({ ...origin(page), field: 'loan', debt, value: name, bureau: info, quote, payment });
}
function gkb(report: Report, pages: Source[], day: string) {
  for (const p of pages) {
    const cells = p.cells || [];
    const expected = norm(p.text).match(/Действующие обязательства\s*:\s*(\d+)/iu);
    if (expected) report.expected = Number(expected[1]);
    const header = cells.find((b) => /общая сумма задолженности\s*\/\s*валюта/iu.test(b.text));
    if (header) {
      const total = cells.find((b) =>
        b.y > header.y && b.y < header.y + 46 && b.x < 485 && kzt(b.text) !== undefined
      );
      if (total) {
        report.declared = kzt(total.text);
        report.items.push({
          ...origin(p),
          field: 'recordedTotal',
          value: decimal(report.declared!),
          quote: header.text + ' ' + total.text,
        });
      }
    }
    const start = cells.find((b) => /^Кредитор\s*:?$/iu.test(b.text) && b.x < 240);
    if (!start || !cells.some((b) => Math.abs(b.y - start.y) < 10 && /Номер договора/iu.test(b.text))) {
      continue;
    }
    // Short-form SCB uses six centred columns. The creditor may occupy
    // several baselines around the one-line balance and agreement reference.
    const anchors = cells.filter((b) =>
      b.y > start.y + 6 && b.x > 515 && b.x < 641 && nDays(b.text) !== undefined
    ).sort((a, b) => a.y - b.y);
    for (const [i, b] of anchors.entries()) {
      const y = b.y;
      const line = (x: number, r: number) => band(cells, x, r, y, 7);
      const name = band(
        cells,
        80,
        233,
        y,
        Math.min(
          18,
          (y - (anchors[i - 1]?.y ?? start.y)) / 2 - .1,
          ((anchors[i + 1]?.y ?? 1000) - y) / 2 - .1,
        ),
      );
      const reference = line(233, 373), balance = kzt(line(373, 512));
      if (balance === undefined || !reference) {
        report.warnings.add('money');
        continue;
      }
      if (!balance) continue;
      const lastDate = date(line(645, 789), day);
      const info = {
        reference,
        days: nDays(b.text),
        lastDate,
        lastAmount: kzt(line(789, 945)),
        asOf: report.issued,
      };
      addLoan(
        report,
        p,
        name,
        balance,
        '',
        info,
        [name, reference, line(373, 512), b.text, line(645, 789), line(789, 945)].join(' | '),
      );
    }
  }
}
function details(pages: Source[], day: string) {
  const result: { page: number; contract: string; name: string; late?: number; info: Partial<Info> }[] = [];
  let active = false;
  for (const p of pages) {
    const cells = p.cells || [];
    const sorted = [...cells].sort((a, b) => a.y - b.y);
    for (const b of sorted) {
      if (/^ДЕЙСТВУЮЩИЕ ДОГОВОР[АЫ]$/iu.test(b.text)) active = true;
      if (/^(?:ЗАВЕРШЕННЫЕ|ОТОЗВАННЫЕ) ДОГОВОР[АЫ]$/iu.test(b.text)) active = false;
      if (
        !active || !/^Фаза договора\s*:/iu.test(b.text) || !/^действующ/iu.test(band(cells, 600, 721, b.y))
      ) continue;
      const around = cells.filter((c) => c.y >= b.y - 120 && c.y < b.y + 310);
      const value = (pattern: RegExp, x: number, right: number, dy = 4) => {
        const key = around.find((c) => pattern.test(c.text));
        return key ? band(around, x, right, key.y, dy) : '';
      };
      const lateLabel = around.find((c) => /^Сумма просроченных взносов/iu.test(c.text) && c.y < b.y);
      if (!lateLabel) continue;
      const late = kzt(band(around, 620, 721, lateLabel.y, 7));
      const name = text(
        around.filter((c) =>
          c.x > 118 && c.x < 280 && c.y >= lateLabel.y - 10 && c.y <= lateLabel.y + 22 &&
          !/информаци|кредитор|^\d{2}\./iu.test(c.text)
        ),
      );
      const contract = date(value(/^Дата начала срока действия/iu, 396, 500, 9), day);
      const status = value(/^Статус договора\s*:/iu, 605, 720, 10);
      const reference = value(/^Номер договора\s*:/iu, 389, 500, 8);
      const lastDate = date(value(/^Дата последнего платежа/iu, 606, 720), day);
      const lastAmount = kzt(value(/^Сумма последнего платежа/iu, 606, 720));
      result.push({
        page: p.page,
        contract,
        name,
        late,
        info: { status, reference, lastDate, lastAmount, detail: p.page },
      });
    }
  }
  return result;
}
function pkb(report: Report, pages: Source[], day: string) {
  const detail = details(pages, day);
  for (const page of pages) {
    const cells = page.cells || [];
    const head = cells.find((c) => /Непогашенная сумма по/iu.test(c.text) && c.x > 535 && c.x < 600);
    if (!head || !cells.some((c) => Math.abs(c.y - head.y) < 20 && /^Кредитор$/iu.test(c.text))) continue;
    const foot = cells.find((c) => c.y > head.y && /^Итого\s*:/iu.test(c.text));
    const entries = cells.filter((c) =>
      c.y > head.y + 18 && c.y < (foot?.y ?? 950) && c.x >= 342 && c.x < 397 &&
      /^\d\d\.\d\d\.\d{4}$/.test(c.text)
    ).sort((a, b) => a.y - b.y);
    for (const [i, b] of entries.entries()) {
      const y = b.y;
      const delta = Math.min(
        20,
        (y - (entries[i - 1]?.y ?? head.y)) / 2 - .2,
        ((entries[i + 1]?.y ?? foot?.y ?? 970) - y) / 2 - .2,
      );
      const line = (x: number, r: number) => band(cells, x, r, y, delta);
      const name = line(129, 299), role = line(299, 342);
      if (!/^(?:со)?за[её]мщик$/iu.test(role)) {
        report.warnings.add('role');
        continue;
      }
      const current = kzt(line(552, 649)), arrears = kzt(line(649, 711));
      if (current === undefined || arrears === undefined) {
        report.warnings.add('money');
        continue;
      }
      if (!current && !arrears) continue;
      const contract = date(b.text, day);
      const matches = detail.filter((d) =>
        contract && d.contract === contract && d.late === arrears && plain(d.name) === plain(name)
      );
      const match = matches.length === 1 ? matches[0] : undefined;
      const info: Info = {
        reference: '',
        lastDate: '',
        current,
        arrears,
        days: nDays(line(711, 786)),
        asOf: date(line(870, 959), day),
        penalty: kzt(line(786, 870)),
        role,
        ...match?.info,
      };
      if (!match) report.warnings.add('partial');
      // Keep both statement columns visible. Do not include the original
      // principal, scheduled instalment or standalone penalty in this estimate.
      const quote = [
        name,
        role,
        b.text,
        line(552, 649),
        line(649, 711),
        line(711, 786),
        line(786, 870),
        line(870, 959),
      ].join(' | ');
      addLoan(report, page, name, current + arrears, contract, info, quote);
    }
    if (foot) {
      const current = kzt(band(cells, 552, 649, foot.y, 9)), arrears = kzt(band(cells, 649, 715, foot.y, 9));
      if (current !== undefined && arrears !== undefined && money(decimal(current + arrears)) !== null) {
        report.current = current;
        report.arrears = arrears;
        report.declared = current + arrears;
        report.items.push({
          ...origin(page),
          field: 'recordedTotal',
          value: decimal(report.declared),
          quote: 'Итого · ' + tenge(current) + ' + ' + tenge(arrears),
        });
      }
    }
  }
}
function parse(pages: Source[], issuer: Report['issuer'], day: string) {
  const report: Report = { file: pages[0].file, issuer, issued: '', items: [], warnings: new Set() };
  identity(report, pages[0], day);
  if (issuer === 'gkb') gkb(report, pages, day);
  else pkb(report, pages, day);
  const debts = report.items.filter((x) => x.debt);
  if (!debts.length) report.warnings.add('layout');
  if (report.expected !== undefined && report.expected !== debts.length) report.warnings.add('count');
  if (
    report.declared === undefined ||
    report.declared !== debts.reduce((sum, f) => sum + money(f.debt!.amount)!, 0)
  ) report.warnings.add('total');
  return report;
}
// A complete report is one alternative source. Never add the two bureaus'
// portfolios together or run a generic loan parser over the history pages.
export function intake(sources: Source[], day = todayKZ()) {
  const reports: Report[] = [], extra: Finding[] = [];
  const groups = new Map<number, Source[]>();
  for (const page of sources) {
    if (!groups.has(page.file)) groups.set(page.file, []);
    groups.get(page.file)!.push(page);
  }
  for (const pages of groups.values()) {
    const issuer = pages.map(identify).find(Boolean);
    if (issuer) reports.push(parse(pages, issuer, day));
    else extra.push(...extract(pages, day));
  }
  const all = [...extra, ...reports.flatMap((r) => r.items)];
  const ids = new Set(all.filter((x) => x.field === 'iin').map((x) => x.value));
  // Do not allow concatenated PDFs to silently switch the borrower mid-file.
  for (const s of sources) {
    for (
      const match of norm(s.text.replace(/\|/g, ' ')).matchAll(
        /(?:^| )(?:ИИН(?:\s*\/\s*БИН)?|ЖСН)\s*:?\s*(\d{12})(?!\d)/giu,
      )
    ) ids.add(match[1]);
  }
  const multiple = ids.size > 1;
  return { reports, extra, multiple };
}
