// Text blocks shared by the on-screen analysis and the paginated client report.
import type { Summary } from './content';
import { type Answer, needsSettlement, printDate, tenge } from './assessment';
import { guidance, type Schedule } from './analysis';

export function dossier(s: Summary) {
  const { t, l, data: d, r, limit } = s, g = guidance(s);
  const amount = r.debt === null ? '—' : tenge(r.debt);
  const title = t(
    'ЖЕКЕ ТҰЛҒАНЫҢ БАНКРОТТЫҒЫ ТУРАЛЫ САБАҚ',
    'БАНКРОТСТВО ФИЗИЧЕСКОГО ЛИЦА',
    'PERSONAL BANKRUPTCY IN KAZAKHSTAN',
  );
  const subtitle = t(
    'Қазақстан Республикасы азаматының төлемге қабілетсіз болуына байланысты банкроттық рәсіміне арыз беру тәртібі',
    'Порядок подачи заявления о банкротстве в связи с неплатёжеспособностью гражданина Республики Казахстан',
    'How a citizen of Kazakhstan can apply for bankruptcy when unable to repay debts',
  );
  const intro = t(
    'Жеке тұлғаның банкроттығын «Қазақстан Республикасы азаматтарының төлем қабілеттілігін қалпына келтіру және банкроттығы туралы» 2022 жылғы 30 желтоқсандағы № 178-VII Заң (бұдан әрі – Заң) реттейді. Заңның негізгі нормалары 2023 жылғы 3 наурыздан бастап қолданылады.',
    'Порядок регулирует Закон Республики Казахстан от 30 декабря 2022 года № 178-VII «О восстановлении платежеспособности и банкротстве граждан Республики Казахстан». Основные нормы действуют с 3 марта 2023 года.',
    'Law No. 178-VII of 30 December 2022 on restoration of solvency and bankruptcy of citizens of Kazakhstan sets out the procedures. Its main provisions took effect on 3 March 2023.',
  );
  const kinds = t(
    'Банкроттық рәсімінің екі түрі бар',
    'Две процедуры банкротства',
    'The two bankruptcy procedures',
  );
  const applies = t(
    'Банкроттыққа арыз берер алдында нені тексеру керек?',
    'Что проверить до подачи заявления?',
    'What should you check before filing?',
  );
  const common = [
    t(
      'Сіз Қазақстан Республикасының азаматы болуыңыз, ЖК ретінде тіркелмеуіңіз және мерзімі келген міндеттемелерді орындай алмауыңыз керек.',
      'Вы гражданин Казахстана, не зарегистрированы как ИП и не можете погасить обязательства в срок.',
      'You are a Kazakh citizen, are not a registered sole trader and cannot meet obligations when due.',
    ),
    t(
      'Әр шарт бойынша соңғы төлемді, соның ішінде шоттан ұсталған соманы тексеріңіз. Төлем жасалған күнгі 1 АЕК-тен асатын сома өтеу болып есептеледі.',
      'Проверьте последний платёж и списания по каждому договору. Учитывается погашение свыше 1 МРП на дату платежа.',
      'Check payments and deductions for each agreement. A payment counts if it exceeds one MCI on the payment date.',
    ),
    t(
      'Жалпы тәртіпте соңғы жеті жылда соттан тыс немесе сот арқылы банкроттық қолданылмаған болуы керек.',
      'По общему правилу за последние семь лет не применялось судебное или внесудебное банкротство.',
      'Generally, neither bankruptcy procedure should have applied in the past seven years.',
    ),
    t(
      'Талап қолданылса, кешігу басталғаннан кейінгі 12 айда реттеу немесе өндіріп алу шаралары жүргізілуі керек. Бұл шарт 2025 жылғы 1 қаңтарға дейін жасалған шарттарға қолданылмайды.',
      'Когда это требуется, меры урегулирования или взыскания проводят в первые 12 месяцев просрочки. Договоры до 1 января 2025 года освобождены от этого условия.',
      'Where required, settlement or collection steps must occur in the first 12 months of arrears. Agreements before 1 January 2025 are exempt from this condition.',
    ),
  ];
  const outsideHeading = t(
    'Соттан тыс банкроттыққа өтініш беру талаптары (5-бап)',
    'Условия внесудебного банкротства (ст. 5)',
    'Out-of-court application (Art. 5)',
  );
  const threshold = r.rate ? tenge(r.rate * 100) + ' × 1 600 = ' + limit : limit;
  const outside = [
    t(
      'Әр шарт бойынша қатарынан 12 ай бойы өтеу болмауы керек.',
      'По каждому договору нет погашения 12 месяцев подряд.',
      'No repayment on each agreement for 12 consecutive months.',
    ),
    t(
      'Жалпы берешек 1 600 АЕК-тен аспайды',
      'Долг не превышает 1 600 МРП',
      'Total debt does not exceed 1,600 MCI',
    ) + ' (' + threshold + ').',
    t(
      'Жеке меншігіңізде де, ортақ меншікте де мүлік болмауы керек.',
      'Нет личного имущества или доли в общем имуществе.',
      'You own no personal or joint property.',
    ),
    t(
      'Қарыздар Заңның 1-бабында аталған кредиторларға ғана тиесілі. Оларға банктер, МҚҰ, коллекторлар және заңда көрсетілген құқық иелері жатады. Ломбард кірмейді.',
      'Только кредиторы из ст. 1, в том числе банки, МФО, коллекторы и указанные в законе правопреемники. Ломбарды исключены.',
      'Only creditors covered by Art. 1, including banks, MFIs, collectors and qualifying assignees. Pawnshops are excluded.',
    ),
  ];
  const exception = t(
    'Өтінішті уәкілетті орган қарайды. Алдыңғы 6 ай бойы АӘК алсаңыз, 12 айлық шарттан босатыласыз. Міндеттемелер 5 жылдан астам орындалмаса, 5-баптың 3-тармағындағы ерекше тәртіпті тексеріңіз.',
    'Заявление рассматривает уполномоченный орган. АСП за предыдущие 6 месяцев освобождает от правила 12 месяцев. Для долгов старше 5 лет отдельно проверьте п. 3 ст. 5.',
    'The competent authority reviews applications. Six months of targeted assistance waives the 12-month test. For obligations unpaid for over five years, check Art. 5(3).',
  );
  const courtHeading = t(
    'Сот арқылы банкроттыққа арыз беру талаптары (6-бап)',
    'Условия судебного банкротства (ст. 6)',
    'Court application (Art. 6)',
  );
  const court = [
    t(
      'Әр міндеттеме бойынша 12 ай қатарынан өтеу болмағанын растаңыз.',
      'Подтвердите отсутствие погашения по обязательствам 12 месяцев подряд.',
      'Confirm 12 consecutive months without repayment for each debt.',
    ),
    t(
      'Қаржы ұйымдарына берешек 1 600 АЕК-тен асады. Мүлік болса, сома шектен аспаса да сотқа жүгінуге негіз болуы мүмкін.',
      'Долг финансовым организациям превышает 1 600 МРП. Если есть имущество, сумма может быть ниже порога.',
      'Financial debt exceeds 1,600 MCI. Property ownership can qualify even below the threshold.',
    ),
    t(
      'Өзге кредиторлар, оның ішінде жеке тұлғалар алдындағы міндеттемелер де қаралады.',
      'Учитываются обязательства перед иными кредиторами, включая физических лиц.',
      'Debts to other creditors, including private individuals, may also qualify.',
    ),
  ];
  const stageTitle = t(
    'Сот арқылы банкроттық рәсімінің сатылары',
    'Этапы судебного банкротства',
    'Stages of judicial bankruptcy',
  );
  const manager = t(
    'Қаржы басқарушысы борышкердің нақты қаржылық жағдайын зерттеп, сотқа қорытынды беретін маман. Сізді банкрот деп тану туралы шешімді сот қабылдайды.',
    'Финансовый управляющий изучает положение должника и представляет заключение. Решение о банкротстве принимает суд.',
    'The financial manager examines your circumstances and reports to the court. The court decides whether to declare you bankrupt.',
  );
  const profileHeading = t(
    'БАНКРОТТЫҚҚА ҮМІТКЕРДІҢ ЖАҒДАЙЫН ТАЛДАУ ЖӘНЕ ТҮСІНДІРУ',
    'АНАЛИЗ ПОЛОЖЕНИЯ ЗАЯВИТЕЛЯ',
    'ANALYSIS OF THE APPLICANT’S CIRCUMSTANCES',
  );
  const evidenceHeading = t(
    'ҮМІТКЕРДІҢ БАНКРОТТЫҚҚА ҚАТЫСТЫ ЖАҒДАЙЫ',
    'СВЕДЕНИЯ ОБ ОБЯЗАТЕЛЬСТВАХ И ИМУЩЕСТВЕ',
    'DEBTS AND ASSETS',
  );
  const warning = t('Ескерту', 'Предупреждение', 'Important');
  const transfer = d.sales === 'yes'
    ? t(
      'Сіз соңғы үш жылда мүлікті иеліктен шығарғаныңызды көрсеттіңіз.',
      'Вы указали отчуждение имущества за три года.',
      'You reported a transfer in the last three years.',
    ) + ' ' + d.disposed.map((a) => a.item + ' (' + printDate(a.date) + ')').join(', ') + '.'
    : d.sales === 'no'
    ? t(
      'Сіздің жауабыңыз бойынша соңғы үш жылда мүлік иеліктен шықпаған.',
      'По вашим сведениям за три года имущество не отчуждалось.',
      'You reported no transfers in the previous three years.',
    )
    : t(
      'Соңғы үш жылдағы мәмілелер туралы ақпарат жетіспейді.',
      'Нет сведений о сделках за последние три года.',
      'The three-year transfer history is missing.',
    );
  const risk = [
    t(
      'Заңның 14-бабының 1-тармағына сәйкес, іс қозғалғанға дейінгі үш жылда өзіңіз немесе уәкілетті адамыңыз жасаған мәміле азаматтық заңнамада негіздер болғанда жарамсыз деп танылуы мүмкін. Бұл жеке мүлікке де, ерлі-зайыптылардың ортақ мүлкіндегі үлеске де қатысты.',
      'По п. 1 ст. 14 сделку, совершённую вами или представителем за три года до возбуждения дела, могут признать недействительной по гражданско-правовым основаниям. Проверьте личное имущество и долю в совместной собственности супругов.',
      'Under Art. 14(1), your transactions and those of an authorised representative in the three years before proceedings may be invalidated on civil-law grounds. Include personal property and marital interests.',
    ),
    t(
      '1. Мүліктің сатылуы өздігінен бас тартуға негіз болмайды. Шартты, төлем түбіртегін, қаражаттың қайда жұмсалғанын растайтын үзіндіні сақтаңыз.',
      '1. Продажа сама по себе не означает отказ. Сохраните договор, подтверждение оплаты и выписку о расходовании денег.',
      '1. A sale alone does not disqualify you. Retain the agreement, receipt and statements showing how the proceeds were used.',
    ),
    t(
      '2. Негіздер анықталса, қаржы басқарушысы мәмілені жарамсыз деп тануды соттан сұрайды. Мүлікті жасыру қалған қарыздарды тоқтату туралы шешімге әсер етуі мүмкін.',
      '2. При наличии оснований управляющий обращается в суд для оспаривания сделки. Сокрытие активов может повлиять на освобождение от обязательств.',
      '2. Where grounds exist, the manager applies to court to challenge the transaction. Concealing assets may affect discharge.',
    ),
  ];
  const legal = t(
    'Соттан тыс және сот арқылы банкроттыққа арыз беру негіздері Заңның 5 және 6-баптарында белгіленген. Төменде Сіздің жауаптарыңыз әр талаппен салыстырылды.',
    'Основания для внесудебного и судебного банкротства установлены ст. 5 и 6 Закона. Ниже ваши ответы сопоставлены с каждым условием.',
    'Articles 5 and 6 govern out-of-court and court applications. Your facts are compared with the requirements below.',
  );
  const explanation = t(
    'ҮМІТКЕРДІҢ ЖАҒДАЙЫН ТҮСІНДІРУ',
    'РАЗЪЯСНЕНИЕ ПО ВАШЕЙ СИТУАЦИИ',
    'WHAT THE FINDINGS MEAN FOR YOU',
  );
  const count = r.rows.filter((v) => v.twelve === 'yes').length;
  const ref = (a: Answer) => r.rows.flatMap((x, i) => x.twelve === a ? ['№' + (i + 1)] : []).join(', ');
  const difference = r.threshold !== null && r.debt !== null ? r.debt - r.threshold : null;
  const moneyLine =
    t('Сіз көрсеткен жалпы берешек', 'Указанная вами сумма долгов', 'Your reported total debt') + ' — ' +
    amount + '. ' +
    (difference === null ? '' : difference > 0
      ? t(
        'Ол 1 600 АЕК шегінен ',
        'Превышение порога 1 600 МРП составляет ',
        'It exceeds the 1,600 MCI threshold by ',
      ) + tenge(difference) + t(' артық.', '.', '.')
      : difference === 0
      ? t(
        'Бұл дәл 1 600 АЕК. Шек асқан жоқ.',
        'Это ровно 1 600 МРП. Порог не превышен.',
        'This equals the 1,600 MCI limit.',
      )
      : t('Бұл сома шектен ', 'Это ниже порога на ', 'This is below the limit by ') + tenge(-difference) +
        t(' төмен.', '.', '.'));
  const payments = r.twelve === 'yes'
    ? t(
      'Сіз көрсеткен ' + count + ' шарттың әрқайсысы бойынша кемінде 12 ай бойы өтеу болмаған.',
      'По каждому из ' + count + ' договоров нет погашений не менее 12 месяцев.',
      'All ' + count + ' agreements have at least 12 months without repayment.',
    )
    : [
      ref('no') &&
      ref('no') + t(' бойынша 12 ай толмаған.', ' — ещё не прошло 12 месяцев.', ' — less than 12 months.'),
      ref('unknown') &&
      ref('unknown') +
        t(
          ' бойынша соңғы төлемді растаңыз.',
          ' — подтвердите последний платёж.',
          ' — confirm the last payment.',
        ),
    ].filter(Boolean).join(' ');
  const totalCheck = r.recorded !== null
    ? t('Құжаттағы жалпы сома', 'Итог в документе', 'Stated total') + ' — ' + tenge(r.recorded) + '. ' +
      (r.reconciled ? t('Қосынды сәйкес.', 'Сумма совпадает.', 'Totals match.') : s.actions[0])
    : '';
  const facts = [moneyLine, payments, totalCheck].filter(Boolean).join(' ');
  const conclusion = !r.complete
    ? t(
      'Сомаларды және барлық шартты растағанша нақты қорытынды жасау мүмкін емес.',
      'Подтвердите суммы и все договоры для завершения анализа.',
      'Confirm balances and agreements before drawing a conclusion.',
    )
    : r.overall === 'yes' && r.outside !== r.court
    ? r.court === 'yes'
      ? t(
        'Сіздің жағдайыңыз Заңның 6-бабында көрсетілген негіздерге сай келеді. Сот арқылы банкроттық рәсімін қолдану туралы арыз беруге негіз бар.',
        'По вашим данным выполнены условия ст. 6. Есть основания подать заявление о судебном банкротстве.',
        'Your circumstances meet the preliminary requirements in Art. 6 for a judicial bankruptcy application.',
      )
      : t(
        'Сіздің жағдайыңыз Заңның 5-бабында көрсетілген негіздерге сай келеді. Соттан тыс банкроттық рәсімін қолдану туралы өтініш беруге негіз бар.',
        'По вашим данным выполнены условия ст. 5. Есть основания для внесудебного банкротства.',
        'Your circumstances meet the preliminary requirements under Art. 5 for an out-of-court application.',
      )
    : g.result;
  const duties = [
    t(
      'Сіздің табысыңызды, қарыздарыңызды, мүлкіңізді және кредиторлар талаптарын тексереді.',
      'Проверяет ваши доходы, долги, имущество и требования кредиторов.',
      'Checks income, debts, assets and creditor claims.',
    ),
    t(
      'Мүлік тізімдемесін жасап, күмәнді мәмілелер мен әдейі банкроттық белгілерін зерттейді.',
      'Составляет опись, изучает подозрительные сделки и признаки преднамеренного банкротства.',
      'Prepares the inventory and examines suspect transfers and signs of deliberate bankruptcy.',
    ),
    t(
      'Сотқа рәсімді қолдану негіздері туралы қорытынды ұсынады.',
      'Оценивает основания для применения процедуры и направляет заключение в суд.',
      'Reports to the court on the grounds for proceedings.',
    ),
    t(
      'Сот рәсімі басталса, заң бойынша өндіріп алуға болатын мүлікті өткізеді және кредиторлармен есеп айырысады.',
      'Если суд применяет процедуру, реализует доступное для взыскания имущество и рассчитывается с кредиторами.',
      'If the court grants the procedure, realises eligible assets and distributes proceeds to creditors.',
    ),
  ];
  const funding = t(
    'Қаржы басқарушысының ақысын бюджеттен төлеуге екі жағдай бірге ескеріледі. Сіз халықтың әлеуметтік осал тобына жатуыңыз және өндіріп алуға болатын мүлкіңіз болмауы керек. Кепілге қойылмаған жалғыз баспанаңызды да сауалнамада көрсетіңіз.',
    'Для оплаты из бюджета учитывают два условия вместе. Вы относитесь к социально уязвимой категории и у вас нет имущества, на которое можно обратить взыскание. Укажите в анкете и единственное жильё без залога.',
    'Public funding requires both protected social status and the absence of assets subject to enforcement. Disclose your sole unpledged home on the form as well.',
  );
  const social = t(
    'Әлеуметтік осал топтарға, мысалы, I немесе II топтағы мүгедектігі бар адамдар, мүгедектігі бар бала тәрбиелеп отырған отбасылар, жасына байланысты зейнеткерлер, қандастар және көпбалалы отбасылар жатады. Санатыңызды растайтын құжатты дайындаңыз.',
    'Примеры социально уязвимых категорий — лица с инвалидностью I или II группы, семьи с детьми с инвалидностью, пенсионеры по возрасту, кандасы и многодетные семьи. Подготовьте подтверждающие документы.',
    'Examples of vulnerable groups include persons with group I or II disabilities, families raising children with disabilities, old-age pensioners, kandas and large families. Prepare proof of status.',
  );
  const costHeading = t(
    'Сот арқылы банкроттық рәсімінде қаржы басқарушысы мына жұмыстарды атқарады',
    'Обязанности финансового управляющего в судебной процедуре',
    'Duties of the financial manager in court proceedings',
  );
  const sign = t('ЗЕРТТЕУ ЖҮРГІЗГЕН', 'АНАЛИЗ ПОДГОТОВИЛ(А)', 'PREPARED BY');
  const offer = t('ҰСЫНЫС', 'РЕКОМЕНДАЦИИ', 'RECOMMENDATIONS');
  return {
    title,
    subtitle,
    intro,
    kinds,
    applies,
    common,
    outsideHeading,
    outside,
    exception,
    courtHeading,
    court,
    stageTitle,
    manager,
    profileHeading,
    evidenceHeading,
    warning,
    transfer,
    risk,
    legal,
    explanation,
    facts,
    conclusion,
    duties,
    social,
    funding,
    costHeading,
    sign,
    offer,
    totalCheck,
  };
}

// Compact version of the condition table used in the printed dossier.
export function grounds(s: Summary): Schedule {
  const { t, l, data: d, r } = s;
  const yn = (a: Answer) => l.choice[a];
  const check = (v: Answer) =>
    v === 'yes'
      ? t('Сай келеді', 'Выполнено', 'Met')
      : v === 'no'
      ? t('Сай келмейді', 'Не выполнено', 'Unmet')
      : t('Нақтылау қажет', 'Уточнить', 'Review');
  const skip = t('Қолданылмайды', 'Не применяется', 'Not applicable');
  const anyOld = r.rows.some((v) => v.five === 'yes');
  const old = r.five === 'yes' && r.financial === 'yes';
  const rule = (name: string, v: Answer) => name + ' · ' + check(v);
  const status = r.small === 'unknown' ? check('unknown') : r.courtGround === 'yes' ? l.court : l.outside;
  const rows = [
    [
      t('Берешек мөлшері. 1 600 АЕК шегі', 'Сумма долга. Порог 1 600 МРП', 'Debt. 1,600 MCI limit') + ' — ' +
      s.limit,
      r.debt ? tenge(r.debt) : '—',
      old
        ? t('5-бап, 3-тармақ', 'Ст. 5, п. 3', 'Art. 5(3)')
        : r.courtGround === 'unknown'
        ? check('unknown')
        : status,
    ],
    [
      t(
        'Жеке немесе ортақ меншігіңізде мүлік бар ма?',
        'Есть личное или общее имущество?',
        'Personal or joint property?',
      ),
      yn(d.property) + (d.property === 'yes' && d.assetValue ? ' · ' + d.assetValue + ' ₸' : ''),
      old
        ? skip
        : d.property === 'yes'
        ? t('Сотқа кедергі емес', 'Допустимо в суде', 'Allowed in court')
        : d.property === 'no'
        ? check('yes')
        : check('unknown'),
    ],
    [
      t(
        'Әр шарт бойынша 12 ай бойы өтеу болмады ма?',
        'По каждому договору нет погашений 12 месяцев?',
        '12 months without repayment on each agreement?',
      ),
      yn(r.twelve),
      d.aid === 'yes' && r.twelve !== 'yes'
        ? t('АӘК · тек соттан тыс', 'АСП · только без суда', 'Aid · out of court only')
        : check(r.twelve),
    ],
    [
      t(
        'Бес жылдан астам өтелмеген қарыз бар ма?',
        'Есть долг старше пяти лет?',
        'Unpaid for over five years?',
      ),
      anyOld ? yn('yes') : r.rows.some((a) => a.five === 'unknown') ? yn('unknown') : yn('no'),
      old
        ? t('Арнайы тәртіп', 'Особый порядок', 'Special rule')
        : anyOld
        ? t('Барлық шартты тексеру', 'Проверить все договоры', 'Check all contracts')
        : r.five === 'unknown'
        ? check('unknown')
        : skip,
    ],
    [
      t('Алдыңғы 6 ай бойы АӘК алдыңыз ба?', 'Получали АСП 6 месяцев?', 'Six months of targeted aid?'),
      yn(d.aid),
      d.aid === 'yes'
        ? t('12 айға ерекшелік', 'Исключение для 12 мес.', '12-month exception')
        : d.aid === 'unknown' && r.twelve !== 'yes'
        ? check('unknown')
        : skip,
    ],
    [
      t('Соңғы 7 жылда банкроттық қолданылды ма?', 'Банкротство за 7 лет?', 'Bankruptcy within seven years?'),
      yn(d.prior),
      old && r.noPrior !== 'yes' ? check('unknown') : check(r.noPrior),
    ],
    [
      t(
        'Азаматтық, ЖК мәртебесі және төлем қабілетсіздігі',
        'Гражданство, статус ИП и неплатёжеспособность',
        'Citizenship, sole trader, insolvency',
      ),
      [d.citizen, d.entrepreneur, d.insolvent].map(yn).join(' / '),
      check(r.scope),
    ],
    [
      t(
        'Тек 1-бапта көрсетілген кредиторлар ма?',
        'Только кредиторы из ст. 1?',
        'Only creditors under Art. 1?',
      ),
      yn(r.financial),
      rule(t('Соттан тыс', 'Без суда', 'Out of court'), r.financial),
    ],
    [
      t('Реттеу не өндіріп алу талаптары', 'Урегулирование или взыскание', 'Settlement or collection'),
      d.loans.some(needsSettlement) || r.settlement !== 'yes' ? check(r.settlement) : l.exempt,
      old ? skip : check(r.settlement),
    ],
  ];
  return {
    title: l.titleCheck,
    headings: [
      '№',
      t('Банкроттыққа арыз беру негіздері', 'Основания для подачи заявления', 'Grounds for filing'),
      t('Үміткердің жағдайы', 'Сведения заявителя', 'Applicant facts'),
      t('Сәйкестігі', 'Оценка', 'Assessment'),
    ],
    widths: [5, 43, 25, 27],
    rows: rows.map((row, i) => [String(i + 1), ...row]),
  };
}

export function serviceTitles({ t }: Summary) {
  return [
    t('Стандарт', 'Стандарт', 'Standard'),
    t('Сүйемелдеу', 'Сопровождение', 'Support'),
    t('Кешенді жүргізу', 'Комплексное ведение', 'Full service'),
  ];
}
export function offerColumns(s: Summary) {
  return s.data.offersEnabled
    ? s.data.offers.flatMap((o, i) =>
      o.details.trim() ? [{ ...o, title: o.title.trim() || serviceTitles(s)[i] }] : []
    )
    : [];
}

// The third-page explanation identifies the agreements that change the result.
// The numbers refer to the full creditor schedule, even if it spans several sheets.
export function individualReview({ t, r, data }: Summary) {
  const timing = r.rows.flatMap((row, i) => {
    if (row.twelve !== 'no') return [];
    const date = printDate(row.anniversaryDate);
    return [
      '№' + (i + 1) + ' · ' + data.loans[i].name + ' — ' +
      t(
        'төлемсіз ' + row.months + ' толық ай өтті. Жаңа төлем немесе ұсталым болмаса, 12 ай ' + date +
          ' күні толады.',
        'полных месяцев без погашения — ' + row.months +
          '. Без новых платежей и удержаний 12 месяцев истекут ' + date + '.',
        row.months +
          ' full months without payment. With no subsequent payments or deductions the 12-month mark is ' +
          date + '.',
      ),
    ];
  });
  const check = r.rows.flatMap((row, i) => {
    if (!needsSettlement(data.loans[i]) || row.settlement === 'yes') return [];
    return [
      '№' + (i + 1) + ' · ' + data.loans[i].name + ' — ' + (row.settlement === 'no'
        ? t(
          'кешігу басталғаннан кейінгі алғашқы 12 айда реттеу немесе өндіріп алу шарасы көрсетілмеді.',
          'нет меры урегулирования или взыскания за первые 12 месяцев просрочки.',
          'no settlement or collection step within the first 12 months of arrears was reported.',
        )
        : t(
          'шарт күнін, кешігу басталған күнді және алғашқы шараны растайтын құжатты тексеріңіз.',
          'сверьте даты договора, просрочки и подтверждение первой меры.',
          'check the agreement, arrears date and record of the first measure.',
        )),
    ];
  });
  const items = [...timing, ...check];
  if (!items.length && r.complete && r.twelve === 'yes' && r.settlement === 'yes') {
    const relevant = data.loans.filter(needsSettlement).length;
    items.push(
      t(
        'Реттеу не өндіріп алу шараларын растауды қажет ететін шарттар саны — ',
        'Договоров с требованием подтвердить урегулирование или взыскание — ',
        'Agreements requiring settlement or collection evidence — ',
      ) + relevant + '. ' + (relevant
        ? t(
          'Жауаптарыңыз бойынша мерзім сақталған. Өтініштің, хабарламаның немесе жауап хаттың көшірмесін сақтаңыз.',
          'По вашим ответам срок соблюдён. Сохраните копии заявлений, уведомлений или ответов.',
          'Your dates or answers indicate timely action. Keep copies of the request, notice or reply.',
        )
        : t(
          'Қалған шарттарға бұл талап қолданылмайды.',
          'Для остальных договоров это требование не применяется.',
          'The other agreements are exempt from this condition.',
        )),
    );
  }
  return items;
}
// If the preparer has not supplied a commercial offer, provide useful case-specific
// preparation notes in the same three-column space, without inventing prices.
export function preparation(s: Summary) {
  const custom = offerColumns(s);
  if (custom.length) return custom;
  const { t, data: d, r } = s;
  return [
    {
      title: t('Берешекті растау', 'Подтверждение долга', 'Proof of debt'),
      details: t(
        'Кредиттік есепті және әр кредитордан берешек қалдығы туралы анықтама алыңыз. Әр шартты кестедегі сомамен салыстырыңыз.',
        'Запросите кредитный отчёт и справку об остатке долга у каждого кредитора. Сверьте суммы по договорам с таблицей.',
        'Get a credit report and each creditor’s balance statement. Reconcile every agreement with the schedule.',
      ),
      price: '',
    },
    {
      title: t('Төлемдер мен ұсталымдар', 'Платежи и удержания', 'Payments and deductions'),
      details: t(
        'Банк көшірмесінен соңғы төлемді табыңыз. Жалақыдан немесе шоттан ақша ұсталса, оның қай қарызды өтеуге кеткенін анықтаңыз.',
        'Найдите последний платёж в выписке. Проверьте, в счёт какого долга удерживали деньги из зарплаты или со счёта.',
        'Locate your last payment on a bank statement. Check which agreement received each payroll or account deduction.',
      ),
      price: '',
    },
    {
      title: t('Мүлік пен мәмілелер', 'Имущество и сделки', 'Assets and transfers'),
      details: d.sales === 'yes'
        ? t(
          'Иеліктен шыққан мүліктің шартын, төлем құжатын және түскен қаражаттың қайда жұмсалғанын растайтын құжатты дайындаңыз.',
          'Подготовьте договор отчуждения, подтверждение оплаты и документы о расходовании полученных средств.',
          'Prepare transfer agreements and records showing receipt and use of proceeds.',
        )
        : r.outside === 'yes' && r.five !== 'yes'
        ? t(
          'Өзіңізге тіркелген мүлік пен жұбайыңызбен ортақ үлестерді қайта тексеріңіз.',
          'Перепроверьте зарегистрированное имущество и общие доли супругов.',
          'Recheck registered property and joint marital interests.',
        )
        : t(
          'Мүлік пен ортақ үлестерді, кепілді және соңғы үш жылдағы мәмілелерді растайтын құжаттарды жинаңыз.',
          'Соберите сведения об имуществе, общих долях, залогах и сделках за три года.',
          'Gather records of assets, shared interests, pledges and transfers in the past three years.',
        ),
      price: '',
    },
  ];
}
