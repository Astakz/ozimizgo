import { useState, type CSSProperties } from 'react';
import { useTranslation } from 'react-i18next';
import { Calculator as CalculatorIcon, CalendarDays, ChevronDown, Info, RotateCcw } from 'lucide-react';
import { Header } from '@/components/Header';
import { Footer } from '@/components/Footer';
import { useCopy } from '@/components/admin/control';
import { calculateLoan, defaults, limits, parseField, type Field, type Loan } from '@/components/loan/model';
import './Calculator.css';

const group = new Intl.NumberFormat('ru-RU', { useGrouping: true, maximumFractionDigits: 2 });
const money = (n: number) => group.format(n) + '\u00a0₸';
const fields = ['amount', 'months', 'rate'] as const;

function Schedule({ rows }: { rows: ReturnType<typeof calculateLoan>['rows'] }) {
  const tr = useCopy();
  const title = tr('Төлем кестесі', 'График платежей', 'Payment schedule');
  return (
    <details className="loan-schedule">
      <summary>
        <CalendarDays aria-hidden="true" size={20} />
        {title}
        <ChevronDown aria-hidden="true" size={18} />
      </summary>
      <div role="region" tabIndex={0} aria-label={title}>
        <table>
          <thead>
            <tr>
              <th scope="col">{tr('Ай', 'Месяц', 'Month')}</th>
              <th scope="col">{tr('Төлем', 'Платёж', 'Payment')}</th>
              <th scope="col">{tr('Негізгі борыш', 'Основной долг', 'Principal')}</th>
              <th scope="col">{tr('Сыйақы', 'Проценты', 'Interest')}</th>
              <th scope="col">{tr('Қарыз қалдығы', 'Остаток долга', 'Balance')}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.month}>
                <th scope="row">{row.month}</th>
                <td>{money(row.due)}</td>
                <td>{money(row.principal)}</td>
                <td>{money(row.interest)}</td>
                <td>{money(row.balance)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p>
        {tr(
          'Сомалар теңгеге дейін дөңгелектелген. Жекелеген айларда төлем 1 ₸-ге өзгеруі мүмкін.',
          'Суммы округлены до тенге. Платежи в отдельные месяцы могут отличаться на 1 ₸.',
          'Amounts are rounded to whole tenge. Payments can vary by 1 ₸ due to rounding.',
        )}
      </p>
    </details>
  );
}

export default function Calculator() {
  const { t, i18n } = useTranslation();
  const tr = useCopy();
  const [loan, setLoan] = useState<Loan>(defaults);
  const [draft, setDraft] = useState<Partial<Record<Field, string>>>({});
  const invalid = (key: Field) => draft[key] !== undefined && parseField(key, draft[key]) === null;
  const report = fields.some(invalid) ? null : calculateLoan(loan);
  const labels = {
    amount: tr('Несие сомасы', 'Сумма кредита', 'Loan amount'),
    months: tr('Несие мерзімі', 'Срок кредита', 'Loan term'),
    rate: tr('Жылдық мөлшерлеме', 'Годовая ставка', 'Annual interest rate'),
  };
  const units = { amount: '₸', months: tr('ай', 'мес.', 'mo.'), rate: '%' };
  const decimal = (value: number) =>
    i18n.language.startsWith('en') ? String(value) : String(value).replace('.', ',');
  const format = (key: Field, value: number) => (key === 'amount' ? group.format(value) : decimal(value));
  function update(key: Field, value: number) {
    setLoan((previous) => ({ ...previous, [key]: value }));
    setDraft((previous) => ({ ...previous, [key]: undefined }));
  }
  const reset = () => {
    setLoan(defaults);
    setDraft({});
  };
  return (
    <div className="loan-page">
      <Header />
      <main className="layout-width loan-main">
        <div className="loan-intro">
          <div className="loan-label">
            <CalculatorIcon size={17} aria-hidden="true" />
            {t('nav.calculator')}
          </div>
          <h1>
            {tr('Ай сайынғы төлемді есептеңіз', 'Оцените будущий платёж', 'Estimate your monthly payment')}
          </h1>
          <p>
            {tr(
              'Соманы, мерзімді немесе мөлшерлемені өзгертіңіз. Нәтиже бірден жаңарады.',
              'Изменяйте параметры — расчёт обновится автоматически.',
              'Change the amount, term or interest rate to update your estimate instantly.',
            )}
          </p>
        </div>
        <div className="loan-board">
          <section className="loan-controls" aria-labelledby="loan-params">
            <div className="loan-panel-top">
              <h2 id="loan-params">{tr('Несие шарттары', 'Параметры кредита', 'Loan details')}</h2>
              <button type="button" onClick={reset}>
                <RotateCcw size={15} aria-hidden="true" />
                {tr('Бастапқы мәндер', 'Сбросить', 'Reset')}
              </button>
            </div>
            {fields.map((key) => {
              const { min, max, step } = limits[key];
              const current = loan[key];
              const unit = units[key];
              const id = 'loan-' + key;
              const bad = invalid(key);
              return (
                <div key={key} className="loan-control">
                  <div className="loan-input-row">
                    <label id={id + '-label'} htmlFor={id}>
                      {labels[key]}
                    </label>
                    <div className="loan-entry" data-invalid={bad}>
                      <input
                        id={id}
                        type="text"
                        autoComplete="off"
                        spellCheck={false}
                        inputMode={key === 'rate' ? 'decimal' : 'numeric'}
                        aria-invalid={bad}
                        aria-describedby={bad ? id + '-error' : id + '-range'}
                        value={draft[key] ?? format(key, current)}
                        onFocus={(event) => event.currentTarget.select()}
                        onChange={(event) => {
                          const value =
                            key === 'amount' &&
                            event.nativeEvent instanceof InputEvent &&
                            event.nativeEvent.inputType.startsWith('delete')
                              ? event.target.value.replace(/\s/g, '')
                              : event.target.value;
                          setDraft((d) => ({ ...d, [key]: value }));
                          const parsed = parseField(key, value);
                          if (parsed !== null) setLoan((old) => ({ ...old, [key]: parsed }));
                        }}
                        onBlur={() => {
                          if (!bad) update(key, current);
                        }}
                        onKeyDown={(event) => {
                          if (event.key === 'Enter') event.currentTarget.blur();
                          if (event.key === 'Escape') update(key, current);
                        }}
                      />
                      <span>{unit}</span>
                    </div>
                  </div>
                  <input
                    type="range"
                    className="loan-range"
                    aria-labelledby={id + '-label'}
                    aria-valuetext={format(key, current) + ' ' + unit}
                    value={current}
                    min={min}
                    max={max}
                    step={step}
                    style={{ '--level': ((current - min) / (max - min)) * 100 + '%' } as CSSProperties}
                    onChange={(e) => update(key, e.currentTarget.valueAsNumber)}
                  />
                  <div className="loan-bounds" id={id + '-range'}>
                    <span>
                      {format(key, min)} {unit}
                    </span>
                    <span>
                      {format(key, max)} {unit}
                    </span>
                  </div>
                  {bad && (
                    <p id={id + '-error'} role="alert">
                      {tr(
                        'Осы аралықтағы мәнді енгізіңіз.',
                        'Введите значение в указанном диапазоне.',
                        'Enter a value within this range.',
                      )}
                    </p>
                  )}
                </div>
              );
            })}
          </section>
          <section
            className="loan-results"
            aria-labelledby="loan-payment"
            aria-live="polite"
            aria-atomic="true"
          >
            <div className="loan-banner">
              <svg viewBox="0 0 460 200" preserveAspectRatio="none" aria-hidden="true">
                {Array.from({ length: 24 }, (_, i) => (
                  <path
                    key={i}
                    d={`M ${110 + i * 3} 215 C 330 ${170 - i * 3} ${325 + i * 3} ${230 - i * 7} 475 ${-20 + i * 8}`}
                  />
                ))}
              </svg>
              <h2 id="loan-payment">{tr('Ай сайынғы төлем', 'Ежемесячный платёж', 'Monthly payment')}</h2>
              <strong data-result="monthly">{report ? money(report.monthly) : '—'}</strong>
              <div>
                <span>{labels.rate}</span>
                <b data-result="rate">{report ? decimal(loan.rate) + '%' : '—'}</b>
              </div>
            </div>
            <div className="loan-breakdown">
              <div className="loan-total">
                <h3>{tr('Жалпы төлем', 'Общая выплата', 'Total repayment')}</h3>
                <strong data-result="total">{report ? money(report.total) : '—'}</strong>
              </div>
              <div className="loan-bar" aria-hidden="true" data-empty={!report}>
                {report && <span style={{ width: (100 * loan.amount) / report.total + '%' }} />}
              </div>
              <dl>
                <div>
                  <dt>{labels.amount}</dt>
                  <dd>{report ? money(loan.amount) : '—'}</dd>
                </div>
                <div>
                  <dt>{tr('Артық төлем', 'Переплата', 'Total interest')}</dt>
                  <dd data-result="interest">{report ? money(report.interest) : '—'}</dd>
                </div>
              </dl>
            </div>
          </section>
        </div>
        {report && <Schedule rows={report.rows} />}
        <p className="loan-note">
          <Info aria-hidden="true" size={16} />
          {tr(
            'Болжамды есеп ай сайын тең төлем жасауды көздейді. Комиссия мен сақтандыру құны есепке алынбаған.',
            'Расчёт предварительный, с равными ежемесячными платежами. Комиссии и страховка не учтены.',
            'Estimate based on equal monthly payments. Fees and insurance are excluded.',
          )}
        </p>
      </main>
      <Footer />
    </div>
  );
}
