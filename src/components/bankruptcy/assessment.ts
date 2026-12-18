// Preliminary screening of the grounds for filing (RK Law 178-VII, arts. 1, 3, 5, 6).
// No registry queries or eligibility decisions. The report and UI share the same result.
export type Answer = 'yes' | 'no' | 'unknown';
export type Kind = 'bank' | 'mfo' | 'collection' | 'exception' | 'other' | 'pawn' | 'unknown';
export interface Debt {
  // Historical observation only. It must never stand in for an actual payment date.
  snapshot?: { bureau: 'ГКБ' | '1CB'; asOf: string; days?: number };
  name: string;
  kind: Kind;
  amount: string;
  contract: string;
  since: string;
  neverPaid: boolean;
  deduction: string;
  measureDate: string;
  settled: Answer;
  overdue: string;
  steps: string;
  secured: string;
  pledgeStatus: string;
  enforcement: string;
}
export interface Holding {
  category: 'realty' | 'movable' | 'interest' | 'other';
  item: string;
  owner: string;
  ownership: string;
  date: string;
  details: string;
}
export interface Receivable {
  name: string;
  amount: string;
  basis: string;
}
export const blankHolding = (): Holding => ({
  category: 'realty',
  item: '',
  owner: '',
  ownership: '',
  date: '',
  details: '',
});
export interface FileData {
  offersEnabled: boolean;
  offers: { title: string; details: string; price: string }[];
  recordedTotal: string;
  seizable: Answer;
  business: Answer;
  participant: Answer;
  vulnerable: Answer;
  spouseIncome: string;
  receivableStatus: Answer;
  receivables: Receivable[];
  holdings: Holding[];
  disposed: Holding[];
  client: string;
  author: string;
  contact: string;
  iin: string;
  citizen: Answer;
  entrepreneur: Answer;
  insolvent: Answer;
  prior: Answer;
  aid: Answer;
  property: Answer;
  assetValue: string;
  assets: string;
  sales: Answer;
  transfers: string;
  stable: Answer;
  income: string;
  job: string;
  family: string;
  partner: string;
  reason: string;
  debtors: string;
  remarks: string;
  loans: Debt[];
  complete: boolean;
}
export function blankLoan(): Debt {
  return {
    name: '',
    kind: 'unknown',
    amount: '',
    contract: '',
    since: '',
    neverPaid: false,
    deduction: '',
    measureDate: '',
    settled: 'unknown',
    overdue: '',
    steps: '',
    pledgeStatus: '',
    secured: '',
    enforcement: '',
  };
}
export function blankFile(author = ''): FileData {
  return {
    offersEnabled: false,
    offers: Array.from({ length: 3 }, () => ({ title: '', details: '', price: '' })),
    recordedTotal: '',
    seizable: 'unknown',
    business: 'unknown',
    participant: 'unknown',
    vulnerable: 'unknown',
    spouseIncome: '',
    receivableStatus: 'unknown',
    receivables: [],
    holdings: [],
    disposed: [],
    client: '',
    author,
    contact: '',
    iin: '',
    citizen: 'unknown',
    entrepreneur: 'unknown',
    insolvent: 'unknown',
    prior: 'unknown',
    aid: 'unknown',
    property: 'unknown',
    assetValue: '',
    assets: '',
    sales: 'unknown',
    transfers: '',
    stable: 'unknown',
    income: '',
    job: '',
    family: '',
    partner: '',
    reason: '',
    debtors: '',
    remarks: '',
    loans: [blankLoan()],
    complete: false,
  };
}
export const todayKZ = (now = new Date()) =>
  new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Asia/Almaty',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
export const printDate = (iso: string) => iso ? iso.split('-').reverse().join('.') : '—';
export const yearRates: Record<number, number> = { 2026: 4325, 2027: 4693 };
export const validDay = (day: string, asOf: string) =>
  /^\d{4}-\d{2}-\d{2}$/.test(day) && day >= '1900-01-01' && day <= asOf && Number.isFinite(Date.parse(day)) &&
  new Date(day).toISOString().slice(0, 10) === day;
export function money(s: string) {
  const raw = s.replace(/[ \u00a0\u202f]/g, '');
  if (!/^\d{1,13}([.,]\d{1,2})?$/.test(raw)) return null;
  const [whole, frac = ''] = raw.split(/[.,]/);
  return Number(whole) * 100 + Number(frac.padEnd(2, '0'));
}
export function tenge(tiyn: number) {
  const whole = Math.trunc(tiyn / 100).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  return whole + (tiyn % 100 ? ',' + (tiyn % 100).toString().padStart(2, '0') : '') + ' ₸';
}
export function total(loans: Debt[]) {
  let sum = 0;
  for (const d of loans) {
    const n = money(d.amount);
    if (!n || !Number.isSafeInteger(sum + n)) return null;
    sum += n;
  }
  return loans.length ? sum : null;
}
const test = (x: boolean): Answer => x ? 'yes' : 'no';
const inverse = (x: Answer): Answer => x === 'unknown' ? x : test(x === 'no');
const all = (a: Answer[]): Answer =>
  !a.length ? 'unknown' : a.includes('no') ? 'no' : a.includes('unknown') ? 'unknown' : 'yes';
const any = (a: Answer[]): Answer => inverse(all(a.map(inverse)));
function anniversary(date: string, years: number) {
  const y = Number(date.slice(0, 4)) + years;
  const iso = String(y) + date.slice(4);
  return !validDay(iso, '9999-12-31') ? y + '-02-28' : iso;
}
// Count whole calendar months, clamping to the final day of a shorter month.
export function elapsedMonths(from: string, day: string) {
  if (!validDay(from, day) || !validDay(day, day)) return null;
  const [y, m, d] = from.split('-').map(Number), [yy, mm, dd] = day.split('-').map(Number);
  const last = new Date(Date.UTC(yy, mm, 0)).getUTCDate();
  return (yy - y) * 12 + mm - m - (dd < Math.min(d, last) ? 1 : 0);
}
export function validLoanDates(d: Debt, day: string) {
  const dates = [d.contract, d.since, d.overdue, d.deduction, d.measureDate].filter(Boolean);
  return dates.every((date) => validDay(date, day) && (!d.contract || date >= d.contract)) &&
    !(d.neverPaid && (d.since || d.deduction)) && !(d.measureDate && d.overdue && d.measureDate < d.overdue);
}
export const withinThreeYears = (date: string, day: string) =>
  validDay(date, day) && anniversary(date, 3) >= day;
export function needsSettlement(d: Debt) {
  return ['bank', 'mfo', 'collection'].includes(d.kind) && (!d.contract || d.contract >= '2025-01-01');
}
export function inspectLoan(d: Debt, day: string) {
  // A qualifying deduction is a payment, even when the client did not initiate it.
  const from = d.neverPaid ? d.overdue : d.deduction > d.since ? d.deduction : d.since;
  const dated = validLoanDates(d, day) && validDay(from, day);
  const eligible: Answer = d.kind === 'unknown' ? 'unknown' : test(!['other', 'pawn'].includes(d.kind));
  const months = dated ? elapsedMonths(from, day) : null;
  const twelve: Answer = months === null ? 'unknown' : test(months >= 12);
  const anniversaryDate = dated ? anniversary(from, 1) : '';
  const five: Answer = dated ? test(anniversary(from, 5) < day) : 'unknown';
  const settlement: Answer = d.kind === 'unknown'
    ? 'unknown'
    : !needsSettlement(d)
    ? 'yes'
    : d.measureDate
    ? !d.overdue || !validLoanDates(d, day)
      ? 'unknown'
      : d.measureDate <= anniversary(d.overdue, 1)
      ? 'yes'
      : !d.contract
      ? 'unknown'
      : 'no'
    : d.settled === 'yes'
    ? 'yes'
    : !d.contract
    ? 'unknown'
    : d.settled;
  return { eligible, twelve, five, settlement, months, anniversaryDate, from };
}
export function assess(data: FileData, day: string) {
  const rate = yearRates[Number(day.slice(0, 4))];
  const threshold = rate ? rate * 1600 * 100 : null;
  const debt = total(data.loans);
  const rows = data.loans.map((d) => inspectLoan(d, day));
  const scope = all([data.citizen, inverse(data.entrepreneur), data.insolvent]);
  const noPrior = inverse(data.prior);
  const financial = all(rows.map((r) => r.eligible));
  const twelve = all(rows.map((r) => r.twelve));
  const five = all(rows.map((r) => r.five));
  const settlement = all(rows.map((r) => r.settlement));
  const small: Answer = debt && threshold ? test(debt <= threshold) : 'unknown';
  const regular = all([small, inverse(data.property), any([twelve, data.aid]), settlement, noPrior]);
  // A mixed-age portfolio cannot be assumed to qualify under Art. 5(3).
  // Flag overlapping exceptional cases for a specialist instead of declaring a result.
  const special: Answer = five === 'yes' && noPrior !== 'yes' ? 'unknown' : five;
  const value = data.property === 'no' ? 0 : data.property === 'yes' ? money(data.assetValue) : null;
  const surplus: Answer = value === 0 ? 'no' : value !== null && debt ? test(value > debt) : 'unknown';
  const recorded = data.recordedTotal.trim() ? money(data.recordedTotal) : null;
  const discrepancy = recorded !== null && debt !== null ? recorded - debt : null;
  const reconciled = !data.recordedTotal.trim() || discrepancy === 0;
  const complete = reconciled && data.complete && debt !== null && !!threshold && validDay(day, day) &&
    data.loans.every((d) => !!d.name.trim() && validLoanDates(d, day));
  const gate = (result: Answer): Answer => complete ? result : 'unknown';
  const outside = gate(all([scope, financial, any([regular, special])]));
  const courtGround = any([inverse(financial), inverse(small), data.property]);
  const court = gate(all([scope, courtGround, twelve, settlement, noPrior]));
  const recovery = gate(all([scope, any([data.stable, surplus])]));
  const overall = any([outside, court]);
  return {
    rate,
    recorded,
    discrepancy,
    reconciled,
    threshold,
    debt,
    rows,
    financial,
    twelve,
    five,
    settlement,
    scope,
    noPrior,
    small,
    courtGround,
    outside,
    court,
    recovery,
    overall,
    surplus,
    complete,
  };
}
export type Assessment = ReturnType<typeof assess>;
