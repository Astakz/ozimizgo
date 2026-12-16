import { type FormEvent, useEffect, useState } from 'react';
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
} from '@/components/bankruptcy/assessment';
import { budget, type Lang, law, report, type Summary } from '@/components/bankruptcy/content';
import { example } from '@/components/bankruptcy/example';
import '@/components/bankruptcy/styles.css';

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
function Results({ s }: { s: Summary }) {
  const { r, l, t, paths, actions, checks, who, day, data } = s;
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
      <div className='bk-card'>
        <h3>{l.titleCheck}</h3>
        {checks.map(([name, value]) => (
          <div className='bk-pair' key={name}>
            <span>{name}</span>
            <b>{value}</b>
          </div>
        ))}
        <p className='bk-fine'>
          {t(
            'Соңғы екі жол ерекше жағдайларды көрсетеді. Олардың болмауы өздігінен кедергі емес.',
            'Последние две строки — исключения. Их отсутствие само по себе не препятствует обращению.',
            'The last two rows are exceptions. Neither is required for a regular application.',
          )}
        </p>
      </div>
      <details className='bk-card'>
        <summary>{l.details} · {data.client}</summary>
        {who.map(([name, value]) => (
          <div className='bk-pair' key={name}>
            <span>{name}</span>
            <b>{value}</b>
          </div>
        ))}
      </details>
      <div className='bk-card'>
        <h3>{l.next}</h3>
        <ol>{actions.map((a, i) => <li key={i}>{a}</li>)}</ol>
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
  const { i18n } = useTranslation();
  const lang: Lang = i18n.language.startsWith('kk') ? 'kk' : i18n.language.startsWith('en') ? 'en' : 'ru';
  const [data, setData] = useState<FileData>(() => blankFile(author));
  const [step, setStep] = useState(0);
  const [issue, setIssue] = useState('');
  const [busy, setBusy] = useState(false);
  const [demo, setDemo] = useState(false);
  const [day, setDay] = useState(() => todayKZ());
  const summary = report(data, day, lang);
  const { l, t, r } = summary;
  const patch = (update: Partial<FileData>) => {
    setData((x) => ({ ...x, ...update }));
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
    setData(sample ? example() : blankFile(author));
    setDemo(sample);
    go(sample ? 3 : 0);
  };
  const badMoney = t(
    'Соманы теңгемен жазыңыз. Тиын үшін үтірден кейін екі цифрға дейін енгізіңіз.',
    'Укажите сумму в тенге, до двух цифр после запятой.',
    'Enter tenge with up to two decimal places.',
  );
  function submit(e: FormEvent) {
    e.preventDefault();
    if (step === 3) return;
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
        if (
          d.since && (!validDay(d.since, day) || d.since < d.contract) ||
          d.contract && !validDay(d.contract, day)
        ) {
          return setIssue(
            num + t('Күндер ретін тексеріңіз.', 'Проверьте порядок дат.', 'Check the order of dates.'),
          );
        }
      }
      if (!total(data.loans)) return setIssue(badMoney);
    }
    if (step === 2) {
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
    go(step + 1);
  }
  async function deliver(share = false) {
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
    setBusy(true);
    setIssue('');
    try {
      const { makeReport } = await import('@/components/bankruptcy/pdf');
      const blob = await makeReport(summary, demo);
      const file = new File([blob], 'OzimizGO-' + (demo ? 'Sample-' : '') + 'Bankruptcy-' + day + '.pdf', {
        type: 'application/pdf',
      });
      if (share) {
        if (!navigator.canShare?.({ files: [file] })) throw Error('share');
        await navigator.share({ files: [file], title: 'OzimizGO · ' + l.name });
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
      setBusy(false);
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
            pattern={opts.digits ? '[0-9]{4}' : undefined}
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
    k: 'citizen' | 'entrepreneur' | 'prior' | 'insolvent' | 'property' | 'sales' | 'stable' | 'aid',
    label: string,
    hint?: string,
  ) => ask(label, data[k], (x) => patch({ [k]: x }), hint);
  const editLoan = (i: number, value: Partial<Debt>) =>
    patch({ loans: data.loans.map((d, j) => j === i ? { ...d, ...value } : d), complete: false });
  const sendButtons = (
    <div className='bk-buttons'>
      <button type='button' onClick={() => deliver()} disabled={busy} className='bk-primary'>
        <Download size={17} />
        {busy ? t('Дайындалуда…', 'Подготовка…', 'Preparing…') : l.file}
      </button>
      {typeof navigator.share === 'function' && (
        <button
          type='button'
          className='bk-soft'
          onClick={() => deliver(true)}
          disabled={busy}
        >
          <Share2 size={16} />
          {t('Бөлісу', 'Поделиться', 'Share')}
        </button>
      )}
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
        <button type='button' className='bk-soft' disabled={busy} onClick={() => reset(false)}>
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
      <div className='bk-layout'>
        <form key={step} onSubmit={submit} autoComplete='off' className='bk-form'>
          {step === 0 && (
            <>
              <section className='bk-card'>
                <h2>{l.details}</h2>
                <p className='bk-desc'>
                  {t(
                    'Клиенттің келісімімен толтырыңыз. Толық ЖСН қажет емес.',
                    'Заполняйте с согласия клиента. Полный ИИН не нужен.',
                    'Obtain client consent. No full personal ID is needed.',
                  )}
                </p>
                <div className='bk-grid'>
                  {field(
                    'client',
                    t('Клиенттің аты немесе коды', 'Имя или код клиента', 'Client name or reference'),
                    {
                      required: true,
                      max: 85,
                      placeholder: t('Мысалы, KZ-001', 'Например, KZ-001', 'E.g. KZ-001'),
                    },
                  )}
                  {field(
                    'suffix',
                    t('ЖСН-нің соңғы 4 саны', 'Последние 4 цифры ИИН', 'Last four ID digits'),
                    { digits: true, max: 4, placeholder: t('Міндетті емес', 'Необязательно', 'Optional') },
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
                      {textField(t('Кредитор атауы', 'Название кредитора', 'Creditor name'), d.name, (v) =>
                        update({ name: v }), { required: true, max: 90 })}
                      <label className='bk-field'>
                        <span>{t('Кредитор түрі', 'Вид кредитора', 'Creditor type')}</span>
                        <select
                          value={d.kind}
                          onChange={(e) =>
                            update({ kind: e.target.value as Debt['kind'], settled: 'unknown' })}
                        >
                          {Object.entries(l.types).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                        </select>
                      </label>
                      {textField(t('Берешек, ₸', 'Остаток долга, ₸', 'Balance, ₸'), d.amount, (v) =>
                        update({ amount: v }), { required: true, amount: true })}
                      {textField(l.contract, d.contract, (v) =>
                        update({ contract: v, settled: 'unknown' }), { date: true })}
                      {textField(l.since, d.since, (v) =>
                        update({ since: v }), { date: true })}
                      {textField(l.secured, d.secured, (v) =>
                        update({ secured: v }), { max: 100 })}
                      {textField(l.enforcement, d.enforcement, (v) =>
                        update({ enforcement: v }), { long: true, max: 230 })}
                    </div>
                    <p className='bk-fine'>
                      {t(
                        'Кезең басы ретінде төлем күніндегі 1 АЕК-тен асқан соңғы төлемді, мүлде төлем болмаса, кешігу басталған күнді көрсетіңіз.',
                        'Укажите дату последнего платежа свыше 1 МРП на день платежа. Если платежей не было, укажите начало просрочки.',
                        'Use the last payment above one MCI at the payment date. If never paid, use the first overdue date.',
                      )}
                    </p>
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
                    {needsSettlement(d) &&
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
                {data.property !== 'no' && (
                  <div className='bk-grid'>
                    {data.property === 'yes' &&
                      field(
                        'assetValue',
                        t('Барлық мүліктің құны, ₸', 'Стоимость имущества, ₸', 'Asset value, ₸'),
                        { amount: true },
                      )}
                    {field(
                      'assets',
                      t(
                        'Мүлік, иесі, үлесі және кепілі',
                        'Имущество, собственник, доля и залог',
                        'Assets, owner, share and collateral',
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
                {data.sales !== 'no' &&
                  field(
                    'transfers',
                    t('Мәміле, күні және сомасы', 'Сделка, дата и сумма', 'Transfers, dates and amounts'),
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
                    t('Жұбайының жұмысы мен табысы', 'Работа и доход супруга', 'Spouse’s work and income'),
                  )}
                  {field(
                    'reason',
                    t('Қарызды төлей алмау себебі', 'Причина неплатежей', 'Reason for non-payment'),
                    { long: true, max: 400 },
                  )}
                  {field(
                    'debtors',
                    t('Клиентке кім қанша қарыз?', 'Кто и сколько должен клиенту?', 'Receivables'),
                    { long: true, max: 400 },
                  )}
                  {field('remarks', l.extra, {
                    long: true,
                    max: 600,
                    placeholder: t(
                      'ЖК қарыздары, заңды тұлғалардағы үлес, әлеуметтік мәртебе және басқа мән-жайлар',
                      'Долги ИП, доли в компаниях, социальный статус и другие обстоятельства',
                      'Business obligations, company shares, social status and other factors',
                    ),
                  })}
                </div>
              </section>
            </>
          )}
          {step === 3 && <Results s={summary} />}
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
