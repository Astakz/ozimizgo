import { clean, displayDate, validField } from '../creditRequest/letter';
import type { Copy, Draft, Kind } from './model';

export type CaseDetails = {
  reasons: string[];
  proofs: string[];
  costs: Record<string, string>;
  relationshipFrom: string;
  relationshipUntil: string;
  cancelledOn: string;
  cancelledRef: string;
};
export const emptyDetails = (): CaseDetails => ({
  reasons: [],
  proofs: [],
  costs: {},
  relationshipFrom: '',
  relationshipUntil: '',
  cancelledOn: '',
  cancelledRef: '',
});

type Entry = [id: string, label: string, sentence: string];
export function reasons(kind: Kind, t: Copy): Entry[] {
  if (kind === 'change')
    return [
      [
        'less',
        t('Табысым азайды', 'Снизился мой доход'),
        t(
          'Сот алимент мөлшерін белгілегеннен кейін табысым азайды.',
          'После установления размера алиментов судом мой доход уменьшился.',
        ),
      ],
      [
        'childCosts',
        t('Баланы асырау шығыны өсті', 'Выросли расходы на содержание детей'),
        t(
          'Алимент мөлшері белгіленгеннен бері баланы асырауға қажетті шығындар өсті.',
          'После назначения алиментов увеличились расходы на содержание детей.',
        ),
      ],
      [
        'care',
        t('Емделуге қосымша шығын қажет', 'Появились расходы на лечение'),
        t(
          'Емделуге қосымша қаражат қажет болып, материалдық жағдайым өзгерді.',
          'Моё материальное положение изменилось из-за дополнительных расходов на лечение.',
        ),
      ],
      [
        'dependants',
        t('Асырауымдағы адамдар көбейді', 'У меня стало больше иждивенцев'),
        t('Асырауымдағы адамдар саны көбейді.', 'Увеличилось число лиц на моём иждивении.'),
      ],
      [
        'orders',
        t('Бірнеше сот актісі бойынша төлеймін', 'Плачу по нескольким судебным актам'),
        t(
          'Бірнеше сот актісі бойынша алимент төлеймін. Барлық баланың мүддесін ескеруді сұраймын.',
          'Я выплачиваю алименты по нескольким судебным актам. Прошу учесть интересы всех детей.',
        ),
      ],
    ];
  if (kind === 'paternity')
    return [
      [
        'relationship',
        t('Жауапкермен қарым-қатынаста болдым', 'Мы состояли в отношениях'),
        t('Жауапкермен қарым-қатынаста болдым.', 'Мы с ответчиком состояли в отношениях.'),
      ],
      [
        'together',
        t('Бірге тұрып, ортақ шаруашылық жүргіздік', 'Мы жили вместе и вели общее хозяйство'),
        t(
          'Жауапкермен бірге тұрып, ортақ шаруашылық жүргіздік.',
          'Мы с ответчиком проживали вместе и вели общее хозяйство.',
        ),
      ],
      [
        'admitted',
        t('Әкелігін хатта мойындады', 'Признавал отцовство в переписке'),
        t(
          'Жауапкер хат алмасу кезінде өзінің әке екенін мойындады.',
          'В переписке ответчик признавал своё отцовство.',
        ),
      ],
      [
        'involved',
        t('Баланы тәрбиелеуге қатысты', 'Участвовал в воспитании'),
        t('Жауапкер бала тәрбиесіне қатысты.', 'Ответчик принимал участие в воспитании.'),
      ],
      [
        'refusal',
        t('Бірлескен өтініш беруден бас тартты', 'Отказался подать совместное заявление'),
        t(
          'Жауапкер әкелікті анықтау туралы бірлескен өтініш беруден бас тартты.',
          'Ответчик отказался подать совместное заявление об установлении отцовства.',
        ),
      ],
    ];
  if (kind === 'order')
    return [
      [
        'asked',
        t('Көмек сұрадым', 'Просьба о материальной помощи'),
        t(
          'Жауапкерден баланы асырауға қаражат беруді сұрадым.',
          'К ответчику поступала моя просьба о помощи в содержании ребёнка.',
        ),
      ],
      [
        'everyday',
        t('Күнделікті шығынды өзім төлеймін', 'Самостоятельно оплачиваю повседневные расходы'),
        t('Күнделікті шығындарды өзім өтеймін.', 'Повседневные расходы оплачиваю самостоятельно.'),
      ],
    ];
  return [
    [
      'cancelled',
      t('Сот бұйрығының күші жойылды', 'Судебный приказ отменён'),
      t(
        'Алимент өндіру туралы бұрынғы сот бұйрығының күші жойылды.',
        'Ранее вынесенный судебный приказ о взыскании алиментов отменён.',
      ),
    ],
    [
      'dispute',
      t('Төлем мөлшері жөнінде дау бар', 'Есть спор о размере выплат'),
      t(
        'Жауапкермен алимент мөлшері жөнінде келісімге келе алмадық.',
        'Между мной и ответчиком возник спор о размере алиментов.',
      ),
    ],
    [
      'unsteady',
      t('Жауапкердің табысы тұрақсыз', 'Доход ответчика нерегулярен'),
      t('Жауапкердің табысы тұрақсыз.', 'Доход ответчика нерегулярен.'),
    ],
    [
      'otherChildren',
      t('Жауапкер басқа балаларға да алимент төлейді', 'Ответчик платит алименты и на других детей'),
      t(
        'Маған белгілі деректер бойынша жауапкер басқа балаларға да алимент төлейді.',
        'По имеющимся у меня сведениям, ответчик выплачивает алименты и на других детей.',
      ),
    ],
    [
      'shortfall',
      t('Табыстан үлес баланың қажетіне жетпейді', 'Доли дохода недостаточно для нужд ребёнка'),
      t(
        'Менің есебім бойынша, тек табыс үлесімен төленетін алимент баланы асырауға жеткіліксіз.',
        'По моему расчёту, взыскание только доли дохода не обеспечит необходимых расходов на содержание ребёнка.',
      ),
    ],
  ];
}

export function proofs(kind: Kind, t: Copy): Record<string, string> {
  const list: Record<string, string> = {
    messages: t('хат алмасу', 'переписка'),
    bank: t('банк үзінділері', 'банковские выписки'),
    receipts: t('шығындарды растайтын түбіртектер', 'чеки на расходы'),
  };
  if (kind === 'paternity')
    Object.assign(list, {
      photos: t('бірлескен фотосуреттер', 'совместные фотографии'),
      home: t('бірге тұрғанымызды растайтын құжаттар', 'документы о совместном проживании'),
    });
  else if (kind === 'order') list.birth = t('туу туралы куәлік', 'свидетельство о рождении');
  else
    Object.assign(list, {
      income: t('табыс туралы анықтамалар', 'справки о доходах'),
      judgment: t('сот актілері', 'судебные акты'),
      family: t('отбасы құрамын растайтын құжаттар', 'документы о составе семьи'),
      medical: t('медициналық құжаттар', 'медицинские документы'),
    });
  return list;
}
export function expenseLabels(t: Copy): Record<string, string> {
  return {
    food: t('Тамақ', 'Питание'),
    clothes: t('Киім', 'Одежда'),
    study: t('Оқу, балабақша', 'Учёба, детский сад'),
    health: t('Денсаулық', 'Лечение'),
    travel: t('Жол ақысы', 'Транспорт'),
    other: t('Басқа шығындар', 'Прочие расходы'),
  };
}
const tenge = (n: number) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + ' тг';
function amount(raw: string) {
  const s = raw?.replace(/\s+/g, '') || '';
  return /^\d{1,10}$/.test(s) ? Number(s) : NaN;
}
export function expenses(d: Draft, t: Copy) {
  const items: string[] = [];
  let total = 0;
  let bad = false;
  if (d.kind !== 'order')
    for (const [key, label] of Object.entries(expenseLabels(t))) {
      const raw = d.costs[key];
      if (!raw?.trim()) continue;
      const n = amount(raw);
      if (!Number.isFinite(n)) {
        bad = true;
        continue;
      }
      if (n > 0) {
        items.push(label + ' — ' + tenge(n));
        total += n;
      }
    }
  const subtotal = tenge(total);
  const text =
    total && !bad
      ? t('Ай сайынғы шығындар есебі. ', 'Расчёт ежемесячных расходов. ') +
        items.join('. ') +
        t('. Барлығы — ', '. Всего — ') +
        subtotal +
        '.'
      : '';
  return { total, subtotal, text, bad };
}
export function availableReasons(d: Draft, t: Copy) {
  return reasons(d.kind, t).filter(
    ([key]) => !(key === 'orders' && d.role !== 'payer') && !(key === 'shortfall' && d.payment === 'share'),
  );
}
export function narrative(d: Draft, t: Copy) {
  const selected = availableReasons(d, t).filter(([key]) => d.reasons.includes(key));
  const has = (id: string) => selected.some(([key]) => key === id);
  const sentences = selected.map(([, , sentence]) => sentence);
  if (has('cancelled')) {
    const ref = clean(d.cancelledRef).replace(/^№\s*/, '');
    const info = [d.cancelledOn && displayDate(d.cancelledOn), ref && '№ ' + ref].filter(Boolean).join(', ');
    if (info) sentences.push(t('Күшін жою туралы ұйғарым', 'Определение об отмене') + ' — ' + info + '.');
  }
  if (has('relationship') && d.relationshipFrom) {
    sentences.push(
      t('Қарым-қатынас басталған күн', 'Дата начала отношений') +
        ' — ' +
        displayDate(d.relationshipFrom) +
        '.',
    );
    if (d.relationshipUntil)
      sentences.push(
        t('Қарым-қатынас аяқталған күн', 'Дата окончания отношений') +
          ' — ' +
          displayDate(d.relationshipUntil) +
          '.',
      );
  }
  const evidence = Object.entries(proofs(d.kind, t))
    .filter(([k]) => d.proofs.includes(k))
    .map(([, label]) => label);
  const calc = expenses(d, t);
  return {
    facts: sentences.join(' '),
    proof: evidence.length
      ? t('Дәлел ретінде келесі материалдарға сүйенемін — ', 'Доказательства указанных обстоятельств — ') +
        evidence.join(', ') +
        '.'
      : '',
    calc,
  };
}

export function checkNarrative(d: Draft, t: Copy) {
  const { facts, proof, calc } = narrative(d, t);
  const dateOk = (v: string) => !v || (validField('date', v) && v <= d.date);
  if (d.kind === 'claim' && d.reasons.includes('cancelled') && !dateOk(d.cancelledOn))
    return t('Ұйғарым күнін тексеріңіз.', 'Проверьте дату определения.');
  if (
    d.kind === 'paternity' &&
    d.reasons.includes('relationship') &&
    (!dateOk(d.relationshipFrom) ||
      !dateOk(d.relationshipUntil) ||
      (d.relationshipUntil && (!d.relationshipFrom || d.relationshipFrom > d.relationshipUntil)))
  )
    return t('Қарым-қатынас кезеңін тексеріңіз.', 'Проверьте даты начала и окончания отношений.');
  if (calc.bad)
    return t('Шығынды теңгемен, бүтін санмен енгізіңіз.', 'Укажите расходы целым числом в тенге.');
  if (d.kind !== 'change' && d.support === 'other' && !clean(d.facts))
    return t(
      'Материалдық көмек туралы қысқаша жазыңыз.',
      'Кратко опишите, как поступает материальная помощь.',
    );
  if (d.kind === 'order') return '';
  if (!facts && !clean(d.facts))
    return t(
      'Жағдайыңызға сай тармақты таңдаңыз немесе өз сөзіңізбен жазыңыз.',
      'Выберите подходящее обстоятельство или опишите своё.',
    );
  if (!proof && !clean(d.evidence) && !(d.kind === 'paternity' && clean(d.witnesses)))
    return t(
      'Дәлел түрін белгілеңіз немесе өзіңіз көрсетіңіз.',
      'Выберите вид доказательств или укажите свой.',
    );
  return '';
}
