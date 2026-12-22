import { clean, todayAlmaty, validField } from '../creditRequest/letter';

export type Language = 'kk' | 'ru';
export const translate = (lang: Language) => (kk: string, ru: string) => (lang === 'kk' ? kk : ru);
export type Copy = ReturnType<typeof translate>;
export const kinds = ['order', 'claim', 'change', 'paternity'] as const;
export type Kind = (typeof kinds)[number];
export const styles = ['standard', 'classic', 'modern'] as const;
export type Style = (typeof styles)[number];
export const choices = (t: Copy) => ({
  order: [
    t('Сот бұйрығын алу', 'Получить судебный приказ'),
    t(
      'Ата-анасы анық, дау жоқ. Алиментті табыстың үлесімен сұраймын.',
      'Родители установлены, спора нет. Нужна доля дохода на ребёнка.',
    ),
  ],
  claim: [
    t('Алимент өндіру', 'Взыскать алименты'),
    t(
      'Дау бар, сот бұйрығының күші жойылды немесе тұрақты сома қажет.',
      'Есть спор, приказ отменён или нужна твёрдая сумма.',
    ),
  ],
  change: [
    t('Алимент мөлшерін өзгерту', 'Изменить размер алиментов'),
    t(
      'Сот белгілеген төлемді көбейткім немесе азайтқым келеді.',
      'Хочу увеличить или уменьшить выплаты, назначенные судом.',
    ),
  ],
  paternity: [
    t('Әкелікті анықтау және алимент өндіру', 'Установить отцовство и взыскать алименты'),
    t(
      'Әкелік заң жүзінде анықталмаған. Екі талапты бірге беремін.',
      'Отцовство ещё не установлено. Оба требования в одном иске.',
    ),
  ],
});
export function makePerson() {
  return { name: '', dob: '', iin: '', address: '', phone: '', email: '', birthplace: '', work: '' };
}
export type Person = ReturnType<typeof makePerson>;
export const makeChild = () => ({ name: '', dob: '' });
export function makeCase() {
  return {
    other: makePerson(),
    children: [makeChild()],
    court: '',
    date: '',
    ref: '',
    current: '',
    target: '',
  };
}
export type Case = ReturnType<typeof makeCase>;
export type Draft = {
  kind: Kind;
  court: string;
  date: string;
  self: Person;
  cases: Case[];
  marriage: 'none' | 'married' | 'divorced' | '';
  marriedOn: string;
  divorcedOn: string;
  support: 'none' | 'irregular' | 'other' | '';
  payment: 'share' | 'fixed' | 'mixed';
  amount: string;
  direction: 'adjust' | 'up' | 'down';
  role: 'payer' | 'recipient';
  facts: string;
  evidence: string;
  extra: string;
  witnesses: string;
  dna: boolean;
  confirmed: boolean;
  files: string[];
  additionalFiles: string;
  thirdParties: string;
  price: string;
};
export function initial(kind: Kind): Draft {
  return {
    kind,
    court: '',
    date: todayAlmaty(),
    self: makePerson(),
    cases: [makeCase()],
    marriage: '',
    marriedOn: '',
    divorcedOn: '',
    support: '',
    payment: 'share',
    amount: '',
    direction: 'adjust',
    role: 'recipient',
    facts: '',
    evidence: '',
    extra: '',
    witnesses: '',
    dna: false,
    confirmed: false,
    files: [],
    additionalFiles: '',
    thirdParties: '',
    price: '',
  };
}
export const documents = (kind: Kind, t: Copy) => {
  const list: Record<string, string> = {
    birth: t('Балалардың туу туралы куәліктері', 'Свидетельства о рождении детей'),
    home: t('Балалардың тұрғылықты жерін растайтын құжат', 'Подтверждение места жительства детей'),
    marriage: t('Неке қию немесе некені бұзу туралы құжат', 'Документ о заключении или расторжении брака'),
    id: t('Жеке куәліктің көшірмесі', 'Копия удостоверения личности'),
  };
  if (kind === 'change')
    list.orders = t('Алимент туралы бұрынғы сот актілері', 'Прежние судебные акты об алиментах');
  if (kind === 'claim')
    list.cancel = t('Сот бұйрығының күшін жою туралы ұйғарым', 'Определение об отмене судебного приказа');
  if (kind === 'paternity')
    list.proof = t(
      'Хаттар, фотосуреттер немесе аударым түбіртектері',
      'Переписка, фотографии или квитанции о переводах',
    );
  if (kind !== 'order')
    Object.assign(list, {
      wages: t('Табыс туралы құжаттар', 'Документы о доходах'),
      costs: t('Шығындар есебі және түбіртектер', 'Расчёт расходов и чеки'),
      copies: t('Іске қатысушыларға арналған көшірмелер', 'Копии для участников дела'),
      fee: t(
        'Мемлекеттік бажды төлеу немесе жеңілдік туралы құжат',
        'Документ об уплате госпошлины или льготе',
      ),
    });
  return list;
};
export const portion = (count: number) => (count === 1 ? '1/4' : count === 2 ? '1/3' : '1/2');
export const isMinor = (dob: string, date: string) => {
  if (!validField('date', dob) || !validField('date', date) || dob > date) return false;
  const years = Number(date.slice(0, 4)) - Number(dob.slice(0, 4));
  return years < 18 || (years === 18 && date.slice(5) < dob.slice(5));
};
export function prerequisite(kind: Kind, t: Copy) {
  switch (kind) {
    case 'order':
      return t(
        'Балалар менімен тұрады. Ата-анасы анық, алимент туралы келісім, дау және үшінші тұлғаларды тарту қажеттілігі жоқ. Өткен кезеңге төлем сұрамаймын.',
        'Дети живут со мной. Родительство установлено, соглашения об алиментах и спора нет. Привлекать третьих лиц и взыскивать за прошлое время не нужно.',
      );
    case 'claim':
      return t(
        'Балалар менімен тұрады. Ата-анасы анық. Осы төлем бойынша қолданыстағы келісім немесе сот актісі жоқ.',
        'Дети живут со мной. Родительство установлено. По этим выплатам нет действующего соглашения или судебного акта.',
      );
    case 'change':
      return t(
        'Алимент мөлшерін сот белгіледі. Материалдық немесе отбасылық жағдай өзгерді.',
        'Размер установлен судом. Изменилось материальное или семейное положение.',
      );
    case 'paternity':
      return t(
        'Балалар менімен тұрады. Болжамды әке тірі. Басқа адамның әкелігі заң жүзінде бекітілмеген.',
        'Дети живут со мной. Предполагаемый отец жив. Отцовство другого лица юридически не установлено.',
      );
  }
}
export function validate(data: Draft, t: Copy, stage: 'people' | 'facts') {
  const { kind, cases, date } = data;
  const edit = kind === 'change';
  if (stage === 'people') {
    if (!validField('date', date) || date > todayAlmaty() || !clean(data.court))
      return t('Сот атауы мен күнін тексеріңіз.', 'Проверьте название суда и дату.');
    for (const person of [data.self, ...cases.map((c) => c.other)]) {
      if (!clean(person.name) || !clean(person.address))
        return t('Аты-жөнін және мекенжайын толтырыңыз.', 'Укажите ФИО и адрес каждой стороны.');
      if (person.iin && !validField('iin', person.iin))
        return t('ЖСН 12 цифрдан тұруы керек.', 'В ИИН должно быть 12 цифр.');
      if (person.dob && (!validField('date', person.dob) || person.dob > date))
        return t('Туған күнін тексеріңіз.', 'Проверьте дату рождения.');
    }
    if (!validField('iin', data.self.iin) || !data.self.dob)
      return t('ЖСН мен туған күніңізді көрсетіңіз.', 'Укажите свой ИИН и дату рождения.');
    if (kind === 'order' && !cases[0].other.dob)
      return t('Жауапкердің туған күнін енгізіңіз.', 'Укажите дату рождения ответчика.');
    for (const item of cases) {
      if (!item.children.length || item.children.some((c) => !clean(c.name) || !isMinor(c.dob, date)))
        return t(
          'Әр баланың деректерін тексеріңіз. Бұл үлгілер 18 жасқа толмаған балаларға арналған.',
          'Проверьте данные каждого ребёнка. Эти формы предназначены для детей до 18 лет.',
        );
      if (
        edit &&
        (!clean(item.court) ||
          !validField('date', item.date) ||
          item.date > date ||
          item.children.some((c) => c.dob > item.date) ||
          !clean(item.current) ||
          !clean(item.target) ||
          clean(item.current) === clean(item.target))
      )
        return t(
          'Сот актісінің күні мен атауын, бұрынғы және жаңа мөлшерді тексеріңіз.',
          'Проверьте дату и суд по прежнему акту. Укажите разные текущий и новый размеры.',
        );
    }
  } else {
    if (!data.confirmed)
      return t('Үлгінің жағдайыңызға сай екенін растаңыз.', 'Подтвердите, что условия шаблона подходят.');
    if (
      !edit &&
      data.marriage &&
      data.marriage !== 'none' &&
      (data.marriedOn > date ||
        (data.marriage === 'divorced' &&
          data.divorcedOn &&
          (data.divorcedOn < data.marriedOn || data.divorcedOn > date)))
    )
      return t('Неке күндерін тексеріңіз.', 'Проверьте даты брака и развода.');
    if (!edit && !data.support)
      return t(
        'Балаларға қалай көмек көрсетілетінін таңдаңыз.',
        'Выберите, как предоставляется помощь детям.',
      );
    if ((kind !== 'order' || data.support === 'other') && !clean(data.facts))
      return t('Істің мән-жайын жазыңыз.', 'Опишите обстоятельства дела.');
    if (kind !== 'order' && !clean(data.evidence))
      return t('Дәлелдеріңізді көрсетіңіз.', 'Укажите доказательства.');
    if (
      ['claim', 'paternity'].includes(kind) &&
      data.payment !== 'share' &&
      !/^(?!0+(?:[.,]0+)?$)\d{1,6}(?:[.,]\d{1,2})?$/.test(data.amount)
    )
      return t(
        'Бір балаға нөлден үлкен АЕК санын жазыңыз.',
        'Укажите положительное число МРП на одного ребёнка.',
      );
  }
  return '';
}
