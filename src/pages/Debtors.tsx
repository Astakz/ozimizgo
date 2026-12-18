import { useEffect, useState } from 'react';
import {
  ChevronDown, Contrast, FileSearch, Globe2, Maximize2, Minimize2, RotateCw, ShieldCheck,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Header } from '@/components/Header';
import './Debtors.css';

// The registry owns the input, verification and results. Do not copy IINs to OzimizGO.
const registry = new URL('https://aisoip.adilet.gov.kz/debtors');

export default function Debtors() {
  const { t } = useTranslation();
  const [expanded, setExpanded] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const [originalColors, setOriginalColors] = useState(false);
  const [revision, setRevision] = useState(0);
  const [loading, setLoading] = useState(true);
  const [slow, setSlow] = useState(false);
  const resizeLabel = t(expanded ? 'debtors.restore' : 'debtors.expand');
  const colorLabel = t(originalColors ? 'debtors.dark' : 'debtors.original');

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
        <aside className={expanded ? 'sr-only' : 'debtor-guide'} data-open={guideOpen}>
          <div className="debtor-title">
            <span><FileSearch size={27} aria-hidden="true" /></span>
            <div>
              <h1>{t('nav.debtors')}</h1>
              <p>{t('index.debtorsHint')}</p>
            </div>
            <button type="button" aria-controls="debtor-help" aria-expanded={guideOpen}
              aria-label={t('debtors.guide')} onClick={() => setGuideOpen(!guideOpen)}>
              <ChevronDown size={20} aria-hidden="true" />
            </button>
          </div>
          <div id="debtor-help">
            <ol>
              <li>{t('debtors.person')}</li>
              <li>{t('debtors.iin')}</li>
              <li>{t('debtors.search')}</li>
            </ol>
            <div className="debtor-privacy">
              <ShieldCheck size={19} aria-hidden="true" />
              <p>{t('debtors.privacy')}</p>
            </div>
          </div>
        </aside>
        <section className="debtor-window" aria-label={registry.hostname}>
          <div className="debtor-bar">
            <span className="debtor-source">
              <Globe2 size={17} aria-hidden="true" />{registry.hostname}
            </span>
            <div className="debtor-actions">
              <button type="button" className="debtor-colors" title={colorLabel} aria-label={colorLabel}
                onClick={() => setOriginalColors(!originalColors)}>
                <Contrast size={18} aria-hidden="true" />
              </button>
              <button type="button" onClick={reload} title={t('debtors.reload')} aria-label={t('debtors.reload')}>
                <RotateCw size={17} aria-hidden="true" />
              </button>
              <button type="button" className="debtor-expand" onClick={() => setExpanded(!expanded)}
                title={resizeLabel} aria-label={resizeLabel}>
                {expanded ? <Minimize2 size={17} aria-hidden="true" /> : <Maximize2 size={17} aria-hidden="true" />}
                <span>{t(expanded ? 'debtors.minimize' : 'debtors.maximize')}</span>
              </button>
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
            aria-describedby="debtor-help"
            src={registry.href}
            data-original={originalColors}
            referrerPolicy="no-referrer"
            sandbox="allow-scripts allow-same-origin allow-forms allow-downloads"
            onLoad={() => setLoading(false)}
          />
        </section>
      </main>
    </div>
  );
}
