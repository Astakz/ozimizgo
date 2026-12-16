import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { PageSizes, PDFDocument } from 'pdf-lib';
import {
  assess,
  type Debt,
  type FileData,
  money,
  tenge,
  todayKZ,
  total,
  validDay,
} from '../src/components/bankruptcy/assessment.ts';
import { example } from '../src/components/bankruptcy/example.ts';
import { report } from '../src/components/bankruptcy/content.ts';
import { makeReport } from '../src/components/bankruptcy/pdf.ts';
const day = '2026-12-16';
function file(loan: Partial<Debt> = {}, changes: Partial<FileData> = {}): FileData {
  const sample = example();
  return {
    ...sample,
    loans: [{ ...sample.loans[0], amount: '6920000', since: '2025-12-16', ...loan }],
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
    const data = example(), s = report(data, day, lang);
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
