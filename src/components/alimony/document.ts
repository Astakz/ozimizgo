import { narrative } from './narrative';
import { clean, displayDate } from '../creditRequest/letter';
import {
  documents,
  portion,
  translate,
  initial,
  type Kind,
  type Draft,
  type Language,
  type Person,
  type Copy,
} from './model';

export const subjects = (t: Copy) => ({
  order: t(
    'Алимент өндіру жөнінде сот бұйрығын шығару туралы',
    'о вынесении судебного приказа о взыскании алиментов',
  ),
  claim: t('Алимент өндіру туралы', 'о взыскании алиментов'),
  change: t('Алимент мөлшерін өзгерту туралы', 'об изменении размера алиментов'),
  paternity: t(
    'Әкелікті анықтау және алимент өндіру туралы',
    'об установлении отцовства и взыскании алиментов',
  ),
});

function share(count: number, t: Copy) {
  const fraction = portion(count);
  const income = t('жалақысының және (немесе) өзге де табысының', 'заработка и (или) иного дохода');
  const main = t(income + ' ' + fraction + ' бөлігі', fraction + ' ' + income);
  if (count === 1) return main;
  return [
    main,
    ...(count >= 3
      ? [
          t(
            'кәмелетке толмаған екі бала қалғанда 1/3 бөлігі',
            'когда останутся двое несовершеннолетних детей — 1/3',
          ),
        ]
      : []),
    t('бір бала қалғанда 1/4 бөлігі', 'когда останется один несовершеннолетний ребёнок — 1/4'),
  ].join(', ');
}

export function requestAmount(d: Draft, t: Copy) {
  if (d.kind === 'change') return '';
  const part = share(d.cases[0].children.length, t);
  if (d.kind === 'order' || d.payment === 'share') return part;
  const n = d.amount.replace('.', ',') || '____';
  const fixed = t(
    'әр балаға ' + n + ' АЕК мөлшеріндегі тұрақты сома',
    'твёрдая сумма в размере ' + n + ' МРП на каждого ребёнка',
  );
  return d.payment === 'fixed' ? fixed : part + t(' және ', ' и ') + fixed;
}

const line = '________________________';
const short = '____________';
export function buildDocument(input: Draft, language: Language, blank = false) {
  const { kind } = input;
  // A printable blank never inherits personal data, even if the user reopens it from a filled form.
  const d = blank ? initial(kind) : input;
  const t = translate(language);
  const order = kind === 'order',
    change = kind === 'change',
    paternity = kind === 'paternity';
  const date = (v: string) => (v ? displayDate(v) : '__.__.____');
  const other = t('Жауапкер', 'Ответчик');
  const me = t('Талап қоюшы', 'Истец');
  function person(p: Person, role: string) {
    const identity = [role + ' — ' + (clean(p.name) || line)];
    if (p.dob || blank) identity.push(t('Туған күні', 'Дата рождения') + ' ' + date(p.dob));
    if (p.iin || blank) identity.push(t('ЖСН ', 'ИИН ') + (p.iin || short));
    return [
      identity[0],
      identity.slice(1).join(', '),
      t('Мекенжайы', 'Адрес') + ' — ' + (clean(p.address) || line),
      blank || p.phone || p.email
        ? [blank ? 'Тел. ' + short : '', clean(p.phone), clean(p.email), blank ? 'Email ' + short : '']
            .filter(Boolean)
            .join(', ')
        : '',
      p.birthplace ? t('Туған жері', 'Место рождения') + ' — ' + clean(p.birthplace) : '',
      p.work ? t('Жұмыс орны', 'Место работы') + ' — ' + clean(p.work) : '',
    ].filter(Boolean);
  }
  const cases = change ? d.cases : d.cases.slice(0, 1);
  const groups = [
    person(d.self, me),
    ...cases.map((item, i) => person(item.other, other + (cases.length > 1 ? ' ' + (i + 1) : ''))),
  ];
  if (!order && clean(d.thirdParties))
    groups.push([t('Үшінші тұлғалар', 'Третьи лица') + ' — ' + clean(d.thirdParties)]);
  if (!order && clean(d.price)) groups.push([t('Талап қою бағасы', 'Цена иска') + ' — ' + clean(d.price)]);
  const body: string[] = [],
    requests: string[] = [];
  const children = (i: number) =>
    cases[i].children.map((c) => (clean(c.name) || line) + ' (' + date(c.dob) + ')').join(', ');
  const name = (i: number) => clean(cases[i].other.name) || line;
  const childList = children(0);
  if (change) {
    if (!blank)
      body.push(
        d.role === 'payer'
          ? t('Мен алимент төлеушімін.', 'Я являюсь плательщиком алиментов.')
          : t('Мен алимент алушымын.', 'Я являюсь получателем алиментов.'),
      );
    cases.forEach((c, i) => {
      const ruling =
        (clean(c.court) || line) +
        ', ' +
        date(c.date) +
        (c.ref ? ' № ' + clean(c.ref) : blank ? ' № ' + short : '');
      const current = clean(c.current) || short;
      const target = clean(c.target) || short;
      body.push(
        t(
          'Сот актісі — ' +
            ruling +
            '. Қарсы тарап — ' +
            name(i) +
            (c.children.length === 1 ? '. Алимент белгіленген бала — ' : '. Алимент белгіленген балалар — ') +
            children(i) +
            '. Қазіргі ай сайынғы мөлшері — ' +
            current +
            '.',
          'Судебный акт — ' +
            ruling +
            '. Вторая сторона — ' +
            name(i) +
            (c.children.length === 1
              ? '. Ребёнок, на содержание которого назначены алименты, — '
              : '. Дети, на содержание которых назначены алименты, — ') +
            children(i) +
            '. Текущий ежемесячный размер — ' +
            current +
            '.',
        ),
      );
      const verb =
        blank || d.direction === 'adjust'
          ? t('өзгертуді', 'Изменить')
          : d.direction === 'up'
            ? t('көбейтуді', 'Увеличить')
            : t('азайтуды', 'Уменьшить');
      requests.push(
        t(
          'Жауапкерге (' +
            name(i) +
            ') қатысты сот актісінде (' +
            ruling +
            ') белгіленген ай сайынғы алимент мөлшерін ' +
            verb +
            ' сұраймын. Сұралатын жаңа мөлшер — ' +
            target +
            '.',
          verb +
            ' размер алиментов по судебному акту (' +
            ruling +
            ') по делу с участием ответчика (' +
            name(i) +
            '). Прошу установить ежемесячный размер — ' +
            target +
            '.',
        ),
      );
    });
  } else {
    if (!paternity && d.marriage) {
      const when = d.marriedOn ? ' (' + date(d.marriedOn) + ')' : '';
      body.push(
        d.marriage === 'none'
          ? t('Жауапкермен некеге тұрған жоқпын.', 'В браке с ответчиком не состояли.')
          : t('Жауапкермен неке тіркелген', 'Брак с ответчиком зарегистрирован') +
              when +
              (d.marriage === 'divorced'
                ? t(', кейін неке бұзылды', ', впоследствии расторгнут') +
                  (d.divorcedOn ? ' (' + date(d.divorcedOn) + ')' : '')
                : '') +
              '.',
      );
    }
    const one = cases[0].children.length === 1;
    body.push(
      one
        ? t(
            'Менімен бірге тұратын кәмелетке толмаған бала — ' + childList + '.',
            'Со мной проживает несовершеннолетний ребёнок — ' + childList + '.',
          )
        : t(
            'Менімен бірге тұратын кәмелетке толмаған балалар — ' + childList + '.',
            'Со мной проживают несовершеннолетние дети — ' + childList + '.',
          ),
    );
    if (paternity) {
      body.push(
        t(
          'Жауапкерді әкесі деп есептеймін. Әкелік заңда белгіленген тәртіппен анықталмаған.',
          'Считаю ответчика отцом. В предусмотренном законом порядке отцовство не установлено.',
        ),
      );
      requests.push(
        t(
          'Әкелікті анықтауды сұраймын. Әкесі — ' +
            name(0) +
            '. ' +
            (one ? 'Бала' : 'Балалар') +
            ' — ' +
            childList +
            '.',
          'Установить отцовство ответчика (' +
            name(0) +
            ') в отношении ' +
            (one ? 'ребёнка' : 'детей') +
            ' — ' +
            childList +
            '.',
        ),
      );
      if (d.dna)
        requests.push(
          t(
            'Әкелікті анықтау үшін сот-молекулалық-генетикалық сараптама тағайындауды сұраймын.',
            'Назначить судебную молекулярно-генетическую экспертизу для установления отцовства.',
          ),
        );
      if (clean(d.witnesses))
        requests.push(
          t(
            'Куә ретінде келесі адамдарды шақыруды сұраймын — ',
            'Вызвать в качестве свидетелей следующих лиц — ',
          ) +
            clean(d.witnesses) +
            '.',
        );
    } else {
      body.push(
        t(
          'Ата-анасы туралы мәліметтер туу туралы жазбада көрсетілген. Алимент төлеу туралы келісім жоқ.',
          'Сведения о родителях указаны в записи о рождении. Соглашения об уплате алиментов нет.',
        ),
      );
    }
    if (d.support === 'none')
      body.push(t('Жауапкер материалдық көмек көрсетпейді.', 'Ответчик не оказывает материальной помощи.'));
    if (d.support === 'irregular')
      body.push(
        t(
          'Жауапкер материалдық көмекті тұрақты түрде көрсетпейді.',
          'Материальная помощь от ответчика поступает нерегулярно.',
        ),
      );
    if (order)
      body.push(
        t(
          'Құқық туралы дау жоқ, үшінші тұлғаларды тарту қажет емес.',
          'Спор о праве отсутствует, привлечение третьих лиц не требуется.',
        ),
      );
    const amount = blank
      ? order
        ? t('табыстың ____ бөлігі', '____ доли дохода')
        : line
      : requestAmount(d, t);
    requests.push(
      t(
        'Жауапкерден (' +
          name(0) +
          ') менің пайдама ' +
          (one ? 'баланы' : 'балаларды') +
          ' асырауға сотқа жүгінген күннен бастап ' +
          (one ? 'бала кәмелетке толғанға дейін' : 'әр бала кәмелетке толғанға дейін') +
          ' ай сайын алимент ' +
          (order ? 'өндіру туралы сот бұйрығын шығаруды' : 'өндіруді') +
          ' сұраймын. Сұралатын мөлшер — ' +
          amount +
          '.',
        (order ? 'Вынести судебный приказ о взыскании' : 'Взыскать') +
          ' с ответчика (' +
          name(0) +
          ') в мою пользу ' +
          (order ? 'алиментов' : 'алименты') +
          ' на содержание ' +
          (one ? 'ребёнка' : 'детей') +
          ' ежемесячно со дня обращения в суд до совершеннолетия ' +
          (one ? 'ребёнка' : 'каждого ребёнка') +
          '. Запрашиваемый размер — ' +
          amount +
          '.',
      ),
    );
  }
  const auto = narrative(d, t);
  if (auto.facts) body.push(auto.facts);
  if (clean(d.facts) || blank)
    body.push(
      blank
        ? (change ? t('Өзгеріс себептері', 'Что изменилось') : t('Мән-жайлар', 'Обстоятельства')) +
            ' — ' +
            line +
            ' ' +
            line
        : clean(d.facts),
    );
  if (auto.calc.text) body.push(auto.calc.text);
  if (auto.proof) body.push(auto.proof);
  if (clean(d.evidence) || blank)
    body.push(t('Дәлелдемелер', 'Доказательства') + ' — ' + (clean(d.evidence) || line));
  if (clean(d.extra)) requests.push(clean(d.extra));
  const articles = familyArticles(kind, d.payment);
  const basis = t(
    'ҚР «Неке (ерлі-зайыптылық) және отбасы туралы» кодексінің ' +
      articles +
      (change
        ? '-бабын және ҚР Азаматтық процестік кодексінің '
        : '-баптарын және ҚР Азаматтық процестік кодексінің ') +
      (order ? '134–136' : '148–149') +
      '-баптарын басшылыққа ала отырып,',
    'На основании ' +
      (change ? 'статьи ' : 'статей ') +
      articles +
      ' Кодекса РК «О браке (супружестве) и семье» и статей ' +
      (order ? '134–136' : '148–149') +
      ' ГПК РК',
  );
  const list = documents(kind, t);
  const files = blank
    ? [line + ' ' + short, line + ' ' + short, line + ' ' + short]
    : [...d.files.map((k) => list[k]), ...d.additionalFiles.split('\n').map(clean)].filter(Boolean);
  return {
    court: clean(d.court) || line + ' ' + short,
    groups,
    title: order ? t('АРЫЗ', 'ЗАЯВЛЕНИЕ') : t('ТАЛАП АРЫЗ', 'ИСКОВОЕ ЗАЯВЛЕНИЕ'),
    subject: subjects(t)[kind],
    body,
    basis,
    requests,
    files,
    requestTitle: t('СОТТАН СҰРАЙМЫН', 'ПРОШУ СУД'),
    fileTitle: t('Қосымшалар', 'Приложения'),
    date: date(blank ? '' : d.date),
    signer: clean(d.self.name) || line,
    signature: t('Қолы', 'Подпись'),
  };
}
function familyArticles(kind: Kind, payment: Draft['payment']) {
  if (kind === 'change') return '175';
  return (
    (kind === 'paternity' ? '48, ' : '') +
    (kind === 'order' || payment === 'share' ? '138, 139' : '138, 139, 141') +
    ', 164'
  );
}
export type Petition = ReturnType<typeof buildDocument>;
