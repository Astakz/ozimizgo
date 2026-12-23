import { useState, useEffect } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CirclePause,
  EyeOff,
  Power,
  Settings2,
  SlidersHorizontal,
  Check,
  Clock3,
  Globe2,
  UserRound,
  Play,
  Loader2,
  Info,
} from 'lucide-react';
import { toast } from 'sonner';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { serviceIcons } from './serviceIcons';
import { useAccess } from './context';
import { activeRule, sameRule, services, type ServiceItem, type Rules, type Rule } from './services';
import { operations, useCopy, fromAlmaty, inputTime, formatDate, type Account } from './control';

type Target = Pick<Account, 'id' | 'name' | 'email' | 'admin'>;
type Policy = { rules: Rules; global: Rules; now: string };
type Mode = Rule['mode'] | 'on';

function useModes() {
  const t = useCopy();
  return {
    on: t('Қосулы', 'Включено', 'Enabled'),
    paused: t('Уақытша тоқтатылды', 'На паузе', 'Paused'),
    hidden: t('Жасырылған', 'Скрыто', 'Hidden'),
    off: t('Өшірулі', 'Отключено', 'Disabled'),
  };
}

export function ServiceControls({ user, embedded }: { user?: Target; embedded?: boolean }) {
  const t = useCopy();
  const modes = useModes();
  const { access, refresh } = useAccess() ?? {};
  const ready = !!access?.ops && (!user || (!!user.id && !user.admin));
  const available =
    !ready || access?.serviceQuotas
      ? services
      : services.filter((s) => s.key !== 'alimony' && s.key !== 'credit');
  const [selected, setSelected] = useState<{ item: ServiceItem; initial: Policy }>();
  const { data, isError, refetch } = useQuery({
    queryKey: ['oz-admin', 'rules', user?.id ?? null],
    queryFn: () => operations<Policy>('rules', user?.id),
    enabled: ready,
    refetchInterval: 15000,
    retry: 1,
    gcTime: 0,
  });
  useEffect(() => {
    if (!data) return;
    const times = [...Object.values(data.rules), ...Object.values(data.global)]
      .filter((x) => x.until)
      .map((x) => Date.parse(x.until));
    const delay = Math.min(...times) - Date.parse(data.now);
    if (delay >= 0 && delay < 15000) {
      const handle = setTimeout(() => void refetch(), delay + 100);
      return () => clearTimeout(handle);
    }
  }, [data, refetch]);
  if (user && (user.admin || !user.id)) return null;
  return (
    <section className={embedded ? 'oz-ops os-embedded' : 'oz-card oz-wide oz-ops'}>
      <div className="oz-between">
        {!embedded && (
          <div>
            <h2>
              <SlidersHorizontal />
              {t('Қызметтерді басқару', 'Управление сервисами', 'Service access')}
            </h2>
            <small>
              {user
                ? t('Жеке баптау', 'Индивидуальные настройки', 'Personal settings') + ' · ' + user.email
                : t(
                    'Барлық қолданушыға қолданылады. Әкімшілерге әсер етпейді.',
                    'Для всех пользователей, кроме администраторов.',
                    'Applies to all users except admins.',
                  )}
            </small>
          </div>
        )}
        {embedded && data && (
          <small className="os-rules-hint">
            <Settings2 />
            {t(
              'Баптау үшін қызметті таңдаңыз',
              'Выберите сервис для настройки',
              'Select a service to configure',
            )}
          </small>
        )}
        {data && (
          <span className="oz-tag os-status">
            {available.filter((s) => !(data.rules[s.key] || data.global[s.key])).length} / {available.length}{' '}
            {t('қосулы', 'включено', 'enabled')}
          </span>
        )}
      </div>
      {!ready || isError ? (
        <div className="oz-note">
          {isError
            ? t('Баптаулар жүктелмеді', 'Настройки не загружены', 'Could not load settings')
            : t(
                'Сервермен байланыс орнатылмады. Қайта тексеріңіз.',
                'Нет связи со службой управления. Проверьте подключение.',
                'The service controls are unavailable. Retry the connection.',
              )}
          <button className="oz-button" onClick={() => (isError ? void refetch() : refresh?.())}>
            {t('Тексеру', 'Проверить', 'Check')}
          </button>
        </div>
      ) : null}
      {ready && !data && !isError && (
        <div className="oz-empty" role="status">
          <Loader2 className="animate-spin" />
        </div>
      )}
      {data && (
        <div className="oz-service-list">
          {available.map((s) => {
            const Icon = serviceIcons[s.key];
            const shared = data?.global[s.key];
            const rule = data?.rules[s.key];
            const mode = activeRule(rule, shared)?.mode ?? 'on';
            const title = t(s.labels[0], s.labels[1], s.labels[2]);
            return (
              <div className="oz-service os-tile" key={s.key} data-mode={mode}>
                <i>
                  <Icon />
                </i>
                <div>
                  <b>{title}</b>
                  {data && (
                    <div className="oz-wrap">
                      <span
                        className={
                          'oz-tag ' +
                          (mode === 'on' ? 'green' : mode === 'off' || mode === 'hidden' ? 'red' : 'gold')
                        }
                      >
                        {modes[mode]}
                      </span>
                      {!shared && rule?.until && <small>{formatDate(rule.until)}</small>}
                    </div>
                  )}
                  {shared && (
                    <small>
                      {t('Сайт бойынша', 'На всём сайте', 'Site-wide')} · {modes[shared.mode]}{' '}
                      {shared.until && formatDate(shared.until)}
                    </small>
                  )}
                  {shared && rule && (
                    <small>
                      {t('Жеке', 'Лично', 'Individual')} · {modes[rule.mode]}{' '}
                      {rule.until && formatDate(rule.until)}
                    </small>
                  )}
                  {rule?.reason && <small>{rule.reason}</small>}
                </div>
                <button
                  aria-label={t('Баптау', 'Настроить', 'Configure') + ' · ' + title}
                  type="button"
                  className="oz-button os-open"
                  disabled={!ready || isError || !data}
                  onClick={() => setSelected({ item: s, initial: data })}
                >
                  {rule ? <Play /> : <Settings2 />}
                </button>
              </div>
            );
          })}
        </div>
      )}
      {selected && data && (
        <RuleDialog
          item={selected.item}
          user={user}
          policy={data}
          initial={selected.initial}
          failed={isError}
          close={() => setSelected(undefined)}
        />
      )}
    </section>
  );
}

function RuleDialog({
  item,
  user,
  policy,
  initial,
  failed,
  close,
}: {
  item: ServiceItem;
  user?: Target;
  policy: Policy;
  initial: Policy;
  failed: boolean;
  close: () => void;
}) {
  const t = useCopy();
  const qc = useQueryClient();
  const canHide = !!useAccess()?.access.serviceQuotas;
  const rule = initial.rules[item.key];
  const stale =
    !sameRule(rule, policy.rules[item.key]) || !sameRule(initial.global[item.key], policy.global[item.key]);
  const tName = user
    ? user.name + ' · ' + (user.email || user.id)
    : t('Әкімшілерден басқа барлығына', 'Для всех, кроме администраторов', 'Everyone except administrators');
  const title = t(item.labels[0], item.labels[1], item.labels[2]);
  const Icon = serviceIcons[item.key];
  const [mode, setMode] = useState<Mode>(rule?.mode ?? 'on');
  const [reason, setReason] = useState(rule?.reason ?? '');
  const [time, setTime] = useState(
    inputTime(rule?.until ? Date.parse(rule.until) : Date.parse(policy.now) + 3600000),
  );
  const iso = mode === 'paused' ? fromAlmaty(time) : null;
  const invalid = mode === 'paused' && (!iso || Date.parse(iso) <= Date.parse(policy.now));
  const changed =
    mode !== (rule?.mode ?? 'on') ||
    (mode !== 'on' && (rule?.reason || '') !== reason.trim()) ||
    (mode === 'paused' && time !== inputTime(Date.parse(rule?.until || policy.now)));
  const canSave = changed && !failed && !invalid && !stale;
  const actions = [
    ['on', Play, t('Қосу', 'Включить', 'Enable')],
    ['paused', CirclePause, t('Уақытша тоқтату', 'На паузу', 'Pause')],
    ['off', Power, t('Өшіру', 'Отключить', 'Disable')],
    ['hidden', EyeOff, t('Жасыру', 'Скрыть', 'Hide')],
  ] as const;
  const save = useMutation({
    mutationFn: async () => {
      if (!canSave || (user && !user.id)) throw Error('invalid');
      const result = await operations<Policy>('set', user?.id, {
        scope: user ? 'account' : 'site',
        expected: rule ?? null,
        feature: item.key,
        mode,
        reason: mode === 'on' ? null : reason.trim(),
        until: iso,
      });
      if ((result?.rules?.[item.key]?.mode ?? 'on') !== mode || !result?.rules) throw Error('unverified');
      return result;
    },
    onError: () => {
      void qc.invalidateQueries({ queryKey: ['oz-admin', 'rules'] });
    },
    onSuccess: async (result) => {
      qc.setQueryData(['oz-admin', 'rules', user?.id ?? null], result);
      void qc.invalidateQueries({ queryKey: ['oz-admin', 'rules'] });
      if (user) {
        qc.setQueriesData<{ rules: Rules; global: Rules }>(
          { queryKey: ['oz-settings', user.id, true] },
          (prev) => prev && { ...prev, rules: result.rules, global: result.global },
        );
      }
      void qc.invalidateQueries({ queryKey: ['oz-access'] });
      toast.success(t('Баптау сақталды', 'Настройки сохранены', 'Settings saved'));
      close();
    },
  });
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !save.isPending) close();
      }}
    >
      <DialogContent className="oz-admin oz-service-edit">
        <DialogTitle>
          <Icon />
          {title}
        </DialogTitle>
        <DialogDescription className="os-target">
          {user ? <UserRound /> : <Globe2 />}
          {tName}
        </DialogDescription>
        {policy.global[item.key] && (
          <div className="oz-note">
            {t(
              'Жалпы шектеу жеке баптаудан басым.',
              'Общее ограничение имеет приоритет над личной настройкой.',
              'A site-wide restriction takes priority.',
            )}
          </div>
        )}
        <form
          className="oz-ops"
          onSubmit={(event) => {
            event.preventDefault();
            if (canSave && !save.isPending) save.mutate();
          }}
        >
          <fieldset disabled={save.isPending || stale || failed} className="oz-ops">
            <div className={canHide ? 'oz-modes oz-four' : 'oz-modes'}>
              {actions
                .filter(([key]) => key !== 'hidden' || canHide)
                .map(([value, Icon, label]) => (
                  <button
                    key={value}
                    type="button"
                    aria-pressed={value === mode}
                    data-mode={value}
                    onClick={() => setMode(value)}
                  >
                    <Icon />
                    {label}
                  </button>
                ))}
            </div>
            {mode === 'on' && (
              <div className="os-explain">
                <Info />
                <span>
                  {user
                    ? t(
                        'Жеке шектеу алынады. Жалпы ережелер мен күндік лимит сақталады.',
                        'Личное ограничение снимается. Общие правила и дневной лимит сохраняются.',
                        'Remove the individual restriction. Site rules and daily limits still apply.',
                      )
                    : t(
                        'Жалпы шектеу алынады. Жеке баптаулар мен лимиттер өзгермейді.',
                        'Сервис доступен на сайте. Личные ограничения и лимиты сохраняются.',
                        'Remove the site restriction. Individual rules and limits still apply.',
                      )}
                </span>
              </div>
            )}
            {mode === 'hidden' && (
              <p className="oz-note">
                {t(
                  'Қызмет мәзірден жоғалады. Тікелей сілтемемен де ашылмайды. Құжаттар сақталады.',
                  'Сервис исчезнет из меню и не откроется по прямой ссылке. Документы сохранятся.',
                  'Remove from menus and block direct links. Existing files are kept.',
                )}
              </p>
            )}
            {mode === 'paused' && (
              <>
                <label>
                  {t('Қайта қосу уақыты', 'Автоматическое включение', 'Resume automatically')} · Asia/Almaty
                  <input
                    type="datetime-local"
                    required
                    value={time}
                    min={inputTime(Date.parse(policy.now) + 60000)}
                    onChange={(e) => setTime(e.target.value)}
                  />
                </label>
                <div className="oz-wrap">
                  {[1, 24, 72, 168].map((hours) => (
                    <button
                      className="oz-button"
                      type="button"
                      key={hours}
                      onClick={() => setTime(inputTime(Date.parse(policy.now) + hours * 3600000))}
                    >
                      <Clock3 />
                      {hours < 72 ? hours + t(' сағ', ' ч', ' h') : hours / 24 + t(' күн', ' дн.', ' d')}
                    </button>
                  ))}
                </div>
                {invalid && (
                  <small role="alert">
                    {t('Кейінгі уақытты таңдаңыз', 'Выберите время в будущем', 'Select a future time')}
                  </small>
                )}
              </>
            )}
            {mode === 'off' && (
              <p>
                {t(
                  'Қызмет мәзірде қалады. Әкімші қайта қосқанша ашылмайды.',
                  'Сервис останется в меню, но не откроется до включения администратором.',
                  'Visible in menus and unavailable until an admin enables it again.',
                )}
              </p>
            )}
            {mode !== 'on' && (
              <label>
                {t(
                  'Қолданушыға хабарлама (міндетті емес)',
                  'Сообщение пользователю (необязательно)',
                  'User message (optional)',
                )}
                <textarea
                  rows={3}
                  maxLength={240}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                />
              </label>
            )}
          </fieldset>
          {(stale || failed) && (
            <p role="alert">
              {t(
                'Баптауды қайта ашып тексеріңіз.',
                'Откройте настройки заново и проверьте состояние.',
                'Reopen to check the latest settings.',
              )}
            </p>
          )}
          {save.isError && !stale && (
            <p role="alert">
              {t(
                'Сақталмады. Уақыт пен байланысты тексеріңіз.',
                'Не сохранено. Проверьте время и подключение.',
                'Not saved. Check time and connection.',
              )}
            </p>
          )}
          <div className="oz-footer">
            <button type="button" className="oz-button" disabled={save.isPending} onClick={close}>
              {t('Бас тарту', 'Отмена', 'Cancel')}
            </button>
            <button
              className={'oz-button ' + (mode === 'off' || mode === 'hidden' ? 'danger' : 'primary')}
              disabled={!canSave || save.isPending}
            >
              {save.isPending ? <Loader2 className="animate-spin" /> : <Check />}
              {user
                ? t('Сақтау', 'Сохранить', 'Save')
                : t('Барлығына қолдану', 'Применить для всех', 'Apply to everyone')}
            </button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
