import { useEffect, useMemo, useState } from 'react';
import { Download, Check, ZoomIn, ZoomOut, RotateCw, Pencil, LoaderCircle } from 'lucide-react';
import { ObjectionSignaturePad } from '../objection/ObjectionSignaturePad';
import '../ObjectionDocument.css';
import { paper, loadFonts, color, type Sheet, type Fonts } from '../creditRequest/layout';
import { styles, translate, type Draft, type Language, type Style } from './model';
import { buildDocument } from './document';
import { paginate, canPrint, makePDF } from './pdf';

function Paper({ sheet, ink }: { sheet: Sheet; ink: string | null }) {
  const sign = sheet.signature;
  return (
    <svg
      className="al-paper"
      viewBox={'0 0 ' + paper.width + ' ' + paper.height}
      xmlns="http://www.w3.org/2000/svg"
    >
      {sheet.boxes.map((b, i) => (
        <rect key={i} x={b.x} y={b.y} width={b.w} height={b.h} fill={color[b.tone]} />
      ))}
      {sheet.lines.map((l, i) => (
        <text
          key={i}
          x={l.x}
          y={l.y}
          fill={color[l.tone]}
          fontSize={l.size}
          fontWeight={['heading', 'bold'].includes(l.face) ? 700 : 400}
          fontFamily={['heading', 'sans'].includes(l.face) ? 'AlSans' : 'AlSerif'}
          textLength={l.length}
          lengthAdjust="spacingAndGlyphs"
        >
          {l.text}
        </text>
      ))}
      {sign && ink && (
        <image
          href={ink}
          x={sign.x}
          y={sign.y + 2 - sign.width * 0.4}
          width={sign.width}
          height={sign.width * 0.4}
        />
      )}
    </svg>
  );
}

export function Preview({
  d,
  blank,
  lang,
  edit,
  style,
  setStyle,
}: {
  d: Draft;
  blank: boolean;
  lang: Language;
  edit: () => void;
  style: Style;
  setStyle: (style: Style) => void;
}) {
  const t = translate(lang);
  const [fonts, setFonts] = useState<Fonts>();
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  const [ink, setInk] = useState<string | null>(null);
  const [zoom, setZoom] = useState(false);
  const doc = useMemo(() => buildDocument(d, lang, blank), [d, lang, blank]);
  const pages = useMemo(() => (fonts ? paginate(doc, style, fonts) : []), [fonts, doc, style]);
  const unsupported = !!fonts && !canPrint(pages, fonts);
  const [file, setFile] = useState<{ url: string; pages: Sheet[]; ink: string | null }>();
  const ready = file && file.pages === pages && file.ink === ink;
  useEffect(() => {
    let active = true;
    loadFonts()
      .then((f) => {
        if (active) setFonts(f);
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
    };
  }, [retry]);
  useEffect(() => {
    if (!fonts || unsupported) return;
    let active = true,
      url = '';
    setFailed(false);
    const timer = window.setTimeout(async () => {
      try {
        const bytes = await makePDF(pages, fonts, doc.title + ' ' + doc.subject, blank ? null : ink);
        if (!active) return;
        url = URL.createObjectURL(new Blob([new Uint8Array(bytes)], { type: 'application/pdf' }));
        setFile({ url, pages, ink });
      } catch {
        if (active) setFailed(true);
      }
    }, 160);
    return () => {
      active = false;
      clearTimeout(timer);
      if (url) URL.revokeObjectURL(url);
    };
  }, [fonts, pages, ink, doc, blank, unsupported]);
  return (
    <div className="al-preview">
      <div className="al-pages">
        <div className="al-between">
          <h2>{blank ? t('Бос үлгі', 'Чистый бланк') : t('Құжатты тексеріңіз', 'Проверьте документ')}</h2>
          <button className="al-link" type="button" aria-pressed={zoom} onClick={() => setZoom(!zoom)}>
            {zoom ? <ZoomOut /> : <ZoomIn />}
            {zoom ? '100%' : '150%'}
          </button>
        </div>
        <div className="al-scroll">
          <div className={zoom ? 'al-zoom' : ''}>
            {!fonts && !failed && <LoaderCircle className="animate-spin mx-auto" />}
            {pages.map((sheet, i) => (
              <Paper key={i} sheet={sheet} ink={ink} />
            ))}
          </div>
        </div>
      </div>
      <aside className="al-card al-output">
        <h2>{t('Құжат дизайны', 'Оформление документа')}</h2>
        <div className="al-designs">
          {styles.map((s, i) => (
            <button key={s} type="button" aria-pressed={style === s} onClick={() => setStyle(s)}>
              <span className={'al-thumb ' + s}>
                <i />
                <i />
                <i />
                <i />
                <i />
                <i />
              </span>
              {style === s && <Check size={15} />}
              {[t('Стандарт', 'Стандарт'), t('Классика', 'Классика'), t('Заманауи', 'Модерн')][i]}
            </button>
          ))}
        </div>
        {!blank && (
          <>
            <ObjectionSignaturePad language={lang} onSignatureChange={setInk} />
            <small>
              {t(
                'Қол қою міндетті емес. Сурет түріндегі қолтаңба ЭЦҚ-ны алмастырмайды.',
                'Подпись можно оставить пустой. Изображение подписи не заменяет ЭЦП.',
              )}
            </small>
            {(!doc.files.length || !d.files.includes('birth')) && (
              <p className="al-note">
                {t(
                  'Қосымшаларды тексеріңіз. Туу туралы куәлікті тізімге енгіздіңіз бе?',
                  'Проверьте приложения. Указано ли свидетельство о рождении?',
                )}
              </p>
            )}
            {(d.facts || d.evidence || d.extra || d.additionalFiles) && (
              <small>
                {t(
                  'Қолмен енгізілген мәтіннің тілін тексеріңіз.',
                  'Проверьте язык текста, который ввели сами.',
                )}
              </small>
            )}
          </>
        )}
        {unsupported ? (
          <p className="al-error" role="alert">
            {t(
              'Мәтінде қаріпте жоқ таңбалар бар. Эмодзи мен арнайы таңбаларды алып тастаңыз.',
              'В тексте есть неподдерживаемые символы. Удалите эмодзи и особые знаки.',
            )}
          </p>
        ) : failed ? (
          <>
            <p role="alert">
              {t('PDF әзірленбеді. Интернетті тексеріңіз.', 'Не удалось создать PDF. Проверьте подключение.')}
            </p>
            <button
              className="al-secondary"
              onClick={() => {
                setFailed(false);
                setFonts(undefined);
                setRetry(retry + 1);
              }}
            >
              <RotateCw size={16} />
              {t('Қайталау', 'Повторить')}
            </button>
          </>
        ) : ready ? (
          <a
            className="al-primary"
            href={file.url}
            download={['OzimizGO', blank ? 'blank' : 'alimony', d.kind, lang, style].join('-') + '.pdf'}
          >
            <Download size={19} />
            {t('PDF жүктеу', 'Скачать PDF')}
          </a>
        ) : (
          <div role="status" className="al-secondary">
            <LoaderCircle size={17} className="animate-spin" />
            {t('PDF әзірленуде', 'Готовим PDF')}
          </div>
        )}
        <button type="button" className="al-secondary" onClick={edit}>
          <Pencil size={16} />
          {blank ? t('Өз деректерімді толтыру', 'Заполнить своими данными') : t('Өзгерту', 'Изменить данные')}
        </button>
        <small>
          {t(
            'Құжат сотқа автоматты түрде жіберілмейді. Өтініш берер алдында деректер мен талаптарды тексеріңіз.',
            'Документ не отправляется в суд автоматически. Проверьте сведения и требования перед подачей.',
          )}
        </small>
      </aside>
    </div>
  );
}
