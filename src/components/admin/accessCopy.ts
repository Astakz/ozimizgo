// Old labels are also stored verbatim in existing accounts and audit records.
export const blockReasons = [
  { kk: 'Сайт ережелерін бұзу', ru: 'Нарушение правил', en: 'Rule violation', old: 'Ережелерді бұзу' },
  { kk: 'AI жүйесін теріс пайдалану', ru: 'Злоупотребление ИИ', en: 'AI misuse' },
  { kk: 'Спам жіберу', ru: 'Спам-запросы', en: 'Spam requests', old: 'Спам сұраныстар' },
  { kk: 'Күдікті әрекет', ru: 'Подозрительная активность', en: 'Suspicious activity', old: 'Күдікті белсенділік' },
  { kk: 'Белгіленген шектеулерді айналып өту', ru: 'Обход лимитов', en: 'Quota circumvention', old: 'Лимитті айналып өту' },
  { kk: 'Жалған аккаунт', ru: 'Поддельный аккаунт', en: 'Fake account' },
  { kk: 'Әкімшіліктің шешімі', ru: 'Решение администрации', en: 'Administrative decision', old: 'Әкімшілік шешімі' },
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
      title: 'Аккаунт временно заблокирован',
      permanentTitle: 'Аккаунт заблокирован навсегда',
      timed: 'Доступ восстановится автоматически в указанное время.',
      manual: 'Блокировка не истечёт автоматически. Восстановить доступ может только администратор.',
      start: 'Начало блокировки',
      end: 'Разблокировка',
      timer: 'До разблокировки',
    },
    maintenance: {
      title: 'На сайте идут технические работы',
      timed: 'Сайт откроется в указанное время. Страница обновится автоматически.',
      manual: 'Сайт снова откроется, когда мы завершим работы.',
      start: 'Начало работ',
      end: 'Возобновление работы',
      timer: 'До открытия сайта',
    },
  },
  kk: {
    language: 'Тіл',
    reason: 'Себебі',
    comment: 'Әкімшінің түсіндірмесі',
    timeZone: 'Алматы уақытымен',
    saved: 'Деректеріңіз сақтаулы',
    units: ['Күн', 'Сағат', 'Минут', 'Секунд'],
    blocked: {
      title: 'Аккаунтыңыз уақытша бұғатталды',
      permanentTitle: 'Аккаунтыңыз біржола бұғатталды',
      timed: 'Көрсетілген уақытта аккаунтыңыз автоматты түрде ашылады.',
      manual: 'Аккаунтыңызды тек әкімші қайта аша алады.',
      start: 'Бұғатталған уақыты',
      end: 'Қайта ашылатын уақыты',
      timer: 'Аккаунттың ашылуына дейін',
    },
    maintenance: {
      title: 'Сайтта техникалық жұмыстар жүріп жатыр',
      timed: 'Сайт көрсетілген уақытта қайта ашылады. Бұл бет автоматты түрде жаңарады.',
      manual: 'Жұмыс аяқталған соң сайтқа қайта кіре аласыз.',
      start: 'Жұмыстың басталған уақыты',
      end: 'Сайттың ашылатын уақыты',
      timer: 'Сайттың ашылуына дейін',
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
