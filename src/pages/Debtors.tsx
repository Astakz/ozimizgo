import { useServiceAction } from '@/components/admin/useServiceAction';
import { useEffect, useState, type CSSProperties } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  CircleHelp,
  Contrast,
  ExternalLink,
  IdCard,
  LockKeyhole,
  Maximize2,
  Minimize2,
  Minus,
  Plus,
  RotateCw,
  Search,
  ShieldCheck,
  UserRound,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Header } from '@/components/Header';
import { Registry } from '@/components/debtors/Registry';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import './Debtors.css';

const registry = new URL('https://aisoip.adilet.gov.kz/debtors');
const steps = [
  { icon: UserRound, label: 'debtors.person' },
  { icon: IdCard, label: 'debtors.iin' },
  { icon: Search, label: 'debtors.search' },
];

function Instructions() {
  const { t } = useTranslation();
  return (
    <ol className="registry-steps">
      {steps.map(({ icon: Icon, label }) => (
        <li key={label}>
          <Icon size={18} aria-hidden="true" />
          {t(label)}
        </li>
      ))}
    </ol>
  );
}

function SearchGuide() {
  const { t } = useTranslation();
  return (
    <Dialog>
      <DialogTrigger className="registry-help" aria-label={t('debtors.guide')} title={t('debtors.guide')}>
        <CircleHelp size={18} aria-hidden="true" />
        <span>{t('debtors.guide')}</span>
      </DialogTrigger>
      <DialogContent className="registry-guide">
        <DialogTitle>{t('debtors.guide')}</DialogTitle>
        <Instructions />
        <DialogDescription>
          <LockKeyhole size={16} aria-hidden="true" />
          {t('debtors.privacy')}
        </DialogDescription>
        <DialogClose className="registry-done">{t('debtors.done')}</DialogClose>
      </DialogContent>
    </Dialog>
  );
}

// Only the official portal receives the identifier and displays the result.
function RegistryReader() {
  const { t } = useTranslation();
  const { state, pathname, search } = useLocation();
  const navigate = useNavigate();
  const [expanded, setExpanded] = useState(true);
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
    setRevision((value) => value + 1);
  }

  function goBack() {
    if (state?.fromRegistry) navigate(-1);
    else navigate({ pathname, search }, { replace: true });
  }

  return (
    <div className="registry-reader" data-expanded={expanded}>
      {!expanded && <Header />}
      <main
        className="registry-panel"
        onKeyDown={(event) => {
          if (event.key === 'Escape' && !event.defaultPrevented) setExpanded(false);
        }}
      >
        <h1 className="sr-only">{t('nav.debtors')}</h1>
        <div className="registry-bar">
          <button type="button" className="registry-back" onClick={goBack} aria-label={t('debtors.back')}>
            <ArrowLeft size={19} aria-hidden="true" />
            <span>{t('debtors.back')}</span>
          </button>
          <span className="registry-source">
            <ShieldCheck size={17} aria-hidden="true" />
            {registry.hostname}
          </span>
          <div className="registry-actions">
            <a
              className="registry-external"
              href={registry.href}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={t('debtors.external')}
              title={t('debtors.external')}
            >
              <ExternalLink size={18} />
            </a>
            <SearchGuide />
            <div className="registry-zoom">
              <button
                type="button"
                disabled={zoom <= 80}
                onClick={() => setZoom(zoom - 10)}
                aria-label={t('debtors.out')}
                title={t('debtors.out')}
              >
                <Minus size={16} />
              </button>
              <button
                type="button"
                onClick={() => setZoom(100)}
                aria-label={t('debtors.reset')}
                title={t('debtors.reset')}
              >
                <span aria-live="polite">{zoom}%</span>
              </button>
              <button
                type="button"
                disabled={zoom >= 150}
                onClick={() => setZoom(zoom + 10)}
                aria-label={t('debtors.in')}
                title={t('debtors.in')}
              >
                <Plus size={16} />
              </button>
            </div>
            <button
              type="button"
              className="registry-colors"
              title={colorLabel}
              aria-label={colorLabel}
              onClick={() => setOriginalColors(!originalColors)}
            >
              <Contrast size={18} aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={reload}
              title={t('debtors.reload')}
              aria-label={t('debtors.reload')}
            >
              <RotateCw size={18} aria-hidden="true" />
            </button>
            <button
              type="button"
              className="registry-resize"
              onClick={() => setExpanded(!expanded)}
              title={resizeLabel}
              aria-label={resizeLabel}
            >
              {expanded ? (
                <Minimize2 size={18} aria-hidden="true" />
              ) : (
                <Maximize2 size={18} aria-hidden="true" />
              )}
            </button>
          </div>
        </div>
        {loading && (
          <div className="registry-loading" role="status" data-slow={slow}>
            <span className={slow ? undefined : 'sr-only'}>
              {t(slow ? 'debtors.slow' : 'common.loading')}
            </span>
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
      </main>
    </div>
  );
}

export default function Debtors() {
  const authorize = useServiceAction('debtors');
  const { hash, search } = useLocation();
  const navigate = useNavigate();
  const [opened, setOpened] = useState(false);
  const open = async () => {
    if (!(await authorize())) return;
    setOpened(true);
    navigate({ search, hash: '#check' }, { state: { fromRegistry: true } });
  };
  useEffect(() => {
    if (hash !== '#check') setOpened(false);
  }, [hash]);
  if (hash === '#check' && opened) return <RegistryReader />;
  return (
    <div className="registry-page">
      <Header />
      <Registry openPortal={open} />
    </div>
  );
}
