import { useEffect, useState, type CSSProperties } from 'react';
import {
  BookOpen, Contrast, IdCard, LockKeyhole, Maximize2, Minimize2, Minus,
  Plus, RotateCw, Search, ShieldCheck, UserRound,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Header } from '@/components/Header';
import { Footer } from '@/components/Footer';
import {
  Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle, DialogTrigger,
} from '@/components/ui/dialog';
import './Debtors.css';

// The official site handles entry, verification and results inside its own origin.
const registry = new URL('https://aisoip.adilet.gov.kz/debtors');
const guideSteps = [
  { icon: UserRound, label: 'debtors.person' },
  { icon: IdCard, label: 'debtors.iin' },
  { icon: Search, label: 'debtors.search' },
];

function SearchGuide() {
  const { t } = useTranslation();
  return (
    <Dialog>
      <DialogTrigger className="registry-guide-button">
        <BookOpen size={17} aria-hidden="true" />{t('debtors.guide')}
      </DialogTrigger>
      <DialogContent className="registry-guide">
        <DialogTitle>{t('debtors.guide')}</DialogTitle>
        <ol>
          {guideSteps.map(({ icon: Icon, label }) => (
            <li key={label}>
              <span><Icon size={20} aria-hidden="true" /></span>
              {t(label)}
            </li>
          ))}
        </ol>
        <DialogDescription>
          <LockKeyhole size={16} aria-hidden="true" />{t('debtors.privacy')}
        </DialogDescription>
        <DialogClose className="registry-done">{t('debtors.done')}</DialogClose>
      </DialogContent>
    </Dialog>
  );
}

export default function Debtors() {
  const { t } = useTranslation();
  const [expanded, setExpanded] = useState(false);
  const [originalColors, setOriginalColors] = useState(false);
  const [revision, setRevision] = useState(0);
  const [loading, setLoading] = useState(true);
  const [slow, setSlow] = useState(false);
  const [zoom, setZoom] = useState(100);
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
    <div className="registry-page" data-expanded={expanded}>
      {!expanded && <Header />}
      <main className="registry-main layout-width" onKeyDown={event => {
        if (event.key === 'Escape') setExpanded(false);
      }}>
        <div className={expanded ? 'sr-only' : 'registry-hero'}>
          <div className="registry-skyline" aria-hidden="true" />
          <h1>{t('nav.debtors')}</h1>
          <p>{t('debtors.intro')}</p>
          {!expanded && <SearchGuide />}
        </div>
        <section className="registry-panel" aria-labelledby="registry-title">
          <div className="registry-bar">
            <div className="registry-source">
              <span><IdCard size={24} aria-hidden="true" /></span>
              <div>
                <h2 id="registry-title">{t('debtors.lookup')}</h2>
                <small><ShieldCheck size={15} aria-hidden="true" />{registry.hostname}</small>
              </div>
            </div>
            <div className="registry-actions">
              <div className="registry-zoom">
                <button type="button" disabled={zoom <= 80} onClick={() => setZoom(zoom - 10)}
                  aria-label={t('debtors.out')} title={t('debtors.out')}><Minus size={17} /></button>
                <button type="button" onClick={() => setZoom(100)} aria-label={t('debtors.reset')}
                  title={t('debtors.reset')}><span aria-live="polite">{zoom}%</span></button>
                <button type="button" disabled={zoom >= 150} onClick={() => setZoom(zoom + 10)}
                  aria-label={t('debtors.in')} title={t('debtors.in')}><Plus size={17} /></button>
              </div>
              <button type="button" className="registry-colors" title={colorLabel} aria-label={colorLabel}
                onClick={() => setOriginalColors(!originalColors)}>
                <Contrast size={18} aria-hidden="true" />
              </button>
              <button type="button" onClick={reload} title={t('debtors.reload')} aria-label={t('debtors.reload')}>
                <RotateCw size={18} aria-hidden="true" />
              </button>
              <button type="button" className="registry-expand" onClick={() => setExpanded(!expanded)}
                title={resizeLabel} aria-label={resizeLabel}>
                {expanded ? <Minimize2 size={17} aria-hidden="true" /> : <Maximize2 size={17} aria-hidden="true" />}
                <span>{t(expanded ? 'debtors.minimize' : 'debtors.maximize')}</span>
              </button>
            </div>
          </div>
          {loading && (
            <div className="registry-loading" role="status" data-slow={slow}>
              <span className={slow ? undefined : 'sr-only'}>{t(slow ? 'debtors.slow' : 'common.loading')}</span>
            </div>
          )}
          <div className="registry-view" style={{ '--registry-scale': zoom / 100 } as CSSProperties}>
            <iframe
              key={revision}
              title={t('nav.debtors') + ' · ' + registry.hostname}
              src={registry.href}
              data-original={originalColors}
              referrerPolicy="no-referrer"
              sandbox="allow-scripts allow-same-origin allow-forms allow-downloads"
              onLoad={() => setLoading(false)}
            />
          </div>
        </section>
        {!expanded && <p className="registry-privacy"><LockKeyhole size={15} aria-hidden="true" />{t('debtors.privacy')}</p>}
      </main>
      {!expanded && <Footer />}
    </div>
  );
}
