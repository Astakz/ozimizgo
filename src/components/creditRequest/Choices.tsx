import { Check, FileText, FilePenLine, ListChecks } from 'lucide-react';
import { templates, designs, type Design, type Selection } from './letter';

type ChoiceProps = {
  c: (kk: string, ru: string, en: string) => string;
  selection: Selection;
  choose: (selection: Selection) => void;
};

export function Templates({ c, selection, choose }: ChoiceProps) {
  const options = {
    sample: {
      icon: FileText,
      name: c('PDF үлгісі', 'По образцу PDF', 'PDF template'),
      description: c(
        'Бастапқы өтініштің толық мәтіні',
        'Полный текст исходного заявления',
        'The full text of the original request',
      ),
    },
    history: {
      icon: ListChecks,
      name: c('Төлем тарихы', 'История платежей', 'Payment history'),
      description: c(
        'Соңғы төлем мен кешігу есебін сұрату',
        'Запрос платежей и расчёта просрочки',
        'Request payment and overdue records',
      ),
    },
    correction: {
      icon: FilePenLine,
      name: c('Қатені түзету', 'Исправление ошибки', 'Correct an error'),
      description: c(
        'Есептегі кешігу күндерін даулау',
        'Оспорить число дней просрочки',
        'Dispute the number of days overdue',
      ),
    },
  };
  return (
    <div
      className="cr-templates"
      role="group"
      aria-label={c('Өтініш үлгісі', 'Шаблон заявления', 'Request template')}
    >
      {templates.map((template) => {
        const { icon: Icon, name, description } = options[template];
        return (
          <button
            key={template}
            type="button"
            aria-pressed={selection.template === template}
            onClick={() => choose({ ...selection, template })}
          >
            <span className="cr-option-icon">
              <Icon aria-hidden="true" />
            </span>
            <span>
              <strong>{name}</strong>
              <small>{description}</small>
            </span>
            <span className="cr-tick">
              <Check />
            </span>
          </button>
        );
      })}
    </div>
  );
}

function MiniPage({ design }: { design: Design }) {
  const modern = design === 'modern',
    centered = design === 'original';
  return (
    <svg className="cr-mini" aria-hidden="true" viewBox="0 0 58 68" fill="none">
      {centered && <rect x="11" y="5" width="44" height="60" rx="3" fill="#eff4ff" stroke="#c2cee2" />}
      <rect x="6" y="2" width="44" height="60" rx="3" stroke="#c2cee2" fill="white" />
      {modern ? (
        <>
          <rect x="11" y="8" width="19" height="3" rx="1" fill="#234aaa" />
          <path fill="#e1ebff" d="M11 14h34v10H11z" />
          <path stroke="#2763dd" strokeWidth="1.8" d="M11 14v10" />
          <path stroke="#7494d2" d="M15 17h19m-19 4h12" />
        </>
      ) : (
        <>
          <path stroke="#798599" strokeWidth="1.3" d="M29 8h16m-16 4h11m-11 4h14" />
          <path stroke="#36445e" strokeWidth="2" d="M20 22h16" />
        </>
      )}
      {[0, 1, 2, 3, 4].map((i) => (
        <g key={i} transform={`translate(0 ${29 + 4 * i})`}>
          {modern && <circle cx="12" cy="0" r="1" fill="#2d67df" />}
          <path
            stroke="#9aa8bf"
            strokeWidth="1.4"
            d={
              centered
                ? i % 2
                  ? 'M15 0h26'
                  : 'M11 0h34'
                : (modern ? 'M16 0h' : 'M11 0h') + (i === 4 ? 18 : modern ? 29 : 34)
            }
          />
        </g>
      ))}
      <path stroke="#c3ccda" d="M11 55h12m7 0h15" />
      <path stroke="#3468d0" strokeWidth="1.3" strokeLinecap="round" d="M30 54q8-10 5-3t4 0q0 4 5 1" />
    </svg>
  );
}
export function Designs({ c, selection, choose }: ChoiceProps) {
  const names = {
    original: c('Түпнұсқа', 'Оригинал', 'Original'),
    classic: c('Классика', 'Классика', 'Classic'),
    modern: c('Заманауи', 'Современный', 'Modern'),
  };
  return (
    <fieldset className="cr-style">
      <legend>{c('Құжат дизайны', 'Дизайн документа', 'Document design')}</legend>
      <div className="cr-designs">
        {designs.map((design) => (
          <button
            key={design}
            type="button"
            aria-pressed={selection.design === design}
            onClick={() => choose({ ...selection, design })}
          >
            <MiniPage design={design} />
            <span>{names[design]}</span>
            <span className="cr-tick">
              <Check />
            </span>
          </button>
        ))}
      </div>
    </fieldset>
  );
}
