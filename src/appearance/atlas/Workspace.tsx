import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowUpRight, LayoutGrid, List, ScanLine, ShieldCheck, Upload } from 'lucide-react';
import { useCopy } from '@/components/admin/control';
import { SceneArt, Music, Greeting } from '../Effects';
import { type Appearance } from '../model';
import { Pictogram } from './Pictogram';

export function AtlasHero({
  settings,
  quiet,
  children,
}: {
  settings: Appearance;
  quiet?: boolean;
  children?: ReactNode;
}) {
  const word = useCopy(),
    { t } = useTranslation();
  const scanner = (
    <>
      <ScanLine size={19} />
      {word('Сканерлеу', 'Сканировать', 'Scan')}
    </>
  );
  return (
    <div className="atlas-hero" data-scene={settings.season}>
      <SceneArt settings={settings} quiet={quiet} />
      <div className="atlas-hero-body">
        {settings.season === 'none' ? (
          <ol className="atlas-path">
            {['index.upload', 'index.review', 'index.result'].map((s, i) => (
              <li key={s} aria-current={i === 0 ? 'step' : undefined}>
                <b>{i + 1}</b>
                {t(s)}
              </li>
            ))}
          </ol>
        ) : (
          <Greeting settings={settings} />
        )}
        <h1>{t('header.title')}</h1>
        <p>{t('index.intro')}</p>
        <div className="atlas-cta">
          {children ?? (
            <span>
              <Upload size={19} />
              {t('uploader.choose')}
            </span>
          )}
          {children ? <Link to="/scanner">{scanner}</Link> : <span>{scanner}</span>}
          {children && <small className="atlas-formats">PDF · JPG · PNG</small>}
        </div>
        <Music settings={settings} />
      </div>
    </div>
  );
}

export function AtlasServices({ links }: { links: { to: string; title: string; detail: string }[] }) {
  const { t } = useTranslation(),
    word = useCopy();
  const [list, setList] = useState(() => {
    try {
      return localStorage.getItem('oz-atlas-view') === 'list';
    } catch {
      return false;
    }
  });
  const layouts = [
    { label: word('Карточкалар', 'Плитки', 'Grid'), icon: LayoutGrid },
    { label: word('Тізім', 'Список', 'List'), icon: List },
  ];
  return (
    <section aria-labelledby="atlas-services" className="atlas-services">
      <div className="atlas-services-bar">
        <h2 id="atlas-services">{word('Қызметтер', 'Сервисы', 'Services')}</h2>
        <div role="group" aria-label={word('Көрініс', 'Вид', 'View')}>
          {layouts.map(({ label, icon: Icon }, i) => (
            <button
              type="button"
              title={label}
              key={label}
              aria-label={label}
              aria-pressed={list === !!i}
              onClick={() => {
                setList(!!i);
                try {
                  localStorage.setItem('oz-atlas-view', i ? 'list' : 'grid');
                } catch {
                  /* Keep session choice. */
                }
              }}
            >
              <Icon size={17} />
            </button>
          ))}
        </div>
      </div>
      <div className="atlas-grid" data-list={list}>
        {links.map(({ to, title, detail }) => (
          <Link to={to} key={to}>
            <Pictogram name={to} />
            <div>
              <strong>{t(title)}</strong>
              <small>{t(detail)}</small>
            </div>
            <ArrowUpRight size={18} aria-hidden />
          </Link>
        ))}
      </div>
    </section>
  );
}
export function AtlasPrivacy() {
  const { t } = useTranslation();
  return (
    <p className="atlas-privacy">
      <ShieldCheck size={17} />
      {t('index.privacyDetail')}
    </p>
  );
}
