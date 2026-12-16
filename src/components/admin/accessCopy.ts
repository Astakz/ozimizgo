// Keep the existing stored labels readable regardless of the administrator's UI language.
export const blockReasons = [
  { kk: 'Ережелерді бұзу', ru: 'Нарушение правил', en: 'Rule violation' },
  { kk: 'AI жүйесін теріс пайдалану', ru: 'Злоупотребление ИИ', en: 'AI misuse' },
  { kk: 'Спам сұраныстар', ru: 'Спам-запросы', en: 'Spam requests' },
  { kk: 'Күдікті белсенділік', ru: 'Подозрительная активность', en: 'Suspicious activity' },
  { kk: 'Лимитті айналып өту', ru: 'Обход лимитов', en: 'Quota circumvention' },
  { kk: 'Жалған аккаунт', ru: 'Поддельный аккаунт', en: 'Fake account' },
  { kk: 'Әкімшілік шешімі', ru: 'Решение администрации', en: 'Administrative decision' },
  { kk: 'Басқа себеп', ru: 'Другая причина', en: 'Other reason' },
];

const maintenanceReasons = [
  { kk: 'Техникалық жұмыстар', ru: 'Технические работы', en: 'Maintenance' },
  { kk: 'Жоспарлы техникалық жұмыстар', ru: 'Плановые технические работы', en: 'Scheduled maintenance' },
  { kk: 'Сайтты жаңарту', ru: 'Обновление сайта', en: 'Site update' },
];

export const screenCopy = {
  ru: {
    language: 'Язык',
    reason: 'Причина',
    comment: 'Комментарий администратора',
    timeZone: 'Время Алматы',
    saved: 'Ваши данные сохранены',
    units: ['Дни', 'Часы', 'Минуты', 'Секунды'],
    blocked: {
      title: 'Аккаунт заблокирован',
      timed: 'Доступ восстановится автоматически.',
      manual: 'Блокировка бессрочная. Снять её может только администратор.',
      start: 'Начало блокировки',
      end: 'Разблокировка',
      timer: 'До разблокировки',
    },
    maintenance: {
      title: 'Сайт временно недоступен',
      timed: 'Проводим технические работы. Страница обновится автоматически.',
      manual: 'Проводим технические работы. Сайт откроется, когда мы закончим.',
      start: 'Начало работ',
      end: 'Возобновление работы',
      timer: 'До открытия сайта',
    },
  },
  kk: {
    language: 'Тіл',
    reason: 'Себебі',
    comment: 'Әкімшінің түсініктемесі',
    timeZone: 'Алматы уақыты',
    saved: 'Деректеріңіз сақтаулы',
    units: ['Күн', 'Сағат', 'Минут', 'Секунд'],
    blocked: {
      title: 'Аккаунт бұғатталды',
      timed: 'Мерзімі аяқталғанда аккаунт автоматты түрде ашылады.',
      manual: 'Аккаунт мерзімсіз бұғатталды. Бұғатты тек әкімші алып тастай алады.',
      start: 'Бұғатталған уақыт',
      end: 'Бұғаттан шығу уақыты',
      timer: 'Бұғаттан шығуға қалған уақыт',
    },
    maintenance: {
      title: 'Сайт уақытша қолжетімсіз',
      timed: 'Техникалық жұмыстар жүргізіліп жатыр. Бет автоматты түрде жаңарады.',
      manual: 'Техникалық жұмыстар аяқталған соң сайт қайта ашылады.',
      start: 'Жұмыстың басталуы',
      end: 'Сайттың ашылуы',
      timer: 'Сайттың ашылуына қалған уақыт',
    },
  },
};

export type ScreenLanguage = keyof typeof screenCopy;

export function displayReason(value: string | undefined, blocked: boolean, language: ScreenLanguage) {
  const reasons = blocked ? blockReasons : maintenanceReasons;
  const text = value?.trim();
  if (!text) return (blocked ? blockReasons[6] : maintenanceReasons[0])[language];
  const match = reasons.find((reason) => Object.values(reason).some((label) => label === text));
  // Custom reasons are the administrator's own text. Never transmit them for translation.
  return match?.[language] ?? text;
}
