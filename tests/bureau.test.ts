import { strict as assert } from 'node:assert';
import test from 'node:test';
import { intake } from '../src/components/bankruptcy/intake/bureau.ts';
import { review, type Source } from '../src/components/bankruptcy/intake/extract.ts';
import { assess, inspectLoan } from '../src/components/bankruptcy/assessment.ts';
import { schedules } from '../src/components/bankruptcy/analysis.ts';
import { report } from '../src/components/bankruptcy/content.ts';

const day = '2026-12-18';
type Line = [number, number, string];
function page(file: number, num: number, lines: Line[]): Source {
  return {
    file,
    page: num,
    ocr: false,
    text: lines.map((x) => x[2]).join(' | '),
    cells: lines.map(([x, y, text]) => ({ x, y, right: x + 50, text })),
  };
}
const first = page(0, 1, [
  [97, 106, 'Персональный кредитный отчет (краткая форма)'],
  [97, 153, 'Получатель: Другой Человек'],
  [665, 153, 'Дата выдачи: 14.12.2026'],
  [99, 231, 'Фамилия:'],
  [171, 231, 'Үлгі'],
  [99, 246, 'Имя:'],
  [135, 246, 'Сынақ'],
  [149, 600, 'РНН'],
  [257, 600, '000000000007'],
  [149, 711, 'ИИН'],
  [257, 711, '000000000000'],
  [97, 847, 'Действующие обязательства: 2'],
  [175, 893, 'Общая сумма задолженности/валюта:'],
  [256, 912, '1 000 000.20 KZT'],
]);
const gkb = page(0, 2, [
  [130, 208, 'Кредитор:'],
  [246, 208, 'Номер договора:'],
  [99, 223, 'Тест Банк'],
  [109, 236, 'Демо'],
  [251, 229, 'TEST-01'],
  [395, 229, '500 000.10 KZT'],
  [578, 229, '0'],
  [684, 229, 'Нет данных'],
  [817, 229, 'Нет данных'],
  [99, 249, 'Тест Банк'],
  [118, 262, 'Демо'],
  [251, 256, 'TEST-02'],
  [395, 256, '500 000.10 KZT'],
  [578, 256, '360'],
  [684, 256, '01.01.2024'],
  [817, 256, '0.00 KZT'],
]);
const pkb = page(1, 1, [
  [337, 54, 'www.1cb.kz'],
  [57, 123, 'ПОЛНЫЙ ПЕРСОНАЛЬНЫЙ КРЕДИТНЫЙ ОТЧЕТ'],
  [826, 122, 'ID 1234'],
  [885, 122, '14.12.2026 12:34:00'],
  [57, 148, 'Үлгі Сынақ (00.00.0000 г.)'],
  [64, 190, 'ИИН/БИН :'],
  [171, 190, '000000000000'],
  [562, 377, 'Непогашенная сумма по'],
  [136, 384, 'Кредитор'],
  [136, 424, 'МФО Демо'],
  [304, 424, 'Заёмщик'],
  [353, 424, '03.01.2023'],
  [409, 424, '999 999 KZT'],
  [468, 424, '12 000 KZT'],
  [562, 424, '20 000.10 KZT'],
  [657, 417, '100 000.50'],
  [657, 431, 'KZT'],
  [715, 424, '245'],
  [795, 424, '100 KZT'],
  [881, 424, '11.12.2026'],
  [62, 617, 'Итого:'],
  [562, 617, '20 000.10 KZT'],
  [657, 617, '100 000.50 KZT'],
  [795, 617, '100 KZT'],
]);
const detail = page(1, 3, [
  [57, 225, 'ДЕЙСТВУЮЩИЕ ДОГОВОРА'],
  [159, 382, 'МФО Демо'],
  [506, 382, 'Сумма просроченных взносов:'],
  [664, 382, '100 000.50 KZT'],
  [503, 446, 'Фаза договора :'],
  [619, 446, 'Действующий'],
  [503, 476, 'Статус договора :'],
  [619, 476, 'Действует'],
  [281, 491, 'Номер договора:'],
  [404, 491, 'TEST-DEMO'],
  [281, 513, 'Дата начала срока действия'],
  [404, 520, '03.01.2023'],
  [281, 527, 'договора:'],
  [503, 644, 'Сумма последнего платежа:'],
  [619, 644, '12000.00KZT'],
  [503, 666, 'Дата последнего платежа :'],
  [619, 666, '03.05.2024'],
]);
test('GKB keeps distinct agreements from one lender, including wrapped names and zero payments', () => {
  const r = intake([first, gkb], day).reports[0];
  const { result, conflicts } = review(r.items, '', day);
  assert.equal(r.issuer, 'gkb');
  assert.equal(r.issued, '2026-12-14');
  assert.equal(result.client, 'Үлгі Сынақ');
  assert.equal(result.iin, '000000000000');
  assert.equal(result.loans.length, 2);
  assert.equal(result.loans[0].name, 'Тест Банк Демо');
  assert.equal(result.loans[1].snapshot?.days, 360);
  assert.equal(r.items.at(-1)?.payment, '');
  assert.equal(result.loans[1].neverPaid, false);
  assert.equal(inspectLoan(result.loans[1], day).months, null);
  assert.equal(result.complete, false);
  assert.equal(r.declared, 100000020);
  assert.deepEqual([...r.warnings], ['payment']);
  assert.deepEqual(conflicts, []);
  assert.equal(assess(result, day).overall, 'unknown');
  assert.ok(schedules(report(result, day, 'kk')).loans.rows[1][2].includes('360 күн'));
});
test('1CB separates arrears and principal from instalments, penalties and closed history', () => {
  const closed = page(1, 8, [[57, 237, 'ЗАВЕРШЕННЫЕ ДОГОВОРЫ'], [60, 433, 'Кредитор: Банк'], [
    62,
    481,
    'Сумма долга: 777 777 KZT',
  ]]);
  const r = intake([pkb, detail, closed], day).reports[0];
  const debts = r.items.filter((f) => f.debt);
  assert.equal(debts.length, 1);
  const d = debts[0];
  assert.equal(d.payment, '2024-05-03');
  assert.equal(d.debt.since, '');
  assert.equal(d.debt.overdue, '');
  assert.equal(d.debt.contract, '2023-01-03');
  assert.equal(d.bureau.detail, 3);
  assert.equal(d.bureau.penalty, 10000);
  assert.equal(d.bureau.days, 245);
  assert.equal(d.bureau.asOf, '2026-12-11');
  assert.equal(d.debt.amount, '120000.60');
  assert.equal(r.declared, 12000060);
  assert.deepEqual([...r.warnings], []);
});
test('mismatched identifiers block a combined case, two reports are alternative sources', () => {
  const both = intake([pkb, detail, first, gkb, page(2, 1, [[200, 211, 'Айлық табыс: 210 000 теңге']])], day);
  assert.equal(both.reports.length, 2);
  assert.equal(both.extra.length, 1);
  assert.equal(both.extra[0].value, '210000');
  assert.equal(both.multiple, false);
  assert.ok(
    intake([{ ...pkb, text: pkb.text.replace('000000000000', '000000000010') }, first, gkb], day).multiple,
  );
  assert.equal(
    intake([first, gkb, { ...first, file: 1 }, { ...gkb, file: 1 }], day).reports[0].items.filter((i) =>
      i.debt
    ).length,
    2,
  );
});
test('incomplete tables, OCR-only bureau output, other roles and foreign currency do not invent debt', () => {
  const missing = intake([first], day).reports[0];
  assert.ok(missing.warnings.has('count'));
  assert.ok(missing.warnings.has('layout'));
  const foreign = intake(
    [first, { ...gkb, cells: gkb.cells.map((b) => ({ ...b, text: b.text.replace('KZT', 'USD') })) }],
    day,
  ).reports[0];
  assert.ok(foreign.warnings.has('money'));
  assert.equal(foreign.items.some((i) => i.debt), false);
  const other = intake(
    [{ ...pkb, cells: pkb.cells.map((b) => ({ ...b, text: b.text.replace('Заёмщик', 'Гарант') })) }],
    day,
  ).reports[0];
  assert.ok(other.warnings.has('role'));
  assert.equal(other.items.some((i) => i.debt), false);
  assert.equal(
    intake([{ ...pkb, ocr: true, cells: undefined }], day).reports[0].items.some((i) => i.debt),
    false,
  );
});
test('an ambiguous detail page cannot supply a payment date', () => {
  const r = intake([pkb, detail, { ...detail, page: 4 }], day).reports[0];
  assert.ok(r.warnings.has('partial'));
  assert.equal(r.items.find((t) => t.debt)?.payment, '');
});
test('combined scans cannot hide a conflicting second borrower', () => {
  const second = page(0, 4, [[99, 231, 'ИИН/БИН : 000000000099']]);
  assert.equal(intake([first, gkb, second], day).multiple, true);
});
