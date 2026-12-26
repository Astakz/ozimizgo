import { type ReactNode, useEffect, useRef, useState } from 'react';
import {
  Check,
  CircleAlert,
  Download,
  FileSearch,
  FileText,
  Info,
  Landmark,
  LoaderCircle,
  Plane,
  Printer,
  RefreshCw,
  RotateCw,
  Scale,
  Search,
  X,
} from 'lucide-react';
import { copy } from './copy';
import {
  type Entry,
  type Locale,
  type Lookup,
  type Stats,
} from '../../../supabase/functions/debtor-registry/tekser';
import initial from './aggregate.json';
import { lastStats, statistics } from './api';
import { amountText, displayDate, recordFields, totalDebt, travelStatus } from './display';
const egovURL = 'https://egov.kz/ru/services/presale/SR14';
type Identity = 'iin' | 'bin';

export type ModalName = 'privacy' | 'about' | null;
export type CheckState = Lookup | { state: 'pending' } | { state: 'service' | 'limit' | 'portal' } | null;

const numberText = (value: number) => new Intl.NumberFormat('ru-RU').format(value).replace(/\s/g, ' ');
function Modal(
  { heading, children, onClose }: { heading: string; children: ReactNode; onClose: () => void },
) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    const old = document.body.style.overflow;
    dialog.showModal();
    document.body.style.overflow = 'hidden';
    return () => {
      dialog.close();
      document.body.style.overflow = old;
    };
  }, []);
  return (
    <dialog
      ref={ref}
      aria-labelledby='dialog-name'
      className='sheet'
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className='sheetBody'>
        <div className='sheetTop'>
          <h2 id='dialog-name'>{heading}</h2>
          <button
            className='iconBtn'
            aria-label={document.documentElement.lang.startsWith('kk')
              ? 'Жабу'
              : document.documentElement.lang.startsWith('en')
              ? 'Close'
              : 'Закрыть'}
            onClick={onClose}
          >
            <X size={21} />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}

export function InfoDialog(
  { mode, close, lang, showPortal }: {
    mode: NonNullable<ModalName>;
    close: () => void;
    lang: Locale;
    showPortal: () => void;
  },
) {
  const t = copy[lang];
  return (
    <Modal heading={t[mode]} onClose={close}>
      <div className='tk-prose'>
        {mode === 'privacy'
          ? (
            <>
              <p>{t.privacyText}</p>
              <p>{t.privacyMore}</p>
            </>
          )
          : (
            <>
              <p>{t.aboutText}</p>
              <p>{t.infoText}</p>
            </>
          )}
        <h3>{t.official}</h3>
        <div className='tools'>
          <a href='/terms#data' className='subBtn' target='_blank' rel='noopener noreferrer'>
            OzimizGO · {lang === 'kk' ? 'Шарттар' : lang === 'ru' ? 'Условия' : 'Terms'}
          </a>
          <button className='subBtn' onClick={showPortal}>
            <Landmark size={18} />
            {t.service}
          </button>
          <a className='subBtn' href={egovURL} target='_blank' rel='noopener noreferrer'>{t.openEgov}</a>
        </div>
      </div>
    </Modal>
  );
}

function RecordItem({ row, lang, first }: { row: Entry; lang: Locale; first: boolean }) {
  const t = copy[lang];
  const pairs = recordFields(row, lang);
  return (
    <details className='record' open={first}>
      <summary>
        <span>{row.number ? '№ ' + row.number : t.details}</span>
        <span>{amountText(row.amount)}</span>
        <span className='opener' />
      </summary>
      <dl>
        {pairs.map(([label, v]) =>
          v
            ? (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{v}</dd>
              </div>
            )
            : null
        )}
      </dl>
    </details>
  );
}

export function Result(
  { lang, state, value, kind, reset, retry, showPortal }: {
    lang: Locale;
    state: NonNullable<CheckState>;
    value: string;
    kind: Identity;
    reset: () => void;
    retry: () => void;
    showPortal: () => void;
  },
) {
  const t = copy[lang];
  const [saving, setSaving] = useState(false), [pdfError, setPdfError] = useState(false);
  const currentReport = useRef(0);
  useEffect(() => {
    const generation = currentReport.current;
    setPdfError(false);
    setSaving(false);
    return () => {
      currentReport.current = generation + 1;
    };
  }, [state]);
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    let collapsed: HTMLDetailsElement[] = [];
    function expand() {
      collapsed = Array.from(document.querySelectorAll<HTMLDetailsElement>('.tk .record:not([open])'));
      collapsed.forEach((el) => el.open = true);
    }
    function restore() {
      collapsed.forEach((el) => el.open = false);
    }
    window.addEventListener('beforeprint', expand);
    window.addEventListener('afterprint', restore);
    return () => {
      window.removeEventListener('beforeprint', expand);
      window.removeEventListener('afterprint', restore);
    };
  }, []);
  const pending = state.state === 'pending',
    result = state.state === 'empty' || state.state === 'records' ? state : null;
  async function savePdf() {
    if (!result || saving) return;
    const generation = currentReport.current;
    setSaving(true);
    setPdfError(false);
    try {
      const { makeReport } = await import('./report');
      const data = await makeReport(result, lang, kind, value.slice(-4));
      if (generation !== currentReport.current) return;
      const url = URL.createObjectURL(new Blob([new Uint8Array(data)], { type: 'application/pdf' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = 'OzimizGO-SR14-' + result.asOf.slice(0, 10) + '.pdf';
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch {
      if (generation === currentReport.current) setPdfError(true);
    } finally {
      if (generation === currentReport.current) setSaving(false);
    }
  }
  const empty = state.state === 'empty';
  const Icon = pending ? LoaderCircle : empty ? FileSearch : result ? FileText : CircleAlert;
  const title = pending ? t.finding : empty ? t.empty : result ? t.results : t.unavailable;
  const info = pending
    ? (slow ? t.slow : '')
    : empty
    ? t.emptyHint
    : result
    ? t.infoText
    : state.state === 'portal'
    ? t.portal
    : state.state === 'limit'
    ? t.limit
    : t.serviceFailure;
  useEffect(() => {
    if (pending) {
      setSlow(false);
      const timer = setTimeout(() => setSlow(true), 5500);
      return () => clearTimeout(timer);
    }
  }, [pending]);
  return (
    <section
      className={'result ' + (result || pending ? '' : 'issue')}
      id='registry-result'
      aria-labelledby='registry-title'
      tabIndex={-1}
    >
      <div className='resultLead'>
        <div className='tonal'>
          <Icon size={25} className={pending ? 'spin' : ''} />
        </div>
        <div className='resultText'>
          <p className='smallText'>
            {t[kind]} •••• {value.slice(-4)} · eGov{' '}
            {result && ' · ' + displayDate(result.asOf, lang, true) + ' (UTC+5)'}
          </p>
          <h2 id='registry-title' aria-live='polite'>{title}</h2>
          {info && <p>{info}</p>}
          {result?.requestNumber && <p className='smallText'>{t.requestId} · {result.requestNumber}</p>}
        </div>
        <button className='iconBtn' onClick={reset} aria-label={pending ? t.cancel : t.close}>
          <X size={21} />
        </button>
      </div>
      {result && !empty && (
        <div className='records'>
          <div className='totals'>
            <div>
              <span>{t.debt}</span>
              <strong>{totalDebt(result) ?? t.missingTotal}</strong>
            </div>
            <div className={result.restrictions ? 'hasBan' : ''}>
              <span>
                <Plane size={16} />
                {t.travel}
              </span>
              <strong>{travelStatus(result, lang)}</strong>
            </div>
          </div>
          <p className='debtNote'>{t.notice}</p>
          {result.total !== result.rows.length && (
            <p>{t.entries} {numberText(result.rows.length)} {t.of} {numberText(result.total)}</p>
          )}
          {result.rows.map((row, i) => <RecordItem key={i} {...{ lang, row, first: i === 0 }} />)}
        </div>
      )}
      <div className='tools'>
        {pending
          ? <button className='subBtn' onClick={reset}>{t.cancel}</button>
          : result
          ? (
            <button className='subBtn' onClick={reset}>
              <Search size={17} />
              {t.newCheck}
            </button>
          )
          : (
            <button className='subBtn' onClick={retry}>
              <RotateCw size={17} />
              {t.retry}
            </button>
          )}
        {(!pending || slow) && (result
          ? (
            <button className='textBtn' onClick={showPortal}>
              <Landmark size={18} />
              {t.verify}
            </button>
          )
          : (
            <a
              className='textBtn'
              href='https://aisoip.adilet.gov.kz/debtors'
              target='_blank'
              rel='noopener noreferrer'
            >
              <Landmark size={18} />
              {t.openGov}
            </a>
          ))}
        {result && (
          <button className='subBtn pdfDownload' onClick={savePdf} disabled={saving}>
            {saving ? <LoaderCircle size={18} className='spin' /> : <Download size={18} />}
            {t.pdf}
          </button>
        )}
        {result && (
          <button className='textBtn' onClick={() => window.print()}>
            <Printer size={18} />
            {t.print}
          </button>
        )}
      </div>
      {pdfError && <p role='alert' className='formMsg'>{t.pdfError}</p>}
    </section>
  );
}

const statIcons = [FileText, Plane, Scale];
export function Statistics({ lang }: { lang: Locale }) {
  const t = copy[lang];
  const [data, setData] = useState<Stats>(() => lastStats(initial));
  const [fetching, setFetching] = useState(true), [stale, setStale] = useState(false);

  const [active, setActive] = useState<number | null>(null), [feedback, setFeedback] = useState(false);
  const current = useRef<AbortController | null>(null);
  async function refresh(manual = false) {
    current.current?.abort();
    const ac = new AbortController();
    current.current = ac;
    setFetching(true);
    setFeedback(false);
    const timer = setTimeout(() => ac.abort(), 85000);
    try {
      const fresh = await statistics(ac.signal);
      if (current.current === ac) {
        setData((old) => Date.parse(old.asOf) > Date.parse(fresh.asOf) ? old : fresh);
        setStale(fresh.source !== 'live');
        if (manual && fresh.source === 'live') {
          setFeedback(true);
          setTimeout(() => setFeedback(false), 2600);
        }
      }
    } catch {
      if (current.current === ac) setStale(true);
    } finally {
      clearTimeout(timer);
      if (current.current === ac) {
        setFetching(false);
        current.current = null;
      }
    }
  }
  useEffect(() => {
    void refresh();
    return () => {
      const ac = current.current;
      current.current = null;
      ac?.abort();
    };
  }, []);
  const values = [data.active, data.travel, data.privateAgents + data.publicAgents];
  const details: [string, number | string | null][][] = [
    [[t.active, data.active], [t.closed, data.closed], [t.countryAmount, amountText(data.amount)]],
    [
      [t.statLabels[1], data.travel],
      [t.vehicles, data.vehicles],
      [t.realEstate, data.realEstate],
      [t.accounts, data.accounts],
      [t.registration, data.registration],
      [t.notarial, data.notarial],
    ],
    [[t.privateAgents, data.privateAgents], [t.publicAgents, data.publicAgents]],
  ];
  return (
    <section id='statistics' className='statistics'>
      <div className='statHead'>
        <h2>{t.statsTitle}</h2>
        <div className='statTime'>
          <span aria-live='polite'>
            {feedback ? t.refreshed : (
              <>
                <a href='https://aisoip.adilet.gov.kz/' rel='noopener noreferrer' target='_blank'>
                  {t.service}
                </a>
                <span className='separator'>·</span>
                {stale && <>{t.archive}</>}
                <time title={t.loaded + ' (UTC+5)'} dateTime={data.asOf}>
                  {displayDate(data.asOf, lang, true)}
                </time>
              </>
            )}
          </span>
          <button
            title={t.refresh}
            className='iconBtn'
            onClick={() => void refresh(true)}
            disabled={fetching}
            aria-label={t.refresh}
          >
            {feedback ? <Check size={18} /> : <RefreshCw size={17} className={fetching ? 'spin' : ''} />}
          </button>
        </div>
      </div>
      {stale && (
        <div role='status' className='stale'>
          <Info size={16} />
          {t.stale}
        </div>
      )}
      <div className='statGrid'>
        {statIcons.map((Icon, i) => (
          <button
            key={i}
            className={'statCard stat' + i}
            onClick={() => setActive(i)}
            aria-haspopup='dialog'
          >
            <span className='tonal'>
              <Icon size={26} strokeWidth={1.85} />
            </span>
            <span className='statCaption'>
              <strong>{numberText(values[i])}</strong>
              <span>{t.statLabels[i]}</span>
            </span>
          </button>
        ))}
      </div>
      {active !== null && (
        <Modal heading={t.statLabels[active]} onClose={() => setActive(null)}>
          <div className='tk-prose'>
            <p>{t.aboutStats[active]}</p>
            <dl className='metricList'>
              {details[active].map(([label, num]) =>
                num === null ? null : (
                  <div key={label}>
                    <dt>{label}</dt>
                    <dd>{typeof num === 'string' ? num : numberText(num)}</dd>
                  </div>
                )
              )}
            </dl>
            <p className='smallText'>
              {t.source} ·{' '}
              <a href='https://aisoip.adilet.gov.kz/' target='_blank' rel='noopener noreferrer'>
                {t.service}
              </a>{' '}
              · {displayDate(data.asOf, lang, true)} (UTC+5)
            </p>
          </div>
        </Modal>
      )}
    </section>
  );
}
