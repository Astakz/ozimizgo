import { useEffect, useState } from 'react';
import { ExternalLink, FileSearch, Maximize2, Minimize2, RotateCw, ShieldCheck } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Header } from '@/components/Header';
import './Debtors.css';

// Keep the IIN, verification and results entirely within the Ministry's origin.
const registry = new URL('https://aisoip.adilet.gov.kz/debtors');

export default function Debtors() {
  const { t } = useTranslation();
  const [expanded, setExpanded] = useState(false);
  const [revision, setRevision] = useState(0);
  const [loading, setLoading] = useState(true);
  const [slow, setSlow] = useState(false);
  const resizeLabel = t(expanded ? 'debtors.restore' : 'debtors.expand');

  useEffect(() => {
    if (!loading) return;
    const timer = window.setTimeout(() => setSlow(true), 12000);
    return () => window.clearTimeout(timer);
  }, [loading, revision]);

  function reload() {
    setSlow(false);
    setLoading(true);
    setRevision(value => value + 1);
  }

  return (
    <div className="debtor-screen" data-expanded={expanded}>
      {!expanded && <Header />}
      <main className="debtor-register layout-width" onKeyDown={event => {
        if (event.key === 'Escape') setExpanded(false);
      }}>
        <div className={expanded ? 'sr-only' : 'debtor-heading'}>
          <div className="debtor-heading__icon"><FileSearch size={27} aria-hidden="true" /></div>
          <div>
            <h1>{t('nav.debtors')}</h1>
            <p id="debtor-instructions">{t('debtors.hint')}</p>
          </div>
        </div>
        <section className="debtor-window" aria-label={registry.hostname}>
          <div className="debtor-bar">
            <div className="debtor-source">
              <ShieldCheck size={19} aria-hidden="true" />
              <div>
                <strong>{registry.hostname}</strong>
                <p id="debtor-privacy">{t('debtors.privacy')}</p>
              </div>
            </div>
            <div className="debtor-actions">
              <button type="button" onClick={reload} title={t('debtors.reload')} aria-label={t('debtors.reload')}>
                <RotateCw size={17} aria-hidden="true" />
              </button>
              <button type="button" onClick={() => setExpanded(!expanded)} title={resizeLabel} aria-label={resizeLabel}>
                {expanded ? <Minimize2 size={18} aria-hidden="true" /> : <Maximize2 size={18} aria-hidden="true" />}
              </button>
              <a href={registry.href} target="_blank" rel="noopener noreferrer" aria-label={t('debtors.open')} title={t('debtors.open')}>
                <ExternalLink size={17} aria-hidden="true" /><span>{t('debtors.open')}</span>
              </a>
            </div>
          </div>
          {loading && (
            <div className="debtor-loading" role="status" data-slow={slow}>
              <span className={slow ? undefined : 'sr-only'}>{t(slow ? 'debtors.slow' : 'common.loading')}</span>
            </div>
          )}
          <iframe
            key={revision}
            title={t('nav.debtors') + ' · ' + registry.hostname}
            aria-describedby="debtor-instructions debtor-privacy"
            src={registry.href}
            referrerPolicy="no-referrer"
            sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox allow-downloads"
            onLoad={() => setLoading(false)}
          />
        </section>
      </main>
    </div>
  );
}
