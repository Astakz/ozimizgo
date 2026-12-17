import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { PageSizes, PDFDocument } from 'pdf-lib';
import {
  assess,
  blankHolding,
  type Debt,
  elapsedMonths,
  type FileData,
  money,
  tenge,
  todayKZ,
  total,
  validDay,
  withinThreeYears,
} from '../src/components/bankruptcy/assessment.ts';
import { example } from '../src/components/bankruptcy/example.ts';
import { report } from '../src/components/bankruptcy/content.ts';
import { comparison, guidance, schedules } from '../src/components/bankruptcy/analysis.ts';
import { makeReport } from '../src/components/bankruptcy/pdf.ts';
import { reportIin, validIinLength } from '../src/components/bankruptcy/reportOptions.ts';
import { dossier, grounds, individualReview, preparation } from '../src/components/bankruptcy/dossier.ts';
const day = '2026-12-16';
function file(loan: Partial<Debt> = {}, changes: Partial<FileData> = {}): FileData {
  const sample = example();
  return {
    ...sample,
    loans: [{ ...sample.loans[0], amount: '6920000', overdue: '', since: '2025-12-16', ...loan }],
    ...changes,
  };
}
const result = (loan: Partial<Debt> = {}, changes: Partial<FileData> = {}) =>
  assess(file(loan, changes), day);
test('totals in tiyn, bad amounts and unsupported years', () => {
  assert.equal(tenge(money('6 920 000,05')!), '6 920 000,05 ₸');
  for (const s of ['-1', '1.001', '0e2', '', '1,2,3']) assert.equal(money(s), null);
  assert.equal(total(example().loans), 842000000);
  assert.equal(result({ amount: '0' }).overall, 'unknown');
  assert.equal(assess(file(), '2027-01-01').threshold, 4693 * 160000);
  assert.equal(assess(file(), '2028-01-01').overall, 'unknown');
  assert.equal(todayKZ(new Date('2026-12-31T19:01Z')), '2027-01-01');
});
test('financial debt exactly at the cap and one tiyn above', () => {
  const low = result(), high = result({ amount: '6920000.01' });
  assert.deepEqual([low.outside, low.court, high.outside, high.court], ['yes', 'no', 'no', 'yes']);
  assert.equal(assess(example(), day).court, 'yes');
});
test('qualifying payments are assessed per agreement, including leap days', () => {
  assert.equal(result({ since: '2025-12-17' }).overall, 'no');
  assert.equal(result({ since: '2025-12-17' }, { aid: 'yes' }).outside, 'yes');
  assert.equal(result({ since: '2025-12-17', amount: '9000000' }, { aid: 'yes' }).court, 'no');
  const two = file();
  two.loans.push(file({ since: '2026-01-01' }).loans[0]);
  assert.equal(assess(two, day).overall, 'no');
  assert.equal(validDay('2025-02-29', day), false);
  assert.equal(result({ since: '2024-02-29' }).outside, 'yes');
});
test('shared property, other creditors, pawnshops and mixed debt', () => {
  assert.equal(result({}, { property: 'yes' }).court, 'yes');
  assert.equal(result({}, { property: 'yes' }).outside, 'no');
  for (const kind of ['other', 'pawn'] as const) {
    const r = result({ kind });
    assert.equal(r.court, 'yes');
    assert.equal(r.outside, 'no');
  }
  const mixed = file({ amount: '50000' });
  mixed.loans.push(file({ kind: 'other', amount: '20000' }).loans[0]);
  assert.equal(assess(mixed, day).court, 'yes');
});
test('over five years is strict and cannot be inferred from a single old loan', () => {
  const loan = { since: '2021-12-16', contract: '2020-01-01', amount: '8000000' };
  assert.equal(result(loan).outside, 'no');
  loan.since = '2021-12-15';
  assert.equal(result(loan, { property: 'yes' }).outside, 'yes');
  assert.equal(result(loan, { prior: 'yes' }).outside, 'unknown');
  assert.equal(result({ ...loan, kind: 'other' }).outside, 'no');
  const mixed = file(loan);
  mixed.loans.push(file().loans[0]);
  assert.equal(assess(mixed, day).outside, 'no');
});
test('applicant status and seven-year restriction', () => {
  for (
    const changes of [{ citizen: 'no' }, { entrepreneur: 'yes' }, { prior: 'yes' }, {
      insolvent: 'no',
    }] as const
  ) {
    assert.equal(result({}, changes).overall, 'no');
  }
});
test('settlement cutoff and exempt institutions', () => {
  assert.equal(result({ contract: '2024-12-31', settled: 'no' }).outside, 'yes');
  assert.equal(result({ contract: '2025-01-01', settled: 'no' }).overall, 'no');
  assert.equal(result({ contract: '2025-01-01', settled: 'yes' }).outside, 'yes');
  assert.equal(result({ contract: '2025-01-01', kind: 'exception' }).outside, 'yes');
});
test('missing or contradictory information never defaults to a positive result', () => {
  for (
    const loan of [
      { kind: 'unknown' },
      { since: '' },
      { since: '2027-01-01' },
      { since: '2026-02-30' },
      { contract: '2026-01-01' },
      { contract: '' },
      { name: ' ' },
    ] as const
  ) assert.equal(result(loan).overall, 'unknown');
  for (
    const changes of [{ complete: false }, { citizen: 'unknown' }, { property: 'unknown' }, {
      prior: 'unknown',
    }] as const
  ) assert.equal(result({}, changes).overall, 'unknown');
});
test('restoring solvency has an independent result', () => {
  const d = result({ since: '2026-11-20' }, { stable: 'yes' });
  assert.equal(d.overall, 'no');
  assert.equal(d.recovery, 'yes');
  assert.equal(result({}, { property: 'yes', assetValue: '6920000' }).recovery, 'no');
  assert.equal(result({}, { property: 'yes', assetValue: '6920000.01' }).recovery, 'yes');
});
const assets = {
  normal: readFileSync('public/fonts/report/Regular.ttf'),
  bold: readFileSync('public/fonts/report/Bold.ttf'),
  mark: readFileSync('public/ozimiz.svg', 'utf8'),
};
test('real sample PDF uses A4, embeds author and has four sections in three locales', async () => {
  for (const lang of ['kk', 'ru', 'en'] as const) {
    const data = example(lang), s = report(data, day, lang);
    const pdf = await PDFDocument.load(await (await makeReport(s, true, assets)).arrayBuffer());
    assert.equal(pdf.getAuthor(), data.author);
    assert.equal(pdf.getPageCount(), 4);
    assert.deepEqual(pdf.getPage(0).getSize(), { width: PageSizes.A4[0], height: PageSizes.A4[1] });
    assert.equal(pdf.getPage(3).node.Annots()?.size(), 2);
  }
});
test('long text and multiple creditors paginate in an actual client report', async () => {
  const data = file({ amount: '109233.64', enforcement: 'Ш'.repeat(230) }, {
    author: 'Ұ'.repeat(72),
    client: 'Қ'.repeat(85),
    remarks: 'Ш'.repeat(600),
  });
  data.loans = Array.from({ length: 19 }, (_, i) => ({ ...data.loans[0], name: 'Үлгі ' + i }));
  const pdf = await PDFDocument.load(
    await (await makeReport(report(data, day, 'kk'), false, assets)).arrayBuffer(),
  );
  assert.ok(pdf.getPageCount() > 8);
  assert.equal(pdf.getAuthor(), data.author);
});
test('calendar months use the correct anniversary and leap-day boundary', () => {
  assert.equal(elapsedMonths('2024-02-29', '2025-02-28'), 12);
  assert.equal(elapsedMonths('2025-12-17', day), 11);
  assert.equal(elapsedMonths('2025-12-16', day), 12);
  assert.equal(elapsedMonths('', day), null);
  assert.equal(elapsedMonths('2026-12-17', day), null);
  assert.equal(withinThreeYears('2023-12-16', day), true);
  assert.equal(withinThreeYears('2023-12-15', day), false);
});
test('overdue and qualifying payment dates stay distinct', () => {
  const data = file({ overdue: '2026-01-07', since: '2025-12-17' }), s = report(data, day, 'kk');
  const row = schedules(s).loans.rows[0];
  assert.equal(row[2], '07.01.2026');
  assert.match(row[3], /11 ай/);
  assert.match(row[3], /17.12.2025/);
  assert.ok(s.actions.some((v) => v.includes('17.12.2026')));
  assert.equal(result({ overdue: '2022-01-01' }).overall, 'unknown');
  assert.equal(result({ overdue: '2026-12-22' }).overall, 'unknown');
  assert.equal(result({ overdue: '2025-01-01', since: '' }).overall, 'unknown');
});
test('the statement and client view show factual responses and independently assessed routes', () => {
  const s = report(example(), day, 'kk'), v = schedules(s);
  assert.equal(v.profile.rows.length, 11);
  assert.equal(v.loans.rows.length, 6);
  assert.equal(v.loans.total, '8 420 000 ₸');
  assert.equal(comparison(s).rows.length, 12);
  assert.equal(s.r.court, 'yes');
  assert.match(s.paths[1][2], /1 500 000/);
  assert.deepEqual(comparison(s).rows[3].slice(2), ['Сай емес', 'Сай']);
  assert.match(v.collateral.rows[0][2], /тоқтатылған/);
  assert.equal(v.disposed.rows[0][4], '08.04.2024');
  assert.equal(guidance(s).fee.includes('85 000'), true);
});
test('hidden inventories and receivables cannot leak to the client report', () => {
  const fields: Partial<FileData> = {
    property: 'yes',
    sales: 'yes',
    receivableStatus: 'yes',
    receivables: [{ name: 'Debtor B', amount: '7620,25', basis: 'IOU' }],
    holdings: [{ ...blankHolding(), item: 'Car', owner: 'A' }],
    disposed: [{ ...blankHolding(), item: 'Land', date: '2025-05-23' }],
  };
  const x = file({}, fields), active = schedules(report(x, day, 'en'));
  assert.equal(active.receivables.rows[0][2], '7 620,25 ₸');
  assert.equal(active.holdings.rows[0][1], 'Car');
  const hidden = schedules(report({ ...x, property: 'no', sales: 'no', receivableStatus: 'no' }, day, 'en'));
  assert.doesNotMatch(JSON.stringify(hidden), /Debtor B|Car|Land/);
});
test('special conditions change the comparison only on the relevant route', () => {
  const s = report(file({ since: '2026-09-01' }, { aid: 'yes' }), day, 'kk');
  assert.deepEqual(comparison(s).rows[6].slice(2), ['Ерекшелік', 'Сай емес']);
  assert.equal(s.r.outside, 'yes');
  assert.equal(s.r.court, 'no');
  const s2 = report(
    file({ since: '2021-11-01', contract: '2018-01-01', amount: '7730000' }, { property: 'yes' }),
    day,
    'kk',
  );
  assert.equal(comparison(s2).rows[3][2], 'Ерекшелік');
});
test('the reported total is optional and even a three-tenge discrepancy requires correction', () => {
  const mismatched = report(file({}, { recordedTotal: '6 920 003', stable: 'yes' }), day, 'kk');
  assert.equal(mismatched.r.discrepancy, 300);
  assert.deepEqual(mismatched.paths.map((v) => v[1]), ['unknown', 'unknown', 'unknown']);
  assert.match(dossier(mismatched).facts, /3 ₸/);
  assert.equal(result({}, { recordedTotal: '6 920 000,00' }).outside, 'yes');
  assert.equal(result({}, { recordedTotal: 'wrong' }).overall, 'unknown');
});
test('no prior payments must be confirmed before counting from the first missed payment', () => {
  const loan = { since: '', overdue: '2025-03-01' };
  assert.equal(result(loan).twelve, 'unknown');
  assert.equal(result({ ...loan, neverPaid: true }).twelve, 'yes');
  assert.equal(result({ ...loan, neverPaid: true, deduction: '2025-05-05' }).overall, 'unknown');
  const recent = report(file({ ...loan, neverPaid: true, overdue: '2026-09-21' }), day, 'kk');
  assert.equal(grounds(recent).rows[2][2], 'Жоқ');
  assert.match(individualReview(recent)[0], /21.09.2027/);
});
test('the later qualifying payment or account deduction resets only that loan', () => {
  const paid = report(file({ since: '2025-02-01', deduction: '2026-02-17' }), day, 'kk');
  assert.equal(paid.r.rows[0].from, '2026-02-17');
  assert.equal(paid.r.overall, 'no');
  assert.match(individualReview(paid)[0], /17.02.2027/);
  assert.match(schedules(paid).loans.rows[0][3], /Ұсталым/);
  assert.equal(result({ since: '2025-10-02', deduction: '2025-02-01' }).rows[0].from, '2025-10-02');
});
test('first collection step checks a 12 month period, not the 18 month reporting history', () => {
  const loan = {
    contract: '2025-01-01',
    since: '2025-02-05',
    overdue: '2025-03-05',
    settled: 'yes' as const,
  };
  assert.equal(result({ ...loan, measureDate: '2026-03-05' }).overall, 'yes');
  assert.equal(result({ ...loan, measureDate: '2026-03-06' }).overall, 'no');
  assert.equal(result({ ...loan, overdue: '', measureDate: '2026-03-06' }).overall, 'unknown');
  assert.equal(result({ ...loan, measureDate: '2025-03-03' }).complete, false);
  assert.equal(result({ ...loan, contract: '2024-12-31', measureDate: '2026-03-06' }).settlement, 'yes');
});
test('protected borrowers can own a home without attachable property', () => {
  const f = file({}, { vulnerable: 'yes', property: 'yes', seizable: 'no' });
  assert.match(guidance(report(f, day, 'kk')).fee, /бюджеттен/);
  assert.match(guidance(report({ ...f, seizable: 'yes' }, day, 'kk')).fee, /өз қаражатыңыздан/);
});
test('only selected packages with descriptions may appear in a client dossier', () => {
  const d = file();
  d.offers[1] = { title: '', details: 'Review one contract', price: 'PRICE-EXAMPLE' };
  const printed = () => preparation(report(d, day, 'kk'));
  assert.equal(printed().length, 3);
  assert.doesNotMatch(JSON.stringify(printed()), /PRICE-EXAMPLE/);
  d.offersEnabled = true;
  assert.deepEqual(printed(), [{ ...d.offers[1], title: 'Сүйемелдеу' }]);
  d.offersEnabled = false;
  assert.doesNotMatch(JSON.stringify(printed()), /PRICE-EXAMPLE/);
});
test('Kazakh and Russian exports use the same case and localize generated content only', () => {
  const original = file({ name: 'Кредитор №1', deduction: '2026-03-12' }, {
    author: 'Маман А',
    client: 'Тексеру',
    remarks: 'Қосымша жазба',
  });
  const snapshot = structuredClone(original);
  const kk = report(original, day, 'kk'), ru = report(original, day, 'ru');
  assert.deepEqual(kk.r, ru.r);
  assert.deepEqual(kk.paths.map((p) => p[1]), ru.paths.map((p) => p[1]));
  assert.match(dossier(kk).title, /БАНКРОТТЫҒЫ/);
  assert.match(dossier(ru).title, /БАНКРОТСТВО/);
  assert.match(schedules(kk).loans.headings[0], /шарт/);
  assert.match(schedules(ru).loans.headings[0], /договор/);
  for (const s of [kk, ru]) {
    assert.match(schedules(s).loans.rows[0][0], /Кредитор №1/);
    assert.ok(s.notes.some((n) => n[1] === snapshot.remarks));
    assert.deepEqual(s.data, snapshot);
  }
});
test('localized samples describe the same debts with translated example answers', () => {
  const kk = example('kk'), ru = example('ru');
  assert.deepEqual(assess(kk, day), assess(ru, day));
  assert.equal(kk.author, ru.author);
  assert.match(kk.loans[0].enforcement, /Атқарушылық/);
  assert.match(ru.loans[0].enforcement, /исполнительное/);
});

test('full IIN is opt-in and partial or absent IIN never expands into invented digits', () => {
  assert.equal(reportIin('000000123456'), '•••• •••• 3456');
  assert.equal(reportIin('000000123456', true), '0000 0012 3456');
  assert.equal(reportIin('0073', true), '•••• •••• 0073');
  assert.equal(reportIin('', true), '');
  for (const bad of ['123', '00000', '12xx', '12345678901', '1234567890123']) {
    assert.equal(validIinLength(bad), false);
    assert.throws(() => reportIin(bad, true));
  }
});

const modernAssets = {
  ...assets,
  cover: readFileSync('public/bankruptcy-cover.pdf'),
  serif: readFileSync('public/fonts/report/serif/Bold.ttf'),
};
test('modern PDF adds a cover without changing the assessment, notes, author or classic export', async () => {
  for (const lang of ['kk', 'ru', 'en'] as const) {
    const summary = report(example(lang), day, lang);
    const original = structuredClone(summary.data);
    const blob = await makeReport(summary, true, modernAssets, { design: 'modern', showFullIin: false });
    const pdf = await PDFDocument.load(await blob.arrayBuffer());
    assert.equal(pdf.getAuthor(), original.author);
    assert.equal(pdf.getPageCount(), 5);
    assert.ok(
      pdf.getPages().every((p) => p.getWidth() === PageSizes.A4[0] && p.getHeight() === PageSizes.A4[1]),
    );
    assert.equal(pdf.getPage(3).node.Annots()?.size(), 2);
    assert.deepEqual(summary.data, original);
    const classic = await makeReport(summary, true, assets, { design: 'classic', showFullIin: true });
    assert.equal((await PDFDocument.load(await classic.arrayBuffer())).getPageCount(), 4);
  }
});
