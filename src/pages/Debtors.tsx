import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  BookOpen,
  CircleAlert,
  FileSearch,
  IdCard,
  Landmark,
  LoaderCircle,
  LockKeyhole,
  Plus,
  Search,
  ShieldCheck,
  X,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '@/hooks/useAuth';
import { Header } from '@/components/Header';
import { Footer } from '@/components/Footer';
import { normalizeIin, searchRegister, type Lookup } from './debtorSearch';
import './Debtors.css';

function RegistryResults({ result }: { result: Lookup }) {
  const { t } = useTranslation();
  if (result.status !== 'records') {
    const empty = result.status === 'empty';
    const Icon = empty ? FileSearch : CircleAlert;
    return (
      <div className="registry-message" data-empty={empty} role={empty ? 'status' : 'alert'}>
        <Icon size={22} aria-hidden="true" />
        <p>{t('debtors.' + result.status)}</p>
      </div>
    );
  }
  return (
    <section className="registry-results" aria-labelledby="result-title">
      <header>
        <h2 id="result-title">{t('debtors.results')}</h2>
        <span role="status">
          {t('debtors.count')} {result.records.length}
        </span>
      </header>
      {result.partial && <p className="registry-warning">{t('debtors.partial')}</p>}
      {result.records.map((fields, i) => (
        <article key={i}>
          <h3>
            <FileSearch size={19} aria-hidden="true" />
            {t('debtors.record')} {i + 1}
          </h3>
          <dl>
            {fields.map(({ label, value }, j) => (
              <div key={j} data-wide={!label}>
                <dt className={label ? '' : 'sr-only'}>{label || t('debtors.details')}</dt>
                <dd>{value || '—'}</dd>
              </div>
            ))}
          </dl>
        </article>
      ))}
      {result.notes.map((note, i) => (
        <p className="registry-note" key={i}>
          {note}
        </p>
      ))}
    </section>
  );
}

export default function Debtors() {
  const { user } = useAuth();
  return <RegistrySearch key={user?.id} />;
}

function RegistrySearch() {
  const { t, i18n } = useTranslation();
  const [iin, setIin] = useState('');
  const [result, setResult] = useState<Lookup | null>(null);
  const [loading, setLoading] = useState(false);
  const active = useRef<AbortController | null>(null);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const clear = () => change('');
    window.addEventListener('pagehide', clear);
    return () => {
      window.removeEventListener('pagehide', clear);
      active.current?.abort();
      active.current = null;
    };
  }, []);

  function change(value: string) {
    active.current?.abort();
    active.current = null;
    setLoading(false);
    setResult(null);
    setIin(value);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (active.current) return;
    const digits = normalizeIin(iin);
    if (!digits) {
      setResult({ status: 'invalid' });
      input.current?.focus();
      return;
    }
    const controller = new AbortController();
    active.current = controller;
    setLoading(true);
    setResult(null);
    const timer = window.setTimeout(() => controller.abort(), 65000);
    try {
      const reply = await searchRegister(digits, i18n.language, controller.signal);
      if (active.current === controller) {
        setResult(controller.signal.aborted ? { status: 'unavailable' } : reply);
      }
    } finally {
      window.clearTimeout(timer);
      if (active.current === controller) {
        active.current = null;
        setLoading(false);
      }
    }
  }
  return (
    <div className="registry-page">
      <Header />
      <main className="registry-intro">
        <div className="registry-art" aria-hidden="true">
          <svg className="registry-orbits" viewBox="0 0 1200 320" preserveAspectRatio="none" fill="none">
            <g stroke="currentColor" strokeWidth="1">
              <ellipse cx="600" cy="160" rx="322" ry="78" opacity=".22" />
              <ellipse cx="600" cy="160" rx="448" ry="100" opacity=".15" strokeDasharray="4 6" />
              <ellipse cx="600" cy="160" rx="582" ry="128" opacity=".08" />
            </g>
            <g fill="currentColor">
              <circle cx="394" cy="100" r="3" />
              <circle cx="806" cy="220" r="3" />
            </g>
          </svg>
          <img src="/registry-identity.svg" width="500" height="314" alt="" />
        </div>
        <h1>{t('nav.debtors')}</h1>
        <p className="registry-lead">{t('debtors.intro')}</p>
        <form className="registry-search" method="post" onSubmit={submit} autoComplete="off" noValidate>
          <div className="registry-input" data-invalid={result?.status === 'invalid'}>
            <IdCard size={22} aria-hidden="true" />
            <input
              type="text"
              inputMode="numeric"
              autoComplete="off"
              spellCheck={false}
              ref={input}
              placeholder={t('debtors.hint')}
              aria-label={t('debtors.hint')}
              aria-describedby="registry-notice"
              aria-invalid={result?.status === 'invalid'}
              value={iin}
              maxLength={24}
              onChange={(e) => change(e.target.value)}
            />
            {iin && (
              <button
                type="button"
                aria-label={t('debtors.clear')}
                onClick={() => {
                  change('');
                  input.current?.focus();
                }}
              >
                <X size={18} />
              </button>
            )}
          </div>
          <button type="submit" disabled={loading} className="registry-start">
            {loading ? <LoaderCircle className="animate-spin" size={19} /> : <Search size={19} />}
            {loading ? t('debtors.checking') : t('debtors.search')}
          </button>
        </form>
        <p className="registry-private" id="registry-notice">
          <ShieldCheck size={17} aria-hidden="true" />
          {t('debtors.notice')}
        </p>
        {loading && (
          <div className="registry-loading" role="status">
            <span className="sr-only">{t('debtors.checking')}</span>
          </div>
        )}
        {result && <RegistryResults result={result} />}
        <section className="registry-faq" aria-label={t('debtors.help')}>
          <details>
            <summary>
              <BookOpen />
              {t('debtors.guide')}
              <Plus aria-hidden="true" />
            </summary>
            <p>{t('debtors.how')}</p>
          </details>
          <details>
            <summary>
              <LockKeyhole />
              {t('debtors.privacy')}
              <Plus aria-hidden="true" />
            </summary>
            <p>{t('debtors.data')}</p>
          </details>
          <details>
            <summary>
              <Landmark />
              {t('debtors.source')}
              <Plus aria-hidden="true" />
            </summary>
            <p>{t('debtors.provider')}</p>
          </details>
        </section>
      </main>
      <Footer />
    </div>
  );
}
