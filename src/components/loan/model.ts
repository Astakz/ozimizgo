export const limits = {
  amount: { min: 50_000, max: 5_000_000, step: 10_000 },
  months: { min: 3, max: 120, step: 1 },
  rate: { min: 5, max: 56, step: 0.1 },
} as const;

export type Field = keyof typeof limits;
export type Loan = Record<Field, number>;
export const defaults: Loan = { amount: 3_000_000, months: 24, rate: 20 };

export function parseField(field: Field, value: string) {
  const raw = value.trim().replace(',', '.');
  const format =
    field === 'rate'
      ? /^\d+(?:\.\d{0,2})?$/
      : field === 'amount'
        ? /^(?:\d+|\d{1,3}(?:[ \u00a0\u202f]\d{3})+)$/
        : /^\d+$/;
  if (!format.test(raw)) return null;
  const n = Number(raw.replace(/\s/g, ''));
  const { min, max } = limits[field];
  return n >= min && n <= max ? n : null;
}

// Monthly payments in arrears, constant nominal APR, no fees or insurance.
// Round cumulative values for display only, so monthly rows reconcile to the total.
export function calculateLoan({ amount, months, rate }: Loan) {
  if (
    parseField('amount', String(amount)) == null ||
    parseField('months', String(months)) == null ||
    parseField('rate', String(rate)) == null
  )
    throw new RangeError('Invalid loan parameters');
  const r = rate / 1200;
  const factor = Math.log1p(r);
  const payment = (amount * r) / -Math.expm1(-months * factor);
  const total = Math.round(payment * months);
  const rows = [];
  let balance = amount;
  let paid = 0;
  for (let month = 1; month <= months; month++) {
    const cumulative = Math.round(payment * month);
    const remaining = Math.round((payment * -Math.expm1(-(months - month) * factor)) / r);
    const principal = balance - remaining;
    const due = cumulative - paid;
    rows.push({ month, due, principal, interest: due - principal, balance: remaining });
    paid = cumulative;
    balance = remaining;
  }
  return { monthly: Math.round(payment), total, interest: total - amount, rows };
}
