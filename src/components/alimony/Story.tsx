import { Calculator, ChevronDown, FileText } from 'lucide-react';
import type { Copy, Draft } from './model';
import { availableReasons, expenseLabels, narrative, proofs } from './narrative';

type Props = { d: Draft; t: Copy; update: (patch: Partial<Draft>) => void };

function Checks({
  options,
  selected,
  onChange,
}: {
  options: [string, string][];
  selected: string[];
  onChange: (values: string[]) => void;
}) {
  return (
    <div className="al-picks">
      {options.map(([id, label]) => {
        const checked = selected.includes(id);
        return (
          <label key={id} className="al-check" data-picked={checked}>
            <input
              type="checkbox"
              checked={checked}
              onChange={() => onChange(checked ? selected.filter((k) => k !== id) : [...selected, id])}
            />
            <span>{label}</span>
          </label>
        );
      })}
    </div>
  );
}

export function Story({ d, t, update }: Props) {
  const order = d.kind === 'order';
  const auto = narrative(d, t);
  return (
    <>
      <div className="al-wide al-story">
        <p>
          {t(
            'Өзіңізге қатысты деректерді ғана белгілеңіз. Сайт солардан арыз мәтінін құрастырады.',
            'Отметьте только то, что соответствует вашей ситуации. Из ответов получится текст для суда.',
          )}
        </p>
        <fieldset>
          <legend>
            {d.kind === 'change'
              ? t('Сот актісінен кейін не өзгерді?', 'Что изменилось после решения суда?')
              : d.kind === 'paternity'
                ? t('Әкелік туралы қандай мәлімет бар?', 'Что известно об отцовстве?')
                : t('Қандай жағдайлар болды?', 'Что произошло?')}
          </legend>
          <Checks
            options={availableReasons(d, t).map(([id, label]) => [id, label])}
            selected={d.reasons}
            onChange={(reasons) => update({ reasons })}
          />
          {d.kind === 'claim' && d.reasons.includes('cancelled') && (
            <div className="al-grid">
              <label>
                <span>{t('Күшін жою туралы ұйғарым күні', 'Дата определения об отмене')}</span>
                <input
                  type="date"
                  value={d.cancelledOn}
                  min="1900-01-01"
                  max={d.date}
                  onChange={(e) => update({ cancelledOn: e.target.value })}
                />
              </label>
              <label>
                <span>{t('Іс нөмірі', 'Номер дела')}</span>
                <input
                  type="text"
                  value={d.cancelledRef}
                  maxLength={100}
                  onChange={(e) => update({ cancelledRef: e.target.value })}
                />
              </label>
            </div>
          )}
          {d.kind === 'paternity' && d.reasons.includes('relationship') && (
            <div className="al-grid">
              <label>
                <span>{t('Қарым-қатынас қашан басталды?', 'Когда начались отношения?')}</span>
                <input
                  type="date"
                  value={d.relationshipFrom}
                  min="1900-01-01"
                  max={d.date}
                  onChange={(e) => update({ relationshipFrom: e.target.value })}
                />
              </label>
              <label>
                <span>{t('Қашан аяқталды (аяқталса)?', 'Когда закончились (если закончились)?')}</span>
                <input
                  type="date"
                  value={d.relationshipUntil}
                  min={d.relationshipFrom || '1900-01-01'}
                  max={d.date}
                  onChange={(e) => update({ relationshipUntil: e.target.value })}
                />
              </label>
            </div>
          )}
        </fieldset>
        <fieldset>
          <legend>{t('Қандай дәлелдеріңіз бар?', 'Какие у вас есть доказательства?')}</legend>
          <Checks
            options={Object.entries(proofs(d.kind, t))}
            selected={d.proofs}
            onChange={(proofs) => update({ proofs })}
          />
          <small>
            {t(
              'Сотқа берілетін файлдарды төмендегі қосымшалар тізімінде бөлек белгілеңіз.',
              'Файлы, которые передадите в суд, отдельно отметьте в списке приложений ниже.',
            )}
          </small>
        </fieldset>
        {!order && (
          <details className="al-costs">
            <summary>
              <Calculator size={19} />
              {t('Айлық шығындарды есептеу', 'Посчитать расходы за месяц')}
              <ChevronDown size={18} />
            </summary>
            <p>
              {t(
                'Барлық көрсетілген балаға бір айда жұмсайтын жалпы шығынды теңгемен енгізіңіз. Бұл сома алимент мөлшерін автоматты түрде өзгертпейді.',
                'Введите общие расходы за месяц на всех указанных детей в тенге. Расчёт не меняет запрашиваемый размер алиментов.',
              )}
            </p>
            <div className="al-grid">
              {Object.entries(expenseLabels(t)).map(([id, label]) => (
                <label key={id}>
                  <span>{label}</span>
                  <input
                    inputMode="numeric"
                    placeholder="0 тг"
                    maxLength={14}
                    type="text"
                    value={d.costs[id] || ''}
                    onChange={(e) => update({ costs: { ...d.costs, [id]: e.target.value } })}
                  />
                </label>
              ))}
            </div>
            {auto.calc.bad ? (
              <p className="al-error" role="alert">
                {t('Шығынды бүтін санмен енгізіңіз.', 'Введите расходы целым числом.')}
              </p>
            ) : (
              <div className="al-between" aria-live="polite">
                <span>{t('Айына барлығы', 'Итого в месяц')}</span>
                <b>{auto.calc.subtotal}</b>
              </div>
            )}
          </details>
        )}
        {(auto.facts || auto.proof || auto.calc.text) && (
          <div className="al-note al-excerpt">
            <strong>
              <FileText size={16} />
              {t('Арызға қосылатын мәтін', 'Текст для заявления')}
            </strong>
            {[auto.facts, auto.calc.text, auto.proof].filter(Boolean).map((s) => (
              <p key={s}>{s}</p>
            ))}
          </div>
        )}
      </div>
      <small className="al-wide">
        {t(
          'Қосымша мәліметті құжат тілінде жазыңыз. Қолмен жазылған мәтін аударылмайды.',
          'Дополнения пишите на языке документа. Введённый вручную текст не переводится.',
        )}
      </small>
    </>
  );
}
