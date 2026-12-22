import { useServiceAction } from '@/components/admin/useServiceAction';
import { type FormEvent, type ReactNode, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  CircleHelp,
  Download,
  FileText,
  Landmark,
  LockKeyhole,
  Plus,
  RotateCcw,
  Share2,
  Trash2,
  XCircle,
} from 'lucide-react';
import { Header } from '@/components/Header';
import { useAuth } from '@/hooks/useAuth';
import {
  type Answer,
  blankFile,
  blankHolding,
  blankLoan,
  type Debt,
  type FileData,
  money,
  needsSettlement,
  printDate,
  tenge,
  todayKZ,
  total,
  validDay,
  validLoanDates,
  withinThreeYears,
} from '@/components/bankruptcy/assessment';
import { budget, type Lang, law, report, type Summary } from '@/components/bankruptcy/content';
import { comparison, guidance, schedules, terms } from '@/components/bankruptcy/analysis';
import { Intake } from '@/components/bankruptcy/intake/Intake';
import { Inventory, Receivables, ReportTable } from '@/components/bankruptcy/Records';
import {
  dossier,
  grounds,
  individualReview,
  preparation,
  serviceTitles,
} from '@/components/bankruptcy/dossier';
import { example } from '@/components/bankruptcy/example';
import { type ReportDesign, reportIin, validIinLength } from '@/components/bankruptcy/reportOptions';
import '@/components/bankruptcy/styles.css';

const pdfLabels: Record<Lang, string> = { kk: 'Қазақша PDF', ru: 'PDF на русском', en: 'English PDF' };
const cycle: Answer[] = ['yes', 'no', 'unknown'];
const symbols = { yes: CheckCircle2, no: XCircle, unknown: CircleHelp };
function Status({ value, s }: { value: Answer; s: Summary }) {
  const Icon = symbols[value];
  return (
    <span className={'bk-status ' + value}>
      <Icon size={16} />
      {s.l.decision[value]}
    </span>
  );
}
function Results({ s, downloads }: { s: Summary; downloads: ReactNode }) {
  const { r, l, t, paths, actions, day, data } = s;
  const g = guidance(s), tables = schedules(s), a = dossier(s);
  return (
    <>
      <div className={'bk-result ' + r.overall}>
        <div className='bk-eyebrow'>{l.preliminary} · {printDate(day)}</div>
        <h2>{l.decision[r.overall]}</h2>
        <p>
          {s.target ||
            t(
              'Себептерін төмендегі кестеден қараңыз.',
              'См. основания в таблице ниже.',
              'See the reasons below.',
            )}
        </p>
        <div className='bk-result-sums'>
          <div>
            {l.sum}
            <b>{r.debt ? tenge(r.debt) : '—'}</b>
          </div>
          <div>
            {l.threshold}
            <b>{s.limit}</b>
          </div>
        </div>
      </div>
      <div className='bk-quick-downloads'>{downloads}</div>
      <div className='bk-card bk-read'>
        <h3>{t('Сіздің жағдайыңыз', 'Ваша ситуация', 'Your situation')}</h3>
        <p>{a.facts}</p>
        {individualReview(s).map((v, i) => <p key={i}>{v}</p>)}
        <p>
          <strong>{a.conclusion}</strong>
        </p>
      </div>
      <div className='bk-card'>
        <h3>{t('Рәсімдер бойынша нәтиже', 'Результат по процедурам', 'Result by procedure')}</h3>
        {paths.map(([name, status, desc]) => (
          <div className='bk-path' key={name}>
            <div>
              <strong>{name}</strong>
              <p>{desc}</p>
            </div>
            <Status s={s} value={status} />
          </div>
        ))}
        <p className='bk-fine'>
          {t(
            'Жалпы қорытынды тек банкроттықтың екі рәсіміне қатысты.',
            'Общий вывод относится только к двум процедурам банкротства.',
            'The overall result covers only the two bankruptcy routes.',
          )}
        </p>
      </div>
      <ReportTable table={grounds(s)} open />
      <ReportTable
        table={{
          ...comparison(s),
          title: t('Екі рәсімді салыстыру', 'Сравнение двух процедур', 'Compare the two procedures'),
        }}
      />
      <ReportTable table={tables.profile} />
      <ReportTable table={tables.loans} open />
      <p className='bk-fine'>{g.period}</p>
      {[tables.receivables, tables.collateral, tables.holdings, tables.disposed].map((table) => (
        <ReportTable table={table} key={table.title} />
      ))}
      <details className='bk-card bk-read'>
        <summary>{a.title}</summary>
        <p>{a.intro}</p>
        <h4>{a.kinds}</h4>
        <p>{l.outside} · {l.court}</p>
        <p>{l.recovery}. {g.overview[4][1]}</p>
        <h4>{a.applies}</h4>
        <ol>{a.common.map((v) => <li key={v}>{v}</li>)}</ol>
        <h4>{a.outsideHeading}</h4>
        <ol>{a.outside.map((v) => <li key={v}>{v}</li>)}</ol>
        <p>{a.exception}</p>
        <h4>{a.courtHeading}</h4>
        <ol>{a.court.map((v) => <li key={v}>{v}</li>)}</ol>
        <h4>{a.stageTitle}</h4>
        <ol>{g.stages.map((v) => <li key={v}>{v}</li>)}</ol>
      </details>
      <div className='bk-card bk-read'>
        <h3>{g.u.costs}</h3>
        <p>{a.manager}</p>
        <h4>{a.costHeading}</h4>
        <ul>{a.duties.map((v) => <li key={v}>{v}</li>)}</ul>
        <p>{a.funding}</p>
        <p>{a.social}</p>
        <p>
          <strong>{g.fee}</strong>
        </p>
        <h4>{g.u.risk}</h4>
        <p>{g.house}</p>
        <p>{a.transfer}</p>
        {a.risk.map((v) => <p key={v}>{v}</p>)}
        <h4>{t('Банкроттықтың салдары', 'Последствия банкротства', 'Consequences of bankruptcy')}</h4>
        <p>{g.effects}</p>
        {s.notes.map(([a, b]) => (
          <p key={a}>
            <strong>{a}</strong> · {b}
          </p>
        ))}
      </div>
      <div className='bk-card'>
        <h3>{l.next}</h3>
        <ol>{actions.map((a, i) => <li key={i}>{a}</li>)}</ol>
        <h4>{a.offer}</h4>
        {preparation(s).map((o, i) => (
          <p key={i} style={{ whiteSpace: 'pre-line', overflowWrap: 'anywhere' }}>
            <strong>{o.title}</strong>
            {'\n'}
            {o.details}
            {o.price && (
              <>
                <br />
                <strong>{o.price}</strong>
              </>
            )}
          </p>
        ))}
        <p className='bk-fine'>{l.note} {l.warning}</p>
        <div className='bk-links'>
          <a target='_blank' rel='noreferrer' href={law}>{l.law}</a>
          <a target='_blank' rel='noreferrer' href={budget(day)}>{l.rates}</a>
        </div>
      </div>
    </>
  );
}

function Workspace({ author }: { author: string }) {
  const authorize = useServiceAction('bankruptcy');
  const { i18n } = useTranslation();
  const lang: Lang = i18n.language.startsWith('kk') ? 'kk' : i18n.language.startsWith('en') ? 'en' : 'ru';
  // Only the untouched demonstration uses translated example fields. Once edited,
  // all entered values stay exactly as provided, in every output language.
  const [record, setRecord] = useState<FileData | null>(() => blankFile(author));
  const data = record ?? example(lang);
  const [design, setDesign] = useState<ReportDesign>('classic');
  const [showFullIin, setShowFullIin] = useState(false);
  const [intake, setIntake] = useState<'invite' | 'local' | null>(null);
  const [step, setStep] = useState(0);
  const [issue, setIssue] = useState('');
  const [preparing, setPreparing] = useState<Lang | null>(null);
  const busy = preparing !== null;
  const [demo, setDemo] = useState(false);
  const [day, setDay] = useState(() => todayKZ());
  const summary = report(data, day, lang);
  const { l, t, r } = summary;
  const u = terms(t);
  const patch = (update: Partial<FileData>) => {
    setRecord((x) => ({ ...(x ?? data), ...update }));
    setIssue('');
  };
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [step]);
  const go = (next: number) => {
    setIssue('');
    setDay(todayKZ());
    setStep(next);
  };
  const reset = (sample: boolean) => {
    if (
      (data.client || data.loans[0].name || step !== 0 ||
        JSON.stringify(data) !== JSON.stringify(blankFile(author))) &&
      !window.confirm(
        t(
          'Осы есептегі деректер өшеді. Жалғастырасыз ба?',
          'Текущие данные будут очищены. Продолжить?',
          'Clear the current data and continue?',
        ),
      )
    ) return;
    setRecord(sample ? null : blankFile(author));
    setDemo(sample);
    setShowFullIin(false);
    go(sample ? 3 : 0);
  };
  const badMoney = t(
    'Соманы теңгемен жазыңыз. Тиын үшін үтірден кейін екі цифрға дейін енгізіңіз.',
    'Укажите сумму в тенге, до двух цифр после запятой.',
    'Enter tenge with up to two decimal places.',
  );
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (step === 3) return;
    if (step === 0 && !validIinLength(data.iin)) {
      return setIssue(t(
        'ЖСН-нің соңғы 4 санын немесе барлық 12 санын енгізіңіз.',
        'Введите последние 4 цифры ИИН или все 12 цифр.',
        'Enter the last 4 or all 12 digits of the IIN.',
      ));
    }
    if (step === 0 && (!data.client.trim() || !data.author.trim())) {
      return setIssue(
        t(
          'Клиент пен есепті дайындаған адамды көрсетіңіз.',
          'Укажите клиента и автора отчёта.',
          'Enter the client and report author.',
        ),
      );
    }
    if (step === 1) {
      for (const [i, d] of data.loans.entries()) {
        const num = '№' + (i + 1) + ' · ';
        if (!d.name.trim() || !money(d.amount)) {
          return setIssue(
            num +
              t(
                'Кредитор атауын және нөлден жоғары соманы енгізіңіз.',
                'Укажите кредитора и положительную сумму.',
                'Enter a creditor and a positive balance.',
              ),
          );
        }
        if (!validLoanDates(d, day)) {
          return setIssue(
            num + t('Күндер ретін тексеріңіз.', 'Проверьте порядок дат.', 'Check the order of dates.'),
          );
        }
      }
      if (!total(data.loans) || data.recordedTotal.trim() && !money(data.recordedTotal)) {
        return setIssue(badMoney);
      }
    }
    if (step === 2) {
      if (
        data.sales === 'yes' && data.disposed.some((item) => item.date && !withinThreeYears(item.date, day))
      ) {
        return setIssue(
          t(
            'Иеліктен шыққан күн соңғы үш жылға кіруі керек.',
            'Укажите сделку за последние три года.',
            'Use a transfer date within the last three years.',
          ),
        );
      }
      if (data.offersEnabled && data.offers.some((o) => o.price.trim() && !o.details.trim())) {
        return setIssue(
          t(
            'Бағасы бар қызметке сипаттама қосыңыз.',
            'Добавьте описание для услуги с ценой.',
            'Describe each priced service.',
          ),
        );
      }
      if (data.spouseIncome && money(data.spouseIncome) === null) return setIssue(badMoney);
      if (
        data.receivableStatus === 'yes' &&
        (!data.receivables.length || data.receivables.some((v) => !v.name.trim() || !money(v.amount)))
      ) {
        return setIssue(
          t(
            'Дебиторды және оң соманы енгізіңіз.',
            'Укажите дебитора и положительную сумму.',
            'Enter a debtor and a positive balance.',
          ),
        );
      }
      for (const [flag, items] of [[data.property, data.holdings], [data.sales, data.disposed]] as const) {
        if (
          flag === 'yes' &&
          (!items.length || items.some((v) => !v.item.trim() || v.date && !validDay(v.date, day)))
        ) {
          return setIssue(
            t(
              'Мүліктің атауы мен күнін тексеріңіз.',
              'Проверьте название объекта и дату.',
              'Check the asset name and date.',
            ),
          );
        }
      }

      if (
        data.income && money(data.income) === null ||
        data.property === 'yes' && data.assetValue && money(data.assetValue) === null
      ) return setIssue(badMoney);
      if (data.stable === 'yes' && money(data.income) === 0) {
        return setIssue(
          t(
            'Тұрақты табыс бар болса, сомасын нақтылаңыз немесе бос қалдырыңыз.',
            'При стабильном доходе уточните сумму или оставьте поле пустым.',
            'Check the income amount or leave it blank.',
          ),
        );
      }
    }
    if (step === 2 && !(await authorize())) return;
    go(step + 1);
  }
  async function deliver(language: Lang, share = false) {
    if (busy) return;
    if (todayKZ() !== day) {
      setDay(todayKZ());
      setIssue(
        t(
          'Күн ауысты. Жаңартылған есепті тексеріңіз.',
          'Дата изменилась. Проверьте новый расчёт.',
          'The date changed. Review the updated result.',
        ),
      );
      return;
    }
    setPreparing(language);
    setIssue('');
    try {
      const { makeReport } = await import('@/components/bankruptcy/pdf');
      const output = language === lang ? summary : report(record ?? example(language), day, language);
      const blob = await makeReport(output, demo, undefined, { design, showFullIin });
      const filename = 'OzimizGO-' + (demo ? 'Sample-' : '') + 'Bankruptcy-' +
        (design === 'modern' ? 'Modern-' : '') + day + '-' +
        language.toUpperCase() + '.pdf';
      const file = new File([blob], filename, {
        type: 'application/pdf',
      });
      if (share) {
        if (!navigator.canShare?.({ files: [file] })) throw Error('share');
        await navigator.share({ files: [file], title: 'OzimizGO · ' + output.l.name });
      } else {
        const url = URL.createObjectURL(file), a = document.createElement('a');
        a.href = url;
        a.download = file.name;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 60000);
      }
    } catch (e) {
      if (e instanceof Error && e.name === 'AbortError') return;
      setIssue(
        share
          ? t(
            'Файлды жүктеп, таңдаған қосымшаңызбен жіберіңіз.',
            'Скачайте файл и отправьте через ваше приложение.',
            'Download and share the file from your device.',
          )
          : t(
            'PDF жасалмады. Байланысты тексеріп, қайталаңыз.',
            'Не удалось создать PDF. Проверьте соединение и повторите.',
            'Could not create the PDF. Check your connection and retry.',
          ),
      );
    } finally {
      setPreparing(null);
    }
  }
  const textField = (
    label: string,
    value: string,
    onChange: (v: string) => void,
    opts: {
      max?: number;
      long?: boolean;
      amount?: boolean;
      date?: boolean;
      required?: boolean;
      placeholder?: string;
      digits?: boolean;
    } = {},
  ) => {
    const props = {
      value,
      maxLength: opts.max ?? (opts.amount ? 20 : 100),
      required: opts.required,
      placeholder: opts.placeholder,
      autoComplete: 'off',
      onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => onChange(e.target.value),
    };
    return (
      <label className={'bk-field' + (opts.long ? ' wide' : '')}>
        <span>{label}{opts.required ? ' *' : ''}</span>
        {opts.long ? <textarea rows={2} {...props} /> : (
          <input
            type={opts.date ? 'date' : 'text'}
            {...props}
            inputMode={opts.amount ? 'decimal' : opts.digits ? 'numeric' : undefined}
            min={opts.date ? '1900-01-01' : undefined}
            max={opts.date ? day : undefined}
          />
        )}
      </label>
    );
  };
  const field = (k: keyof FileData, title: string, o: Parameters<typeof textField>[3] = {}) =>
    textField(title, String(data[k]), (v) => patch({ [k]: v }), o);
  const ask = (name: string, value: Answer, fn: (v: Answer) => void, hint?: string) => (
    <div className='bk-question' role='group' aria-label={name}>
      <div>{name}{hint && <p>{hint}</p>}</div>
      <div className='bk-switch'>
        {cycle.map((x) => (
          <button
            type='button'
            aria-pressed={value === x}
            key={x}
            onClick={() => fn(x)}
          >
            {l.choice[x]}
          </button>
        ))}
      </div>
    </div>
  );
  const q = (
    k:
      | 'citizen'
      | 'entrepreneur'
      | 'prior'
      | 'insolvent'
      | 'property'
      | 'sales'
      | 'stable'
      | 'aid'
      | 'business'
      | 'participant'
      | 'seizable'
      | 'vulnerable'
      | 'receivableStatus',
    label: string,
    hint?: string,
  ) =>
    ask(label, data[k], (x) => {
      const update: Partial<FileData> = { [k]: x };
      if (x === 'yes') {
        if (k === 'property' && !data.holdings.length) update.holdings = [blankHolding()];
        if (k === 'sales' && !data.disposed.length) update.disposed = [blankHolding()];
        if (k === 'receivableStatus' && !data.receivables.length) {
          update.receivables = [{ name: '', amount: '', basis: '' }];
        }
      }
      patch(update);
    }, hint);
  const editLoan = (i: number, value: Partial<Debt>) =>
    patch({ loans: data.loans.map((d, j) => j === i ? { ...d, ...value } : d), complete: false });
  const languages: Lang[] = lang === 'en' ? ['en', 'kk', 'ru'] : lang === 'ru' ? ['ru', 'kk'] : ['kk', 'ru'];
  const sendButtons = (
    <div className='bk-downloads' role='group' aria-label={l.file}>
      <div className='bk-format' role='group' aria-label={t('PDF дизайны', 'Дизайн PDF', 'PDF design')}>
        <strong>{t('PDF дизайны', 'Дизайн PDF', 'PDF design')}</strong>
        <div className='bk-designs'>
          {(['classic', 'modern'] as const).map((id) => (
            <button
              key={id}
              type='button'
              className={'bk-design ' + id}
              aria-pressed={design === id}
              disabled={busy}
              onClick={() => setDesign(id)}
            >
              <span className='bk-mini' aria-hidden='true' />
              {id === 'classic'
                ? t('Классика', 'Классика', 'Classic')
                : t('Заманауи', 'Современный', 'Modern')}
              {id === design && <CheckCircle2 size={15} aria-hidden='true' />}
            </button>
          ))}
        </div>
        {step === 3 && data.iin && validIinLength(data.iin) && (
          <div className='bk-id-option'>
            <span>
              {t('ЖСН', 'ИИН', 'IIN')} <b>{reportIin(data.iin, showFullIin)}</b>
            </span>
            {data.iin.length === 12 && (
              <label>
                <input
                  type='checkbox'
                  checked={showFullIin}
                  disabled={busy}
                  onChange={(event) => setShowFullIin(event.target.checked)}
                />
                {t('PDF-те толық көрсету', 'Показать полностью в PDF', 'Show full IIN in PDF')}
              </label>
            )}
          </div>
        )}
      </div>
      {languages.map((language) => {
        const label = pdfLabels[language];
        const shareLabel = t('Бөлісу', 'Поделиться', 'Share') + ' · ' + label;
        const pending = preparing === language;
        return (
          <div className='bk-download-row' key={language}>
            <button
              type='button'
              lang={language}
              onClick={() => deliver(language)}
              disabled={busy}
              className='bk-primary'
              aria-busy={pending}
            >
              <Download size={17} aria-hidden='true' />
              {pending ? <span lang={lang}>{t('Дайындалуда…', 'Подготовка…', 'Preparing…')}</span> : label}
            </button>
            {typeof navigator.share === 'function' && (
              <button
                type='button'
                className='bk-soft'
                title={shareLabel}
                aria-label={shareLabel}
                onClick={() => deliver(language, true)}
                disabled={busy}
              >
                <Share2 size={16} aria-hidden='true' />
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
  return (
    <main className='bk-main'>
      <div className='bk-top'>
        <div>
          <div className='bk-eyebrow'>
            <Landmark size={16} />OzimizGO · {t('Жеке тұлғалар', 'Физические лица', 'Individuals')}
          </div>
          <h1>{l.name}</h1>
        </div>
        <button type='button' className='bk-soft' disabled={busy || !!intake} onClick={() => reset(false)}>
          <RotateCcw size={16} />
          {t('Жаңа клиент', 'Новый клиент', 'New client')}
        </button>
      </div>
      <div className='bk-steps'>
        {l.steps.map((label, i) => (
          <button
            type='button'
            key={i}
            aria-current={step === i ? 'step' : undefined}
            disabled={busy || i >= step}
            onClick={() => go(i)}
          >
            <span>{i < step ? <Check size={16} /> : i + 1}</span>
            {label}
          </button>
        ))}
      </div>
      {demo && (
        <p className='bk-demo'>
          {t(
            'Үлгі есеп. Барлық дерек ойдан құрастырылған. Нақты есеп үшін «Жаңа клиент» таңдаңыз.',
            'Это пример с вымышленными данными. Для работы выберите «Новый клиент».',
            'Fictional example. Select New client for a real report.',
          )}
        </p>
      )}
      {step === 0 && (
        <Intake
          key={intake ?? 'closed'}
          lang={lang}
          mode={intake}
          change={setIntake}
          author={data.author}
          apply={(next) => {
            const empty = { ...blankFile(data.author), contact: data.contact };
            if (JSON.stringify(data) !== JSON.stringify(empty) && !window.confirm(t(
              'Осы сауалнамадағы клиент мәліметтері таңдалған деректермен ауыстырылады. Жалғастырасыз ба?',
              'Текущие данные клиента будут заменены выбранными. Продолжить?',
              'Replace the current client data with the selected entries?',
            ))) return;
            setRecord({ ...next, contact: data.contact });
            setShowFullIin(false);
            setDemo(false);
            setIntake(null);
            go(0);
            window.scrollTo(0, 0);
          }}
        />
      )}
      <div className='bk-layout' style={intake ? { display: 'none' } : undefined}>
        <form key={step} onSubmit={submit} autoComplete='off' className='bk-form'>
          {step === 0 && (
            <>
              <section className='bk-card'>
                <h2>{l.details}</h2>
                <p className='bk-desc'>
                  {t(
                    'Клиенттің келісімімен толтырыңыз. ЖСН міндетті емес. Әдепкіде PDF-те соңғы 4 саны ғана көрінеді.',
                    'Заполняйте с согласия клиента. ИИН необязателен. По умолчанию в PDF видны только последние 4 цифры.',
                    'Obtain client consent. The IIN is optional. The PDF shows only the last 4 digits by default.',
                  )}
                </p>
                <div className='bk-grid'>
                  {field(
                    'client',
                    t('Клиенттің толық аты-жөні', 'ФИО клиента полностью', 'Client’s full name'),
                    {
                      required: true,
                      max: 85,
                      placeholder: t(
                        'Әлімова Айдана Ерланқызы',
                        'Фамилия, имя, отчество',
                        'First and last name',
                      ),
                    },
                  )}
                  {textField(
                    t('ЖСН (4 немесе 12 сан)', 'ИИН (4 или 12 цифр)', 'IIN (4 or 12 digits)'),
                    data.iin,
                    (value) => {
                      setShowFullIin(false);
                      patch({ iin: value.replace(/\s/g, '') });
                    },
                    { digits: true, max: 16, placeholder: t('Міндетті емес', 'Необязательно', 'Optional') },
                  )}
                  {field('author', l.author, {
                    required: true,
                    max: 72,
                    placeholder: t('Аты-жөніңіз', 'Ваше имя', 'Your name'),
                  })}
                  {field('contact', l.contact, {
                    max: 65,
                    placeholder: t('Телефон немесе пошта', 'Телефон или почта', 'Phone or email'),
                  })}
                </div>
              </section>
              <section className='bk-card'>
                <h3>{t('Бастапқы шарттар', 'Исходные условия', 'Initial conditions')}</h3>
                {q(
                  'citizen',
                  t(
                    'Қазақстан Республикасының азаматы ма?',
                    'Гражданин Казахстана?',
                    'Citizen of Kazakhstan?',
                  ),
                )}
                {q(
                  'entrepreneur',
                  t(
                    'Қазір жеке кәсіпкер ретінде тіркелген бе?',
                    'Сейчас зарегистрирован как ИП?',
                    'Registered as a sole trader?',
                  ),
                )}
                {q(
                  'insolvent',
                  t(
                    'Мерзімі келген міндеттемелерін төлей алмай ма?',
                    'Не может исполнить обязательства в срок?',
                    'Unable to meet due obligations?',
                  ),
                )}
                {q(
                  'prior',
                  t(
                    'Соңғы 7 жылда банкроттық рәсімі қолданылды ма?',
                    'За 7 лет применяли процедуру банкротства?',
                    'Bankruptcy proceedings within 7 years?',
                  ),
                  t(
                    'Сот арқылы немесе соттан тыс.',
                    'Судебную или внесудебную.',
                    'Judicial or out of court.',
                  ),
                )}
                {q(
                  'aid',
                  t(
                    'Алдыңғы 6 ай бойы атаулы әлеуметтік көмек алды ма?',
                    'Получал АСП последние 6 месяцев?',
                    'Received targeted social assistance for the previous six months?',
                  ),
                )}
                {q('business', u.business)}
                {q('participant', u.participant)}
                {q(
                  'vulnerable',
                  u.vulnerable,
                  t(
                    'Бұл мәртебе қаржы басқарушысына ақы төлеуді бағалауға қажет.',
                    'Влияет на оценку оплаты услуг управляющего.',
                    'Used when assessing manager fees.',
                  ),
                )}
              </section>
            </>
          )}
          {step === 1 && (
            <>
              <p className='bk-demo'>
                {t(
                  'Әр шартты бөлек қосыңыз. Сомаға өтелмеген барлық міндеттемелерді енгізіңіз. Күні белгісіз болса, бос қалдырыңыз.',
                  'Внесите каждый договор отдельно. Укажите все непогашенные обязательства. Неизвестные даты оставьте пустыми.',
                  'Enter each agreement separately, including all outstanding liabilities. Leave unknown dates blank.',
                )}
              </p>
              {data.loans.map((d, i) => {
                const update = (v: Partial<Debt>) => editLoan(i, v);
                return (
                  <section key={i} className='bk-card'>
                    <div className='bk-top'>
                      <h3>{t('Кредитор', 'Кредитор', 'Creditor')} {i + 1}</h3>
                      {data.loans.length > 1 && (
                        <button
                          type='button'
                          className='bk-link'
                          onClick={() =>
                            patch({ loans: data.loans.filter((_, j) => j !== i), complete: false })}
                        >
                          <Trash2 size={16} />
                          {t('Алып тастау', 'Удалить', 'Remove')}
                        </button>
                      )}
                    </div>
                    <div className='bk-grid'>
                      {d.snapshot && (
                        <p className='bk-demo wide'>
                          {d.snapshot.bureau} · {printDate(d.snapshot.asOf)} · {t('Есептегі кешігу', 'Просрочка в отчёте', 'Reported arrears')}{' '}
                          {d.snapshot.days === undefined ? '—' : d.snapshot.days + t(' күн', ' дн.', ' days')}
                        </p>
                      )}
                      {textField(t('Кредитор атауы', 'Название кредитора', 'Creditor name'), d.name, (v) =>
                        update({ name: v, snapshot: undefined }), { required: true, max: 90 })}
                      <label className='bk-field'>
                        <span>{t('Кредитор түрі', 'Вид кредитора', 'Creditor type')}</span>
                        <select
                          value={d.kind}
                          onChange={(e) =>
                            update({
                              kind: e.target.value as Debt['kind'],
                              settled: 'unknown',
                              measureDate: '',
                            })}
                        >
                          {Object.entries(l.types).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                        </select>
                      </label>
                      {textField(t('Берешек, ₸', 'Остаток долга, ₸', 'Balance, ₸'), d.amount, (v) =>
                        update({ amount: v }), { required: true, amount: true })}
                      {textField(l.contract, d.contract, (v) =>
                        update({ contract: v, settled: 'unknown', measureDate: '' }), { date: true })}
                      {!d.neverPaid && textField(l.since, d.since, (v) =>
                        update({ since: v }), { date: true })}
                      {textField(u.overdue, d.overdue, (v) =>
                        update({ overdue: v, settled: 'unknown' }), { date: true })}
                      {textField(
                        t(
                          'Соңғы 18 айдағы реттеу шаралары',
                          'Урегулирование за последние 18 месяцев',
                          'Settlement actions in the last 18 months',
                        ),
                        d.steps,
                        (v) =>
                          update({ steps: v }),
                      )}
                      {textField(u.pledge, d.secured, (v) =>
                        update({ secured: v }), { max: 100 })}
                      {textField(u.status, d.pledgeStatus, (v) =>
                        update({ pledgeStatus: v }))}
                      {textField(
                        t(
                          'Соңғы 18 айда өндіріп алу жүрді ме? Хат, SMS, сот шешімі, атқарушылық іс',
                          'Взыскание за последние 18 месяцев, письма, СМС, решение суда, исполнительное производство',
                          'Collection in the past 18 months, notices, court orders or enforcement',
                        ),
                        d.enforcement,
                        (v) =>
                          update({ enforcement: v }),
                        { long: true, max: 230 },
                      )}
                      {!d.neverPaid &&
                        textField(
                          t(
                            'Шоттан ұсталған соңғы төлем күні (1 АЕК-тен жоғары)',
                            'Дата последнего списания свыше 1 МРП',
                            'Last deduction over one MCI',
                          ),
                          d.deduction,
                          (v) =>
                            update({ deduction: v }),
                          { date: true },
                        )}
                      {needsSettlement(d) &&
                        textField(
                          t(
                            'Алғашқы реттеу немесе өндіріп алу күні',
                            'Первая мера урегулирования или взыскания',
                            'First settlement or collection step',
                          ),
                          d.measureDate,
                          (v) =>
                            update({ measureDate: v, settled: 'unknown' }),
                          { date: true },
                        )}
                    </div>
                    <label className='bk-confirm'>
                      <input
                        type='checkbox'
                        checked={d.neverPaid}
                        onChange={(e) =>
                          update({ neverPaid: e.target.checked, since: '', deduction: '' })}
                      />
                      {t(
                        'Есепке алынатын төлем де, ұсталым да болмады',
                        'Не было платежей или удержаний выше 1 МРП',
                        'No payments or deductions over one MCI',
                      )}
                    </label>
                    <p className='bk-fine'>
                      {t(
                        'Төлем мен ұсталымның кейінгі күні есепке алынады. Екеуі де болмаса, белгіні қойып, кешігу күнін енгізіңіз. 18 айлық тарих анықтама үшін беріледі. Заңда көзделген жағдайда алғашқы 12 ай тексеріледі.',
                        'Учитывается более поздняя дата оплаты или удержания. Если их не было, отметьте это и укажите начало просрочки. 18 месяцев показаны для справки. По закону проверяются первые 12 месяцев, если применимо.',
                        'The later payment or deduction is used. If neither occurred, tick the box and enter the first overdue date. The 18-month history is descriptive. Where applicable, the first 12 months are assessed.',
                      )}
                    </p>
                    {r.rows[i].months !== null && (
                      <p className='bk-duration'>
                        {t('Төлемсіз кезең', 'Без погашения', 'Unpaid period')} · {r.rows[i].months}{' '}
                        {t('толық ай', 'полных мес.', 'full months')} {r.rows[i].twelve === 'no' &&
                          ' · ' + t('12 ай толатын күн', '12 месяцев исполняется', '12-month mark') + ' ' +
                            printDate(r.rows[i].anniversaryDate)}
                      </p>
                    )}
                    {d.kind === 'collection' && (
                      <p className='bk-fine'>
                        {t(
                          'Коллектор өзге мерзімді растамаса, талапты бергенге дейінгі соңғы төлемді тексеріңіз.',
                          'Если коллектор не подтвердил иной срок, проверьте последний платёж до уступки.',
                          'Use the last payment before assignment unless the collector confirms another period.',
                        )}
                      </p>
                    )}
                    {d.kind === 'exception' && (
                      <p className='bk-fine'>
                        {t(
                          'Лицензиясынан айырылған, таратылған немесе талап ету құқығын алған ұйым заңның осы санатына жататынын тексеріңіз.',
                          'Проверьте, что организация без лицензии, в ликвидации или с уступленным требованием подпадает под эту норму.',
                          'Confirm this provision covers the unlicensed, liquidated or assignee organisation.',
                        )}
                      </p>
                    )}
                    {needsSettlement(d) && d.measureDate && (
                      <p className='bk-duration'>
                        {l.settlement} · {l.decision[r.rows[i].settlement]}
                        {!d.overdue && ' · ' + u.overdue}
                      </p>
                    )}
                    {needsSettlement(d) && !d.measureDate &&
                      ask(
                        t(
                          'Кешігу басталғаннан кейінгі 12 айда реттеу немесе өндіріп алу шаралары болды ма?',
                          'Было урегулирование или взыскание за первые 12 месяцев просрочки?',
                          'Settlement or collection steps in the first 12 months of arrears?',
                        ),
                        d.settled,
                        (v) =>
                          update({ settled: v }),
                        t(
                          '2025 жылғы 1 қаңтарға дейін жасалған шарттарға бұл талап қолданылмайды.',
                          'Не требуется по договорам до 1 января 2025 года.',
                          'Not required for agreements signed before 1 January 2025.',
                        ),
                      )}
                  </section>
                );
              })}
              <button
                className='bk-soft bk-add'
                type='button'
                onClick={() =>
                  patch({ loans: [...data.loans, blankLoan()], complete: false })}
              >
                <Plus size={17} />
                {t('Кредитор қосу', 'Добавить кредитора', 'Add creditor')}
              </button>
              <section className='bk-card'>
                {field(
                  'recordedTotal',
                  t(
                    'Салыстыру үшін құжаттағы барлық қарыздың жалпы сомасы, ₸ (міндетті емес)',
                    'Итог всех долгов по документу для сверки, ₸ (необязательно)',
                    'Document total to cross-check all debts, ₸ (optional)',
                  ),
                  { amount: true },
                )}
                {data.recordedTotal && r.debt && (
                  <p className={r.reconciled ? 'bk-duration' : 'bk-alert'}>
                    {dossier(summary).totalCheck || badMoney}
                  </p>
                )}
              </section>
              <label className='bk-confirm'>
                <input
                  type='checkbox'
                  checked={data.complete}
                  onChange={(e) =>
                    patch({ complete: e.target.checked })}
                />
                {t(
                  'Барлық кредиторды, шартты және берешек сомасын енгіздім.',
                  'Все кредиторы, договоры и остатки долга внесены.',
                  'I included all creditors, agreements and balances.',
                )}
              </label>
            </>
          )}
          {step === 2 && (
            <>
              <section className='bk-card'>
                <h3>{l.steps[2]}</h3>
                {q(
                  'property',
                  t(
                    'Жеке не ортақ меншіктегі мүлік бар ма?',
                    'Есть имущество в личной или общей собственности?',
                    'Any personal or jointly owned property?',
                  ),
                  t(
                    'Ортақ үлес, көлік, жалғыз баспана және кепілдегі мүлікті де тексеріңіз.',
                    'Проверьте доли, транспорт, единственное жильё и залог.',
                    'Include shares, vehicles, sole residence and collateral.',
                  ),
                )}
                {data.property === 'yes' && <Inventory s={summary} patch={patch} />}
                {data.property !== 'no' && (
                  <div className='bk-grid'>
                    {data.property === 'yes' &&
                      field(
                        'assetValue',
                        t(
                          'Клиентке тиесілі мүлік пен үлестердің жалпы құны, ₸',
                          'Общая стоимость активов и долей клиента, ₸',
                          'Total value of the client’s assets and shares, ₸',
                        ),
                        { amount: true },
                      )}
                    {field(
                      'assets',
                      t(
                        'Мүлік туралы қосымша мәлімет',
                        'Примечания об имуществе',
                        'Property notes',
                      ),
                      { long: true, max: 500 },
                    )}
                  </div>
                )}
                {q(
                  'sales',
                  t(
                    'Соңғы 3 жылда мүлік сатылды не берілді ме?',
                    'Отчуждалось имущество за последние 3 года?',
                    'Assets sold or transferred in the last three years?',
                  ),
                )}
                {data.sales === 'yes' && <Inventory s={summary} patch={patch} sold />}
                {data.sales !== 'no' &&
                  field(
                    'transfers',
                    t('Мәмілелерге түсініктеме', 'Пояснения к сделкам', 'Transaction notes'),
                    { long: true, max: 350 },
                  )}
                {q('stable', t('Тұрақты табыс бар ма?', 'Есть стабильный доход?', 'Stable income?'))}
                <div className='bk-grid'>
                  {field('income', t('Айлық табыс, ₸', 'Доход в месяц, ₸', 'Monthly income, ₸'), {
                    amount: true,
                  })}
                  {field('job', t('Жұмыс орны немесе мәртебе', 'Занятость или место работы', 'Employment'))}
                  {field('family', t('Отбасы жағдайы', 'Семейное положение', 'Family status'))}
                  {field(
                    'partner',
                    t('Жұбайының қызметі', 'Занятость супруга', 'Spouse’s employment'),
                  )}
                  {field(
                    'spouseIncome',
                    t('Жұбайының айлық табысы, ₸', 'Доход супруга в месяц, ₸', 'Spouse’s monthly income, ₸'),
                    { amount: true },
                  )}
                  {field(
                    'reason',
                    t('Қарызды төлей алмау себебі', 'Причина неплатежей', 'Reason for non-payment'),
                    { long: true, max: 400 },
                  )}
                </div>
                {q('receivableStatus', u.debtor)}
                {data.property !== 'no' &&
                  q(
                    'seizable',
                    t(
                      'Өндіріп алуға болатын мүлік бар ма?',
                      'Есть имущество, на которое можно обратить взыскание?',
                      'Are any assets subject to enforcement?',
                    ),
                    t(
                      'Кепілде жоқ жалғыз тұрғынжайды қоспаңыз. Бұл жауап басқарушының ақысын бағалауға қажет.',
                      'Не учитывайте единственное жильё без залога. Это нужно для оценки расходов на управляющего.',
                      'Exclude a sole unpledged home. This helps estimate the manager’s fee.',
                    ),
                  )}
                {data.receivableStatus === 'yes' && <Receivables s={summary} patch={patch} />}
                <div className='bk-grid'>
                  {data.receivableStatus !== 'no' && field(
                    'debtors',
                    t('Дебиторлар туралы ескертпе', 'Комментарий о дебиторах', 'Receivables note'),
                    { long: true, max: 400 },
                  )}
                  {field('remarks', l.extra, {
                    long: true,
                    max: 600,
                    placeholder: t(
                      'Талдауға қажет өзге мән-жайлар',
                      'Долги ИП, доли в компаниях, социальный статус и другие обстоятельства',
                      'Business obligations, company shares, social status and other factors',
                    ),
                  })}
                </div>
              </section>
              <section className='bk-card bk-read'>
                <label className='bk-confirm'>
                  <input
                    type='checkbox'
                    checked={data.offersEnabled}
                    onChange={(e) => patch({ offersEnabled: e.target.checked })}
                  />
                  {t(
                    'PDF-ке өз қызметтерім мен бағаларын қосу',
                    'Добавить свои услуги и цены в PDF',
                    'Include my services and pricing in the PDF',
                  )}
                </label>
                {data.offersEnabled && (
                  <>
                    <p className='bk-fine'>
                      {t(
                        'Сипаттамасы бар қызметтер ғана көрсетіледі.',
                        'В отчёт попадут только услуги с описанием.',
                        'Only services with descriptions will appear.',
                      )}
                    </p>
                    {data.offers.map((o, i) => {
                      const edit = (v: Partial<typeof o>) =>
                        patch({ offers: data.offers.map((a, j) => j === i ? { ...a, ...v } : a) });
                      return (
                        <div className='bk-entry' key={i}>
                          <div className='bk-grid'>
                            {textField(
                              t('Пакет атауы', 'Название пакета', 'Package') + ' ' + (i + 1),
                              o.title,
                              (v) => edit({ title: v }),
                              { max: 40, placeholder: serviceTitles(summary)[i] },
                            )}
                            {textField(
                              t('Бағасы мен төлеу тәртібі', 'Цена и порядок оплаты', 'Price and terms'),
                              o.price,
                              (v) =>
                                edit({ price: v }),
                              { max: 140 },
                            )}
                            {textField(
                              t('Қызметтер тізімі', 'Перечень услуг', 'Included services'),
                              o.details,
                              (v) => edit({ details: v }),
                              { long: true, max: 450 },
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </>
                )}
              </section>
            </>
          )}
          {step === 3 && (
            <Results
              s={summary}
              downloads={<>{sendButtons}{issue && <p className='bk-alert'>{issue}</p>}</>}
            />
          )}
          {issue && <p role='alert' className='bk-alert'>{issue}</p>}
          <div className='bk-buttons'>
            {step > 0 && (
              <button
                type='button'
                disabled={busy}
                className='bk-soft'
                onClick={() => go(step - 1)}
              >
                <ArrowLeft size={17} />
                {t('Артқа', 'Назад', 'Back')}
              </button>
            )}
            {step < 3
              ? (
                <button className='bk-primary' type='submit'>
                  {step === 2
                    ? t('Нәтижені шығару', 'Получить результат', 'Get results')
                    : t('Жалғастыру', 'Продолжить', 'Continue')}
                  <ArrowRight size={17} />
                </button>
              )
              : sendButtons}
          </div>
        </form>
        <aside className='bk-aside'>
          <div className='bk-card bk-paper'>
            <div className='bk-brand'>
              <img src='/ozimiz.svg' alt='' width={29} />
              <span>
                Ozimiz<b>GO</b>
              </span>
            </div>
            <div className='bk-eyebrow'>
              {t('Клиентке арналған есеп', 'Отчёт для клиента', 'Client report')} · PDF
            </div>
            <h3>{data.client || l.name}</h3>
            {step === 3 && <Status s={summary} value={r.overall} />}
            <div className='bk-pair'>
              <span>{l.date}</span>
              <b>{printDate(day)}</b>
            </div>
            <div className='bk-pair'>
              <span>{l.author}</span>
              <b>{data.author || '—'}</b>
            </div>
            <div className='bk-pair'>
              <span>{l.sum}</span>
              <b>{r.debt ? tenge(r.debt) : '—'}</b>
            </div>
            <div className='bk-pair'>
              <span>{l.threshold}</span>
              <b>{summary.limit}</b>
            </div>
            {step === 3 ? sendButtons : step === 0 && (
              <button
                type='button'
                className='bk-soft'
                onClick={() => reset(true)}
              >
                <FileText size={17} />
                {t('Үлгі есепті көру', 'Посмотреть пример', 'See sample report')}
              </button>
            )}
          </div>
          {step === 3 && issue && <p className='bk-alert'>{issue}</p>}
          <div className='bk-private'>
            <LockKeyhole size={16} />
            <span>
              {t(
                'Сауалнама осы бетте ғана өңделеді. Бетті жапсаңыз, енгізілген деректер сақталмайды.',
                'Данные обрабатываются только на этой странице. При закрытии они не сохранятся.',
                'Data stays on this page and is cleared when you leave.',
              )}
            </span>
          </div>
          <p className='bk-fine'>{l.warning}</p>
        </aside>
      </div>
    </main>
  );
}
export default function Bankruptcy() {
  const { user } = useAuth();
  const name = user?.user_metadata?.full_name || user?.user_metadata?.name;
  return (
    <div className='bk-page'>
      <Header />
      <Workspace key={user?.id} author={typeof name === 'string' ? name.slice(0, 72) : ''} />
    </div>
  );
}
