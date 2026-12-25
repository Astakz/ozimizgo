import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ArrowRight,
  Building2,
  Check,
  CircleAlert,
  ExternalLink,
  Landmark,
  LoaderCircle,
  LockKeyhole,
  RefreshCw,
  Search,
  ShieldCheck,
  UserRound,
  X,
} from 'lucide-react';
import { useCopy } from '@/components/admin/control';
import { useServiceError } from '@/components/admin/useServiceAction';
import { validSearch, type Report, type Subject } from '../../../supabase/functions/debtor-registry/contract';
import { available, lookup } from './api';
import { Results } from './Results';

type Mode = 'checking' | 'ready' | 'portal' | 'offline' | 'blocked';
type Result = { report: Report; lastFour: string };

export function Registry({ openPortal }: { openPortal: () => Promise<void> }) {
  const t = useCopy();
  const { t: translate } = useTranslation();
  const serviceError = useServiceError();
  const [mode, setMode] = useState<Mode>('checking');
  const [revision, setRevision] = useState(0);
  const [kind, setKind] = useState<Subject>('person');
  const [value, setValue] = useState('');
  const [checked, setChecked] = useState(false);
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const request = useRef<AbortController | null>(null);
  const [opening, setOpening] = useState(false);
  const field = useRef<HTMLInputElement>(null);
  const person = kind === 'person';
  const name = person ? t('ЖСН', 'ИИН', 'IIN') : t('БСН', 'БИН', 'BIN');
  useEffect(() => {
    const signal = new AbortController();
    setMode('checking');
    available(signal.signal)
      .then((ok) => {
        if (!signal.signal.aborted) setMode(ok ? 'ready' : 'portal');
      })
      .catch((e) => {
        if (!signal.signal.aborted) setMode(e?.message === 'access' ? 'blocked' : 'offline');
      });
    return () => {
      signal.abort();
      request.current?.abort();
    };
  }, [revision]);

  function reset(next: Subject = kind) {
    setResult(null);
    setKind(next);
    setValue('');
    setError('');
    setChecked(false);
    requestAnimationFrame(() => field.current?.focus());
  }
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (request.current || opening || mode !== 'ready') return;
    const body = { action: 'search', id: value, kind, confirmed: checked };
    if (!validSearch(body)) {
      setError('invalid');
      field.current?.focus();
      return;
    }
    const controller = new AbortController();
    request.current = controller;
    setError('');
    setPending(true);
    try {
      const report = await lookup(body, controller.signal);
      if (!controller.signal.aborted) {
        setResult({ report, lastFour: value.slice(-4) });
        setValue('');
        setChecked(false);
      }
    } catch (e) {
      if (controller.signal.aborted) return;
      const reason = e instanceof Error ? e.message : '';
      if (reason === 'access' || reason === 'exhausted') {
        serviceError(reason);
        setMode('blocked');
        reset();
      } else {
        setError(reason === 'timeout' ? 'timeout' : 'provider');
      }
    } finally {
      if (request.current === controller) {
        request.current = null;
        setPending(false);
      }
    }
  }
  async function manual() {
    if (pending || opening) return;
    setOpening(true);
    try {
      await openPortal();
    } finally {
      setOpening(false);
    }
  }
  const portalOnly = mode === 'offline' || mode === 'portal';
  const manualTitle = t('АІЖО ААЖ порталын ашу', 'Открыть реестр АИС ОИП', 'Open the AIS OIP portal');
  const warning =
    error === 'invalid'
      ? t(
          '12 цифрдан тұратын нөмірді тексеріңіз.',
          'Проверьте номер. Нужно 12 цифр.',
          'Check the 12-digit number.',
        )
      : error === 'timeout'
        ? t(
            'Жауап күту уақыты аяқталды. Кейін қайталаңыз.',
            'Реестр не ответил вовремя. Повторите позже.',
            'Registry timed out. Try later.',
          )
        : t(
            'Тізілімнің жауабын тексеру мүмкін болмады.',
            'Не удалось подтвердить ответ реестра.',
            'Could not verify the registry response.',
          );
  return (
    <main className="dr-main">
      <div className="dr-heading">
        <div>
          <div className="dr-kicker">
            <Landmark size={16} />
            {t('ҚР Әділет министрлігі', 'Министерство юстиции РК', 'Ministry of Justice of Kazakhstan')}
          </div>
          <h1>{translate('nav.debtors')}</h1>
          <p>
            {t(
              'Жеке тұлға немесе ұйым бойынша атқарушылық іс жүргізуді тексеріңіз.',
              'Проверьте исполнительные производства в отношении человека или организации.',
              'Check enforcement proceedings for an individual or organisation.',
            )}
          </p>
        </div>
        <img src="/registry-identity.svg" alt="" width="253" height="159" />
      </div>
      <div className="dr-layout">
        <div className="dr-card">
          {mode === 'checking' && (
            <p className="dr-checking" role="status">
              <LoaderCircle className="animate-spin" size={20} />
              {t(
                'Қолжетімділікті тексеріп жатырмыз…',
                'Проверяем доступ к реестру…',
                'Checking availability…',
              )}
            </p>
          )}
          {mode === 'blocked' && (
            <p role="alert">
              {t(
                'Қолжетімділік шектелген немесе бүгінгі лимит аяқталды.',
                'Доступ ограничен или дневной лимит исчерпан.',
                'Access is restricted or the daily limit has been reached.',
              )}
            </p>
          )}
          {portalOnly && (
            <div className="dr-fallback">
              <h2>{t('Портал арқылы тексеру', 'Проверка на портале', 'Check on the portal')}</h2>
              <p>
                {mode === 'portal'
                  ? t(
                      'Тікелей іздеу әлі қосылмаған.',
                      'Прямой поиск пока не подключён.',
                      'Direct lookup is not connected yet.',
                    )
                  : t(
                      'Тікелей іздеу қазір қолжетімсіз.',
                      'Прямой поиск сейчас недоступен.',
                      'Direct lookup is currently unavailable.',
                    )}{' '}
                {t(
                  'Нөмірді Әділет министрлігінің ресми нысанына енгізіңіз.',
                  'Введите номер в официальной форме Минюста.',
                  'Enter the number on the official Ministry form.',
                )}
              </p>
              <ol>
                {[
                  t(
                    'Жеке немесе заңды тұлғаны таңдаңыз.',
                    'Выберите физическое или юридическое лицо.',
                    'Choose individual or organisation.',
                  ),
                  t(
                    'ЖСН немесе БСН енгізіңіз.',
                    'Введите ИИН или БИН из 12 цифр.',
                    'Enter a 12-digit IIN or BIN.',
                  ),
                  t('«Іздеу» батырмасын басыңыз.', 'Нажмите «Найти».', 'Select Search.'),
                ].map((line, i) => (
                  <li key={i}>
                    <span>{i + 1}</span>
                    {line}
                  </li>
                ))}
              </ol>
              <button type="button" className="dr-primary" onClick={manual} disabled={opening}>
                {manualTitle}
                <ArrowRight size={18} />
              </button>
            </div>
          )}
          {(portalOnly || mode === 'blocked') && (
            <button
              type="button"
              disabled={opening}
              className="dr-link"
              onClick={() => setRevision((n) => n + 1)}
            >
              <RefreshCw size={15} />
              {t('Қолжетімділікті тексеру', 'Проверить доступ ещё раз', 'Check availability again')}
            </button>
          )}
          {mode === 'ready' &&
            (result ? (
              <Results
                report={result.report}
                reference={name + ' •••• ' + result.lastFour}
                reset={() => reset()}
              />
            ) : (
              <form autoComplete="off" onSubmit={submit}>
                <fieldset disabled={pending || opening}>
                  <legend>{t('Кімді тексереміз?', 'Кого проверяем?', 'Who are you checking?')}</legend>
                  <div className="dr-kinds">
                    {(['person', 'company'] as const).map((item) => (
                      <button
                        key={item}
                        type="button"
                        aria-pressed={kind === item}
                        onClick={() => {
                          if (kind !== item) reset(item);
                        }}
                      >
                        {item === 'person' ? <UserRound size={17} /> : <Building2 size={17} />}
                        {item === 'person'
                          ? t('Жеке тұлға', 'Физлицо', 'Individual')
                          : t('Заңды тұлға', 'Юрлицо', 'Organisation')}
                      </button>
                    ))}
                  </div>
                  <label className="dr-label" htmlFor="dr-id">
                    {name}
                    <span>{value.length} / 12</span>
                  </label>
                  <div className="dr-input" data-invalid={error === 'invalid'}>
                    <input
                      id="dr-id"
                      ref={field}
                      type="text"
                      inputMode="numeric"
                      placeholder={t('12 цифр', '12 цифр', '12 digits')}
                      autoComplete="off"
                      spellCheck={false}
                      value={value}
                      aria-invalid={error === 'invalid'}
                      aria-describedby={error ? 'dr-warning' : undefined}
                      onChange={(event) => {
                        const digits = event.target.value.replace(/[\s-]/g, '');
                        if (!/^\d{0,12}$/.test(digits)) {
                          setValue('');
                          setChecked(false);
                          setError('invalid');
                          return;
                        }
                        setValue(digits);
                        setError('');
                        setChecked(false);
                      }}
                    />
                    {value && (
                      <button
                        type="button"
                        onClick={() => reset()}
                        aria-label={t('Тазалау', 'Очистить', 'Clear')}
                      >
                        <X size={18} />
                      </button>
                    )}
                  </div>
                  <label className="dr-confirm">
                    <input type="checkbox" checked={checked} onChange={(e) => setChecked(e.target.checked)} />
                    {t(
                      'Мен өз деректерімді тексеремін немесе осы тексеруге және нөмірді АІЖО ААЖ-ға жіберуге заңды негізім бар.',
                      'Проверяю свои данные или имею законное основание для проверки и передачи номера в АИС ОИП.',
                      'I am checking my own data or have a lawful basis for this check and for submitting this number to AIS OIP.',
                    )}
                  </label>
                  {error && (
                    <p role="alert" className="dr-warning" id="dr-warning">
                      <CircleAlert size={17} />
                      {warning}
                    </p>
                  )}
                  <button type="submit" disabled={!checked || value.length !== 12} className="dr-primary">
                    {pending ? <LoaderCircle size={20} className="animate-spin" /> : <Search size={19} />}
                    {pending
                      ? t('Іздеп жатырмыз…', 'Ищем в реестре…', 'Searching…')
                      : t('Тізілімнен тексеру', 'Проверить в реестре', 'Check registry')}
                  </button>
                </fieldset>
                {pending && (
                  <button
                    type="button"
                    className="dr-link"
                    onClick={() => {
                      request.current?.abort();
                      setError('');
                    }}
                  >
                    {t('Күтуді тоқтату', 'Прекратить ожидание', 'Stop waiting')}
                  </button>
                )}
              </form>
            ))}
        </div>
        <aside className="dr-info">
          <div className="dr-source">
            <div className="dr-symbol">
              <ShieldCheck size={24} />
            </div>
            <div>
              <h2>{t('Дереккөз', 'Источник данных', 'Data source')}</h2>
              <p>
                {t('АІЖО ААЖ', 'АИС ОИП', 'AIS OIP')} · {portalOnly ? 'aisoip.adilet.gov.kz' : 'data.egov.kz'}
              </p>
            </div>
          </div>
          <p>
            {t(
              'Тізілімде атқарушылық іс жүргізу деректері көрсетіледі. Кредит тарихы бөлек тексеріледі.',
              'Реестр показывает исполнительные производства. Кредитная история проверяется отдельно.',
              'The registry covers enforcement proceedings. Credit history requires a separate check.',
            )}
          </p>
          <div className="dr-private">
            <LockKeyhole size={17} />
            <p>
              {portalOnly
                ? t(
                    'Нөмірді тікелей ресми порталға енгізесіз.',
                    'Номер вводится прямо на официальном портале.',
                    'Enter your number directly on the government portal.',
                  )
                : t(
                    'Сұрау OzimizGO сервері арқылы өтеді. Нөмір мен нәтиже тексеру тарихына жазылмайды.',
                    'Запрос проходит через сервер OzimizGO. Номер и результат не записываются в историю проверок.',
                    'Requests go through OzimizGO. The number and results are not saved in your search history.',
                  )}
            </p>
          </div>
          {mode === 'ready' && (
            <button type="button" className="dr-link" onClick={manual} disabled={pending || opening}>
              <ExternalLink size={16} />
              {manualTitle}
            </button>
          )}
          <a href="/terms#data" target="_blank" rel="noopener noreferrer" className="dr-link">
            <Check size={16} />
            {translate('terms.link')}
          </a>
        </aside>
      </div>
    </main>
  );
}
