import {
  type Answer,
  assess,
  type Debt,
  type FileData,
  needsSettlement,
  printDate,
  tenge,
} from './assessment';
export type Lang = 'kk' | 'ru' | 'en';
export const say = (lang: Lang) => (k: string, r: string, e: string) =>
  lang === 'kk' ? k : lang === 'ru' ? r : e;
export const law = 'https://adilet.zan.kz/kaz/docs/Z2200000178';
export const budget = (day: string) =>
  day.startsWith('2027')
    ? 'https://www.gov.kz/org/bko-karzhy/press/news/details/1340107?lang=ru'
    : 'https://adilet.zan.kz/kaz/docs/Z2500000239';
export function labels(lang: Lang) {
  const t = say(lang);
  return {
    name: t('Банкроттықты талдау', 'Анализ банкротства', 'Bankruptcy assessment'),
    client: t('Клиент', 'Клиент', 'Client'),
    author: t('Дайындаған', 'Подготовил(а)', 'Prepared by'),
    contact: t('Байланыс', 'Контакты', 'Contact'),
    date: t('Есеп күні', 'Дата отчёта', 'Report date'),
    sum: t('Жалпы берешек', 'Общая задолженность', 'Total debt'),
    court: t('Сот арқылы банкроттық', 'Судебное банкротство', 'Judicial bankruptcy'),
    outside: t('Соттан тыс банкроттық', 'Внесудебное банкротство', 'Out-of-court bankruptcy'),
    recovery: t(
      'Төлем қабілеттілігін қалпына келтіру',
      'Восстановление платёжеспособности',
      'Solvency rehabilitation',
    ),
    decision: {
      yes: t('Сай келеді', 'Соответствует', 'Meets criteria'),
      no: t('Сай келмейді', 'Не соответствует', 'Does not meet criteria'),
      unknown: t('Нақтылау қажет', 'Нужно уточнить', 'Needs review'),
    },
    choice: {
      yes: t('Иә', 'Да', 'Yes'),
      no: t('Жоқ', 'Нет', 'No'),
      unknown: t('Белгісіз', 'Неизвестно', 'Unknown'),
    },
    exempt: t('Талап етілмейді', 'Не требуется', 'Exempt'),
    types: {
      unknown: t('Түрі белгісіз', 'Тип неизвестен', 'Unknown type'),
      bank: t('Банк', 'Банк', 'Bank'),
      mfo: t('Микроқаржы ұйымы', 'Микрофинансовая организация', 'Microfinance institution'),
      collection: t('Коллекторлық агенттік', 'Коллекторское агентство', 'Collection agency'),
      exception: t(
        'Ерекше кредитор · 1-бап, 11) т., 2-бөлік',
        'Особый кредитор · ст. 1, пп. 11), ч. 2',
        'Special creditor · Art. 1(11), part 2',
      ),
      pawn: t('Ломбард', 'Ломбард', 'Pawnshop'),
      other: t(
        'Өзге кредитор, соның ішінде жеке тұлға',
        'Иной кредитор, в т. ч. частное лицо',
        'Other creditor, including a private person',
      ),
    },
    steps: [
      t('Клиент', 'Клиент', 'Client'),
      t('Қарыздар', 'Долги', 'Debts'),
      t('Мүлік пен табыс', 'Имущество и доход', 'Assets and income'),
      t('Қорытынды', 'Итог', 'Results'),
    ],
    preliminary: t('Алдын ала қорытынды', 'Предварительный вывод', 'Preliminary result'),
    warning: t(
      'Есеп енгізілген мәліметтерге негізделеді. Мемлекеттік тізілімдер тексерілген жоқ. Түпкілікті шешімді уәкілетті орган немесе сот қабылдайды.',
      'Расчёт основан на введённых данных без проверки государственных реестров. Решение принимает уполномоченный орган или суд.',
      'Based on the supplied information without access to public registers. The competent authority or court makes the final decision.',
    ),
    titleCheck: t('Сәйкестік шарттары', 'Проверка условий', 'Eligibility checks'),
    details: t('Клиент туралы мәліметтер', 'Сведения о клиенте', 'Client details'),
    loans: t('Кредиторлар тізімі', 'Реестр кредиторов', 'Creditor schedule'),
    next: t('Келесі қадамдар', 'Следующие шаги', 'Next steps'),
    file: t('PDF жүктеу', 'Скачать PDF', 'Download PDF'),
    extra: t('Қосымша ескертпе', 'Комментарий', 'Additional note'),
    contract: t('Шарт күні', 'Дата договора', 'Agreement date'),
    since: t(
      'Соңғы төлем күні (1 АЕК-тен жоғары)',
      'Последний платёж свыше 1 МРП',
      'Last payment above one MCI',
    ),
    settlement: t('Реттеу немесе өндіріп алу', 'Урегулирование или взыскание', 'Settlement or collection'),
    secured: t('Кепіл', 'Залог', 'Collateral'),
    enforcement: t('Өндіріп алу барысы', 'Ход взыскания', 'Collection status'),
    note: t(
      'Банкроттық деп тану барлық міндеттемені тоқтатпайды. Алимент пен өмірге немесе денсаулыққа келтірілген зиянды өтеу сияқты міндеттемелерді бөлек тексеріңіз.',
      'Банкротство не прекращает все обязательства. Отдельно проверьте алименты и возмещение вреда жизни или здоровью.',
      'Bankruptcy does not discharge every debt. Check maintenance and compensation for harm to life or health separately.',
    ),
    law: t(
      'ҚР №178-VII Заңы · 1, 3, 5, 6, 14-баптар',
      'Закон РК №178-VII · ст. 1, 3, 5, 6, 14',
      'RK Law No. 178-VII · Arts. 1, 3, 5, 6, 14',
    ),
    threshold: t('1 600 АЕК шегі', 'Порог 1 600 МРП', '1,600 MCI limit'),
    rates: t('АЕК дереккөзі', 'Источник МРП', 'MCI source'),
    disclaimer: t(
      'Бұл қорытынды сот шешімін алмастырмайды.',
      'Это заключение не заменяет решение суда.',
      'This assessment is not a court decision.',
    ),
  };
}
export function report(data: FileData, day: string, lang: Lang) {
  const t = say(lang), l = labels(lang), r = assess(data, day);
  const missing = t('Мәліметті нақтылаңыз', 'Уточните сведения', 'Clarify the data');
  const rows = (pairs: [string, string][]) => pairs.filter(([, v]) => v.trim());
  const notes = rows([
    [t('Мүлік туралы мәлімет', 'Об имуществе', 'Property notes'), data.property !== 'no' ? data.assets : ''],
    [t('Мәміле туралы мәлімет', 'О сделках', 'Transfer notes'), data.sales !== 'no' ? data.transfers : ''],
    [
      t('Дебиторлар туралы мәлімет', 'О дебиторах', 'Debtor notes'),
      data.receivableStatus !== 'no' ? data.debtors : '',
    ],
    [l.extra, data.remarks],
  ]);
  const limit = r.threshold ? tenge(r.threshold) : missing;
  const noDebt = t(
    'Кредиторлар мен сомаларды толық растаңыз.',
    'Подтвердите все суммы и список кредиторов.',
    'Confirm all creditors and balances.',
  );
  const issues: string[] = [];
  if (!r.complete) {
    issues.push(
      !r.reconciled
        ? t(
          'Жиынтық сома шарттармен сәйкес емес.',
          'Итог не совпадает с суммой договоров.',
          'The totals do not match.',
        ) + (r.discrepancy === null
          ? ''
          : ' ' + t('Айырма', 'Разница', 'Difference') + ' ' + tenge(Math.abs(r.discrepancy)) + '.')
        : !r.rate
        ? t(
          'Ағымдағы жылдың АЕК мөлшерін жаңарту қажет.',
          'Обновите МРП на текущий год.',
          'Update the current year’s MCI.',
        )
        : noDebt,
    );
  }
  if (r.scope !== 'yes') {
    issues.push(
      t(
        'Азаматтықты, ЖК тіркеуін және төлем қабілетсіздігін нақтылаңыз.',
        'Уточните гражданство, статус ИП и неплатёжеспособность.',
        'Check citizenship, sole trader status and inability to pay.',
      ),
    );
  }
  if (data.prior !== 'no') {
    issues.push(
      t(
        'Алдыңғы банкроттықтың аяқталған күнін және жеті жылдық мерзімді тексеріңіз.',
        'Проверьте дату завершения прежнего банкротства и семилетний срок.',
        'Check the previous bankruptcy date and seven-year restriction.',
      ),
    );
  }
  if (data.property === 'unknown') {
    issues.push(
      t(
        'Жеке және ортақ мүлік туралы анықтамалар алыңыз.',
        'Запросите сведения о личном и общем имуществе.',
        'Obtain records of personal and joint assets.',
      ),
    );
  }
  if (data.sales === 'yes') {
    issues.push(
      t(
        'Соңғы үш жылдағы мәмілелерді растайтын құжаттарды жинаңыз. Мәміленің өзі автоматты бас тарту себебі емес.',
        'Соберите документы по сделкам за три года. Наличие сделки само по себе не означает отказ.',
        'Gather records of transfers in the past three years. A transfer does not automatically disqualify you.',
      ),
    );
  }
  if (r.twelve !== 'yes' && data.aid === 'unknown') {
    issues.push(
      t(
        'Алдыңғы алты айдағы АӘК мәртебесін тексеріңіз.',
        'Уточните получение АСП за предыдущие шесть месяцев.',
        'Check social assistance for the prior six months.',
      ),
    );
  }
  const flags = (fn: (x: typeof r.rows[number]) => boolean) =>
    r.rows.flatMap((x, i) => fn(x) ? ['№' + (i + 1)] : []).join(', ');
  for (
    const [msg, idx] of [
      [
        t('Кредитор түрін нақтылаңыз', 'Уточните вид кредитора', 'Confirm creditor type'),
        flags((x) => x.eligible === 'unknown'),
      ],
      [
        t('Соңғы төлем күнін тексеріңіз', 'Уточните дату последнего платежа', 'Verify last payment'),
        flags((x) => x.twelve === 'unknown'),
      ],
      [
        t(
          'Шарт пен реттеу шараларын тексеріңіз',
          'Проверьте договор и меры урегулирования',
          'Verify agreement and collection steps',
        ),
        flags((x) => x.settlement !== 'yes' && r.outside !== 'yes'),
      ],
    ]
  ) if (idx) issues.push(msg + ' · ' + idx);
  if (data.business === 'yes') {
    issues.push(
      t(
        'ЖК қарыздарының шарттарын және кәсіпкерлік мәртебенің тоқтағанын тексеріңіз.',
        'Сверьте договоры по долгам ИП и дату снятия с регистрации.',
        'Verify business loan contracts and deregistration.',
      ),
    );
  }
  if (data.participant === 'yes') {
    issues.push(
      t(
        'Заңды тұлғадағы үлесті мүлік тізімдемесімен салыстырыңыз.',
        'Сверьте долю в организации с описью имущества.',
        'Verify ownership interests against the inventory.',
      ),
    );
  }
  if (data.receivableStatus === 'yes') {
    issues.push(
      t(
        'Дебиторлардан талап ету құқықтары мен олардың құнын құжатпен растаңыз.',
        'Подтвердите права требования к дебиторам и их стоимость.',
        'Document receivables and their value.',
      ),
    );
  }
  r.rows.forEach((row, i) => {
    if (row.twelve === 'no') {
      issues.push(
        '№' + (i + 1) + ' · ' + data.loans[i].name + ' · ' +
          t(
            'Төлем болмаса, 12 ай толатын күн',
            'Без новых погашений 12 месяцев истекут',
            '12 months without further repayment on',
          ) + ' ' + printDate(row.anniversaryDate) + '.',
      );
    }
  });
  const reasons = (items: string[]) => items.filter(Boolean).join(' · ');
  const blocked = !r.complete || r.scope !== 'yes' ? issues[0] : '';
  const prior = r.noPrior !== 'yes' ? t('7 жылдық мерзім', 'Срок 7 лет', '7-year period') : '';
  const wait = r.twelve !== 'yes' ? t('12 айлық мерзім', 'Срок 12 месяцев', '12-month period') : '';
  const settle = r.settlement !== 'yes'
    ? t('Реттеу шаралары', 'Меры урегулирования', 'Settlement measures')
    : '';
  const outReason = blocked ||
    (r.outside === 'yes'
      ? r.five === 'yes'
        ? t(
          'Барлық міндеттеме бойынша бес жылдан ұзақ мерзімге арналған ерекшелік.',
          'Исключение для всех долгов сроком более пяти лет.',
          'Exception for all debts over five years.',
        )
        : r.twelve !== 'yes'
        ? t(
          'АӘК ерекшелігі 12 айлық шартты алмастырады.',
          'По АСП действует исключение из правила 12 месяцев.',
          'Social assistance exception to 12 months.',
        )
        : t(
          'Қарыз шектен аспайды. Мүлік жоқ, өзге шарттар орындалған.',
          'Сумма в пределах порога. Имущества нет, остальные условия выполнены.',
          'Within the limit, no assets, other conditions met.',
        )
      : reasons([
        r.financial === 'no'
          ? t('Өзге кредитор бар', 'Есть иной кредитор', 'Other creditor present')
          : r.financial === 'unknown'
          ? t('Кредитор түрі белгісіз', 'Тип кредитора неизвестен', 'Unknown creditor type')
          : '',
        r.small === 'no'
          ? t('Берешек ' + limit + ' шегінен асады', 'Долг превышает порог ' + limit, 'Debt exceeds ' + limit)
          : r.small === 'unknown'
          ? missing
          : '',
        data.property === 'yes'
          ? t('Жеке не ортақ мүлік бар', 'Есть имущество', 'Property present')
          : data.property === 'unknown'
          ? t('Мүлік белгісіз', 'Неизвестно об имуществе', 'Assets unknown')
          : '',
        data.aid === 'yes' ? '' : wait,
        settle,
        prior,
        r.five === 'unknown' ? t('5 жылдық ерекшелік', 'Исключение по 5 годам', '5-year exception') : '',
      ]));
  const courtReason = blocked ||
    (r.court === 'yes'
      ? r.financial === 'no'
        ? t(
          'Өзге кредитор бар. Қалған шарттар орындалды.',
          'Есть иной кредитор. Остальные условия выполнены.',
          'Other creditor present. Other conditions met.',
        )
        : r.small === 'no'
        ? t(
          'Берешек шектен ' + tenge(r.debt! - r.threshold!) + ' артық. Қалған шарттар орындалды.',
          'Долг выше порога на ' + tenge(r.debt! - r.threshold!) + '. Остальные условия выполнены.',
          'Debt exceeds the limit by ' + tenge(r.debt! - r.threshold!) + '. Other conditions met.',
        )
        : t(
          'Мүлік бар, сондықтан сома шегі қолданылмайды.',
          'При наличии имущества порог суммы не применяется.',
          'The asset condition removes the amount threshold.',
        )
      : reasons([
        r.courtGround === 'no'
          ? t(
            'Қарыз шектен аспайды, мүлік пен өзге кредитор жоқ',
            'Сумма в пределах порога, нет имущества и иных кредиторов',
            'Within the limit, no property or other creditors',
          )
          : r.courtGround === 'unknown'
          ? missing
          : '',
        wait,
        settle,
        prior,
      ]));
  const recoveryReason = blocked ||
    (r.recovery === 'yes'
      ? r.surplus === 'yes'
        ? t(
          'Мүлік құны міндеттемелерден асады.',
          'Стоимость имущества превышает обязательства.',
          'Assets exceed obligations.',
        )
        : t('Тұрақты табыс көрсетілген.', 'Указан стабильный доход.', 'Stable income reported.')
      : r.recovery === 'no'
      ? t(
        'Тұрақты табыс жоқ, мүлік құны қарыздан аспайды.',
        'Нет стабильного дохода, имущество не превышает долг.',
        'No stable income and assets do not exceed debt.',
      )
      : t(
        'Тұрақты табыс немесе барлық міндеттемеден асатын мүлік құны.',
        'Стабильный доход или имущество дороже всех обязательств.',
        'Stable income or asset value exceeding all obligations.',
      ));
  const paths: [string, Answer, string][] = [[l.outside, r.outside, outReason], [
    l.court,
    r.court,
    courtReason,
  ], [l.recovery, r.recovery, recoveryReason]];
  const target = [r.outside === 'yes' ? l.outside : '', r.court === 'yes' ? l.court : ''].filter(Boolean)
    .join(' · ');
  const actions = [...issues];
  if (r.outside === 'yes') {
    actions.push(
      t(
        'Кредиттік есепті салыстырыңыз. eGov немесе ХҚКО арқылы өтініш беру тәртібін және жұбайыңыздың келісімі қажет пе екенін тексеріңіз.',
        'Сверьте кредитный отчёт, порядок обращения через eGov или ЦОН и необходимость согласия супруга.',
        'Verify the credit report, eGov or public centre procedures and spouse consent if applicable.',
      ),
    );
  }
  if (r.court === 'yes') {
    actions.push(
      t(
        'Сотқа жүгіну үшін кредиторлар мен дебиторлардың тізімін, берешек дәлелдерін және мүлік тізімдемесін дайындаңыз.',
        'Для обращения в суд подготовьте списки кредиторов и дебиторов, подтверждения долгов и опись имущества.',
        'For court filing, prepare creditor and debtor lists, proof of debt and an inventory of assets.',
      ),
    );
  }
  if (r.recovery === 'yes') {
    actions.push(
      t(
        'Төлем қабілеттілігін қалпына келтіру үшін айлық бюджет пен төлем жоспарын есептеңіз.',
        'Рассчитайте бюджет и план погашения для восстановления платёжеспособности.',
        'Prepare a monthly budget and repayment plan for rehabilitation.',
      ),
    );
  }
  if (r.overall === 'no' || !actions.length) {
    actions.push(
      t(
        'Орындалмаған шарттарды заңгермен талқылап, кредитормен берешекті қайта құрылымдау жолын қараңыз.',
        'Обсудите невыполненные условия с юристом и возможность реструктуризации с кредитором.',
        'Review unmet conditions with a lawyer and ask creditors about restructuring.',
      ),
    );
  }
  return { t, l, r, notes, paths, actions, target, limit, day, lang, data };
}
export type Summary = ReturnType<typeof report>;
export const settlementText = (d: Debt, s: Summary, i: number) =>
  !needsSettlement(d) && d.kind !== 'unknown' ? s.l.exempt : s.l.choice[s.r.rows[i].settlement];
