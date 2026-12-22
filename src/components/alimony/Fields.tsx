import type { ReactNode } from 'react';
import { Plus, Trash2, Landmark, Users, Smile, Files, Scale, FileText } from 'lucide-react';
import { todayAlmaty } from '../creditRequest/letter';
import { requestAmount } from './document';
import {
  makeChild,
  makeCase,
  documents,
  prerequisite,
  type Case,
  type Copy,
  type Draft,
  type Person,
} from './model';

type Props = { d: Draft; update: (patch: Partial<Draft>) => void; t: Copy };
type FieldProps = {
  label: string;
  value: string;
  on: (s: string) => void;
  optional?: boolean;
  wide?: boolean;
  type?: 'text' | 'date' | 'tel' | 'email' | 'iin' | 'note' | 'amount';
  hint?: string;
  max?: string;
};
function Field({ label, value, on, optional, wide, type = 'text', hint, max }: FieldProps) {
  const common = {
    value,
    required: !optional,
    placeholder: hint,
    onChange: (e: { target: { value: string } }) => on(e.target.value),
  };
  return (
    <label className={wide || type === 'note' ? 'al-wide' : ''}>
      <span>
        {label}
        {!optional && <b aria-hidden="true"> *</b>}
      </span>
      {type === 'note' ? (
        <textarea rows={3} maxLength={2500} {...common} />
      ) : (
        <input
          {...common}
          type={type === 'iin' || type === 'amount' ? 'text' : type}
          pattern={type === 'iin' ? '[0-9]{12}' : undefined}
          inputMode={type === 'iin' ? 'numeric' : type === 'amount' ? 'decimal' : undefined}
          maxLength={type === 'iin' ? 12 : 300}
          min={type === 'date' ? '1900-01-01' : undefined}
          max={type === 'date' ? max || todayAlmaty() : undefined}
        />
      )}
    </label>
  );
}
function Select<T extends string>({
  label,
  value,
  on,
  options,
}: {
  label: string;
  value: T;
  on: (s: T) => void;
  options: [T, string][];
}) {
  return (
    <label>
      <span>{label}</span>
      <select value={value} onChange={(e) => on(e.target.value as T)}>
        {options.map(([key, v]) => (
          <option key={key} value={key}>
            {v}
          </option>
        ))}
      </select>
    </label>
  );
}
function Block({
  title,
  icon,
  children,
  remove,
  t,
}: {
  title: string;
  icon: ReactNode;
  children: ReactNode;
  remove?: () => void;
  t: Copy;
}) {
  return (
    <section className="al-card al-block">
      <h2>
        {icon}
        {title}
        {remove && (
          <button
            type="button"
            className="al-remove"
            onClick={remove}
            aria-label={t('Жою', 'Удалить') + ' ' + title}
          >
            <Trash2 size={18} />
          </button>
        )}
      </h2>
      <div className="al-grid">{children}</div>
    </section>
  );
}
function PersonFields({
  p,
  self,
  order,
  update,
  t,
  max,
}: {
  p: Person;
  self?: boolean;
  order: boolean;
  update: (p: Person) => void;
  t: Copy;
  max: string;
}) {
  const bind = (k: keyof Person) => ({ value: p[k], on: (s: string) => update({ ...p, [k]: s }) });
  return (
    <>
      <Field
        wide
        label={t('Тегі, аты, әкесінің аты (бар болса)', 'Фамилия, имя, отчество (при наличии)')}
        {...bind('name')}
      />
      <Field
        type="date"
        label={t('Туған күні', 'Дата рождения')}
        {...bind('dob')}
        optional={!self && !order}
        max={max}
      />
      <Field
        type="iin"
        label={self ? t('ЖСН', 'ИИН') : t('ЖСН (белгілі болса)', 'ИИН (если известен)')}
        hint={t('12 цифр', '12 цифр')}
        {...bind('iin')}
        optional={!self}
      />
      <Field wide label={t('Тұрғылықты мекенжайы', 'Адрес проживания')} {...bind('address')} />
      <Field optional label={t('Телефон', 'Телефон')} type="tel" {...bind('phone')} />
      <Field optional label={t('Электрондық пошта', 'Электронная почта')} type="email" {...bind('email')} />
      {!self && (
        <>
          <Field optional label={t('Туған жері', 'Место рождения')} {...bind('birthplace')} />
          <Field optional label={t('Жұмыс орны', 'Место работы')} {...bind('work')} />
        </>
      )}
    </>
  );
}
export function People({ d, update, t }: Props) {
  const edit = d.kind === 'change',
    order = d.kind === 'order';
  return (
    <>
      <Block t={t} icon={<Landmark />} title={t('Сот және өтініш күні', 'Суд и дата обращения')}>
        <Field
          label={t('Соттың толық атауы', 'Полное наименование суда')}
          value={d.court}
          on={(court) => update({ court })}
        />
        <Field
          type="date"
          label={t('Құжат күні', 'Дата документа')}
          value={d.date}
          on={(date) => update({ date })}
        />
        <small className="al-wide">
          {t(
            '* Міндетті жолдар. Деректерді ресми құжаттағыдай жазыңыз.',
            '* Обязательные поля. Перенесите данные из официальных документов.',
          )}
        </small>
      </Block>
      <Block t={t} icon={<Users />} title={t('Менің деректерім', 'Мои данные')}>
        <PersonFields self t={t} p={d.self} order={order} update={(self) => update({ self })} max={d.date} />
      </Block>
      {d.cases.map((c, i) => {
        const set = (patch: Partial<Case>) =>
          update({ cases: d.cases.map((v, j) => (j === i ? { ...v, ...patch } : v)) });
        const bind = (k: 'court' | 'date' | 'ref' | 'current' | 'target') => ({
          value: c[k],
          on: (s: string) => set({ [k]: s }),
        });
        const index = d.cases.length > 1 ? ' ' + (i + 1) : '';
        return (
          <div className="al-stack" key={i}>
            <Block
              t={t}
              icon={<Users />}
              title={
                (d.kind === 'paternity'
                  ? t('Болжамды әке', 'Предполагаемый отец')
                  : t('Жауапкер', 'Ответчик')) + index
              }
              remove={i ? () => update({ cases: d.cases.filter((_, j) => j !== i) }) : undefined}
            >
              <PersonFields p={c.other} t={t} order={order} max={d.date} update={(other) => set({ other })} />
            </Block>
            <Block
              t={t}
              title={edit ? t('Осы іс бойынша балалар', 'Дети по этому делу') + index : t('Балалар', 'Дети')}
              icon={<Smile />}
            >
              {c.children.map((child, j) => {
                const patch = (p: Partial<typeof child>) =>
                  set({ children: c.children.map((v, k) => (k === j ? { ...v, ...p } : v)) });
                return (
                  <div key={j} className="al-wide al-child">
                    <Field
                      label={t('Баланың аты-жөні', 'ФИО ребёнка') + ' ' + (j + 1)}
                      value={child.name}
                      on={(name) => patch({ name })}
                    />
                    <Field
                      type="date"
                      label={t('Туған күні', 'Дата рождения')}
                      value={child.dob}
                      on={(dob) => patch({ dob })}
                      max={d.date}
                    />
                    {j > 0 && (
                      <button
                        type="button"
                        className="al-remove"
                        aria-label={t('Баланы жою', 'Удалить ребёнка') + ' ' + (j + 1)}
                        onClick={() => set({ children: c.children.filter((_, k) => k !== j) })}
                      >
                        <Trash2 size={17} />
                      </button>
                    )}
                  </div>
                );
              })}
              <button
                className="al-link al-wide"
                type="button"
                onClick={() => set({ children: [...c.children, makeChild()] })}
              >
                <Plus size={17} />
                {t('Бала қосу', 'Добавить ребёнка')}
              </button>
            </Block>
            {edit && (
              <Block
                t={t}
                icon={<Scale />}
                title={t('Қолданыстағы сот актісі', 'Действующий судебный акт') + index}
              >
                <Field wide label={t('Актіні шығарған сот', 'Какой суд вынес акт')} {...bind('court')} />
                <Field
                  type="date"
                  label={t('Сот актісінің күні', 'Дата судебного акта')}
                  {...bind('date')}
                  max={d.date}
                />
                <Field label={t('Іс нөмірі', 'Номер дела')} optional {...bind('ref')} />
                <Field
                  label={t('Қазіргі айлық мөлшер', 'Сейчас, в месяц')}
                  {...bind('current')}
                  hint={t('Үлес немесе сома', 'Доля или сумма')}
                />
                <Field
                  label={t('Сұралатын айлық мөлшер', 'Прошу в месяц')}
                  {...bind('target')}
                  hint={t('Үлес немесе сома', 'Доля или сумма')}
                />
                <small className="al-wide">
                  {t(
                    'Табыстың үлесін немесе соманы өлшем бірлігімен жазыңыз.',
                    'Укажите долю дохода или сумму с единицами измерения.',
                  )}
                </small>
              </Block>
            )}
          </div>
        );
      })}
      {edit && (
        <button
          type="button"
          className="al-secondary"
          onClick={() => update({ cases: [...d.cases, makeCase()] })}
        >
          <Plus size={17} />
          {t('Тағы бір жауапкер мен сот актісін қосу', 'Добавить ещё одного ответчика и судебный акт')}
        </button>
      )}
    </>
  );
}

export function Facts({ d, update, t }: Props) {
  const edit = d.kind === 'change',
    order = d.kind === 'order',
    father = d.kind === 'paternity';
  const files = documents(d.kind, t);
  const bind = <K extends keyof Draft>(key: K) => ({
    value: d[key],
    on: (v: Draft[K]) => update({ [key]: v }),
  });
  return (
    <>
      <Block t={t} icon={<Scale />} title={t('Менің жағдайым', 'Моя ситуация')}>
        <label className="al-check al-wide al-ack">
          <input
            type="checkbox"
            checked={d.confirmed}
            required
            onChange={(e) => update({ confirmed: e.target.checked })}
          />
          {prerequisite(d.kind, t)}
        </label>
        {edit ? (
          <>
            <Select
              label={t('Мен кіммін?', 'Моя роль')}
              {...bind('role')}
              options={[
                ['recipient', t('Алимент алушы', 'Получатель')],
                ['payer', t('Алимент төлеуші', 'Плательщик')],
              ]}
            />
            <Select
              label={t('Өтінішім', 'Прошу')}
              {...bind('direction')}
              options={[
                ['adjust', t('Өзгерту', 'Изменить')],
                ['up', t('Көбейту', 'Увеличить')],
                ['down', t('Азайту', 'Уменьшить')],
              ]}
            />
          </>
        ) : (
          <>
            {!father && (
              <Select
                label={t('Неке', 'Брак')}
                {...bind('marriage')}
                options={[
                  ['', t('Көрсетпеу', 'Не указывать')],
                  ['married', t('Некедеміз', 'Состоим в браке')],
                  ['divorced', t('Ажырастық', 'Брак расторгнут')],
                  ['none', t('Неке тіркелмеген', 'Брак не регистрировали')],
                ]}
              />
            )}
            <Select
              label={t('Материалдық көмек', 'Материальная помощь')}
              {...bind('support')}
              options={[
                ['', t('Таңдаңыз', 'Выберите')],
                ['none', t('Көмек жоқ', 'Не поступает')],
                ['irregular', t('Тұрақсыз', 'Нерегулярная')],
                ['other', t('Төменде сипаттаймын', 'Опишу ниже')],
              ]}
            />
            {!father && ['married', 'divorced'].includes(d.marriage) && (
              <Field
                optional
                label={t('Неке тіркелген күн', 'Дата заключения брака')}
                type="date"
                {...bind('marriedOn')}
                max={d.date}
              />
            )}
            {!father && d.marriage === 'divorced' && (
              <Field
                optional
                label={t('Ажырасқан күн', 'Дата развода')}
                type="date"
                {...bind('divorcedOn')}
                max={d.date}
              />
            )}
            {!order && (
              <>
                <Select
                  label={t('Төлем түрі', 'Способ взыскания')}
                  {...bind('payment')}
                  options={[
                    ['share', t('Табыстан үлес', 'Доля дохода')],
                    ['fixed', t('Тұрақты сома', 'Твёрдая сумма')],
                    ['mixed', t('Үлес және тұрақты сома', 'Доля и твёрдая сумма')],
                  ]}
                />
                {d.payment !== 'share' && (
                  <Field
                    label={t('Әр балаға айына, АЕК', 'На ребёнка в месяц, МРП')}
                    type="amount"
                    {...bind('amount')}
                  />
                )}
              </>
            )}
            <div className="al-wide al-note">
              <strong>{t('Ай сайын сұралатын мөлшер', 'Запрашиваемый размер в месяц')}</strong>
              <p>{requestAmount(d, t)}</p>
            </div>
          </>
        )}
      </Block>
      <Block t={t} title={t('Негіздеме мен дәлелдер', 'Обстоятельства и доказательства')} icon={<FileText />}>
        <small className="al-wide">
          {t(
            'Мәтінді құжат тілінде жазыңыз. Өзіңіз жазған сөздер автоматты түрде аударылмайды.',
            'Пишите на языке документа. Введённый вручную текст не переводится автоматически.',
          )}
        </small>
        <Field
          type="note"
          optional={order && d.support !== 'other'}
          label={
            edit
              ? t('Не өзгерді, жаңа мөлшер неге қажет?', 'Что изменилось и почему нужна новая сумма?')
              : father
                ? t('Қарым-қатынас және әкелік туралы мәліметтер', 'Об отношениях и предполагаемом отцовстве')
                : order
                  ? t('Қосымша мән-жайлар', 'Дополнительные обстоятельства')
                  : t('Неліктен сотқа талап қойып отырсыз?', 'Почему вы обращаетесь с иском?')
          }
          {...bind('facts')}
          hint={
            edit
              ? t(
                  'Табыс пен отбасы жағдайындағы өзгерістер, шығын есебі',
                  'Изменения дохода, состава семьи, расчёт расходов',
                )
              : father
                ? t(
                    'Қарым-қатынас кезеңі, бірлескен тұрмыс, баланы мойындауы',
                    'Период отношений, совместное проживание, признание ребёнка',
                  )
                : t(
                    'Күндер, көмек сұраған кездер, төлемдер',
                    'Даты обращений за помощью и сведения о выплатах',
                  )
          }
        />
        <Field
          type="note"
          optional={order}
          label={t('Дәлелдер және шығындар есебі', 'Доказательства и расчёт расходов')}
          hint={t(
            'Қай құжат нені дәлелдейді? Сұралатын соманы негіздеңіз.',
            'Что подтверждает каждый документ? Обоснуйте размер выплат.',
          )}
          {...bind('evidence')}
        />
        {father && (
          <>
            <Field
              wide
              label={t(
                'Куәлардың аты-жөні, мекенжайы және растайтын фактілері',
                'ФИО, адрес свидетелей и что они могут подтвердить',
              )}
              optional
              {...bind('witnesses')}
            />
            <label className="al-check al-wide">
              <input type="checkbox" checked={d.dna} onChange={(e) => update({ dna: e.target.checked })} />
              {t('Соттан ДНҚ сараптамасын тағайындауды сұрау', 'Попросить суд назначить ДНК-экспертизу')}
            </label>
          </>
        )}
        {!order && (
          <>
            <Field
              optional
              label={t('Үшінші тұлғалар, мекенжайы', 'Третьи лица, адреса')}
              {...bind('thirdParties')}
            />
            <Field
              optional
              label={t('Талап қою бағасы (қажет болса)', 'Цена иска (если применимо)')}
              {...bind('price')}
            />
            <Field
              optional
              wide
              label={t('Қосымша талап немесе өтінішхат', 'Дополнительное требование или ходатайство')}
              {...bind('extra')}
            />
          </>
        )}
      </Block>
      <Block t={t} title={t('Қосымшалар', 'Приложения')} icon={<Files />}>
        <small className="al-wide">
          {t(
            'Тек қоса беретін құжаттарды белгілеңіз. PDF-ке тізім қосылады, файлдарды сотқа бөлек тіркеңіз.',
            'Отметьте только то, что приложите. В PDF попадёт перечень. Сами файлы прикрепите отдельно при подаче.',
          )}
        </small>
        {Object.entries(files).map(([key, name]) => (
          <label key={key} className="al-check">
            <input
              type="checkbox"
              checked={d.files.includes(key)}
              onChange={(e) =>
                update({ files: e.target.checked ? [...d.files, key] : d.files.filter((k) => k !== key) })
              }
            />
            {name}
          </label>
        ))}
        <Field
          type="note"
          optional
          label={t('Қалған құжаттар (әр жолға біреу)', 'Другие документы (по одному на строку)')}
          {...bind('additionalFiles')}
        />
      </Block>
    </>
  );
}
