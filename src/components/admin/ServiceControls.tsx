import { useState, useEffect } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CirclePause, EyeOff, Power, Settings2, SlidersHorizontal, Check, Clock3 } from 'lucide-react';
import { toast } from 'sonner';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { serviceIcons } from './serviceIcons';
import { useAccess } from './context';
import { services, type ServiceItem, type Rules, type Rule } from './services';
import { operations, useCopy, fromAlmaty, inputTime, formatDate, type Account } from './control';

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

export function ServiceControls({ user }: { user?: Account }) {
  const t = useCopy();
  const modes = useModes();
  const { access, refresh } = useAccess() ?? {};
  const ready = !!access?.ops;
  const available =
    !ready || access?.serviceQuotas
      ? services
      : services.filter((s) => s.key !== 'alimony' && s.key !== 'credit');
  const [selected, setSelected] = useState<ServiceItem>();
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
  if (user?.admin) return null;
  return (
    <section className="oz-card oz-wide oz-ops">
      <div className="oz-between">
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
        {data && (
          <span className="oz-tag">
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
                'Сервер жаңартылғаннан кейін қызметтерді басқару және кіру тарихы қолжетімді болады.',
                'Управление сервисами и история входов станут доступны после обновления сервера.',
                'Service controls and sign-in history require the server update.',
              )}
          <button className="oz-button" onClick={() => (isError ? void refetch() : refresh?.())}>
            {t('Тексеру', 'Проверить', 'Check')}
          </button>
        </div>
      ) : null}
      <div className="oz-service-list">
        {available.map((s) => {
          const Icon = serviceIcons[s.key];
          const shared = data?.global[s.key];
          const rule = data?.rules[s.key];
          const mode = rule?.mode === 'hidden' ? 'hidden' : (shared?.mode ?? rule?.mode ?? 'on');
          const title = t(s.labels[0], s.labels[1], s.labels[2]);
          return (
            <div className="oz-service" key={s.key}>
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
                className="oz-button"
                disabled={!ready || isError || !data}
                onClick={() => setSelected(s)}
              >
                <Settings2 />
              </button>
            </div>
          );
        })}
      </div>
      {selected && data && (
        <RuleDialog item={selected} user={user} policy={data} close={() => setSelected(undefined)} />
      )}
    </section>
  );
}

function RuleDialog({
  item,
  user,
  policy,
  close,
}: {
  item: ServiceItem;
  user?: Account;
  policy: Policy;
  close: () => void;
}) {
  const t = useCopy();
  const qc = useQueryClient();
  const canHide = !!useAccess()?.access.serviceQuotas;
  const rule = policy.rules[item.key];
  const [mode, setMode] = useState<Mode>(rule?.mode ?? 'on');
  const [reason, setReason] = useState(rule?.reason ?? '');
  const [time, setTime] = useState(
    inputTime(rule?.until ? Date.parse(rule.until) : Date.parse(policy.now) + 3600000),
  );
  const iso = mode === 'paused' ? fromAlmaty(time) : null;
  const invalid = mode === 'paused' && (!iso || Date.parse(iso) <= Date.parse(policy.now));
  const actions = [
    ['on', Power, t('Қосу', 'Включить', 'Enable')],
    ['paused', CirclePause, t('Үзіліс', 'Пауза', 'Pause')],
    ['off', Power, t('Өшіру', 'Отключить', 'Disable')],
    ['hidden', EyeOff, t('Жасыру', 'Скрыть', 'Hide')],
  ] as const;
  const save = useMutation({
    mutationFn: () =>
      operations<Policy>('set', user?.id, {
        feature: item.key,
        mode,
        reason: mode === 'on' ? null : reason.trim(),
        until: iso,
      }),
    onSuccess: async (result) => {
      qc.setQueryData(['oz-admin', 'rules', user?.id ?? null], result);
      void qc.invalidateQueries({ queryKey: ['oz-admin', 'rules'] });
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
        <DialogTitle>{t(item.labels[0], item.labels[1], item.labels[2])}</DialogTitle>
        <DialogDescription>
          {user?.email ?? t('Барлық қолданушы үшін', 'Для всех пользователей', 'For all users')}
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
            if (!invalid && !save.isPending) save.mutate();
          }}
        >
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
              <textarea rows={3} maxLength={240} value={reason} onChange={(e) => setReason(e.target.value)} />
            </label>
          )}
          {save.isError && (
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
              disabled={invalid || save.isPending}
            >
              <Check />
              {t('Сақтау', 'Сохранить', 'Save')}
            </button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
