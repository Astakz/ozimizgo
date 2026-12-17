import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { Check, Loader2 } from 'lucide-react';
import type { Design } from './designPdf';
import './DesignPicker.css';

const labels = {
  ru: { title: 'Оформление PDF', original: 'Исходный', classic: 'Классический', modern: 'Современный', retry: 'Повторить' },
  kk: { title: 'PDF үлгісі', original: 'Бастапқы', classic: 'Классикалық', modern: 'Заманауи', retry: 'Қайталау' },
  en: { title: 'PDF design', original: 'Original', classic: 'Classic', modern: 'Modern', retry: 'Retry' },
};

function useLabels() {
  const { i18n } = useTranslation();
  const language = i18n.resolvedLanguage;
  return labels[language === 'kk' || language === 'en' ? language : 'ru'];
}

function Sample({ style }: { style: Design }) {
  const modern = style === 'modern';
  return (
    <svg className="objection-design__sample" viewBox="0 0 46 62" aria-hidden="true" fill="none">
      <rect x=".5" y=".5" width="45" height="61" rx="3" fill="white" stroke="#c9d4e5" />
      {modern ? (
        <>
          <path stroke="#2461dd" strokeWidth="1.8" d="M6 6h10M6 21h18M34 21h6" />
          <path stroke="#8698af" d="M6 10h12M6 13h10M25 10h15M25 13h11M6 25h26" />
          <path stroke="#2461dd" d="M6 30h34M6 55h6" />
        </>
      ) : (
        <>
          {style === 'classic'
            ? <path stroke="#415166" strokeWidth=".8" d="M6 5h34M6 7h34M6 55h34" />
            : <path fill="#adc6f6" d="M5 5h9L8 12l4-6zm9 2v6H9z" />}
          <path stroke="#7d8899" d="M28 11h12M23 14h17M26 17h14M13 28h20" />
          <path stroke="#283548" strokeWidth="2" d="M15 24h16" />
        </>
      )}
      <path stroke={modern ? '#657a9a' : '#89929e'} d="M6 34h34M6 37h34M6 40h28M6 45h34M6 48h34M6 51h22" />
    </svg>
  );
}

interface PickerProps {
  value: Design;
  onChange: (value: Design) => void;
  disabled: boolean;
}

export function DesignPicker({ value, onChange, disabled }: PickerProps) {
  const name = useId();
  const copy = useLabels();
  return (
    <fieldset className="objection-design" disabled={disabled}>
      <legend>{copy.title}</legend>
      <div className="objection-design__options">
        {(['original', 'classic', 'modern'] as const).map(style => (
          <label key={style} data-selected={style === value}>
            <input type="radio" name={name} value={style} checked={style === value} onChange={() => onChange(style)} />
            <Sample style={style} />
            <span>{copy[style]}</span>
            <i aria-hidden="true">{style === value && <Check size={13} strokeWidth={3} />}</i>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

interface PagesProps {
  text: string;
  pages?: string[];
  error?: string;
  retry: () => void;
}

export function DesignedPages({ text, pages, error, retry }: PagesProps) {
  const { t } = useTranslation();
  const copy = useLabels();
  return (
    <div className="objection-designed-pages">
      {error ? (
        <div role="alert">{t(error)} <button type="button" onClick={retry}>{copy.retry}</button></div>
      ) : pages ? (
        <>
          <span className="sr-only">{text}</span>
          {pages.map((src, i) => <img key={i} src={src} alt={t('pdfPreview.page') + ' ' + (i + 1)} />)}
        </>
      ) : (
        <div role="status"><Loader2 className="animate-spin" size={20} aria-hidden="true" /> {t('pdfPreview.generating')}</div>
      )}
    </div>
  );
}
