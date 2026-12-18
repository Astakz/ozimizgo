import { type Answer, type Holding, money, needsSettlement, printDate, tenge } from './assessment';
import { settlementText, type Summary } from './content';

export interface Schedule {
  title: string;
  headings: string[];
  widths: number[];
  rows: string[][];
  total?: string;
}
type T = Summary['t'];
export function terms(t: T) {
  return {
    business: t(
      'ЖК ретінде алған кредиттеріңіз бар ма?',
      'Есть долги, оформленные на ИП?',
      'Loans taken out as a sole trader?',
    ),
    participant: t(
      'ЖШС, АҚ немесе қоғамдық бірлестіктің құрылтайшысы не қатысушысысыз ба?',
      'Учредитель или участник организации?',
      'Company founder or member?',
    ),
    vulnerable: t(
      'Халықтың әлеуметтік осал тобына жатасыз ба?',
      'Относится к социально уязвимой категории?',
      'Legally recognised vulnerable group?',
    ),
    debtor: t(
      'Клиентке басқа біреу қарыз ба?',
      'Есть ли должники у клиента?',
      'Does anyone owe the client money?',
    ),
    received: t('Дебиторлар тізімі', 'Список дебиторов', 'Receivables'),
    collateral: t(
      'Кепілмен қамтамасыз етілген міндеттемелер',
      'Обеспеченные залогом обязательства',
      'Secured obligations',
    ),
    current: t(
      'Қазіргі мүлік және ортақ үлестер',
      'Текущее имущество и доли',
      'Current assets and joint interests',
    ),
    sold: t(
      'Соңғы үш жылда иеліктен шыққан мүлік',
      'Отчуждённое имущество за три года',
      'Assets transferred in the past three years',
    ),
    category: t('Мүлік түрі', 'Тип актива', 'Category'),
    categories: {
      realty: t('Жылжымайтын мүлік', 'Недвижимость', 'Real estate'),
      movable: t('Жылжымалы мүлік', 'Движимое имущество', 'Movable property'),
      interest: t('Қатысу үлесі', 'Доля участия', 'Equity stake'),
      other: t('Өзге мүлік', 'Прочее', 'Other'),
    },
    item: t('Мүлік атауы', 'Объект', 'Asset'),
    owner: t('Кімге тіркелген', 'На кого оформлено', 'Registered owner'),
    ownership: t('Меншік түрі, үлесі', 'Вид права, доля', 'Title and share'),
    soldDate: t('Иеліктен шыққан күні', 'Дата отчуждения', 'Transfer date'),
    bought: t('Сатып алған күні', 'Дата приобретения', 'Acquired'),
    details: t('Құны, кепіл немесе шектеу', 'Стоимость и обременения', 'Value and liens'),
    deal: t('Мәміле түрі, сомасы', 'Вид и сумма сделки', 'Deal and amount'),
    balance: t('Берешек', 'Сумма долга', 'Balance'),
    receivableName: t('Дебитордың аты не коды', 'Имя или код должника', 'Debtor or code'),
    basis: t('Негізі, мерзімі', 'Основание и срок', 'Basis and term'),
    overdue: t('Кешігу басталған күн', 'Начало просрочки', 'First overdue date'),
    pledge: t('Кепіл нысаны', 'Предмет залога', 'Pledged asset'),
    status: t('Кепіл мәртебесі', 'Статус залога', 'Pledge status'),
    condition: t('Шарт', 'Критерий', 'Condition'),
    facts: t('Клиенттің жағдайы', 'Данные клиента', 'Client facts'),
    rules: t('Банкроттық рәсімдері', 'Процедуры банкротства', 'Bankruptcy procedures'),
    risk: t('Мәмілелерді тексеру', 'Проверка сделок', 'Review of transactions'),
    costs: t(
      'Қаржы басқарушысы және шығындар',
      'Финансовый управляющий и расходы',
      'Financial manager and costs',
    ),
    final: t('Қорытынды және келесі қадамдар', 'Вывод и дальнейшие действия', 'Conclusion and next steps'),
  };
}
const amount = (raw: string) => {
  const n = money(raw);
  return n === null ? '—' : tenge(n);
};
export function schedules(s: Summary) {
  const { t, l, data: d, r } = s, u = terms(t);
  const absent = t('Көрсетілмеген', 'Не указано', 'Not provided');
  const answer = (v: Answer) => l.choice[v];
  const profile: Schedule = {
    title: l.details,
    headings: ['№', t('Сұрақ', 'Вопрос', 'Question'), t('Жауап', 'Ответ', 'Answer')],
    widths: [5, 61, 34],
    rows: [
      [
        t(
          'Дара кәсіпкер (ЖК) ретінде тіркелгенсіз бе?',
          'Зарегистрирован как ИП?',
          'Registered as a sole trader?',
        ),
        answer(d.entrepreneur),
      ],
      [u.business, answer(d.business)],
      [u.participant, answer(d.participant)],
      [u.vulnerable, answer(d.vulnerable)],
      [
        t('Жұмыс істейсіз бе? Қайда және кім болып?', 'Место работы и должность', 'Job and employer'),
        d.job || absent,
      ],
      [t('Ай сайынғы табысыңыз қанша?', 'Доход в месяц', 'Monthly income'), amount(d.income)],
      [t('Некедесіз бе?', 'Семейное положение', 'Family status'), d.family || absent],
      [
        t(
          'Жұбайыңыз жұмыс істей ме? Қайда және кім болып?',
          'Место работы и должность супруга',
          'Spouse’s job and employer',
        ),
        d.partner || absent,
      ],
      [
        t('Жұбайыңыздың айлық табысы қанша?', 'Доход супруга в месяц', 'Spouse’s monthly income'),
        amount(d.spouseIncome),
      ],
      [
        t('Қарызды қандай себеппен төлей алмай қалдыңыз?', 'Причина неплатежей', 'Reason for non-payment'),
        d.reason || absent,
      ],
      [
        t(
          'Соңғы 3 жылда өз мүлкіңізді не жұбайыңызбен ортақ мүлікті саттыңыз ба, басқа тұлғаға бердіңіз бе?',
          'Было отчуждение имущества за 3 года?',
          'Asset transfers in three years?',
        ),
        answer(d.sales),
      ],
    ].map((row, i) => [String(i + 1), ...row]),
  };
  const bureau = d.loans.find(row => row.snapshot)?.snapshot?.bureau;
  const loans: Schedule = {
    title: l.loans + (bureau ? ' · ' + bureau : ''),
    headings: [
      t('Кредитор, шарт күні', 'Кредитор, договор', 'Creditor, agreement'),
      u.balance,
      bureau
        ? t('Кешігу, есеп күні', 'Просрочка, дата среза', 'Arrears, as of')
        : t('Кешігу басы', 'Просрочка с', 'Overdue from'),
      t('Төлемсіз кезең, басы', 'Без оплаты, начало', 'Unpaid, start date'),
      t('Реттеу талабы, 18 айдағы шаралар', 'Условие и меры за 18 мес.', 'Rule and measures in 18 mo.'),
      t('18 айда өндіріп алу жүрді ме?', 'Взыскание за 18 мес.', 'Collection in 18 mo.?'),
    ],
    widths: [22, 16, 13, 16, 17, 16],
    rows: d.loans.map((v, i) => {
      const months = r.rows[i].months;
      const period = months === null
        ? answer('unknown')
        : months + t(' ай', ' мес.', ' mo.') + (months < 12 ? ' (<12)' : '');
      const type = v.kind === 'mfo' ? t('МҚҰ', 'МФО', 'MFI') : l.types[v.kind];
      return [
        (i + 1) + '. ' + v.name + '\n' + type + ' · ' + printDate(v.contract),
        amount(v.amount),
        bureau
          ? [
            v.snapshot && v.snapshot.days !== undefined && v.snapshot.days + t(' күн', ' дн.', ' days'),
            v.snapshot?.asOf && printDate(v.snapshot.asOf),
            v.overdue && t('Басы ', 'С ', 'Since ') + printDate(v.overdue),
          ].filter(Boolean).join('\n') || '—'
          : printDate(v.overdue),
        period + '\n' + printDate(r.rows[i].from) +
        (v.deduction ? '\n' + t('Ұсталым', 'Удержание', 'Deduction') + ' ' + printDate(v.deduction) : '') +
        (v.neverPaid ? '\n' + t('Төлем жоқ', 'Не платил', 'Never paid') : ''),
        [settlementText(v, s, i), v.measureDate && printDate(v.measureDate), v.steps].filter(Boolean).join(
          '\n',
        ),
        v.enforcement || '—',
      ];
    }),
    total: r.debt ? tenge(r.debt) : '—',
  };
  const debtorRows = d.receivableStatus === 'yes'
    ? d.receivables.map((a) => [a.name, a.basis, amount(a.amount)])
    : [];
  const receivables: Schedule = {
    title: u.received,
    headings: [u.receivableName, u.basis, u.balance],
    widths: [38, 37, 25],
    rows: debtorRows.length
      ? debtorRows
      : [[d.receivableStatus === 'yes' ? absent : answer(d.receivableStatus), '—', '—']],
  };
  const secured = d.loans.flatMap((v, i) =>
    v.secured || v.pledgeStatus
      ? [[String(i + 1) + '. ' + v.name, v.secured || absent, v.pledgeStatus || absent]]
      : []
  );
  const collateral: Schedule = {
    title: u.collateral,
    headings: [t('Кредитор', 'Кредитор', 'Creditor'), u.pledge, u.status],
    widths: [34, 33, 33],
    rows: secured.length ? secured : [[absent, '—', '—']],
  };
  const assets = (list: Holding[], flag: Answer, sold: boolean): Schedule => ({
    title: sold ? u.sold : u.current,
    headings: [
      u.category,
      u.item,
      u.owner,
      u.ownership,
      sold ? u.soldDate : u.bought,
      sold ? u.deal : u.details,
    ],
    widths: [17, 17, 16, 17, 14, 19],
    rows: flag === 'yes' && list.length
      ? list.map(
        (v) => [u.categories[v.category], v.item, v.owner, v.ownership, printDate(v.date), v.details],
      )
      : [[flag === 'yes' ? absent : answer(flag), '—', '—', '—', '—', '—']],
  });
  return {
    profile,
    loans,
    receivables,
    collateral,
    holdings: assets(d.holdings, d.property, false),
    disposed: assets(d.disposed, d.sales, true),
  };
}
export function comparison(s: Summary): Schedule {
  const { t, l, r, data: d } = s, u = terms(t);
  const match = (a: Answer) =>
    a === 'yes'
      ? t('Сай', 'Да', 'Met')
      : a === 'no'
      ? t('Сай емес', 'Нет', 'Unmet')
      : t('Нақтылау', 'Уточнить', 'Review');
  const skip = t('Қажет емес', 'Не нужно', 'Exempt'), special = t('Ерекшелік', 'Исключение', 'Exception');
  const yn = (a: Answer) => l.choice[a], both = (a: Answer) => [match(a), match(a)];
  const old = r.five === 'yes' && r.financial === 'yes';
  const noAssets = d.property === 'unknown' ? 'unknown' : d.property === 'yes' ? 'no' : 'yes';
  const count = r.rows.filter((x) => x.twelve === 'yes').length + ' / ' + r.rows.length;
  const settlement = !d.loans.some(needsSettlement) && r.settlement === 'yes' ? skip : match(r.settlement);
  return {
    title: l.titleCheck,
    headings: [
      u.condition,
      u.facts,
      t('Соттан тыс', 'Без суда', 'Out of court'),
      t('Сот арқылы', 'Через суд', 'Judicial'),
    ],
    widths: [39, 27, 17, 17],
    rows: [
      [t('ҚР азаматы ма?', 'Гражданин РК?', 'Citizen of Kazakhstan?'), yn(d.citizen), ...both(d.citizen)],
      [
        t('ЖК ретінде тіркелген бе?', 'Действующий ИП?', 'Registered sole trader?'),
        yn(d.entrepreneur),
        ...both(d.entrepreneur === 'unknown' ? 'unknown' : d.entrepreneur === 'yes' ? 'no' : 'yes'),
      ],
      [
        t('Қарызды өтеуге мүмкіндігі жоқ па?', 'Не может погашать долг?', 'Unable to repay?'),
        yn(d.insolvent),
        ...both(d.insolvent),
      ],
      [
        t('Берешек және 1 600 АЕК шегі', 'Долг и порог 1 600 МРП', 'Debt and 1,600 MCI limit'),
        r.debt ? tenge(r.debt) : '—',
        old ? special : match(r.small),
        match(r.courtGround),
      ],
      [
        t(
          'Жеке немесе ортақ мүлік бар ма?',
          'Есть личное или общее имущество?',
          'Personal or joint property?',
        ),
        yn(d.property) + (d.property === 'yes' && d.assetValue ? ' · ' + amount(d.assetValue) : ''),
        old ? special : match(noAssets),
        t('Рұқсат', 'Допустимо', 'Allowed'),
      ],
      [
        t(
          'Тек заңда аталған қаржы ұйымдары ма?',
          'Только предусмотренные законом кредиторы?',
          'Only qualifying creditors?',
        ),
        yn(r.financial),
        match(r.financial),
        t('Кез келген', 'Любые', 'Any'),
      ],
      [
        t(
          '12 айда өтеу болмаған шарттар',
          'Договоры без погашения 12 месяцев',
          'Agreements unpaid for 12 months',
        ),
        count,
        d.aid === 'yes' && r.twelve !== 'yes' ? special : match(r.twelve),
        match(r.twelve),
      ],
      [
        t('Реттеу немесе өндіріп алу шаралары', 'Урегулирование или взыскание', 'Settlement or collection'),
        settlement,
        old ? special : settlement,
        settlement,
      ],
      [
        t('Соңғы 7 жылда банкроттық болды ма?', 'Банкротство за 7 лет?', 'Bankruptcy in seven years?'),
        yn(d.prior),
        old && r.noPrior !== 'yes' ? match('unknown') : match(r.noPrior),
        match(r.noPrior),
      ],
      [
        t('Алдыңғы 6 айда АӘК алды ма?', 'АСП за 6 месяцев?', 'Six months of targeted aid?'),
        yn(d.aid),
        d.aid === 'yes' ? special : '—',
        '—',
      ],
      [
        t('Барлық берешек 5 жылдан асты ма?', 'Все долги старше 5 лет?', 'All debts unpaid over five years?'),
        yn(r.five),
        old ? special : '—',
        '—',
      ],
      [
        t('Барлық қарыз расталды ма?', 'Все долги подтверждены?', 'All balances confirmed?'),
        yn(d.complete ? 'yes' : 'no'),
        ...both(r.complete ? 'yes' : 'unknown'),
      ],
    ],
  };
}

export function guidance(s: Summary) {
  const { t, l, r, data, day } = s, u = terms(t);
  const procedure = t(
    'Соттағы рәсім қалай өтеді?',
    'Как проходит судебная процедура?',
    'How does judicial bankruptcy work?',
  );
  const intro = t(
    'ҚР азаматының банкроттығы №178-VII Заңмен реттеледі. Төлем мерзімі келген қарызын өтей алмайтын және ЖК ретінде тіркелмеген азамат үшін екі рәсім қарастырылады.',
    'Закон РК №178-VII предусматривает две процедуры банкротства для граждан, которые не зарегистрированы как ИП и не могут исполнить наступившие обязательства.',
    'Kazakhstan Law No. 178-VII provides two bankruptcy routes for citizens who are not registered sole traders and cannot meet due obligations.',
  );
  const overview: [string, string][] = [
    [
      l.outside,
      t(
        '5-бап. Жалпы тәртіпте берешек ' + s.limit +
          ' шегінен аспайды, жеке не ортақ мүлік жоқ. Заңда аталған қаржы ұйымдарына қатысты қарыздар қаралады. Ломбард қарызы бұл тізімге кірмейді. Өтінішті eGov немесе ХҚКО арқылы беруге болады.',
        'Ст. 5. Обычно долг не выше ' + s.limit +
          ', нет личного и общего имущества. Допускаются долги перед указанными в законе организациями, кроме ломбардов. Заявление подают через eGov или ЦОН.',
        'Art. 5. Ordinarily, debt must not exceed ' + s.limit +
          ' and there must be no personal or joint property. Only specified creditors qualify, excluding pawnshops. Apply via eGov or a public service centre.',
      ),
    ],
    [
      l.court,
      t(
        '6-бап. Қаржы ұйымдарына берешек шектен асса, мүлік болса немесе өзге кредиторға қарыз болса, сотқа жүгіну негізін тексеріңіз. Сот мүлік пен міндеттемелерді бағалайды.',
        'Ст. 6. Долг выше порога, наличие имущества или долг перед иным кредитором могут быть основанием для обращения в суд. Суд оценивает имущество и обязательства.',
        'Art. 6. Check the judicial route for debt above the threshold, property ownership or other creditors. The court considers assets and liabilities.',
      ),
    ],
    [
      t('Екі рәсімнің ортақ шарттары', 'Общие условия', 'Common conditions'),
      t(
        'Әр шарт бойынша қатарынан 12 ай өтеу болмауы және соңғы 7 жылда банкроттық қолданылмауы тексеріледі. Қажет болса, кешігу басталғаннан кейінгі 12 айда реттеу не өндіріп алу шаралары құжатпен расталады. 01.01.2025 дейінгі шарттар бұл талаптан босатылады.',
        'Проверяют отсутствие погашения 12 месяцев по каждому договору и банкротства за 7 лет. Если необходимо, подтверждают урегулирование или взыскание в первые 12 месяцев просрочки. Договоры до 01.01.2025 от этого требования освобождены.',
        'Check 12 consecutive months without repayment per agreement and no bankruptcy in seven years. Where required, document settlement or collection in the first 12 months of arrears. Agreements before 01.01.2025 are exempt from that step.',
      ),
    ],
    [
      t(
        'Соттан тыс рәсімдегі ерекшеліктер',
        'Исключения для внесудебного порядка',
        'Out-of-court exceptions',
      ),
      t(
        'Алдыңғы 6 ай бойы атаулы әлеуметтік көмек алған адамға 12 ай төлемсіз болу талабы қолданылмайды. Міндеттемелер 5 жылдан астам орындалмаса, 5-баптың 3-тармағын бөлек тексеріңіз.',
        'Для получателей адресной социальной помощи за предыдущие 6 месяцев не требуется 12 месяцев без погашения. При неисполнении более 5 лет отдельно проверьте п. 3 ст. 5.',
        'Six months of targeted assistance can waive the 12-month non-payment test. For obligations unpaid over five years, check Art. 5(3) separately.',
      ),
    ],
    [
      l.recovery,
      t(
        '6-бап. Тұрақты табыс болса немесе мүлік құны барлық міндеттемелерден асса, сот арқылы төлем жоспарын қарастыруға болады. Бұл рәсім бөлек бағаланады.',
        'Ст. 6. При стабильном доходе или стоимости имущества выше всех обязательств можно рассмотреть судебный план погашения. Этот вариант оценивается отдельно.',
        'Art. 6. Stable income or property worth more than all obligations may support a court repayment plan. This option is assessed separately.',
      ),
    ],
  ];
  const stages = [
    t(
      'Сотқа арызбен бірге қарыздар, кредиторлар, дебиторлар және мүлік туралы құжаттарды беріңіз.',
      'К заявлению в суд приложите сведения о долгах, кредиторах, дебиторах и имуществе.',
      'File with the court and document debts, creditors, receivables and property.',
    ),
    t(
      'Іс қозғау туралы ұйғарым шыққан күннен кейінгі күннен бастап 5 жұмыс күнінен кешіктірмей әр кредиторға сотқа жүгінгеніңізді хабарлаңыз.',
      'Со дня, следующего за вынесением определения о возбуждении дела, в течение 5 рабочих дней уведомите каждого кредитора.',
      'Notify each creditor within five working days starting on the day after the order opening proceedings.',
    ),
    t(
      'Уәкілетті орган тағайындаған қаржы басқарушысы мүлік пен мәмілелерді тексереді. Іс қозғау туралы ұйғарым шыққан күннен бастап 20 жұмыс күні ішінде сотқа қорытынды береді.',
      'Управляющий проверяет активы и сделки. Он представляет заключение в течение 20 рабочих дней с даты определения о возбуждении дела.',
      'The manager reviews assets and transactions and reports within 20 working days of the order opening the case.',
    ),
    t(
      'Сот қорытындыны және істегі дәлелдерді қарап, рәсімді қолдану не одан бас тарту туралы шешім шығарады.',
      'Суд рассматривает заключение и доказательства, затем применяет процедуру либо отказывает в ней.',
      'The court weighs the report and the evidence and grants or refuses the procedure.',
    ),
    t(
      'Сот шешімі күшіне енген соң рәсім 6 айға дейін созылады. Заңда көрсетілген негіздер болса, сот оны тағы 6 айға дейін ұзарта алады.',
      'С даты вступления решения в силу процедура длится до 6 месяцев. Суд может продлить её ещё до 6 месяцев по законным основаниям.',
      'The procedure lasts up to six months after the order takes effect. A court may extend it by up to six more months on statutory grounds.',
    ),
    t(
      'Рәсім аяқталғанда қаржы басқарушысы қорытынды есебін және қалған міндеттемелерді тоқтату негіздері туралы қорытындысын сотқа ұсынады.',
      'Управляющий представляет итоговый отчёт и заключение об основаниях для прекращения оставшихся обязательств.',
      'The manager files a final report and an opinion on discharge of the outstanding obligations.',
    ),
    t(
      'Қорытынды есептен кейін сот рәсімді аяқтау және қалған міндеттемелер бойынша шешім шығарады.',
      'По итоговому отчёту суд решает вопрос о завершении процедуры и оставшихся обязательствах.',
      'After the final report, the court rules on completion and the remaining obligations.',
    ),
  ];
  const review = t(
    '14-бап. Іс қозғалғанға дейінгі үш жылдағы мәміле азаматтық заңда негіз болса, сотта жарамсыз деп танылуы мүмкін. Мүлікті сатудың өзі автоматты түрде бас тартуға әкелмейді.',
    'Ст. 14. Сделку за три года до возбуждения дела можно оспорить в суде при наличии гражданско-правовых оснований. Сама продажа не означает отказ.',
    'Art. 14. A transaction during the three years before proceedings may be challenged on civil-law grounds. A sale alone does not disqualify the applicant.',
  );
  const house = t(
    'Кепілге қойылмаған жалғыз тұрғынжай мүліктік массаға кірмейді. Кепілдегі баспана бойынша өндіріп алу қаупін және ортақ мүліктегі борышкер үлесін бөлек тексеріңіз.',
    'Единственное жильё без залога не входит в имущественную массу. Отдельно проверьте риск взыскания заложенного жилья и доли в общей собственности.',
    'An unpledged sole residence is excluded from the estate. Check enforcement risks for pledged housing and the debtor’s share of jointly owned property.',
  );
  const fee = t(
    'Сот рәсімінде қаржы басқарушысының айлық сыйақысы бір ең төменгі жалақыға тең',
    'В судебной процедуре ежемесячное вознаграждение управляющего составляет одну минимальную зарплату',
    'The financial manager’s monthly remuneration in judicial proceedings is one statutory minimum wage',
  ) + (day.startsWith('2026') ? ' (2026 · 85 000 ₸).' : '.');
  const seizable = data.property === 'no' ? 'no' : data.seizable;
  const feeCase = data.vulnerable === 'yes' && seizable === 'no'
    ? t(
      'Клиенттің жауабы бойынша бюджеттен төлеу мүмкіндігін тексеріңіз. Мәртебеңіз бен өндіріп алуға болатын мүліктің жоқтығын растаңыз.',
      'Проверьте оплату из бюджета. Подтвердите социальную категорию и отсутствие имущества, на которое можно обратить взыскание.',
      'Check state funding and document protected status and the absence of assets subject to enforcement.',
    )
    : data.vulnerable === 'no' || seizable === 'yes'
    ? t(
      'Жауаптарыңыз бойынша, сот рәсіміне жүгінсеңіз, қаржы басқарушысының ақысын өз қаражатыңыздан төлеуге дайын болыңыз.',
      'По ответам клиента стоит предусмотреть эту сумму в личном бюджете.',
      'The client’s answers suggest budgeting for this expense.',
    )
    : t(
      'Әлеуметтік осал санатқа жатсаңыз және өндіріп алуға болатын мүлік болмаса, бюджеттен төлеу мүмкіндігін тексеріңіз.',
      'Для социально уязвимых лиц без имущества проверьте оплату из бюджета.',
      'Check public funding for vulnerable clients who own no assets.',
    );
  const period = t(
    'Төлемсіз кезең соңғы есепке алынған төлемнен басталады. Төлем болмаған жағдайда кешігу күнін қолданыңыз. Өтеу сомасы төлем жасалған күнгі 1 АЕК-тен асуы керек. Ұсталымдарды банк көшірмесімен салыстырыңыз.',
    'Период считают от последнего платежа свыше 1 МРП на дату платежа. Если оплат не было, укажите дату просрочки. Проверьте удержания по выписке.',
    'Count from the last payment above one MCI on the payment date, or from the first arrears if never paid. Check deductions against statements.',
  );
  const effects = t(
    'Банкрот деп танылса, жалпы тәртіпте 5 жылға қарыз бен микрокредит алуға шектеу қойылады (ломбард микрокредитін қоспағанда). Қайта банкроттыққа 7 жылдық шектеуді ескеріңіз. Қаржылық жағдай 3 жыл бақыланады. 5-баптың 3-тармағымен соттан тыс рәсім өткендерге бұл мониторинг жүргізілмейді.',
    'Банкротство обычно ограничивает займы и микрокредиты на 5 лет, кроме микрокредитов ломбардов. Учитывайте семилетнее ограничение на повторную процедуру. Мониторинг финансов длится 3 года и не применяется при внесудебном банкротстве по п. 3 ст. 5.',
    'Bankruptcy normally restricts borrowing for five years, except pawnshop microloans. Consider the seven-year limit for repeat bankruptcy. Financial monitoring lasts three years, except for out-of-court cases under Art. 5(3).',
  );
  const result = r.overall === 'yes'
    ? r.outside === 'yes' && r.court === 'yes'
      ? t(
        'Екі рәсім бойынша да негіз бар. Рәсім таңдауын заңгермен талқылаңыз.',
        'Есть основания для обоих вариантов. Обсудите выбор с юристом.',
        'Both routes are indicated. Review the choice with a lawyer.',
      )
      : r.court === 'yes'
      ? t(
        '6-бап бойынша сот арқылы банкроттыққа арыз беруге негіз бар.',
        'Есть основания для обращения в суд по ст. 6.',
        'The supplied facts support judicial bankruptcy under Art. 6.',
      )
      : t(
        '5-бап бойынша соттан тыс банкроттыққа өтініш беруге негіз бар.',
        'Есть основания для внесудебного банкротства по ст. 5.',
        'The supplied facts support an out-of-court application under Art. 5.',
      )
    : r.overall === 'no'
    ? t(
      'Екі рәсім бойынша да орындалмаған шарттар бар.',
      'По обеим процедурам есть невыполненные условия.',
      'Both bankruptcy routes have unmet requirements.',
    )
    : t(
      'Қорытындыға қажет деректерді нақтылаңыз.',
      'Уточните данные для итоговой оценки.',
      'Clarify the missing facts before relying on a conclusion.',
    );
  return {
    procedure,
    intro,
    overview,
    stages,
    review,
    house,
    fee: fee + ' ' + feeCase,
    period,
    result,
    effects,
    u,
  };
}
