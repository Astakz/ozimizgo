import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowUp, ArrowUpRight, ChevronDown, List, Mail, Printer, Scale } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { email, laws, revision, sections, ui, type Language } from '@/terms/agreement';
import './Terms.css';

const languages = { kk: 'Қазақша', ru: 'Русский', en: 'English' } as const;

export default function Terms() {
  const { i18n, t } = useTranslation();
  const requested = new URLSearchParams(window.location.search).get('lang');
  const locale =
    requested === 'ru' || requested === 'kk' || requested === 'en' ? requested : i18n.resolvedLanguage;
  const [lang, setLang] = useState<Language>(locale === 'kk' || locale === 'en' ? locale : 'ru');
  const [current, setCurrent] = useState(sections[0].id);
  const menu = useRef<HTMLDetailsElement>(null);
  const title = t('terms.title', { lng: lang });

  useEffect(() => {
    const previous = document.title;
    document.title = title + ' · OzimizGO';
    return () => {
      document.title = previous;
    };
  }, [title]);

  useEffect(() => {
    const items = sections.map(({ id }) => document.getElementById(id)!);
    const update = () => {
      const last = items.filter((el) => el.getBoundingClientRect().top <= 90).pop();
      const atEnd = window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 2;
      setCurrent(atEnd ? 'contact' : (last || items[0]).id);
    };
    // Direct links can load before this lazy page has rendered.
    const jump = () => {
      const target = items.find((el) => '#' + el.id === window.location.hash);
      if (target) target.scrollIntoView();
      else if (!window.location.hash) window.scrollTo(0, 0);
      update();
    };
    jump();
    window.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
    return () => {
      window.removeEventListener('scroll', update);
      window.removeEventListener('resize', update);
    };
  }, []);

  function switchLanguage(next: Language) {
    const section = document.getElementById(current);
    const visible = section && section.getBoundingClientRect().top < 90;
    setLang(next);
    if (visible) requestAnimationFrame(() => section.scrollIntoView());
  }

  const contents = (
    <nav aria-label={ui.contents[lang]}>
      {sections.map(({ id, title }, i) => (
        <a
          key={id}
          href={'#' + id}
          aria-current={current === id ? 'location' : undefined}
          onClick={() => {
            if (menu.current) menu.current.open = false;
          }}
        >
          <span aria-hidden="true">{String(i + 1).padStart(2, '0')}</span>
          {title[lang]}
        </a>
      ))}
    </nav>
  );
  return (
    <div className="oz-terms" id="top" lang={lang}>
      <header>
        <div className="ot-wrap ot-bar">
          <a className="ot-brand" href="/" aria-label={'OzimizGO · ' + ui.home[lang]}>
            <ArrowLeft size={17} />
            <img src="/ozimiz.svg" alt="" width="30" height="28" />
            <span>
              Ozimiz<span>GO</span>
            </span>
          </a>
          <div className="ot-languages" role="group" aria-label={ui.language[lang]}>
            {(Object.keys(languages) as Language[]).map((l) => (
              <button
                key={l}
                type="button"
                lang={l}
                title={languages[l]}
                aria-label={languages[l]}
                aria-pressed={l === lang}
                onClick={() => switchLanguage(l)}
              >
                {l === 'kk' ? 'ҚАЗ' : l.toUpperCase()}
              </button>
            ))}
          </div>
        </div>
      </header>
      <main className="ot-wrap">
        <div className="ot-intro">
          <div className="ot-version">
            <Scale size={18} aria-hidden="true" /> {ui.edition[lang]}{' '}
            <time dateTime={revision}>{revision.split('-').reverse().join('.')}</time>
          </div>
          <h1>{title}</h1>
          <p>{ui.intro[lang]}</p>
          <div className="ot-actions">
            <button type="button" onClick={() => window.print()}>
              <Printer size={16} />
              {ui.print[lang]}
            </button>
            <a href="#contact">
              <Mail size={16} />
              {ui.contacts[lang]}
            </a>
          </div>
        </div>
        <div className="ot-layout">
          <aside>
            <div>
              <List size={17} />
              {ui.contents[lang]}
            </div>
            {contents}
          </aside>
          <details ref={menu}>
            <summary>
              <List size={18} />
              {ui.contents[lang]}
              <ChevronDown size={17} />
            </summary>
            {contents}
          </details>
          <article aria-label={title}>
            {sections.map(({ id, title, clauses }, i) => (
              <section id={id} tabIndex={-1} key={id}>
                <h2>
                  <span>{String(i + 1).padStart(2, '0')}</span>
                  {title[lang]}
                </h2>
                {clauses.map((line, j) => (
                  <p key={j}>
                    <span>
                      {i + 1}.{j + 1}
                    </span>
                    {line[lang]}
                  </p>
                ))}
                {id === 'contact' && (
                  <a className="ot-email" href={'mailto:' + email}>
                    <Mail size={19} />
                    {email}
                  </a>
                )}
              </section>
            ))}
            <footer>
              <h2>{ui.laws[lang]}</h2>
              {laws.map(({ name, id }) => (
                <a
                  key={id}
                  target="_blank"
                  rel="noopener noreferrer"
                  href={'https://adilet.zan.kz/' + (lang === 'kk' ? 'kaz' : 'rus') + '/docs/' + id}
                >
                  {name[lang]}
                  <ArrowUpRight size={15} aria-hidden="true" />
                </a>
              ))}
            </footer>
          </article>
        </div>
        <a className="ot-top" href="#top">
          <ArrowUp size={16} />
          {ui.top[lang]}
        </a>
      </main>
    </div>
  );
}
