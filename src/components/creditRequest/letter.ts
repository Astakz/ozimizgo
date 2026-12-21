export type LetterLanguage = 'kk' | 'ru';
export type Details = {
  company: string;
  contract: string;
  name: string;
  iin: string;
  email: string;
  date: string;
  note: string;
};
export const limits = { company: 160, contract: 80, name: 120, email: 160, note: 360 };
export const fields = ['company', 'contract', 'name', 'iin', 'email', 'date', 'note'] as const;
export function todayAlmaty(date = new Date()) {
  return new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Asia/Almaty',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(date);
}
export const displayDate = (date: string) => date.split('-').reverse().join('.');
export const clean = (v: string) => v.trim().replace(/\s+/gu, ' ').normalize('NFC');
export function validField(key: keyof Details, raw: string) {
  const value = clean(raw);
  if (key === 'date') {
    const ms = Date.parse(value + 'T00:00:00Z');
    return (
      /^\d{4}-\d{2}-\d{2}$/.test(value) &&
      Number.isFinite(ms) &&
      new Date(ms).toISOString().slice(0, 10) === value
    );
  }
  if (key === 'iin') return /^\d{12}$/.test(value);
  if (value.length > limits[key]) return false;
  if (key === 'email') return /^[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)+$/u.test(value);
  if (key === 'note') return true;
  if (key === 'contract') return /[\p{L}\d]/u.test(value);
  return /\p{L}/u.test(value) && value.length >= 2;
}

const copy = {
  kk: {
    header: ['Кімге', 'Кімнен', 'ЖСН', 'Электрондық пошта', 'Кредит шартының нөмірі'],
    title: 'ӨТІНІШ',
    opening:
      'Жоғарыда көрсетілген кредит шарты бойынша маған толық әрі нақты ақпарат беріп, төмендегі сұрақтарға жазбаша жауап беруіңізді сұраймын.',
    requests: [
      'Соңғы нақты төлемнің күні мен сомасын ресми түрде растаңыз. Төлем болмаған жағдайда оны да көрсетіңіз.',
      'Шарт жасалған күннен бергі төлемдердің толық тізімін беріңіз. Әр төлемнің күні мен сомасын көрсетіңіз.',
      'Төлемді кешіктіру басталған күнді, есеп жасалған күнді және сол күндегі кешіктірілген күндер санын көрсетіңіз. Есептеу тәртібін түсіндіріңіз.',
      'Шарт мерзімі ұзартылған болса, оның күнін, негізін және менің келісімімді растайтын құжаттарды беріңіз. Келісімімсіз ұзартылған болса, себебін түсіндіріңіз.',
      'Шартқа енгізілген өзге де өзгерістерді, олардың қашан, қандай негізде және кімнің келісімімен енгізілгенін көрсетіңіз.',
      'Кредиттік бюроларға берілген ақпаратты тексеріңіз. Қате анықталса, оны түзетіп, жаңартылған мәліметті ақпарат берілген барлық кредиттік бюроға жіберіңіз және маған нәтижесін хабарлаңыз.',
    ],
    note: 'Қосымша мәлімет',
    reply: (email: string) =>
      `Өтінішті алған күннен бастап 15 жұмыс күні ішінде жазбаша жауапты ${email} мекенжайына жіберуіңізді сұраймын.`,
    end: 'Жауап берілмесе немесе жауап толық болмаса, Қазақстан Республикасының Қаржы нарығын реттеу және дамыту агенттігіне жүгіну құқығымды сақтаймын.',
    date: 'Күні',
    signature: 'Қолы',
  },
  ru: {
    header: ['Кому', 'От кого', 'ИИН', 'Электронная почта', 'Номер договора займа'],
    title: 'ЗАЯВЛЕНИЕ',
    opening:
      'Прошу предоставить полную и достоверную информацию по указанному выше договору займа и письменно ответить на следующие вопросы.',
    requests: [
      'Официально подтвердите дату и сумму последнего фактического платежа. Если платежей не было, укажите это в ответе.',
      'Предоставьте полную выписку по всем платежам с даты заключения договора с указанием даты и суммы каждого платежа.',
      'Укажите дату начала просрочки, дату расчёта и количество дней просрочки на эту дату. Поясните порядок расчёта.',
      'Если срок договора продлевался, укажите даты и основания продления и предоставьте документы, подтверждающие моё согласие. Если продление проводилось без моего согласия, поясните причины.',
      'Перечислите остальные изменения условий договора. Укажите, когда, на каком основании и с чьего согласия они внесены.',
      'Проверьте сведения, переданные в кредитные бюро. При выявлении ошибки исправьте её, направьте обновлённые данные во все кредитные бюро, получившие эти сведения, и сообщите мне о результате.',
    ],
    note: 'Дополнительные сведения',
    reply: (email: string) =>
      `Прошу направить письменный ответ на адрес электронной почты ${email} в течение 15 рабочих дней со дня получения заявления.`,
    end: 'В случае отсутствия или неполноты ответа оставляю за собой право обратиться в Агентство Республики Казахстан по регулированию и развитию финансового рынка.',
    date: 'Дата',
    signature: 'Подпись',
  },
};

export function letter(details: Details, language: LetterLanguage) {
  const text = copy[language];
  const blank = '______________';
  const value = (key: keyof Details) => clean(details[key]) || blank;
  return {
    title: text.title,
    header: (['company', 'name', 'iin', 'email', 'contract'] as const).map(
      (key, i) => text.header[i] + ': ' + value(key),
    ),
    opening: text.opening,
    requests: text.requests,
    note: clean(details.note) ? text.note + ': ' + clean(details.note) : '',
    reply: text.reply(value('email')),
    end: text.end,
    date: text.date + ': ' + (displayDate(details.date) || blank),
    signature: text.signature + ':',
  };
}
