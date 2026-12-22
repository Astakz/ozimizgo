import { useServiceAction } from '@/components/admin/useServiceAction';
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CalendarDays,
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
  defaults,
  requiredFields,
  type Selection,
  limits,
  todayAlmaty,
  type Details,
  type LetterLanguage,
} from '@/components/creditRequest/letter';
import { Templates, Designs } from '@/components/creditRequest/Choices';
import { color } from '@/components/creditRequest/layout';
import { layout, loadFonts, paper, fieldIssue, signedLetter } from '@/components/creditRequest/pdf';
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
          {sheet.background && (
            <image
              x="0"
              y="0"
              width={paper.width}
              height={paper.height}
              preserveAspectRatio="none"
              href={`/credit/request-kk-${sheet.background}.png`}
            />
          )}
          {sheet.boxes.map((box, j) => (
            <rect key={j} x={box.x} y={box.y} width={box.w} height={box.h} fill={color[box.tone]} />
          ))}
          {sheet.lines.map((l, j) => (
            <text
              key={j}
              x={l.x}
              y={l.y}
              fontSize={l.size}
              fontWeight={l.face === 'bold' || l.face === 'heading' ? 700 : 400}
              fontFamily={l.face === 'heading' || l.face === 'sans' ? 'OzCreditSans' : 'OzCredit'}
              fontStyle={l.italic ? 'italic' : undefined}
              fill={color[l.tone]}
              textLength={l.length}
              lengthAdjust="spacingAndGlyphs"
            >
              {l.text}
            </text>
          ))}
          {sheet.signature && (
            <g transform={`translate(${sheet.signature.x},${sheet.signature.y})`}>
              {!sheet.signature.printed && (
                <line x2={sheet.signature.width} stroke="currentColor" strokeWidth=".65" />
              )}
              {signature && (
                <image
                  href={signature}
                  width={sheet.signature.width}
                  height={sheet.signature.width * 0.4}
                  y={4 - sheet.signature.width * 0.4}
                />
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
  selection,
  language,
  signature,
  fonts,
  c,
}: {
  data: Details;
  selection: Selection;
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
        const bytes = await signedLetter(data, language, signature, fonts, selection);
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
  }, [signature, data, language, fonts, attempt, selection]);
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
      download={`OzimizGO-${language === 'kk' ? 'Otinish' : 'Zayavlenie'}-${selection.template}-${selection.design}-${data.date}.pdf`}
    >
      <Download />
      {label}
    </a>
  );
}

export default function CreditRequest() {
  const authorize = useServiceAction('credit');
  const { t, i18n } = useTranslation();
  const c: Copy = (kk, ru, en) =>
    i18n.language.startsWith('kk') ? kk : i18n.language.startsWith('en') ? en : ru;
  const [language, setLanguage] = useState<LetterLanguage>('kk');
  const [selection, setSelection] = useState<Selection>(defaults);
  const [page, setPage] = useState(0);
  const fields = requiredFields(selection.template);
  const [data, setData] = useState<Details>(() => ({
    company: '',
    contract: '',
    name: '',
    iin: '',
    email: '',
    date: todayAlmaty(),
    note: '',
    reportDate: '',
    reported: '',
    expected: '',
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
  const sheets = useMemo(
    () => (fonts ? layout(data, language, fonts, selection) : []),
    [data, language, fonts, selection],
  );
  const visiblePage = Math.min(page, Math.max(sheets.length - 1, 0));
  function choose(next: Selection) {
    if (next.template !== selection.template) setInvalid(false);
    setPage(0);
    setSelection(next);
  }
  const choices = { c, selection, choose };
  const errors: Partial<Record<keyof Details, string>> = {};
  for (const key of fields) {
    const issue = fieldIssue(data, key, fonts);
    if (issue === 'same')
      errors[key] = c(
        'Күндер саны бірдей. Екі мәнді тексеріңіз.',
        'Числа совпадают. Проверьте оба значения.',
        'The numbers match. Check both values.',
      );
    else if (issue === 'future')
      errors[key] = c(
        'Есеп күні өтініш күнінен кеш болмауы керек.',
        'Дата отчёта не может быть позже даты заявления.',
        'Report date must not be after request date.',
      );
    else if (issue === 'invalid')
      errors[key] =
        key === 'iin'
          ? c('ЖСН 12 цифрдан тұруы керек', 'Введите 12 цифр ИИН', 'Enter all 12 digits')
          : key === 'reported' || key === 'expected'
            ? c('Күн санын енгізіңіз (0–99999)', 'Введите число дней (0–99999)', 'Enter 0–99999 days')
            : key === 'email'
              ? c('Пошта мекенжайын тексеріңіз', 'Проверьте адрес почты', 'Check the email address')
              : c('Осы өрісті толтырыңыз', 'Заполните поле', 'Complete this field');
    else if (issue === 'glyph')
      errors[key] = c(
        'Мәтінде қаріп қолдамайтын таңба бар',
        'Шрифт не поддерживает один из символов',
        'A character is not supported by the document font',
      );
  }
  function changeStep(next: boolean) {
    setSignature(null);
    setSigning(next);
    setPage(next ? sheets.length - 1 : 0);
    requestAnimationFrame(() => {
      top.current?.focus({ preventScroll: true });
      top.current?.scrollIntoView({ block: 'start' });
    });
  }
  async function submit(e: FormEvent) {
    e.preventDefault();
    setInvalid(true);
    const key = fields.find((k) => errors[k]);
    if (key) {
      const target = document.getElementById('cr-' + key);
      const details = target?.closest('details');
      if (details) details.open = true;
      target?.focus();
    } else if (fonts && await authorize()) changeStep(true);
  }
  function bind(key: keyof Details) {
    return {
      id: 'cr-' + key,
      name: key,
      value: data[key] ?? '',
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
                'Үлгі мен дизайнды таңдаңыз, деректерді толтырып, өтінішке қол қойыңыз.',
                'Выберите шаблон и дизайн, заполните данные и подпишите заявление.',
                'Choose a template and design, enter your details and sign the request.',
              )}
            </p>
          </div>
        </header>
        {!signing && <Templates {...choices} />}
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
                        onClick={() => {
                          setLanguage(l);
                          setPage(0);
                        }}
                      >
                        {l === 'kk' ? 'Қазақша' : 'Русский'}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <Designs {...choices} />
                  <div className="cr-selection-info">
                    <span>
                      {selection.template === 'sample' && selection.design === 'original'
                        ? language === 'kk'
                          ? c(
                              'PDF-тегі мәтін мен орналасу сақталады.',
                              'Сохраняются исходный текст и расположение в PDF.',
                              'Original Kazakh wording and layout.',
                            )
                          : c(
                              'Бастапқы үлгінің орысша аудармасы.',
                              'Перевод исходного заявления на русский язык.',
                              'Russian translation of the original.',
                            )
                        : c(
                            'Дизайнды өзгерткенде деректер сақталады.',
                            'Данные сохраняются при смене дизайна.',
                            'Change the design without losing your entries.',
                          )}
                    </span>
                    {fullButton}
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
                {selection.template === 'correction' && (
                  <fieldset className="cr-dispute">
                    <legend>
                      <CalendarDays />
                      {c('Кешігу мерзімі', 'Срок просрочки', 'Overdue period')}
                    </legend>
                    <label>
                      {c('Кредиттік есеп күні', 'Дата кредитного отчёта', 'Credit report date')}
                      <input {...bind('reportDate')} type="date" max={data.date} required />
                      {hint('reportDate')}
                    </label>
                    <div className="cr-pair">
                      <label>
                        {c('Есептегі күн саны', 'Дней в отчёте', 'Days in the report')}
                        <input
                          {...bind('reported')}
                          inputMode="numeric"
                          maxLength={6}
                          placeholder={c('Мысалы, 20', 'Например, 20', 'For example, 20')}
                          required
                        />
                        {hint('reported')}
                      </label>
                      <label>
                        {c('Құжат бойынша күн саны', 'Дней по вашим данным', 'Days in your records')}
                        <input
                          {...bind('expected')}
                          inputMode="numeric"
                          maxLength={6}
                          placeholder={c('Мысалы, 730', 'Например, 730', 'For example, 730')}
                          required
                        />
                        {hint('expected')}
                      </label>
                    </div>
                  </fieldset>
                )}
                {selection.template !== 'sample' && (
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
                )}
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
                  <DownloadLink
                    selection={selection}
                    data={data}
                    language={language}
                    signature={signature}
                    fonts={fonts}
                    c={c}
                  />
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
              <div className="cr-page-tools">
                {sheets.length > 1 && (
                  <div className="cr-pages">
                    <button
                      type="button"
                      disabled={visiblePage === 0}
                      onClick={() => setPage(visiblePage - 1)}
                      aria-label={c('Алдыңғы бет', 'Предыдущая страница', 'Previous page')}
                    >
                      <ChevronLeft />
                    </button>
                    <span aria-live="polite">
                      {visiblePage + 1} / {sheets.length}
                    </span>
                    <button
                      type="button"
                      disabled={visiblePage >= sheets.length - 1}
                      onClick={() => setPage(visiblePage + 1)}
                      aria-label={c('Келесі бет', 'Следующая страница', 'Next page')}
                    >
                      <ChevronRight />
                    </button>
                  </div>
                )}
                {fullButton}
              </div>
            </div>
            <div className="cr-desk">
              {fonts ? (
                <Paper sheets={sheets.slice(visiblePage, visiblePage + 1)} signature={signature} />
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
