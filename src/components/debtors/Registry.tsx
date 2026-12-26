import { type FormEvent, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Building2,
  Copy,
  IdCard,
  Landmark,
  LoaderCircle,
  LockKeyhole,
  Plus,
  Search,
  UserRound,
  X,
} from 'lucide-react';
import { useCopy } from '@/components/admin/control';
import { useServiceError } from '@/components/admin/useServiceAction';
import { type Report, validSearch } from '../../../supabase/functions/debtor-registry/contract';
import { copy } from './copy';
import { available, browserLookup, check, lookup } from './api';
import { parseIdentifier } from './identifier';
import { type CheckState, InfoDialog, type ModalName, Result, Statistics } from './Details';
import { Results } from './Results';
import './registry.css';

type Mode = 'sr14' | 'legacy' | 'browser' | 'blocked' | 'exhausted';
export function Registry({ openPortal }: { openPortal: () => Promise<void> }) {
  const { i18n } = useTranslation();
  const lang = i18n.language.startsWith('kk') ? 'kk' : i18n.language.startsWith('en') ? 'en' : 'ru';
  const t = copy[lang], tr = useCopy(), reportError = useServiceError();
  const [kind, setKind] = useState<'iin' | 'bin'>('iin');
  const [value, setValue] = useState(''), [confirmed, setConfirmed] = useState(false);
  const [expanded, setExpanded] = useState<number | null>(null),
    [modal, setModal] = useState<ModalName>(null);
  const [state, setState] = useState<CheckState>(null), [legacy, setLegacy] = useState<Report | null>(null);
  const [error, setError] = useState<'invalid' | 'length' | 'repeated' | 'expired' | 'consent' | null>(null);
  const [mode, setMode] = useState<Mode>('sr14');
  const [copyStatus, setCopyStatus] = useState<'copied' | 'manual' | null>(null);
  const ac = useRef<AbortController | null>(null),
    input = useRef<HTMLInputElement>(null),
    opening = useRef(false);
  const pending = state?.state === 'pending',
    finished = !!legacy || state?.state === 'records' || state?.state === 'empty';
  const message = error === 'length'
    ? t.validation[kind]
    : error === 'invalid'
    ? t.invalid[kind]
    : error === 'repeated'
    ? t.badNumber
    : error === 'expired'
    ? t.timedOut
    : error === 'consent'
    ? tr(
      'Тексеруге құқығыңызды растаңыз.',
      'Подтвердите право на проверку.',
      'Confirm your permission to check.',
    )
    : '';
  const restricted = mode === 'blocked' || mode === 'exhausted';
  const canCopy = value.length === 12 && !finished && !pending && !restricted;
  // Readiness is advisory. It must never lock the field or start a lookup.
  const probe = useRef<AbortController | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    probe.current = controller;
    available(controller.signal).then((v) => {
      if (controller.signal.aborted) return;
      if (v === 'browser') setConfirmed(false);
      setMode(v);
    }).catch((e) => {
      if (controller.signal.aborted) return;
      if (e?.message === 'access') setMode('blocked');
      if (e?.message === 'exhausted') setMode('exhausted');
      // A temporary status failure does not imply that the search itself is down.
    });
    return () => controller.abort();
  }, []);
  async function copyNumber() {
    if (!canCopy) return;
    try {
      await navigator.clipboard.writeText(value);
      if (input.current?.value === value) setCopyStatus('copied');
    } catch {
      if (input.current?.value !== value) return;
      input.current.select();
      setCopyStatus('manual');
    }
  }
  function cancel() {
    ac.current?.abort();
    ac.current = null;
    setState(null);
    setCopyStatus(null);
    setLegacy(null);
    setError(null);
  }
  function clear() {
    cancel();
    setConfirmed(false);
    setValue('');
  }
  function reset() {
    clear();
    requestAnimationFrame(() => input.current?.focus());
  }
  useEffect(() => {
    function hide() {
      clear();
      setModal(null);
    }
    window.addEventListener('pagehide', hide);
    return () => {
      window.removeEventListener('pagehide', hide);
      ac.current?.abort();
    };
  }, []);
  useEffect(() => {
    if (!state && !legacy || state?.state === 'pending') return;
    const el = document.getElementById('registry-result') ||
      document.querySelector<HTMLElement>('.tk .dr-result');
    el?.focus({ preventScroll: true });
    el?.scrollIntoView({ block: 'nearest' });
    const timer = window.setTimeout(() => {
      clear();
      setError('expired');
    }, 300000);
    return () => window.clearTimeout(timer);
  }, [state, legacy]);
  function edit(raw: string) {
    cancel();
    setConfirmed(false);
    const clean = parseIdentifier(raw);
    if (clean === null) {
      // Preserve the previous digits on a typo or overlong paste. Never search a truncated number.
      setError('invalid');
      return;
    }
    setValue(clean);
  }
  async function showPortal() {
    if (opening.current || restricted) return;
    if (ac.current) cancel();
    setModal(null);
    opening.current = true;
    try {
      await openPortal();
    } finally {
      opening.current = false;
    }
  }
  async function submit(e?: FormEvent) {
    e?.preventDefault();
    if (ac.current || opening.current || finished) return;
    if (error === 'invalid') {
      input.current?.focus();
      return;
    }
    const body = { action: 'search', kind: kind === 'iin' ? 'person' : 'company', id: value, confirmed };
    if (!validSearch(body)) {
      setError(value.length !== 12 ? 'length' : /^(\d)\1{11}$/.test(value) ? 'repeated' : 'consent');
      if (value.length !== 12) input.current?.focus();
      return;
    }
    probe.current?.abort();
    const req = new AbortController();
    ac.current = req;
    input.current?.blur();
    setError(null);
    setState({ state: 'pending' });
    try {
      let route = mode;
      if (restricted) {
        route = await available(req.signal);
        if (req.signal.aborted) return;
        setMode(route);
        if (route === 'browser') {
          // Changing transport requires a fresh acknowledgement before sending the number.
          setConfirmed(false);
          setState(null);
          return;
        }
      }
      if (route === 'legacy') {
        const data = await lookup(body, req.signal);
        if (req.signal.aborted) return;
        setLegacy(data);
        setState(null);
      } else {
        const data = route === 'browser'
          ? await browserLookup(body, req.signal)
          : await check(body, req.signal);
        if (req.signal.aborted) return;
        setState(data);
      }
      setValue(body.id.slice(-4));
      setConfirmed(false);
    } catch (e) {
      if (req.signal.aborted) return;
      const reason = e instanceof Error ? e.message : '';
      if (reason === 'access' || reason === 'exhausted') {
        reportError(reason);
        setMode(reason === 'exhausted' ? 'exhausted' : 'blocked');
        setState(null);
        setConfirmed(false);
      } else if (reason === 'missing') {
        // No identifier is replayed. The user must confirm and submit the alternative themselves.
        setMode('browser');
        setConfirmed(false);
        setState(null);
      } else setState({ state: 'service' });
    } finally {
      if (ac.current === req) ac.current = null;
    }
  }
  return (
    <main className='tk' lang={lang}>
      <div className='wrap'>
        <section className='hero' aria-labelledby='registry-heading'>
          <div className='scenery' aria-hidden='true'>
            <img src='/registry/astana.webp' alt='' width='1536' height='1024' />
          </div>
          <div className='heroText'>
            <span className='country'>
              <img src='/registry/kz.svg' width='24' height='17' alt='' />
              {t.country}
            </span>
            <h1 id='registry-heading'>
              {t.title1}
              <br />
              {t.title2}
            </h1>
            <p className='lead'>
              {mode === 'legacy'
                ? tr(
                  'Жеке тұлға немесе ұйым бойынша атқарушылық іс жүргізуді тексеріңіз.',
                  'Проверьте исполнительные производства в отношении человека или организации.',
                  'Check enforcement proceedings for an individual or organisation.',
                )
                : t.lead}
            </p>
          </div>
          <form id='checkForm' onSubmit={submit} noValidate autoComplete='off'>
            <div className='kind' role='group' aria-label={t.tabs}>
              {(['iin', 'bin'] as const).map((k) => (
                <button
                  type='button'
                  key={k}
                  aria-pressed={kind === k}
                  onClick={() => {
                    if (k !== kind) {
                      clear();
                      setKind(k);
                    }
                  }}
                >
                  {k === 'iin'
                    ? (
                      <>
                        <UserRound size={19} />
                        {t.person}
                      </>
                    )
                    : (
                      <>
                        <Building2 size={19} />
                        {t.company}
                      </>
                    )}
                </button>
              ))}
            </div>
            <div className='entry'>
              <div
                className={'identifier' + (message && error !== 'expired' ? ' inputError' : '')}
                onClick={(e) => {
                  if (!(e.target as Element).closest('button')) input.current?.focus();
                }}
              >
                <IdCard size={22} strokeWidth={1.8} />
                <input
                  id='identifier'
                  ref={input}
                  type='text'
                  inputMode='numeric'
                  enterKeyHint='search'
                  autoComplete='off'
                  autoCorrect='off'
                  spellCheck='false'
                  pattern='[0-9]{12}'
                  onFocus={() => {
                    if (finished) clear();
                  }}
                  aria-label={t.placeholder[kind]}
                  aria-invalid={!!error && error !== 'expired'}
                  aria-describedby={message ? 'formMsg' : 'privacy'}
                  value={finished ? '' : value}
                  placeholder={finished ? '•••• •••• ' + value : t.placeholder[kind]}
                  onChange={(e) => edit(e.target.value)}
                />
                {value && (value.length === 12 || finished || pending || !!error)
                  ? (
                    <button
                      type='button'
                      className='erase iconBtn'
                      aria-label={pending ? t.cancel : t.clear}
                      onClick={reset}
                    >
                      <X size={17} />
                    </button>
                  )
                  : <span className='length' aria-hidden='true'>{value.length}/12</span>}
              </div>
              <button
                type={finished ? 'button' : 'submit'}
                onClick={finished ? reset : undefined}
                className='primary'
                disabled={pending}
              >
                {pending
                  ? <LoaderCircle size={21} className='spin' />
                  : <Search size={21} strokeWidth={2.3} />}
                {pending ? t.checking : finished ? t.newCheck : t.find}
              </button>
            </div>
            {value.length === 12 && !finished && (
              <label className='tk-consent'>
                <input
                  type='checkbox'
                  checked={confirmed}
                  disabled={pending}
                  onChange={(e) => {
                    setConfirmed(e.target.checked);
                    setError(null);
                  }}
                />
                {mode === 'browser'
                  ? tr(
                    'Осы нөмірді тексеруге құқығым бар. Браузер оны тікелей eGov-қа жібереді.',
                    'Имею право на проверку. Браузер отправит номер напрямую в eGov.',
                    'I have permission to check this number. My browser will send it directly to eGov.',
                  )
                  : tr(
                    'Өз деректерімді тексеремін немесе нөмірді eGov арқылы тексеруге рұқсатым бар.',
                    'Проверяю свои данные или имею право проверить этот номер через eGov.',
                    'I am checking my own data or have permission to check this number via eGov.',
                  )}
              </label>
            )}
            {message && (
              <p className={'formMsg' + (error === 'expired' ? ' expired' : '')} id='formMsg' role='alert'>
                {message}
              </p>
            )}
            {restricted && (
              <p className='tk-fallback' role='alert'>
                {mode === 'exhausted'
                  ? tr('Бүгінгі лимит аяқталды.', 'Дневной лимит исчерпан.', 'Daily quota reached.')
                  : tr(
                    'Қызметке қолжетімділік шектелген.',
                    'Доступ к сервису ограничен.',
                    'Access to this service is restricted.',
                  )}
              </p>
            )}
            {!pending && !finished && !restricted && (mode === 'browser' || state?.state === 'service') && (
              <div className='tk-fallback'>
                <p>
                  {state?.state === 'service'
                    ? tr(
                      'Нөмірді көшіріп, ресми нысанға қойыңыз.',
                      'Скопируйте номер и вставьте в официальную форму.',
                      'Copy the number and paste it into the official form.',
                    )
                    : tr(
                      'Сервер арқылы іздеу қолжетімсіз. Браузер арқылы тексеріңіз немесе ресми тізілімді ашыңыз.',
                      'Поиск через сервер недоступен. Проверьте через браузер или откройте официальный реестр.',
                      'Server lookup is unavailable. Try a browser check or open the official register.',
                    )}
                </p>
                <div className='tools'>
                  {canCopy && (
                    <button type='button' className='textBtn' onClick={copyNumber}>
                      <Copy size={16} />
                      {tr('Нөмірді көшіру', 'Скопировать номер', 'Copy number')}
                    </button>
                  )}
                  <button type='button' className='textBtn' onClick={showPortal}>
                    <Landmark size={17} />
                    {t.openGov}
                  </button>
                </div>
                {canCopy && copyStatus && (
                  <span role='status'>
                    {copyStatus === 'copied' ? tr('Көшірілді', 'Скопировано', 'Copied') : tr(
                      'Белгіленген нөмірді қолмен көшіріңіз.',
                      'Скопируйте выделенный номер вручную.',
                      'Copy the selected number manually.',
                    )}
                  </span>
                )}
              </div>
            )}
            <button id='privacy' type='button' className='privacy' onClick={() => setModal('privacy')}>
              <LockKeyhole size={15} />
              {t.consent}
            </button>
          </form>
        </section>
        {state && <Result {...{ lang, state, value, kind, reset, showPortal }} retry={() => void submit()} />}
        {legacy && (
          <div className='dr-main'>
            <Results report={legacy} reference={t[kind] + ' •••• ' + value} reset={reset} />
          </div>
        )}
        <Statistics lang={lang} />
        <section id='questions' className='questions'>
          <div className='faqTitle'>
            <h2>{t.faqTitle}</h2>
            {!restricted && (
              <button className='textBtn' onClick={showPortal}>
                <Landmark size={18} />
                {t.help}
              </button>
            )}
          </div>
          <div className='accordions'>
            {t.questions.map(([q, a], i) => (
              <div className='question' key={i}>
                <h3>
                  <button
                    aria-expanded={expanded === i}
                    aria-controls={'answer-' + i}
                    onClick={() => setExpanded(expanded === i ? null : i)}
                  >
                    {q}
                    <Plus size={21} />
                  </button>
                </h3>
                <div id={'answer-' + i} hidden={expanded !== i}>
                  <p>{a}</p>
                  {i === 4 && !restricted && (
                    <button className='textBtn' onClick={showPortal}>{t.openGov}</button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>
        <footer>
          <div className='footerLine'>
            <a className='brand' href='/'>
              <img src='/ozimiz.svg' alt='' width={25} height={29} />OzimizGO
            </a>
            <span>{t.independent}</span>
            <button onClick={() => setModal('about')}>{t.about}</button>
            <button onClick={() => setModal('privacy')}>{t.privacy}</button>
          </div>
        </footer>
      </div>
      {modal && <InfoDialog mode={modal} close={() => setModal(null)} {...{ lang, showPortal }} />}
    </main>
  );
}
