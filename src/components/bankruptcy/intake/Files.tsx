import { useRef, useState } from 'react';
import { FileText, UploadCloud, X } from 'lucide-react';
import { type Lang, say } from '../content';
import { accept, validate } from './packet';

export function Files(
  { lang, files, change, removeOnly = false, locked = false }: {
    lang: Lang;
    files: File[];
    change?: (files: File[]) => void;
    removeOnly?: boolean;
    locked?: boolean;
  },
) {
  const t = say(lang);
  const input = useRef<HTMLInputElement>(null);
  const [error, setError] = useState(false);
  async function add(picked: File[]) {
    if (!picked.length) return;
    try {
      const items = [...files, ...picked];
      await validate(items);
      setError(false);
      change?.(items);
    } catch {
      setError(true);
    }
  }
  return (
    <div className='bi-files'>
      {change && !removeOnly && (
        <>
          <input
            type='file'
            hidden
            multiple
            accept={accept}
            ref={input}
            disabled={locked}
            onChange={(e) => {
              void add(Array.from(e.target.files || []));
              e.target.value = '';
            }}
          />
          <button className='bi-pick' type='button' disabled={locked} onClick={() => input.current?.click()}>
            <UploadCloud size={24} />
            {t('Құжат қосу', 'Добавить документы', 'Add documents')}
          </button>
          <p className='bk-desc'>
            PDF · JPG · PNG ·{' '}
            {t('6 файлға дейін, барлығы 8 МБ', 'До 6 файлов, всего 8 МБ', 'Up to 6 files, 8 MB total')}
          </p>
        </>
      )}
      {files.map((f, i) => (
        <div key={i} className='bi-file'>
          <FileText size={17} />
          <span>{f.name}</span>
          <small>{Math.ceil(f.size / 1024)} KB</small>
          {change && (
            <button
              type='button'
              disabled={locked}
              className='bk-link'
              aria-label={t('Өшіру', 'Убрать', 'Remove') + ' ' + f.name}
              onClick={() => {
                setError(false);
                change(files.filter((_, j) => i !== j));
              }}
            >
              <X size={17} />
            </button>
          )}
        </div>
      ))}
      {error && (
        <p role='alert' className='bk-alert'>
          {t(
            'Файл қосылмады. Пішімі мен көлемін тексеріңіз.',
            'Файл не добавлен. Проверьте формат и размер.',
            'Not added. Check file type and size.',
          )}
        </p>
      )}
    </div>
  );
}
export function Checklist({ lang }: { lang: Lang }) {
  const t = say(lang);
  return (
    <>
      <p className='bk-desc'>
        {t(
          'Бір клиенттің ГКБ немесе 1CB есебін PDF түрінде тіркеңіз. Қосымша анықтамаларды қажет болса қосыңыз.',
          'Приложите PDF из ГКБ или Первого кредитного бюро на одного клиента. При необходимости добавьте справки.',
          'Start with a GKB or 1CB PDF for one client. Add supporting documents if needed.',
        )}
      </p>
      <ul className='bi-list'>
        <li>
          {t(
            'ГКБ қысқаша есебі немесе 1CB толық кредиттік есебі',
            'Краткий отчёт ГКБ или полный отчёт 1CB',
            'Short GKB or full 1CB report',
          )}
        </li>
        <li>{t('Мүлік туралы анықтама', 'Справка об имуществе', 'Property statement')}</li>
        <li>
          {t(
            'Табыс, ұсталымдар және әлеуметтік мәртебе туралы анықтамалар',
            'Справки о доходах, удержаниях и социальном статусе',
            'Income, deductions and social status statements',
          )}
        </li>
      </ul>
      <strong className='bi-warn'>
        {t(
          'ЭЦҚ кілтін, парольді және SMS кодты жібермеңіз.',
          'Не отправляйте ключ ЭЦП, пароль или код из SMS.',
          'Never send a digital signature key, password or SMS code.',
        )}
      </strong>
    </>
  );
}
