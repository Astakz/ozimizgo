import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, BookOpen, ChevronRight, ClipboardCheck, Info, Route } from 'lucide-react';
import { choices, prerequisite, type Copy, type Kind } from './model';
import { cautionFor, questionFor, resultFor, type Node, type Suggestion } from './selection';

export function Chooser({
  t,
  onStart,
  close,
  hasDraft,
}: {
  t: Copy;
  onStart: (s: Suggestion) => void;
  close: () => void;
  hasDraft: (k: Kind) => boolean;
}) {
  const [path, setPath] = useState<Node[]>(['start']);
  const node = path[path.length - 1];
  const question = questionFor(node, t);
  const result = resultFor(node);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }, [node]);
  const title = result
    ? choices(t)[result.kind][0]
    : question?.question ||
      t('Бұл жағдайды бөлек қарастырған жөн', 'Эту ситуацию стоит рассмотреть отдельно');
  return (
    <section className="al-card al-picker">
      <div className="al-picker-top">
        {question ? <Route /> : result ? <ClipboardCheck /> : <Info />}
        {question
          ? t('Үлгі таңдау', 'Подбор формы') + ' · ' + path.length
          : result
            ? t('Ұсынылатын үлгі', 'Подходящий шаблон')
            : t('Ескерту', 'Обратите внимание')}
      </div>
      <h1 ref={heading} tabIndex={-1}>
        {title}
      </h1>
      {node === 'start' && (
        <p>
          {t(
            'Сұрақтар кәмелетке толмаған балаларға қатысты. Жеке деректер қажет емес.',
            'Вопросы касаются несовершеннолетних детей. Личные данные не нужны.',
          )}
        </p>
      )}
      {question ? (
        <div className="al-answer-list">
          {question.answers.map(([key, text]) => (
            <button type="button" key={key} onClick={() => setPath([...path, key])}>
              {text}
              <ChevronRight size={18} />
            </button>
          ))}
        </div>
      ) : result ? (
        <>
          <p>{choices(t)[result.kind][1]}</p>
          <div className="al-note">
            <strong>{t('Толтырмас бұрын тексеріңіз', 'Проверьте перед заполнением')}</strong>
            <p>{prerequisite(result.kind, t)}</p>
          </div>
          {hasDraft(result.kind) && (
            <small>
              {t(
                'Бұрын бастаған нысаныңыз ашылады. Таңдауларыңызды тексеріңіз.',
                'Откроется начатая вами форма. Перепроверьте выбранные параметры.',
              )}
            </small>
          )}
          <button className="al-primary" type="button" onClick={() => onStart(result)}>
            {t('Құжатты толтыру', 'Заполнить документ')}
            <ArrowRight size={18} />
          </button>
        </>
      ) : (
        <>
          <p>{cautionFor(node, t)}</p>
          <a className="al-link" href="#al-guide">
            <BookOpen size={18} />
            {t('Нұсқаулықты оқу', 'Открыть памятку')}
          </a>
        </>
      )}
      <div className="al-between">
        <button
          type="button"
          className="al-link"
          onClick={() => (path.length > 1 ? setPath(path.slice(0, -1)) : close())}
        >
          <ArrowLeft size={16} />
          {t('Артқа', 'Назад')}
        </button>
        {path.length > 1 && (
          <button type="button" className="al-link" onClick={() => setPath(['start'])}>
            {t('Басынан бастау', 'Начать заново')}
          </button>
        )}
      </div>
    </section>
  );
}
