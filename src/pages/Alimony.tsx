import { useServiceAction } from '@/components/admin/useServiceAction';
import { useState, useEffect, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  ChevronRight,
  FileDown,
  FileCheck2,
  Scale,
  SlidersHorizontal,
  UsersRound,
  Heart,
  ShieldCheck,
  HeartHandshake,
  FilePenLine,
  Route,
} from 'lucide-react';
import { Header } from '@/components/Header';
import { Footer } from '@/components/Footer';
import { Chooser } from '@/components/alimony/Chooser';
import type { Suggestion } from '@/components/alimony/selection';
import { Guide } from '@/components/alimony/Guide';
import { People, Facts } from '@/components/alimony/Fields';
import { Preview } from '@/components/alimony/Preview';
import {
  initial,
  kinds,
  choices,
  prerequisite,
  translate,
  validate,
  type Draft,
  type Kind,
  type Language,
  type Style,
} from '@/components/alimony/model';
import './Alimony.css';

type Step = 'choose' | 'assist' | 'people' | 'facts' | 'preview' | 'blank';
const icons = { order: FileCheck2, claim: Scale, change: SlidersHorizontal, paternity: UsersRound };

export default function Alimony() {
  const authorize = useServiceAction('alimony');
  const { i18n } = useTranslation();
  const siteLang = i18n.language.startsWith('kk') ? 'kk' : 'ru';
  const [lang, setLang] = useState<Language>(siteLang);
  useEffect(() => setLang(siteLang), [siteLang]);
  const [step, setStep] = useState<Step>('choose');
  const [kind, pick] = useState<Kind>('order');
  const [style, setStyle] = useState<Style>('standard');
  const [drafts, setDrafts] = useState<Partial<Record<Kind, Draft>>>({});
  const [error, setError] = useState('');
  const t = translate(lang);
  const labels = choices(t);
  const d = drafts[kind] || initial(kind);
  const isForm = step === 'people' || step === 'facts';
  const steps = [t('Деректер', 'Данные'), t('Мән-жайлар', 'Обстоятельства'), t('Құжат', 'Документ')];
  const current = step === 'people' ? 0 : step === 'facts' ? 1 : 2;
  function go(next: Step) {
    setError('');
    setStep(next);
    window.scrollTo({ top: 0, behavior: 'instant' });
  }
  async function start(key: Kind, blank = false, suggestion?: Suggestion) {
    if (blank && !(await authorize())) return;
    pick(key);
    if (!blank && !drafts[key]) {
      const next = initial(key);
      if (suggestion?.payment) next.payment = suggestion.payment;
      if (suggestion?.cancelled) next.reasons = ['cancelled'];
      setDrafts({ ...drafts, [key]: next });
    }
    go(blank ? 'blank' : 'people');
  }
  function update(patch: Partial<Draft>) {
    setError('');
    setDrafts({ ...drafts, [kind]: { ...d, ...patch } });
  }
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!isForm) return;
    const issue = validate(d, t, step);
    if (issue) {
      setError(issue);
      return;
    }
    if (step === 'facts' && !(await authorize())) return;
    go(step === 'people' ? 'facts' : 'preview');
  }
  const help = (
    <a href="#al-guide" className="al-link">
      <BookOpen size={17} />
      {t('Қалай тапсырамын?', 'Как подать?')}
    </a>
  );
  return (
    <div className="al-root">
      <Header />
      <main className="layout-width al-main" lang={lang}>
        <div className="al-between al-bar">
          {step === 'choose' ? (
            <Link to="/" className="al-link">
              <ArrowLeft size={17} />
              {t('Басты бет', 'Главная')}
            </Link>
          ) : (
            <button type="button" className="al-link" onClick={() => go('choose')}>
              <ArrowLeft size={17} />
              {t('Барлық үлгілер', 'Все шаблоны')}
            </button>
          )}
          <div className="al-language" role="group" aria-label={t('Құжат тілі', 'Язык документа')}>
            {(['kk', 'ru'] as const).map((code) => (
              <button
                key={code}
                lang={code}
                aria-pressed={code === lang}
                onClick={() => {
                  setLang(code);
                  setError('');
                }}
              >
                {code === 'kk' ? 'Қазақша' : 'Русский'}
              </button>
            ))}
          </div>
        </div>
        {step === 'assist' ? (
          <Chooser
            t={t}
            hasDraft={(k) => !!drafts[k]}
            close={() => go('choose')}
            onStart={(s) => start(s.kind, false, s)}
          />
        ) : step === 'choose' ? (
          <>
            <section className="al-hero">
              <div>
                <h1>{t('Алимент', 'Алименты')}</h1>
                <p>
                  {t(
                    'Балаңызға алимент өндіру немесе төлем мөлшерін өзгерту үшін сотқа беретін құжатты дайындаңыз.',
                    'Подготовьте обращение в суд, чтобы взыскать алименты на ребёнка или изменить размер выплат.',
                  )}
                </p>
                <div className="al-help-actions">
                  <button type="button" className="al-link" onClick={() => go('assist')}>
                    <Route size={18} />
                    {t('Үлгіні бірге таңдайық', 'Подобрать шаблон')}
                  </button>
                  {help}
                </div>
              </div>
              <div className="al-art" aria-hidden="true">
                <div>
                  <HeartHandshake />
                  <i />
                  <i />
                  <i />
                  <i />
                </div>
                <span>
                  <Heart fill="currentColor" />
                </span>
              </div>
            </section>
            <div className="al-between al-choose">
              <h2>{t('Сіздің жағдайыңыз қандай?', 'Что вы хотите сделать?')}</h2>
              <small>
                <ShieldCheck size={16} />
                {t('Деректер осы құрылғыда өңделеді', 'Данные обрабатываются на устройстве')}
              </small>
            </div>
            <div className="al-options">
              {kinds.map((key) => {
                const Icon = icons[key];
                return (
                  <article key={key} className={'al-card al-option al-' + key}>
                    <button type="button" className="al-start" onClick={() => start(key)}>
                      <span className="al-icon">
                        <Icon />
                      </span>
                      <span>
                        <strong>{labels[key][0]}</strong>
                        <span>{labels[key][1]}</span>
                      </span>
                      <ChevronRight size={19} />
                    </button>
                    <div className="al-actions">
                      <button type="button" className="al-link" onClick={() => start(key)}>
                        <FilePenLine size={16} />
                        {drafts[key]?.self.name ? t('Жалғастыру', 'Продолжить') : t('Толтыру', 'Заполнить')}
                      </button>
                      <button type="button" className="al-link" onClick={() => start(key, true)}>
                        <FileDown size={16} />
                        {t('Бос үлгі', 'Скачать бланк')}
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          </>
        ) : (
          <>
            <h1 className="al-title">{labels[kind][0]}</h1>
            {step !== 'blank' && (
              <ol className="al-steps">
                {steps.map((s, i) => (
                  <li key={s} aria-current={current === i ? 'step' : undefined} data-done={i < current}>
                    <span>{i < current ? <Check size={16} /> : i + 1}</span>
                    {s}
                  </li>
                ))}
              </ol>
            )}
            {isForm ? (
              <form key={step} className="al-form" onSubmit={submit} autoComplete="off">
                <div className="al-stack">
                  {step === 'people' ? (
                    <People d={d} update={update} t={t} />
                  ) : (
                    <Facts d={d} update={update} t={t} />
                  )}
                  {error && (
                    <p className="al-error" role="alert">
                      {error}
                    </p>
                  )}
                  <div className="al-between al-nav">
                    <button
                      type="button"
                      className="al-secondary"
                      onClick={() => go(step === 'facts' ? 'people' : 'choose')}
                    >
                      <ArrowLeft size={17} />
                      {t('Артқа', 'Назад')}
                    </button>
                    <button type="submit" className="al-primary">
                      {step === 'people'
                        ? t('Жалғастыру', 'Далее')
                        : t('Құжатты көру', 'Посмотреть документ')}
                      <ArrowRight size={17} />
                    </button>
                  </div>
                </div>
                <aside className="al-card al-tip">
                  <h2>
                    <BookOpen />
                    {t('Нені ескеру керек?', 'Что учесть?')}
                  </h2>
                  <p>{prerequisite(kind, t)}</p>
                  {kind === 'paternity' && (
                    <p>
                      {t(
                        'Болжамды әке қайтыс болса, төмендегі нұсқаулықты қараңыз.',
                        'Если предполагаемый отец умер, прочитайте пояснения ниже.',
                      )}
                    </p>
                  )}
                  <p>
                    {t(
                      'Жағдайыңыз сәйкес келмесе, басқа үлгіні таңдаңыз.',
                      'Если это не про вашу ситуацию, выберите другой шаблон.',
                    )}
                  </p>
                  {help}
                  <small>
                    <ShieldCheck size={17} />
                    {t(
                      'Бет жабылса, енгізілген деректер сақталмайды.',
                      'После закрытия страницы данные не сохраняются.',
                    )}
                  </small>
                </aside>
              </form>
            ) : (
              <Preview
                key={step}
                d={d}
                blank={step === 'blank'}
                edit={() => go(step === 'blank' ? 'people' : 'facts')}
                lang={lang}
                style={style}
                setStyle={setStyle}
              />
            )}
          </>
        )}
        <Guide lang={lang} />
      </main>
      <Footer />
    </div>
  );
}
