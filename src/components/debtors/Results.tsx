import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronDown, CircleCheck, Files, Printer, RotateCcw } from 'lucide-react';
import { useCopy } from '@/components/admin/control';
import type { Proceeding, Report } from '../../../supabase/functions/debtor-registry/contract';

function date(value: string) {
  return value.split('-').reverse().join('.');
}
// Keep the decimal representation supplied by the source, including large values and zero.
function amount(value: string) {
  const [whole, fraction] = value.split('.');
  return whole.replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0') + (fraction ? ',' + fraction : '');
}

function Case({ item, first }: { item: Proceeding; first: boolean }) {
  const t = useCopy();
  const kk = useTranslation().i18n.language.startsWith('kk');
  const localized = (ru: string, kz: string) => (kk ? kz || ru : ru || kz);
  const entries = [
    [t('Іс қозғалған күн', 'Дата возбуждения', 'Start date'), date(item.started)],
    [t('Іс аяқталған күн', 'Дата окончания', 'End date'), date(item.ended)],
    [t('Сот орындаушысы', 'Судебный исполнитель', 'Enforcement officer'), item.officer],
    [
      t('Құжат берген орган', 'Орган, выдавший документ', 'Issuing authority'),
      localized(item.authorityRu, item.authorityKk),
    ],
    [t('Құжат күні', 'Дата документа', 'Document date'), date(item.documentDate)],
    [t('Бөлімше', 'Подразделение', 'Department'), localized(item.departmentRu, item.departmentKk)],
    [t('Бөлімше мекенжайы', 'Адрес подразделения', 'Office address'), item.address],
  ].filter(([, v]) => v);
  const category = localized(item.categoryRu, item.categoryKk);
  return (
    <details className="dr-case" open={first}>
      <summary>
        <div>
          <strong>№ {item.number}</strong>
          {category && <small>{category}</small>}
        </div>
        {item.amount && (
          <div className="dr-amount">
            <small>{t('Өндіріп алу сомасы', 'Сумма взыскания', 'Recovery amount')}</small>
            <strong>{amount(item.amount)}</strong>
          </div>
        )}
        <ChevronDown size={19} aria-hidden="true" />
      </summary>
      {entries.length ? (
        <dl>
          {entries.map(([name, value]) => (
            <div key={name}>
              <dt>{name}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      ) : (
        <p>
          {t(
            'Өзге мәлімет берілмеген.',
            'Других сведений источник не передал.',
            'No further details supplied.',
          )}
        </p>
      )}
    </details>
  );
}
export function Results({
  report,
  reference,
  reset,
}: {
  report: Report;
  reference: string;
  reset: () => void;
}) {
  const t = useCopy();
  const root = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    el.focus({ preventScroll: true });
    let collapsed: HTMLDetailsElement[] = [];
    const before = () => {
      collapsed = Array.from(el.querySelectorAll<HTMLDetailsElement>('details:not([open])'));
      collapsed.forEach((d) => (d.open = true));
    };
    const after = () => collapsed.forEach((d) => (d.open = false));
    window.addEventListener('beforeprint', before);
    window.addEventListener('afterprint', after);
    return () => {
      window.removeEventListener('beforeprint', before);
      window.removeEventListener('afterprint', after);
    };
  }, []);
  const found = report.result === 'found';
  const when = new Intl.DateTimeFormat(t('kk-KZ', 'ru-KZ', 'en-GB'), {
    timeZone: 'Asia/Almaty',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(report.checkedAt));
  return (
    <section ref={root} tabIndex={-1} className="dr-result" aria-labelledby="dr-title">
      <div className="dr-result-head">
        {found ? <Files size={27} /> : <CircleCheck size={27} />}
        <div>
          <h2 id="dr-title" role="status">
            {found
              ? t('Табылған іс саны', 'Найдено производств', 'Proceedings found') + ' · ' + report.rows.length
              : t('Сәйкес жазба табылмады', 'Совпадений в реестре не найдено', 'No matching records')}
          </h2>
          <p>
            {reference} · {when} ({t('Алматы', 'Алматы', 'Almaty')})
          </p>
        </div>
      </div>
      <div className="dr-list">
        {report.rows.map((item, i) => (
          <Case key={i} item={item} first={i === 0} />
        ))}
      </div>
      <p className="dr-caveat">
        {found
          ? t(
              'Өндіріп алу сомасы қарыздың қазіргі қалдығынан өзгеше болуы мүмкін. Қалдықты сот орындаушысынан нақтылаңыз.',
              'Сумма взыскания может отличаться от остатка долга. Уточните остаток у судебного исполнителя.',
              'The recovery amount can differ from the outstanding balance. Confirm it with the enforcement officer.',
            )
          : t(
              'Бұл жауап барлық берешектің жоқтығын растамайды.',
              'Этот ответ не подтверждает отсутствие всех долгов.',
              'This result does not establish that there are no debts.',
            )}{' '}
        {t(
          'Шетелге шығуға шектеу бөлек тексеріледі.',
          'Ограничение на выезд проверяется отдельно.',
          'Travel restrictions require a separate check.',
        )}
      </p>
      <div className="dr-tools">
        <button className="dr-primary" type="button" onClick={reset}>
          <RotateCcw size={17} />
          {t('Жаңа тексеру', 'Новая проверка', 'New check')}
        </button>
        <button type="button" onClick={() => window.print()}>
          <Printer size={17} />
          {t('Басып шығару / PDF', 'Печать / PDF', 'Print / PDF')}
        </button>
      </div>
      <div className="dr-print-note">
        OzimizGO ·{' '}
        {t(
          'АІЖО ААЖ деректері бойынша ақпарат. Ресми анықтама емес.',
          'Информация по данным АИС ОИП. Не является официальной справкой.',
          'Based on AIS OIP data. Not an official certificate.',
        )}{' '}
        · data.egov.kz
      </div>
    </section>
  );
}
