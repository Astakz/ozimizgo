import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateLoan, defaults, parseField } from '../src/components/loan/model';

test('calculator matches the sample and rounds only after computing total', () => {
  const r = calculateLoan(defaults);
  assert.equal(r.monthly, 152_687);
  assert.equal(r.total, 3_664_498);
  assert.equal(r.interest, 664_498);
  assert.equal(r.rows[0].interest, 50_000);
  assert.equal(r.rows[0].balance, 2_897_313);
  assert.equal(r.rows.length, 24);
});

test('all schedules pay the loan off exactly and reconcile with the displayed amounts', () => {
  for (const amount of [50_000, 317_159, 5_000_000])
    for (const months of [3, 17, 120])
      for (const rate of [5, 18.75, 56]) {
        const r = calculateLoan({ amount, months, rate });
        const factor = 1 + rate / 1200;
        const presentValue = Array.from({ length: months }, (_, i) => factor ** -(i + 1)).reduce(
          (a, b) => a + b,
        );
        assert.equal(r.monthly, Math.round(amount / presentValue));
        assert.equal(r.total, Math.round((months * amount) / presentValue));
        assert.equal(r.rows[months - 1].balance, 0);
        assert.equal(
          r.rows.reduce((s, row) => s + row.principal, 0),
          amount,
        );
        assert.equal(
          r.rows.reduce((s, row) => s + row.interest, 0),
          r.interest,
        );
        assert.equal(
          r.rows.reduce((s, row) => s + row.due, 0),
          r.total,
        );
        assert.ok(
          r.rows.every(
            (row) => row.principal > 0 && row.interest > 0 && row.due === row.principal + row.interest,
          ),
        );
      }
});

test('localized numbers and boundaries are parsed without silently changing the amount', () => {
  for (const s of ['18,75', '18.75']) assert.equal(parseField('rate', s), 18.75);
  for (const s of ['3 000 000', '3\u202f000\u202f000', '3\u00a0000\u00a0000'])
    assert.equal(parseField('amount', s), 3_000_000);
  for (const s of ['', '0', '-100000', '49999', '5000001', '3e6', '10 00 000', '55000.50'])
    assert.equal(parseField('amount', s), null);
  for (const s of ['2', '121', '3.5', '12a']) assert.equal(parseField('months', s), null);
  for (const s of ['4.99', '56,01', '5.999', '5,2.1', 'Infinity']) assert.equal(parseField('rate', s), null);
  assert.throws(() => calculateLoan({ ...defaults, months: 0 }), RangeError);
});
