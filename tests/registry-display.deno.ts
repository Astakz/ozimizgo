import { recordFields, totalDebt, travelStatus } from '../src/components/debtors/display.ts';
import { parseLookup } from '../supabase/functions/debtor-registry/tekser.ts';

const records = parseLookup({
  ipCount: 2,
  banCount: 1,
  rows: [
    { ipNum: 'T1', amount: 0.1, disaInfoKaz: 'Байланыс', disaInfoRus: 'Контакт' },
    { ipNum: 'T2', amount: '9 007 199 254 740 992,02' },
  ],
});
Deno.test('tenge totals preserve tiyn beyond the safe integer range and skip incomplete totals', () => {
  const total = totalDebt(records)?.replace(/\s/g, '');
  if (total !== '9007199254740992,12₸') throw Error('inexact total');
  if (totalDebt({ ...records, total: 3 }) !== null) throw Error('partial total');
  if (totalDebt({ ...records, rows: [records.rows[0], { ...records.rows[1], amount: '' }] }) !== null) {
    throw Error('missing amount');
  }
});
Deno.test('localized contact and restriction details', () => {
  if (recordFields(records.rows[0], 'kk').at(-1)?.[1] !== 'Байланыс') throw Error('kk');
  if (recordFields(records.rows[0], 'ru').at(-1)?.[1] !== 'Контакт') throw Error('ru');
  if (!travelStatus(records, 'kk').includes('1')) throw Error('missing ban');
});
