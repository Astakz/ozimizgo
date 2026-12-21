import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  Check,
  ChevronDown,
  Download,
  Expand,
  FileText,
  IdCard,
  LockKeyhole,
  Mail,
  PenLine,
  RefreshCw,
  UserRound,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { Header } from '@/components/Header';
import { Footer } from '@/components/Footer';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { ObjectionSignaturePad } from '@/components/objection/ObjectionSignaturePad';
import '@/components/ObjectionDocument.css';
import {
  fields,
  limits,
  todayAlmaty,
  validField,
  type Details,
  type LetterLanguage,
} from '@/components/creditRequest/letter';
import { layout, lineWidth, loadFonts, paper, printable, signedLetter } from '@/components/creditRequest/pdf';
import './CreditRequest.css';

type Fonts = Awaited<ReturnType<typeof loadFonts>>;
type Copy = (kk: string, ru: string, en: string) => string;

function Paper({ sheets, signature }: { sheets: ReturnType<typeof layout>; signature: string | null }) {
  return (
    <>
      {sheets.map((sheet, i) => (
        <svg
          key={i}
          className="cr-paper"
          viewBox={`0 0 ${paper.width} ${paper.height}`}
          xmlns="http://www.w3.org/2000/svg"
        >
          {sheet.lines.map((l, j) => (
            <text
              key={j}
              x={l.x}
              y={l.y}
              fontSize={l.size}
              fontWeight={l.bold ? 700 : 400}
              textLength={l.length}
              lengthAdjust="spacingAndGlyphs"
            >
              {l.text}
            </text>
          ))}
          {sheet.signature && (
            <g transform={`translate(${sheet.signature.x},${sheet.signature.y})`}>
              <line x2={lineWidth} stroke="currentColor" strokeWidth=".65" />
              {signature && (
                <image href={signature} width={lineWidth} height={lineWidth * 0.4} y={4 - lineWidth * 0.4} />
              )}
            </g>
          )}
        </svg>
      ))}
    </>
  );
}

function DownloadLink({
  data,
  language,
  signature,
  fonts,
  c,
}: {
  data: Details;
  language: LetterLanguage;
  signature: string | null;
  fonts: Fonts;
  c: Copy;
}) {
  const [file, setFile] = useState<{ url: string; ink: string }>();
  const [failed, setFailed] = useState(false);
  const [attempt, retry] = useState(0);
  useEffect(() => {
    setFailed(false);
    setFile(undefined);
    if (!signature) return;
    let active = true;
    let url = '';
    const timer = window.setTimeout(async () => {
      try {
        const bytes = await signedLetter(data, language, signature, fonts);
        if (!active) return;
        url = URL.createObjectURL(new Blob([new Uint8Array(bytes)], { type: 'application/pdf' }));
        setFile({ url, ink: signature });
      } catch {
        if (active) setFailed(true);
      }
    }, 220);
    return () => {
      active = false;
      window.clearTimeout(timer);
      if (url) URL.revokeObjectURL(url);
    };
  }, [signature, data, language, fonts, attempt]);
  const label = c('PDF жүктеу', 'Скачать PDF', 'Download PDF');
  if (failed)
    return (
      <div role="alert" className="cr-error">
        {c('PDF жасалмады.', 'Не удалось создать PDF.', 'Could not create PDF.')}{' '}
        <button className="cr-link" onClick={() => retry((a) => a + 1)}>
          {c('Қайталау', 'Повторить', 'Retry')}
        </button>
      </div>
    );
  if (!signature || file?.ink !== signature)
    return (
      <button className="cr-primary" disabled>
        <Download />
        {signature ? c('PDF дайындалуда…', 'Создаём PDF…', 'Preparing PDF…') : label}
      </button>
    );
  return (
    <a
      className="cr-primary"
      href={file.url}
      download={`OzimizGO-${language === 'kk' ? 'Otinish' : 'Zayavlenie'}-${data.date}.pdf`}
    >
      <Download />
      {label}
    </a>
  );
}

export default function CreditRequest() {
  const { t, i18n } = useTranslation();
  const c: Copy = (kk, ru, en) =>
    i18n.language.startsWith('kk') ? kk : i18n.language.startsWith('en') ? en : ru;
  const [language, setLanguage] = useState<LetterLanguage>('kk');
  const [data, setData] = useState<Details>(() => ({
    company: '',
    contract: '',
    name: '',
    iin: '',
    email: '',
    date: todayAlmaty(),
    note: '',
  }));
  const [fonts, setFonts] = useState<Fonts>();
  const [loadError, setLoadError] = useState(false);
  const [attempt, retry] = useState(0);
  const [invalid, setInvalid] = useState(false);
  const [signing, setSigning] = useState(false);
  const [signature, setSignature] = useState<string | null>(null);
  const [expanded, setExpanded] = useState(false);
  const [zoom, setZoom] = useState(false);
  const top = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let active = true;
    setLoadError(false);
    loadFonts()
      .then((f) => {
        if (active) setFonts(f);
      })
      .catch(() => {
        if (active) setLoadError(true);
      });
    return () => {
      active = false;
    };
  }, [attempt]);
  const sheets = useMemo(() => (fonts ? layout(data, language, fonts) : []), [data, language, fonts]);
  const errors: Partial<Record<keyof Details, string>> = {};
  for (const key of fields) {
    if (!validField(key, data[key]))
      errors[key] =
        key === 'iin'
          ? c('ЖСН 12 цифрдан тұруы керек', 'Введите 12 цифр ИИН', 'Enter all 12 digits')
          : key === 'email'
            ? c('Пошта мекенжайын тексеріңіз', 'Проверьте адрес почты', 'Check the email address')
            : c('Осы өрісті толтырыңыз', 'Заполните поле', 'Complete this field');
    else if (fonts && !printable(data[key], fonts))
      errors[key] = c(
        'Мәтінде қаріп қолдамайтын таңба бар',
        'Шрифт не поддерживает один из символов',
        'A character is not supported by the document font',
      );
  }
  function changeStep(next: boolean) {
    setSignature(null);
    setSigning(next);
    requestAnimationFrame(() => {
      top.current?.focus({ preventScroll: true });
      top.current?.scrollIntoView({ block: 'start' });
    });
  }
  function submit(e: FormEvent) {
    e.preventDefault();
    setInvalid(true);
    const key = fields.find((k) => errors[k]);
    if (key) {
      const target = document.getElementById('cr-' + key);
      const details = target?.closest('details');
      if (details) details.open = true;
      target?.focus();
    } else if (fonts) changeStep(true);
  }
  function bind(key: keyof Details) {
    return {
      id: 'cr-' + key,
      name: key,
      value: data[key],
      'aria-invalid': invalid && !!errors[key],
      'aria-describedby': invalid && errors[key] ? 'cr-error-' + key : undefined,
      onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
        const value = key === 'iin' ? e.target.value.replace(/\D/g, '') : e.target.value;
        setData((prev) => ({ ...prev, [key]: value }));
      },
    };
  }
  const hint = (key: keyof Details) =>
    invalid && errors[key] ? (
      <small className="cr-error" id={'cr-error-' + key}>
        {errors[key]}
      </small>
    ) : null;
  const preview = c('Өтінішті қарау', 'Предпросмотр заявления', 'Preview request');
  const fullButton = (
    <button
      type="button"
      className="cr-link"
      onClick={() => {
        setZoom(false);
        setExpanded(true);
      }}
      disabled={!fonts}
    >
      <Expand />
      {c('Үлкейту', 'Развернуть', 'Expand')}
    </button>
  );
  const alert = loadError && (
    <div className="cr-error" role="alert">
      {c('Қаріп жүктелмеді.', 'Не удалось загрузить шрифт.', 'Could not load the font.')}{' '}
      <button type="button" className="cr-link" onClick={() => retry((a) => a + 1)}>
        <RefreshCw />
        {c('Қайталау', 'Повторить', 'Retry')}
      </button>
    </div>
  );
  return (
    <div className="cr-root">
      <Header />
      <main className="layout-width cr-main">
        <Link className="cr-back" to="/">
          <ArrowLeft />
          {t('nav.home')}
        </Link>
        <header className="cr-title">
          <i>
            <FileText />
          </i>
          <div>
            <h1>{t('nav.creditRequest')}</h1>
            <p>
              {c(
                'Кредитордан төлемдеріңіз бен кешігу мерзімі туралы ақпарат сұратыңыз.',
                'Запросите у кредитора историю платежей и расчёт дней просрочки.',
                'Ask your lender for your payment history and a breakdown of overdue days.',
              )}
            </p>
          </div>
        </header>
        <div className="cr-grid">
          <div className="cr-panel cr-controls" ref={top} tabIndex={-1}>
            <ol className="cr-steps">
              <li aria-current={!signing ? 'step' : undefined}>
                <span>{signing ? <Check /> : 1}</span>
                {c('Деректер', 'Данные', 'Details')}
              </li>
              <li aria-current={signing ? 'step' : undefined}>
                <span>2</span>
                {c('Қол қою және жүктеу', 'Подпись и скачивание', 'Sign and download')}
              </li>
            </ol>
            {!signing ? (
              <form className="cr-form" noValidate onSubmit={submit} autoComplete="off">
                <div className="cr-language">
                  <b>{c('Өтініш тілі', 'Язык заявления', 'Document language')}</b>
                  <div role="group" aria-label={c('Өтініш тілі', 'Язык заявления', 'Document language')}>
                    {(['kk', 'ru'] as const).map((l) => (
                      <button
                        type="button"
                        key={l}
                        aria-pressed={language === l}
                        onClick={() => setLanguage(l)}
                      >
                        {l === 'kk' ? 'Қазақша' : 'Русский'}
                      </button>
                    ))}
                  </div>
                </div>
                <fieldset>
                  <legend>
                    <Building2 />
                    {c('Кредитор', 'Кредитор', 'Lender')}
                  </legend>
                  <label>
                    {c('Ұйымның толық атауы', 'Полное название организации', 'Organization name')}
                    <input
                      {...bind('company')}
                      required
                      maxLength={limits.company}
                      placeholder={c(
                        'Банк немесе МҚҰ атауы',
                        'Название банка или МФО',
                        'Bank or lender name',
                      )}
                    />
                    {hint('company')}
                  </label>
                  <div className="cr-pair">
                    <label>
                      {c('Шарт нөмірі', 'Номер договора', 'Contract number')}
                      <input
                        {...bind('contract')}
                        required
                        maxLength={limits.contract}
                        placeholder="AB-123456"
                        spellCheck={false}
                      />
                      {hint('contract')}
                    </label>
                    <label>
                      {c('Өтініш күні', 'Дата заявления', 'Request date')}
                      <input {...bind('date')} type="date" required />
                      {hint('date')}
                    </label>
                  </div>
                </fieldset>
                <fieldset>
                  <legend>
                    <UserRound />
                    {c('Сіздің деректеріңіз', 'Ваши данные', 'Your details')}
                  </legend>
                  <label>
                    {c('Аты-жөніңіз', 'ФИО полностью', 'Full name')}
                    <input
                      {...bind('name')}
                      required
                      autoComplete="name"
                      maxLength={limits.name}
                      placeholder={c(
                        'Жеке куәліктегідей',
                        'Как в удостоверении личности',
                        'As shown on your ID',
                      )}
                    />
                    {hint('name')}
                  </label>
                  <div className="cr-pair">
                    <label>
                      {c('ЖСН', 'ИИН', 'IIN')}
                      <div className="cr-input">
                        <IdCard />
                        <input
                          {...bind('iin')}
                          required
                          inputMode="numeric"
                          maxLength={24}
                          placeholder={c('12 цифр', '12 цифр', '12 digits')}
                        />
                      </div>
                      {hint('iin')}
                    </label>
                    <label>
                      {c('Жауап алатын пошта', 'Почта для ответа', 'Reply email')}
                      <div className="cr-input">
                        <Mail />
                        <input
                          {...bind('email')}
                          required
                          type="email"
                          autoComplete="email"
                          spellCheck={false}
                          maxLength={limits.email}
                          placeholder="name@example.kz"
                        />
                      </div>
                      {hint('email')}
                    </label>
                  </div>
                </fieldset>
                <details className="cr-note">
                  <summary>
                    <PenLine />
                    {c('Қосымша мәлімет', 'Дополнительные сведения', 'Additional details')}
                    <ChevronDown />
                  </summary>
                  <label>
                    {c(
                      'Қаласаңыз, есептегі қатені және дұрыс деректі жазыңыз.',
                      'Если нужно, укажите ошибку в отчёте и верные данные.',
                      'Optionally describe the discrepancy and the correct information.',
                    )}
                    <textarea
                      {...bind('note')}
                      maxLength={limits.note}
                      rows={3}
                      lang={language}
                      placeholder={
                        language === 'kk'
                          ? 'Есепте … күн көрсетілген. Мендегі құжат бойынша …'
                          : 'В отчёте указано … дней. По моим документам …'
                      }
                    />
                    {hint('note')}
                  </label>
                </details>
                {alert}
                <button className="cr-primary" type="submit" disabled={!fonts}>
                  {c('Қол қоюға өту', 'Перейти к подписи', 'Continue to signature')}
                  <ArrowRight />
                </button>
              </form>
            ) : (
              fonts && (
                <div className="cr-sign">
                  <div className="cr-recipient">
                    <Building2 />
                    <div>
                      <b>{data.company}</b>
                      <p>№ {data.contract}</p>
                    </div>
                    <button type="button" className="cr-link" onClick={() => changeStep(false)}>
                      {c('Өңдеу', 'Изменить', 'Edit')}
                    </button>
                  </div>
                  <button
                    type="button"
                    className="cr-review"
                    onClick={() => {
                      setZoom(false);
                      setExpanded(true);
                    }}
                  >
                    <FileText />
                    {preview}
                    <Expand />
                  </button>
                  <ObjectionSignaturePad onSignatureChange={setSignature} />
                  <p>
                    {c(
                      'Қолтаңба PDF-ке сурет ретінде қосылады. ЭЦҚ қолданылмайды.',
                      'Рукописная подпись добавляется в PDF как изображение. ЭЦП не используется.',
                      'Your handwritten signature is placed in the PDF as an image. No digital certificate is used.',
                    )}
                  </p>
                  <DownloadLink data={data} language={language} signature={signature} fonts={fonts} c={c} />
                  <p>
                    {c(
                      'Жүктелген өтінішті ұйымға өзіңіз жіберіңіз.',
                      'Отправьте скачанное заявление организации самостоятельно.',
                      'Send the downloaded file to the lender yourself.',
                    )}
                  </p>
                </div>
              )
            )}
            <div className="cr-privacy">
              <LockKeyhole />
              {c(
                'Деректер мен қолтаңба осы браузерде ғана өңделеді.',
                'Данные и подпись обрабатываются в этом браузере.',
                'Your details and signature are processed in this browser.',
              )}
            </div>
          </div>
          <section className="cr-panel cr-preview">
            <div className="cr-toolbar">
              <h2>{preview}</h2>
              {fullButton}
            </div>
            <div className="cr-desk">
              {fonts ? (
                <Paper sheets={sheets} signature={signature} />
              ) : (
                <div role="status">{alert || '…'}</div>
              )}
            </div>
            <div className="cr-status">
              <span>A4 · PDF · {language === 'kk' ? 'Қазақша' : 'Русский'}</span>
              <b data-ready={!!signature}>
                {signature ? <Check /> : <PenLine />}
                {signature ? c('Қол қойылды', 'Подписано', 'Signed') : c('Жоба', 'Черновик', 'Draft')}
              </b>
            </div>
          </section>
        </div>
      </main>
      <Footer />
      <Dialog open={expanded} onOpenChange={setExpanded}>
        <DialogContent className="cr-dialog">
          <div className="cr-toolbar">
            <DialogTitle>{preview}</DialogTitle>
            <DialogDescription className="sr-only">A4 · PDF</DialogDescription>
            <button
              className="cr-link"
              aria-label={
                zoom ? c('Кішірейту', 'Уменьшить', 'Zoom out') : c('Үлкейту', 'Увеличить', 'Zoom in')
              }
              onClick={() => setZoom(!zoom)}
            >
              {zoom ? <ZoomOut /> : <ZoomIn />}
              {zoom ? '−' : '+'}
            </button>
          </div>
          <div className="cr-desk" data-zoom={zoom}>
            <Paper sheets={sheets} signature={signature} />
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
