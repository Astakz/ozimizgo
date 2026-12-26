import type { Entry, Locale, Lookup } from '../../../supabase/functions/debtor-registry/tekser.ts';
import { copy } from './copy.ts';

export function displayDate(date: string, lang: Locale, time = false) {
  const parsed = new Date(date);
  if (!Number.isFinite(parsed.getTime()) || /^\d{2}\.\d{2}\.\d{4}/.test(date)) return date;
  return new Intl.DateTimeFormat(lang === 'en' ? 'en-GB' : 'ru-RU', {
    timeZone: 'Asia/Almaty',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    ...(time ? { hour: '2-digit', minute: '2-digit' } : {}),
  }).format(parsed).replace(' г.', '');
}
export function amountText(value: string) {
  if (!value) return '';
  const [whole, decimal = ''] = value.split('.');
  return whole.replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0') +
    (decimal && Number(decimal) ? ',' + decimal.padEnd(2, '0') : '') + ' ₸';
}
export function totalDebt(result: Lookup): string | null {
  if (result.state !== 'records' || result.rows.length !== result.total) return null;
  let tiyn = BigInt(0);
  for (const { amount } of result.rows) {
    if (!/^\d{1,18}(?:\.\d{1,2})?$/.test(amount)) return null;
    const [n, d = ''] = amount.split('.');
    tiyn += BigInt(n + d.padEnd(2, '0'));
  }
  const digits = String(tiyn).padStart(3, '0');
  return amountText(digits.slice(0, -2) + '.' + digits.slice(-2));
}
export function travelStatus(result: Lookup, lang: Locale) {
  const t = copy[lang];
  return result.restrictions ? t.hasBans + ' · ' + result.restrictions : t.noBans;
}
export function recordFields(row: Entry, lang: Locale) {
  const t = copy[lang], local = lang === 'en' ? 'ru' : lang;
  return [
    [t.caseNumber, row.number],
    [t.caseDate, displayDate(row.date, lang)],
    [t.amount, amountText(row.amount)],
    [t.category, row.category[local]],
    [t.agency, row.agency[local]],
    [t.officer, row.officer],
    [t.contact, row.contact[local]],
    [t.banStart, displayDate(row.banStart, lang)],
    [t.banEnd, displayDate(row.banEnd, lang)],
  ].filter(([, v]) => v);
}
