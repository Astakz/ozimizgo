import { useEffect, useMemo, useState } from 'react';
import { Check, Eye } from 'lucide-react';
import { labels, type Lang, say } from '../content';
import { type FileData, money, printDate, tenge } from '../assessment';
import { extract, review, type Source } from './extract';
import type { read } from './read';

type Results = Awaited<ReturnType<typeof read>>;
function PageImage({ file, page, lang }: { file: File; page: number; lang: Lang }) {
  const [url, setUrl] = useState('');
  const [failed, setFailed] = useState(false);
  const t = say(lang);
  useEffect(() => {
    let live = true, object = '';
    void import('./read').then(({ preview }) => preview(file, page)).then((image) => {
      if (live) {
        object = URL.createObjectURL(image);
        setUrl(object);
      }
    }).catch(() => {
      if (live) setFailed(true);
    });
    return () => {
      live = false;
      if (object) URL.revokeObjectURL(object);
    };
  }, [file, page]);
  if (failed) return <p role='alert'>{t('Бет ашылмады', 'Страница недоступна', 'Page unavailable')}</p>;
  return url ? <img alt={file.name} src={url} /> : <p>…</p>;
}
export function Review(
  { lang, author, files, results, apply }: {
    lang: Lang;
    author: string;
    files: File[];
    results: Results;
    apply: (file: FileData) => void;
  },
) {
  const t = say(lang), l = labels(lang);
  const fields = {
    client: l.client,
    iin: t('ЖСН', 'ИИН', 'IIN'),
    loan: t('Кредитор', 'Кредитор', 'Creditor'),
    recordedTotal: l.sum,
    income: t('Айлық табыс', 'Доход в месяц', 'Monthly income'),
    job: t('Жұмыс орны', 'Место работы', 'Employment'),
    asset: t('Жылжымайтын мүлік', 'Недвижимость', 'Real estate'),
    family: t('Отбасы', 'Семья', 'Family'),
    vulnerable: t('Әлеуметтік осал топ', 'СУСН', 'Vulnerable group'),
    aid: t('Соңғы 6 айдағы АӘК', 'АСП за 6 месяцев', 'Social assistance in last 6 months'),
  };
  const items = useMemo(() => extract(results.sources), [results]);
  const [selected, setSelected] = useState(() => items.map(() => true));
  const [dates, setDates] = useState<Record<string, boolean>>({});
  const [page, setPage] = useState<Pick<Source, 'file' | 'page'> | null>(null);
  const [checked, setChecked] = useState(false);
  const picked = items.flatMap((item, i) =>
    !selected[i] ? [] : item.debt
      ? [{
        ...item,
        debt: {
          ...item.debt,
          since: dates[i + 'payment'] ? item.payment : '',
          deduction: dates[i + 'deduction'] ? item.deduction : '',
        },
      }]
      : [item]
  );
  const audit = review(picked, author);
  const multiple = useMemo(
    () => new Set(items.filter((x) => x.field === 'iin').map((x) => x.value)).size > 1,
    [items],
  );
  const sourceName = (s: { file: number; page: number }) =>
    files[s.file].name + ' · ' + t(s.page + '-бет', 'Стр. ' + s.page, 'Page ' + s.page);
  const amount = (s: string) => tenge(money(s)!);
  return (
    <div className='bi-stack'>
      <h3>{t('Мәліметтерді тексеріңіз', 'Проверьте данные', 'Review the details')} · {items.length}</h3>
      <p className='bk-desc'>
        {t(
          'Түпнұсқамен салыстырып, қажетсіз жолдың белгісін алыңыз. Растаған соң деректерді түзетіп, бос жолдарды толтыра аласыз.',
          'Сверьте с оригиналом и снимите отметки с лишних строк. После переноса можно исправить значения и заполнить пропуски.',
          'Compare with originals and uncheck unwanted rows. You can correct and complete the form after import.',
        )}
      </p>
      <details className='bi-sources'>
        <summary>
          {t('Оқылған беттер', 'Прочитанные страницы', 'Read pages')} · {results.sources.length}
        </summary>
        {results.sources.map((s, i) => (
          <details key={i}>
            <summary>{sourceName(s)} {s.ocr ? '· AI' : ''}</summary>
            <button type='button' className='bk-link' onClick={() => setPage(s)}>
              <Eye size={16} />
              {t('Түпнұсқа', 'Оригинал', 'Original')}
            </button>
            <pre>{s.text}</pre>
          </details>
        ))}
      </details>
      {results.failures.length > 0 && (
        <div role='alert' className='bk-alert'>
          {t(
            'Толық оқылмады. Мыналарды қолмен тексеріңіз.',
            'Прочитано не всё. Проверьте вручную.',
            'Incomplete. Check manually.',
          )}
          {results.failures.slice(0, 10).map((s, i) => (
            <p key={i}>
              {sourceName(s)} · {s.reason === 'disabled'
                ? t('AI өшірулі', 'ИИ выключен', 'AI disabled')
                : s.reason === 'limit'
                ? t('AI шегі', 'Лимит ИИ', 'AI limit')
                : s.reason === 'size'
                ? t('Көлемі үлкен', 'Превышен объём', 'Too large')
                : t(
                  'Файлды не қосылымды тексеріңіз',
                  'Проверьте файл или соединение',
                  'Check file or connection',
                )}
            </p>
          ))}
          {results.failures.length > 10 && <p>+{results.failures.length - 10}</p>}
        </div>
      )}
      {!items.length && (
        <p className='bk-demo'>
          {t(
            'Автоматты толтыратын жолдар табылмады. Басқа құжат қосыңыз немесе қолмен толтырыңыз.',
            'Поля для переноса не найдены. Добавьте другой документ или заполните вручную.',
            'No matching fields. Add a different document or fill in manually.',
          )}
        </p>
      )}
      {items.length >= 250 && (
        <p className='bk-alert'>
          {t(
            'Алғашқы 250 жол ғана көрсетілді',
            'Показаны только первые 250 строк',
            'Only the first 250 entries are shown',
          )}
        </p>
      )}
      {items.map((item, i) => {
        const d = item.debt;
        const value = item.field === 'iin'
          ? '•••• •••• ' + item.value.slice(-4)
          : item.field === 'income' || item.field === 'recordedTotal'
          ? amount(item.value)
          : item.field === 'aid' || item.field === 'vulnerable'
          ? l.choice[item.value]
          : item.value;
        return (
          <div className='bi-row' key={i}>
            <label className='bk-confirm'>
              <input
                type='checkbox'
                checked={selected[i]}
                onChange={(e) => {
                  setChecked(false);
                  setSelected(selected.map((x, j) => i === j ? e.target.checked : x));
                }}
              />
              <span>
                <small>{fields[item.field]}</small>
                <strong>{value}{d ? ' · ' + amount(d.amount) : ''}</strong>
              </span>
            </label>
            {d && (
              <p className='bk-desc'>
                {l.types[d.kind]} · {l.contract} {printDate(d.contract)} ·{' '}
                {t('Кешігу', 'Просрочка', 'Overdue')} {printDate(d.overdue)}
              </p>
            )}
            {d && (['payment', 'deduction'] as const).map((k) =>
              item[k] && (
                <label key={k} className='bk-confirm'>
                  <input
                    type='checkbox'
                    disabled={!selected[i]}
                    checked={!!dates[i + k]}
                    onChange={(e) => {
                      setChecked(false);
                      setDates({ ...dates, [i + k]: e.target.checked });
                    }}
                  />
                  {printDate(item[k])} · {k === 'payment'
                    ? l.since
                    : t('1 АЕК-тен жоғары ұсталым', 'Удержание свыше 1 МРП', 'Deduction above 1 MCI')}
                </label>
              )
            )}
            <button type='button' className='bk-link' onClick={() => setPage(item)}>
              <Eye size={15} />
              {sourceName(item)} {item.ocr ? '· AI' : ''}
            </button>
            <details>
              <summary>{t('Мәтін үзіндісі', 'Фрагмент текста', 'Excerpt')}</summary>
              <pre>{item.quote}</pre>
            </details>
          </div>
        );
      })}
      {page && (
        <dialog
          ref={(el) => {
            if (el && !el.open) el.showModal();
          }}
          className='bi-preview'
          onClose={() =>
            setPage(null)}
        >
          <div className='bk-top'>
            <b>{sourceName(page)}</b>
            <button
              type='button'
              className='bk-soft'
              onClick={() => setPage(null)}
            >
              {t('Жабу', 'Закрыть', 'Close')}
            </button>
          </div>
          <PageImage lang={lang} file={files[page.file]} page={page.page} />
        </dialog>
      )}
      {multiple && (
        <p className='bk-alert'>
          {t(
            'Бірнеше ЖСН табылды. Бір клиенттің құжаттарын ғана қалдырып, қайта оқыңыз.',
            'Разные ИИН. Оставьте документы одного клиента и повторите чтение.',
            'Different IINs. Keep one client’s files and read again.',
          )}
        </p>
      )}
      {audit.conflicts.length > 0 && (
        <p className='bk-alert'>
          {t(
            'Мәндер әртүрлі немесе қайталанады. Артық белгіні алып тастаңыз.',
            'Значения различаются или повторяются. Снимите лишние отметки.',
            'Conflicts or duplicates. Uncheck extra entries.',
          )} {audit.conflicts.map((k) => fields[k]).join(' · ')}
        </p>
      )}
      {audit.dates && (
        <p className='bk-alert'>{t('Күндер реті қате', 'Неверный порядок дат', 'Inconsistent dates')}</p>
      )}
      {audit.mismatch && (
        <p className='bk-alert'>
          {t(
            'Қарыздар қосындысы есептегі сомамен сәйкес емес. Кредиторлар тізімін толықтырыңыз.',
            'Сумма долгов не совпадает с итогом отчёта. Проверьте список кредиторов.',
            'Balances do not match the reported total. Check all creditors.',
          )}
        </p>
      )}
      {!!items.length && (
        <>
          <p className='bk-desc'>
            {t(
              'Табылмаған дерек белгісіз қалады. Барлық қарыз бен мүлікті, төлем күнін және әлеуметтік мәртебені нақтылаңыз.',
              'Неизвестные данные не заполняются. Уточните все долги, имущество, даты платежей и социальный статус.',
              'Missing facts stay unknown. Check all debts, assets, payment dates and social status.',
            )}
          </p>
          <label className='bk-confirm'>
            <input type='checkbox' checked={checked} onChange={(e) => setChecked(e.target.checked)} />
            {t(
              'Таңдалған мәліметтерді түпнұсқамен салыстырдым',
              'Сверил выбранные данные с оригиналами',
              'I checked the selected entries against the originals',
            )}
          </label>
          <button
            type='button'
            className='bk-primary'
            disabled={!checked || !picked.length || multiple || !!audit.conflicts.length || audit.dates}
            onClick={() => apply(audit.result)}
          >
            <Check size={18} />
            {t('Растап, сауалнамаға енгізу', 'Подтвердить и перенести в анкету', 'Confirm and fill form')} ·
            {' '}
            {picked.length}
          </button>
        </>
      )}
    </div>
  );
}
