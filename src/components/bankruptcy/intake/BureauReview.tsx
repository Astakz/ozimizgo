import { type ReactNode, useState } from 'react';
import { Copy, FileSearch } from 'lucide-react';
import { type FileData, money, printDate, tenge } from '../assessment';
import { type Lang, say } from '../content';
import { copySigningLink } from '@/utils/signingLink';
import type { Finding } from './extract';
import type { Report } from './bureau';

export function BureauName({ report, lang }: { report: Report; lang: Lang }) {
  const t = say(lang);
  return report.issuer === 'gkb'
    ? t(
      'Мемлекеттік кредиттік бюро · ГКБ',
      'Государственное кредитное бюро · ГКБ',
      'State Credit Bureau · GKB',
    )
    : t('Бірінші кредиттік бюро · 1CB', 'Первое кредитное бюро · 1CB', 'First Credit Bureau · 1CB');
}
export function ReportSummary({ report: r, lang }: { report: Report; lang: Lang }) {
  const t = say(lang);
  const loans = r.items.filter((i) => i.debt);
  const sum = loans.reduce((n, x) => n + money(x.debt!.amount)!, 0);
  const late = loans.filter((x) => x.bureau?.days > 0);
  const warnings = {
    layout: t(
      'Кесте танылмады. Бюродан жүктелген түпнұсқа мәтіндік PDF қажет.',
      'Таблица не распознана. Нужен оригинальный текстовый PDF из бюро.',
      'No table found. Request the original text PDF.',
    ),
    count: t(
      'Шарт саны есеппен сәйкес емес.',
      'Число договоров не совпадает с отчётом.',
      'Contract count differs from the report.',
    ),
    role: t(
      'Өзге рөлдер есепке қосылмады. Міндеттемені тексеріңіз.',
      'Иные роли исключены. Проверьте обязательства.',
      'Other roles excluded. Verify obligations.',
    ),
    money: t(
      'Бір немесе бірнеше сома не валюта оқылмады.',
      'Не распознаны суммы или валюты отдельных строк.',
      'Unrecognized amount or currency.',
    ),
    partial: t(
      'Кейбір жолдарға шарт деректерін бірмәнді сәйкестендіру мүмкін болмады.',
      'Не все строки удалось однозначно связать с деталями договора.',
      'Some entries could not be linked to contract details.',
    ),
    total: t(
      'Жиынтық расталмады. Барлық жолды салыстырыңыз.',
      'Итог не подтверждён. Сверьте все строки.',
      'Unverified total. Check each row.',
    ),
    identity: t('Аты-жөнді немесе ЖСН-ді нақтылаңыз.', 'Уточните ФИО или ИИН.', 'Confirm name or IIN.'),
    payment: t(
      'Кейбір төлемдер белгісіз немесе нөлге тең. Төлем тарихын нақтылаңыз.',
      'Есть нулевые или неуточнённые платежи. Запросите историю.',
      'Some payments are zero or unknown. Verify history.',
    ),
  };
  const partial = [...r.warnings].some((k) => ['layout', 'count', 'role', 'money', 'total'].includes(k));
  return (
    <section className='bi-bureau'>
      <div className='bi-heading'>
        <FileSearch size={20} />
        <BureauName report={r} lang={lang} /> · {printDate(r.issued)}
      </div>
      <div className='bi-stats'>
        <div>
          {t('Қарызы бар шарттар', 'Договоры с долгом', 'Contracts with debt')}
          <strong>{loans.length}{r.expected !== undefined ? ' / ' + r.expected : ''}</strong>
        </div>
        <div>
          {t('Кешігу тіркелген', 'С просрочкой', 'With arrears')}
          <strong>{late.length}</strong>
        </div>
        <div>
          {t('Танылған жолдар сомасы', 'Сумма по распознанным строкам', 'Recognized balances')}
          <strong>{loans.length ? tenge(sum) : '—'}</strong>
        </div>
      </div>
      {r.issuer === 'pkb' && (
        <p>
          {t(
            'Алдын ала есепке өтелмеген қалдық пен мерзімі өткен берешек қосылды. Бастапқы кредит сомасы, айлық төлем және бөлек көрсетілген айыппұл қосылмады. Нақты қалдықты кредитормен салыстырыңыз.',
            'Предварительно сложены непогашенный остаток и просрочка. Начальная сумма кредита, периодический платёж и отдельная неустойка не добавлялись. Сверьте итог с кредитором.',
            'Estimate adds unpaid and overdue columns, excluding initial principal, instalments and separate penalties. Verify with the creditor.',
          )}
        </p>
      )}
      {r.declared !== undefined && (
        <p>
          {r.current !== undefined
            ? tenge(r.current) + ' + ' + tenge(r.arrears!) + ' = '
            : t('Бюро көрсеткен жалпы сома ', 'Итог бюро ', 'Reported total ')}
          <b>{tenge(r.declared)}</b>
        </p>
      )}
      {r.warnings.size > 0 && (
        <ul className={'bi-list' + (partial ? ' bk-alert' : '')}>
          {[...r.warnings].map((k) => <li key={k}>{warnings[k]}</li>)}
        </ul>
      )}
    </section>
  );
}

export function Breakdown({ item, lang, show }: { item: Finding; lang: Lang; show: (page: number) => void }) {
  const info = item.bureau, t = say(lang);
  if (!info) return null;
  return (
    <div className='bi-detail'>
      <p>
        {info.reference && '№ •••' + info.reference.slice(-4) + ' · '}
        {info.role && info.role + ' · '}
        {printDate(info.asOf)}
      </p>
      {info.current !== undefined && (
        <p>
          {t('Қалдық', 'Остаток', 'Unpaid')} {tenge(info.current)} ·{' '}
          {t('Мерзімі өткен', 'Просрочка', 'Overdue')} {tenge(info.arrears!)}
        </p>
      )}
      {info.penalty !== undefined && info.penalty > 0 && (
        <p>{t('Бөлек айыпақы', 'Неустойка отдельно', 'Separate penalty')} {tenge(info.penalty)}</p>
      )}
      <p>
        {t('Кешігу', 'Просрочка', 'Arrears')}{' '}
        {info.days !== undefined ? info.days + t(' күн', ' дн.', ' days') : '—'}
        {info.status ? ' · ' + info.status : ''}
      </p>
      <p>
        {t('Есептегі соңғы төлем', 'Последний платёж в отчёте', 'Reported last payment')}{' '}
        {printDate(info.lastDate)} · {info.lastAmount !== undefined ? tenge(info.lastAmount) : '—'}
      </p>
      {info.detail && (
        <button className='bk-link' type='button' onClick={() => show(info.detail!)}>
          {t('Шарт деректері', 'Детали договора', 'Contract details')} · {info.detail}
        </button>
      )}
    </div>
  );
}

export function Missing(
  { lang, r, data, supplement }: { lang: Lang; r: Report; data: FileData; supplement?: ReactNode },
) {
  const t = say(lang);
  const [copied, setCopied] = useState(false);
  const [fallback, setFallback] = useState(false);
  const [edited, setEdited] = useState<string>();
  const questions = [
    (!data.iin || !data.client) &&
    t(
      'Есеп кімге тиесілі? Аты-жөніңізді және ЖСН-нің соңғы төрт санын нақтылаңыз.',
      'Кому принадлежит отчёт? Уточните ФИО и последние четыре цифры ИИН.',
      'Confirm the name and last four IIN digits.',
    ),
    (!r.issued || r.warnings.has('layout') || r.warnings.has('total')) &&
    t(
      'Бюродан толық әрі жаңартылған PDF есепті жіберіңіз.',
      'Пришлите свежий полный PDF из бюро.',
      'Send a current, complete PDF from the bureau.',
    ),
    data.loans.some((d) => !d.contract) &&
    t(
      'Шарттар қашан жасалды? Күні бар шарт көшірмелерін жіберіңіз.',
      'Когда заключены договоры? Пришлите копии с датами.',
      'When did each contract start? Send dated copies.',
    ),
    data.loans.some((d) => !d.since) &&
    t(
      'Әр қарыз бойынша соңғы нақты төлем мен ұсталымның күні және сомасы қандай? Үзінді көшірмені жіберіңіз.',
      'Когда и на какую сумму были последние платежи и удержания по каждому долгу? Приложите выписку.',
      'Send statements with dates and amounts of the last payments and deductions.',
    ),
    data.loans.some((d) => !d.overdue) &&
    t(
      'Кешігу қай күні басталды? Реттеу немесе өндіріп алу құжаттары бар ма?',
      'Когда началась просрочка? Есть документы об урегулировании или взыскании?',
      'When did arrears start? Any settlement or collection notices?',
    ),
    data.property === 'unknown' &&
    t(
      'Өзіңізде немесе жұбайыңызбен ортақ мүлік бар ма? Мүлік туралы анықтаманы жіберіңіз.',
      'Есть ли личное или совместное имущество? Приложите справку.',
      'Any personal or shared property? Attach a statement.',
    ),
    !data.income &&
    t(
      'Ай сайынғы табысыңыз қандай? Анықтама болса, тіркеңіз.',
      'Каков ежемесячный доход? Приложите справку, если есть.',
      'Confirm monthly income with a statement if available.',
    ),
    data.aid === 'unknown' &&
    t(
      'Соңғы алты айда атаулы әлеуметтік көмек алдыңыз ба?',
      'Получали ли вы адресную социальную помощь за последние шесть месяцев?',
      'Any targeted social assistance in the last six months?',
    ),
    t(
      'ЖК ретінде тіркелгенсіз бе? Бұрын банкроттық рәсімінен өттіңіз бе? Есепке кірмеген қарыздар бар ма?',
      'Зарегистрированы ли вы как ИП? Проходили банкротство ранее? Есть долги вне отчёта?',
      'Are you a registered entrepreneur? Any prior bankruptcy or debts outside this report?',
    ),
  ].filter(Boolean);
  const message = edited ?? questions.map((x, i) => (i + 1) + '. ' + x).join('\n');
  return (
    <section className='bi-extra bi-stack'>
      <h3>
        {t('Клиенттен нені нақтылау керек?', 'Что уточнить у клиента?', 'What to clarify with the client')}
      </h3>
      <p className='bk-desc'>
        {t(
          'Сұрақтарды өңдеп, клиентке жіберіңіз. Жауаптарды сауалнамада толтырыңыз. Қосымша файлға жаңа сілтеме ашуға болады.',
          'Отредактируйте вопросы и отправьте клиенту. Ответы внесите в анкету. Для дополнительных файлов можно создать новую ссылку.',
          'Edit and send these questions. Enter replies in the form. Create a new link for extra files.',
        )}
      </p>
      <textarea
        aria-label={t('Сұрақтар', 'Вопросы', 'Questions')}
        rows={7}
        value={message}
        onChange={(e) => {
          setEdited(e.target.value);
          setCopied(false);
        }}
        onFocus={(e) => fallback && e.target.select()}
      />
      <button
        type='button'
        className='bk-soft'
        disabled={!message.trim()}
        onClick={async () => {
          const ok = await copySigningLink(message);
          setCopied(ok);
          setFallback(!ok);
        }}
      >
        <Copy size={16} />
        {copied
          ? t('Көшірілді', 'Скопировано', 'Copied')
          : t('Сұрақтарды көшіру', 'Скопировать вопросы', 'Copy questions')}
      </button>
      {fallback && (
        <p>{t('Мәтінді қолмен көшіріңіз.', 'Скопируйте текст вручную.', 'Copy the text manually.')}</p>
      )}
      {supplement}
    </section>
  );
}
