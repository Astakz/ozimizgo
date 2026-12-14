const ru = {
  retry: 'Повторить открытие', preparing: 'Подготовка редактирования…', timeout: 'Редактор не ответил вовремя. Повторите открытие.',
  replace: 'Точная замена слова', source: 'Исходное слово', replacement: 'Новое слово', apply: 'Заменить',
  limit: 'Точная замена ограничена областью исходного слова. Более длинный текст может не поместиться.',
  notFound: 'Слово не найдено на текущей странице.', ambiguous: 'На странице несколько совпадений. Выберите слово непосредственно в документе.',
  invalid: 'Укажите одно исходное слово.', failed: 'Не удалось заменить слово.', demo: 'Демо Apryse: PDF содержит водяной знак. Для работы без него нужна платная лицензия.',
};
const en: typeof ru = {
  retry: 'Retry opening', preparing: 'Preparing editing…', timeout: 'The editor did not respond in time. Try opening it again.',
  replace: 'Precise word replacement', source: 'Original word', replacement: 'New word', apply: 'Replace',
  limit: 'Precise replacement is limited to the original word area. Longer text may not fit.',
  notFound: 'Word not found on the current page.', ambiguous: 'Multiple matches on this page. Select the word directly in the document.',
  invalid: 'Enter one original word.', failed: 'Could not replace the word.', demo: 'Apryse demo: exported PDFs contain a watermark. A paid license is required to remove it.',
};
const kk: typeof ru = {
  retry: 'Қайта ашу', preparing: 'Өңдеу дайындалуда…', timeout: 'Редактор уақытында жауап бермеді. Қайта ашып көріңіз.',
  replace: 'Сөзді дәл ауыстыру', source: 'Бастапқы сөз', replacement: 'Жаңа сөз', apply: 'Ауыстыру',
  limit: 'Дәл ауыстыру бастапқы сөздің аумағымен шектеледі. Ұзын мәтін сыймауы мүмкін.',
  notFound: 'Ағымдағы бетте сөз табылмады.', ambiguous: 'Бетте бірнеше сәйкестік бар. Сөзді құжатта тікелей таңдаңыз.',
  invalid: 'Бір бастапқы сөзді енгізіңіз.', failed: 'Сөзді ауыстыру мүмкін болмады.', demo: 'Apryse демо: PDF ішінде сутаңба болады. Оны жою үшін ақылы лицензия қажет.',
};
export const nativeLabels = (language: string) => language.startsWith('kk') ? kk : language.startsWith('en') ? en : ru;