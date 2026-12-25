import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Clock3, Loader2, Plus, RotateCcw, SlidersHorizontal, X, ChevronDown } from 'lucide-react';
import { toast } from 'sonner';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { useAccess } from './context';
import { storeLimits } from './quotaCheck';
import { syncDaily } from './priorUsage';
import {
  admin,
  type Profile,
  keys,
  useNames,
  useCopy,
  operations,
  formatDate,
  num,
  type Account,
  type Limits,
} from './control';
import { serviceIcons } from './serviceIcons';
import { ServiceControls } from './ServiceControls';
import { activeRule, services, type ServiceKey, type Rules } from './services';
import './quotas.css';

type Caps = Partial<Record<ServiceKey, number | null>>;
type Snapshot = {
  id: string;
  caps: Caps;
  used: Caps;
  ai: Limits;
  until: string | null;
  rules: Rules;
  global: Rules;
};
type Props = { user: Pick<Account, 'id' | 'email' | 'name' | 'admin'>; close: () => void };
type Field = Exclude<ServiceKey, 'ai'> | keyof Limits;
const extra = keys.filter((k) => k !== 'daily');
const fieldFor = (s: ServiceKey): Field => (s === 'ai' ? 'daily' : s);
const initial = (data: Snapshot) => ({ ...data.caps, ...data.ai });
const units = {
  objection: ['Қарсылық жасау', 'Создание возражения', 'Objection generated'],
  documents: ['Құжатты ашу немесе жасау', 'Открытие или создание файла', 'File opened or created'],
  signing: ['Қол қою сілтемесін жасау', 'Создание ссылки на подпись', 'Signing link created'],
  ai: ['AI сұранысы', 'Запрос к ИИ', 'AI request'],
  debtors: ['Сұрау немесе порталды ашу', 'Запрос или открытие портала', 'Lookup or portal session'],
  alimony: ['Арызды немесе үлгіні ашу', 'Подготовка заявления или бланка', 'Application or blank prepared'],
  credit: ['Қол қоюға өту', 'Переход к подписи', 'Application ready to sign'],
  bankruptcy: ['Талдау нәтижесін алу', 'Получение результата анализа', 'Analysis completed'],
} as const;

export function QuotaDialog({ user, close }: Props) {
  const t = useCopy();
  const qc = useQueryClient();
  const [pending, setPending] = useState(false);
  const [showAccess, setShowAccess] = useState(false);
  const [failed, setFailed] = useState('');
  const [draft, setDraft] = useState<Partial<Record<Field, string>>>({});
  const [advanced, expand] = useState(false);
  const names = useNames();
  const access = useAccess()?.access;
  const full = !!access?.serviceQuotas && !user.admin;
  async function prior(): Promise<Snapshot> {
    const { user: row } = await admin<Profile>('profile', user.id);
    if (row.id !== user.id) throw Error('unverified');
    return {
      id: row.id,
      caps: { ai: row.limits.daily },
      used: { ai: row.used.daily },
      ai: row.limits,
      until: row.unlimited_until ?? null,
      global: {},
      rules: {},
    };
  }
  const { data, refetch, isError } = useQuery({
    queryKey: ['oz-settings', user.id, full],
    queryFn: async () => {
      if (!full) return prior();
      const row = await operations<Snapshot>('quotas', user.id);
      if (!row || row.id !== user.id || !row.ai || !row.caps) throw Error('invalid');
      return row;
    },
    retry: 1,
    gcTime: 0,
    staleTime: Infinity,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
  const base = data ? initial(data) : {};
  function current(f: Field) {
    return draft[f] ?? String(base[f] ?? '');
  }
  function update(f: Field, v: string) {
    if (!/^\d{0,12}$/.test(v)) return;
    setDraft((old) => ({ ...old, [f]: v }));
    setFailed('');
  }
  const number = (f: Field) => (current(f) === '' ? null : Number(current(f)));
  const changed = (f: Field) => number(f) !== (base[f] ?? null);
  const aiChanged = keys.some(changed);
  const edits = services.filter((s) => (s.key === 'ai' ? aiChanged : changed(s.key)));
  const tooHigh = Number(current('daily')) > 2147483647;
  const count = extra.filter((k) => number(k) !== null).length;
  const clear = t('Алып тастау', 'Убрать', 'Remove');
  const day = t('Тәулігіне', 'В день', 'Per day');
  const active = t('Бүгін', 'Сегодня', 'Today');
  const mode = {
    hidden: t('Жасырылды', 'Скрыто', 'Hidden'),
    paused: t('Үзіліс', 'На паузе', 'Paused'),
    off: t('Өшірулі', 'Отключено', 'Disabled'),
  };
  async function save() {
    if (!data || pending || !edits.length || tooHigh) return;
    const { caps, ai, until } = data;
    const changes = Object.fromEntries(
      edits.map(({ key: k }) => [
        k,
        k === 'ai' ? Object.fromEntries(keys.map((f) => [f, number(f)])) : number(fieldFor(k)),
      ]),
    );
    setPending(true);
    setFailed('');
    try {
      if (!full) {
        if (edits.some((s) => s.key !== 'ai')) throw Error('unverified');
        const draft = changes.ai as Limits;
        await storeLimits(user.id, draft, {
          initial: { id: user.id, limits: ai, unlimited_until: until ?? undefined },
          read: async () => {
            const current = await prior();
            return { id: current.id, limits: current.ai, unlimited_until: current.until ?? undefined };
          },
          write: () => admin<{ ok: boolean }>('limits', user.id, draft),
          syncDaily: access?.ops ? undefined : (daily) => syncDaily(user.id, daily),
        });
      }
      const result = full
        ? await operations<Snapshot>('save_quotas', user.id, {
            before: { caps, ai, until },
            changes,
          })
        : await prior();
      if (
        result?.id !== user.id ||
        edits.some(({ key: k }) =>
          k === 'ai' ? keys.some((f) => result.ai[f] !== number(f)) : (result.caps[k] ?? null) !== number(k),
        )
      )
        throw Error('unverified');
      void qc.invalidateQueries({ queryKey: ['oz-admin'] });
      void qc.invalidateQueries({ queryKey: ['oz-access'] });
      toast.success(t('Баптаулар сақталды', 'Настройки сохранены', 'Settings saved'));
      close();
    } catch (error) {
      setFailed(error instanceof Error && error.message.includes('quota_conflict') ? 'conflict' : 'save');
    } finally {
      setPending(false);
    }
  }
  function input(f: Field, label: string) {
    const value = current(f);
    return (
      <div className="oq-input" data-set={value !== ''} data-dirty={changed(f)}>
        <input
          aria-label={label + ' · ' + (extra.some((k) => k === f) ? t('Саны', 'Количество', 'Count') : day)}
          inputMode="numeric"
          autoComplete="off"
          type="text"
          pattern="[0-9]*"
          maxLength={12}
          placeholder="∞"
          value={value}
          onChange={(e) => update(f, e.target.value)}
          onFocus={(e) => e.target.select()}
          disabled={pending}
        />
        <button
          type="button"
          disabled={pending}
          title={value === '' ? t('Сан қою', 'Задать число', 'Set count') : clear}
          aria-label={(value === '' ? t('Қосу', 'Добавить', 'Set') : clear) + ' · ' + label}
          onClick={(e) => {
            update(f, value === '' ? '1' : '');
            const el = e.currentTarget.previousElementSibling as HTMLInputElement;
            el.focus();
            requestAnimationFrame(() => el.select());
          }}
        >
          {value === '' ? <Plus /> : <X />}
        </button>
      </div>
    );
  }
  return (
    <Dialog
      open
      onOpenChange={(v) => {
        if (!v && !pending) close();
      }}
    >
      <DialogContent
        className="oz-admin oq-dialog"
        data-tabs={full}
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          document.getElementById('oq-head')?.focus();
        }}
      >
        <div className="oq-heading">
          <i>
            <SlidersHorizontal />
          </i>
          <div>
            <DialogTitle id="oq-head" tabIndex={-1}>
              {t('Қызметтерді баптау', 'Настройка сервисов', 'Service settings')}
            </DialogTitle>
            <DialogDescription>
              {user.name} · {user.email}
            </DialogDescription>
          </div>
        </div>
        {full && (
          <div
            className="os-toggle oq-toggle"
            role="group"
            aria-label={t('Баптаулар', 'Настройки', 'Settings')}
          >
            <button disabled={pending} aria-pressed={!showAccess} onClick={() => setShowAccess(false)}>
              {t('Күндік лимиттер', 'Дневные лимиты', 'Daily limits')}
              {edits.length > 0 && ' · ' + edits.length}
            </button>
            <button disabled={pending} aria-pressed={showAccess} onClick={() => setShowAccess(true)}>
              {t('Қолжетімділік', 'Доступ к сервисам', 'Service access')}
            </button>
          </div>
        )}
        {showAccess && full ? (
          <div className="oq-scroll oq-rules">
            {edits.length > 0 && (
              <p className="oz-note">
                {t(
                  'Лимит өзгерістері әлі сақталған жоқ.',
                  'Изменения лимитов ещё не сохранены.',
                  'Changes to limits are not saved yet.',
                )}
              </p>
            )}
            <ServiceControls user={user} embedded />
            <div className="oz-footer">
              <button className="oz-button" onClick={() => setShowAccess(false)}>
                {t('Лимиттерге оралу', 'Вернуться к лимитам', 'Back to limits')}
              </button>
            </div>
          </div>
        ) : !data || isError ? (
          <div className="oz-empty">
            {isError ? (
              <button className="oz-button" onClick={() => void refetch()}>
                {t('Қайталау', 'Повторить загрузку', 'Retry')}
              </button>
            ) : (
              <Loader2 className="animate-spin" />
            )}
          </div>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void save();
            }}
          >
            <div className="oq-scroll">
              <p className="oq-hint">
                {t(
                  'Күніне рұқсат етілген әрекет санын енгізіңіз. Бос өріс — күндік лимит жоқ. 0 — әрекетке тыйым салынады.',
                  'Укажите число действий в день. Пустое поле — без дневного лимита. 0 запрещает действие.',
                  'Enter a number or leave the field empty for normal access. Zero stops the action.',
                )}
              </p>
              {!full && !user.admin && (
                <p className="oz-note" role="status">
                  {t(
                    'Қазір AI баптаулары қолжетімді. Қалған қызметтер сервер жаңарғанда қосылады.',
                    'Можно настроить ИИ. Остальные сервисы станут доступны после обновления сервера.',
                    'AI is available. Other services require the server update.',
                  )}
                </p>
              )}
              <div className="oq-columns">
                <span>{t('Қызмет', 'Сервис', 'Service')}</span>
                <span>{active}</span>
                <span>{day}</span>
              </div>
              {services
                .filter((s) => !user.admin || s.key === 'ai')
                .map((s) => {
                  const Icon = serviceIcons[s.key],
                    label = t(s.labels[0], s.labels[1], s.labels[2]),
                    u = units[s.key];
                  const rule = activeRule(data.rules[s.key], data.global[s.key]),
                    f = fieldFor(s.key),
                    n = number(f),
                    used = data.used[s.key] ?? 0;
                  return (
                    <div className="oq-row" key={s.key} data-feature={s.key}>
                      <div className="oq-service">
                        <i>
                          <Icon />
                        </i>
                        <div>
                          <b>{label}</b>
                          <small>
                            {rule ? (
                              <strong>
                                {rule === data.global[s.key]
                                  ? t('Сайт бойынша', 'Весь сайт', 'Site-wide') + ' · '
                                  : ''}
                                {mode[rule.mode]}
                              </strong>
                            ) : (
                              t(u[0], u[1], u[2])
                            )}
                          </small>
                        </div>
                      </div>
                      <span className="oq-used" data-full={n !== null && used >= n} aria-label={active}>
                        {n === null && !used ? '—' : num(used)}
                        {n !== null && n > 0 && (
                          <span className="oq-track" aria-hidden="true">
                            <span style={{ width: Math.min(100, (used * 100) / n) + '%' }} />
                          </span>
                        )}
                      </span>
                      {full || s.key === 'ai' ? (
                        input(f, label)
                      ) : (
                        <small className="text-center">{t('Күтілуде', 'Ожидание', 'Pending')}</small>
                      )}
                    </div>
                  );
                })}
              {number('daily') === null && count > 0 && (
                <p className="oz-note">
                  {t(
                    'AI қосымша шектеулері әлі бар. Барлығын алып тастау үшін төмендегі баптауларды ашыңыз.',
                    'Для ИИ остались другие ограничения. Их можно снять в дополнительных настройках ниже.',
                    'Other AI caps remain active. Clear them in the additional settings below.',
                  )}
                </p>
              )}
              <button
                type="button"
                className="oq-advanced"
                aria-expanded={advanced}
                onClick={() => expand(!advanced)}
              >
                <ChevronDown />
                {t('AI қосымша баптаулары', 'Дополнительные настройки ИИ', 'Additional AI settings')}
                {count > 0 ? ' · ' + count : ''}
              </button>
              {advanced && (
                <div className="oq-extra">
                  {extra.map((k) => (
                    <div key={k}>
                      <span>{names[k]}</span>
                      {input(k, names[k])}
                    </div>
                  ))}
                  <button
                    type="button"
                    className="oz-link"
                    disabled={pending}
                    onClick={() => keys.forEach((k) => update(k, ''))}
                  >
                    <RotateCcw />
                    {t('AI шектеулерін алып тастау', 'Снять все ограничения ИИ', 'Clear all AI caps')}
                  </button>
                </div>
              )}
              {data.until && (
                <p className="oz-note">
                  {t('AI уақытша режимі', 'Временный режим ИИ', 'Temporary AI settings')} ·{' '}
                  {formatDate(data.until)}
                  {aiChanged &&
                    t(' · Сақтағанда тоқтайды', ' · Завершится при сохранении', ' · Ends on save')}
                </p>
              )}
            </div>
            {tooHigh && (
              <div role="alert" className="oq-alert">
                {t('AI үшін ең үлкен сан', 'Максимум для ИИ', 'Maximum for AI')} · 2 147 483 647
              </div>
            )}
            {failed && (
              <div role="alert" className="oq-alert">
                {failed === 'conflict'
                  ? t(
                      'Баптаулар өзгерді. Терезені қайта ашыңыз.',
                      'Настройки уже изменены. Откройте окно заново.',
                      'Settings changed. Reopen the dialog.',
                    )
                  : t(
                      'Сақтау расталмады. Қайта тексеріңіз.',
                      'Сохранение не подтверждено. Проверьте данные.',
                      'Save not confirmed. Check the settings.',
                    )}
              </div>
            )}
            <div className="oq-actions">
              <small>
                <Clock3 />
                {t('Жаңарту', 'Обновление', 'Resets')} · 00:00 {t('Алматы', 'Алматы', 'Almaty')}
              </small>
              <button type="button" className="oz-button" disabled={pending} onClick={close}>
                {t('Бас тарту', 'Отмена', 'Cancel')}
              </button>
              <button
                type="submit"
                className="oz-button primary"
                disabled={!edits.length || pending || tooHigh}
              >
                {pending ? <Loader2 className="animate-spin" /> : <Check />}
                {t('Сақтау', 'Сохранить', 'Save')}
                {edits.length ? ' · ' + edits.length : ''}
              </button>
            </div>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
