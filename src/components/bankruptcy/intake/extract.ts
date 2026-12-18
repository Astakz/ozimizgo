import {
  blankFile,
  blankHolding,
  blankLoan,
  type Debt,
  type FileData,
  money,
  todayKZ,
  total,
  validDay,
  validLoanDates,
} from '../assessment';

// PDF.js positions in thousandths of a page, measured from its top left.
export type Cell = { x: number; y: number; right: number; text: string };
export type Source = { cells?: Cell[]; file: number; page: number; text: string; ocr: boolean };
type Field =
  | 'client'
  | 'iin'
  | 'income'
  | 'recordedTotal'
  | 'job'
  | 'family'
  | 'vulnerable'
  | 'aid'
  | 'asset'
  | 'loan';
export type Finding = Omit<Source, 'text' | 'cells'> & {
  field: Field;
  value: string;
  quote: string;
  debt?: Debt;
  payment?: string;
  deduction?: string;
  bureau?: {
    reference: string;
    days?: number;
    asOf: string;
    lastDate: string;
    lastAmount?: number;
    detail?: number;
    current?: number;
    arrears?: number;
    penalty?: number;
    status?: string;
    role?: string;
  };
};
type Label =
  | Exclude<Field, 'loan'>
  | 'creditor'
  | 'balance'
  | 'contract'
  | 'payment'
  | 'deduction'
  | 'overdue'
  | 'status';
const patterns: [Label, RegExp][] = [
  [
    'client',
    /^(?:ф\.?\s*и\.?\s*о\.?(?: (?:клиента|за[её]мщика|субъекта))?|фамилия,? имя,? отчество|(?:клиенттің |қарыз алушының )?аты[ -]жөні|таә|за[её]мщик|қарыз алушы|субъект кредитной истории)$/iu,
  ],
  ['iin', /^(?:иин|жсн)(?: за[её]мщика| субъекта| клиента| нөмірі)?$/iu],
  [
    'income',
    /^(?:ежемесячный доход|среднемесячный доход|зарплата за месяц|айлық (?:табыс|кіріс|жалақы)|орташа айлық (?:табыс|кіріс))$/iu,
  ],
  ['job', /^(?:место работы|работодатель|жұмыс орны|жұмыс беруші)$/iu],
  ['family', /^(?:семейное положение|отбасылық жағдайы?)$/iu],
  [
    'aid',
    /^(?:получатель асп за последние 6 месяцев|последние 6 месяцев получал асп|соңғы 6 айда атаулы әлеуметтік көмек алды|соңғы 6 айда аәк алды)$/iu,
  ],
  ['vulnerable', /^(?:относится к сусн|принадлежность к сусн|халықтың әлеуметтік осал тобына жатады)$/iu],
  [
    'asset',
    /^(?:объект недвижимости|объект недвижимого имущества|вид недвижимости|жылжымайтын мүлік объектісі|жылжымайтын мүліктің түрі)$/iu,
  ],
  [
    'recordedTotal',
    /^(?:общая сумма задолженности|общая задолженность|итого задолженность|итого по действующим договорам|общая сумма долга|жалпы берешек(?: сомасы)?|жалпы қарыз сомасы|барлық берешек)$/iu,
  ],
  [
    'creditor',
    /^(?:(?:наименование |название )?(?:кредитора?|банка|мфо|поставщика информации|кредитной организации)|поставщик информации|финансовая организация|наименование организации-кредитора|кредитордың атауы|кредитор атауы|кредит беруші|банк атауы|банк|банк *\/ *мфо|ақпарат беруші|қарыз беруші)$/iu,
  ],
  [
    'balance',
    /^(?:сумма (?:текущей |непогашенной )?задолженности(?: по договору)?|сумма долга|остаток (?:долга|задолженности)(?: по договору)?|непогашенная сумма(?: по договору)?|(?:текущая |непогашенная )?задолженность|берешек(?: сомасы| қалдығы)?|қарыз қалдығы|өтелмеген берешек)$/iu,
  ],
  [
    'contract',
    /^(?:дата (?:заключения |начала |начала действия )?договора|шарт күні|шарт жасалған күн[і]?|шарттың жасалған күні)$/iu,
  ],
  [
    'overdue',
    /^(?:дата (?:начала |возникновения )?просрочки|кешіктіру басталған күні?|мерзімі өткен берешектің басталу күні|мерзімі өткен күн[і]?)$/iu,
  ],
  ['payment', /^(?:(?:дата )?последнего (?:погашения|платежа)|последний плат[её]ж|соңғы төлем(?: күні)?)$/iu],
  ['deduction', /^(?:дата последнего удержания|последнее удержание|соңғы ұсталым(?: күні)?)$/iu],
  ['status', /^(?:статус договора|статус|шарт мәртебесі|мәртебесі)$/iu],
];
function label(s: string) {
  const clean = s.trim().replace(/[:.*]+$/u, '').replace(/\(?(?:₸|тг|тенге|теңге|kzt)\)?$/iu, '').trim()
    .replace(/,$/, '').trim();
  return patterns.find(([, p]) => p.test(clean))?.[0];
}
export function date(s: string, day: string) {
  const d = s.replace(/^(\d\d)[./-](\d\d)[./-](\d{4})$/, '$3-$2-$1');
  return validDay(d, day) ? d : '';
}
function amount(s: string) {
  const v = s.replace(/\s*(?:₸|тг\.?|тенге|теңге|kzt)$/iu, '').trim();
  if (!/^(?:\d+|\d{1,3}(?: \d{3})+)(?:[,.]\d{1,2})?$/.test(v) || money(v) === null) return '';
  return v.replace(/ /g, '');
}
export const kind = (name: string): Debt['kind'] =>
  /коллектор/iu.test(name)
    ? 'collection'
    : /ломбард/iu.test(name)
    ? 'pawn'
    : /(?:мфо|мқұ|микрофинанс|микроқаржы)/iu.test(name)
    ? 'mfo'
    : /(?:банк|bank)/iu.test(name)
    ? 'bank'
    : 'unknown';
const flag = (v: string) => /^(да|иә)$/iu.test(v) ? 'yes' : /^(нет|жоқ)$/iu.test(v) ? 'no' : '';
const split = (s: string) =>
  s.replace(/^\||\|$/g, '').split(/\s*\|\s*|\t/).map((x) => x.trim().replace(/\s+/g, ' '));
type Block = Partial<Record<Label, string>>;

// Parse a labelled block or a table row in isolation. Do not join facts across
// pages or infer a qualifying payment from an arrears or contract date.
export function extract(sources: Source[], day = todayKZ()) {
  const found: Finding[] = [];
  for (const { file, page, text, ocr } of sources) {
    let block: Block = {}, quotes: string[] = [], header: (Label | undefined)[] = [];
    const add = (field: Field, value: string, quote: string, extra: Partial<Finding> = {}) => {
      if (
        value &&
        !/^(?:-|—|нет|жоқ|отсутствует|не указано|жоқ деп көрсетілген|нет данных|тіркелмеген)$/iu.test(
          value,
        ) && found.length < 250
      ) {
        found.push({ file, page, ocr, field, value, quote, ...extra });
      }
    };
    function loan(b: Block, quote: string) {
      const name = b.creditor || '', balance = amount(b.balance || '');
      if (
        !name || /^(итого|барлығы|всего|итог|жалпы)$/iu.test(name) || name.length > 90 || !money(balance) ||
        /закрыт|погашен|жабыл|өтелген|завершен/iu.test(b.status || '')
      ) return;
      const debt = {
        ...blankLoan(),
        name,
        amount: balance,
        kind: kind(name),
        contract: date(b.contract || '', day),
        overdue: date(b.overdue || '', day),
      };
      add('loan', name, quote, {
        debt,
        payment: date(b.payment || '', day),
        deduction: date(b.deduction || '', day),
      });
    }
    function flush() {
      loan(block, quotes.join('\n'));
      block = {};
      quotes = [];
    }
    function record(k: Label, v: string, line: string) {
      if (!v || v.length > 180) return;
      switch (k) {
        case 'client':
          if (v.length <= 85 && /^[\p{L} .’‘'–-]{3,}$/u.test(v)) add(k, v, line);
          break;
        case 'iin':
          if (/^\d{12}$/.test(v.replace(/ /g, ''))) add(k, v.replace(/ /g, ''), line);
          break;
        case 'income':
        case 'recordedTotal':
          add(k, amount(v), line);
          break;
        case 'asset':
          if (!/отсутств|не зарегистр|жоқ|тіркелмег/iu.test(v) && v.length <= 90) add(k, v, line);
          break;
        case 'family':
        case 'job':
          if (v.length <= 90) add(k, v, line);
          break;
        case 'vulnerable':
        case 'aid':
          add(k, flag(v), line);
          break;
        default:
          if (k === 'creditor') flush();
          if (k === 'creditor' || block.creditor) {
            if (block[k] && block[k] !== v) {
              flush();
              return;
            }
            block[k] = v;
            quotes.push(line);
          }
      }
    }
    let pending: Label | undefined;
    for (const raw of text.split(/\r?\n/)) {
      const line = raw.replace(/\*\*|[\u200b\u00ad]/g, '').replace(/[\u00a0\u202f]/g, ' ').trim();
      if (!line || line.length > 1200 || /^[-: |]+$/.test(line)) continue;
      const cells = split(line);
      const keys = cells.map(label);
      if (
        /^(?:закрытые (?:кредиты|договоры)|завершенные договоры|өтелген кредиттер|жабылған шарттар)[: ]*$/iu
          .test(line)
      ) {
        flush();
        break;
      }
      if (keys.includes('creditor') && keys.includes('balance')) {
        flush();
        header = keys;
        pending = undefined;
        continue;
      }
      if (header.length && cells.length === header.length && !keys.some(Boolean)) {
        const row: Block = {};
        header.forEach((key, i) => {
          if (key) row[key] = cells[i];
        });
        if (/^(итого|барлығы|всего)$/iu.test(row.creditor || '')) {
          add('recordedTotal', amount(row.balance || ''), line);
        } else loan(row, line);
        continue;
      }
      header = [];
      if (cells.length === 2 && keys[0]) {
        record(keys[0], cells[1], line);
        pending = undefined;
        continue;
      }
      const clean = cells.join(' ').replace(/\s+/g, ' ');
      const pair = clean.match(/^(.{2,65}?)(?:\s*:\s*| +[—–-] +)(.+)$/u);
      const k = label(pair?.[1] || clean);
      if (k && pair) {
        const inline = pair[2].match(/^(.+?)[;, ]+(?:ИИН|ЖСН)[: ]+([0-9 ]{12,15})$/iu);
        if (k === 'client' && inline) {
          record(k, inline[1].trim(), line);
          record('iin', inline[2], line);
        } else record(k, pair[2].trim(), line);
        pending = undefined;
      } else if (k) pending = k;
      else {
        const id = clean.match(/^(?:иин|жсн) (\d{12})$/iu);
        if (id) record('iin', id[1], line);
        else if (pending && !pair) record(pending, clean, line);
        pending = undefined;
      }
    }
    flush();
  }
  return found;
}
export function review(items: Finding[], author: string, day = todayKZ()) {
  const result = blankFile(author);
  const conflicts = new Set<Field>();
  const loans: Debt[] = [];
  const seen = new Set<string>();
  let dates = false;
  for (const item of items) {
    const { field, value, debt } = item;
    if (field === 'loan' && debt) {
      const key = item.bureau?.reference
        ? 'ref|' + debt.name.toLowerCase() + '|' + item.bureau.reference
        : [debt.name.toLowerCase(), money(debt.amount), debt.contract].join('|');
      if (seen.has(key)) conflicts.add(field);
      if (!validLoanDates(debt, day)) dates = true;
      seen.add(key);
      loans.push({ ...debt });
    } else if (field === 'asset') {
      result.property = 'yes';
      result.holdings.push({ ...blankHolding(), item: value });
    } else if (field !== 'loan') {
      if (
        result[field] && result[field] !== 'unknown' && result[field].toLowerCase() !== value.toLowerCase()
      ) conflicts.add(field);
      if (field === 'vulnerable' || field === 'aid') result[field] = value === 'yes' ? 'yes' : 'no';
      else result[field] = value;
    }
  }
  if (loans.length) result.loans = loans;
  const mismatch = Boolean(
    loans.length && result.recordedTotal && money(result.recordedTotal) !== total(loans),
  );
  return { result: result as FileData, conflicts: [...conflicts], dates, mismatch };
}
