import { useEffect, useState, type ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Activity,
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Ban,
  Clock3,
  ShieldBan,
  Check,
  ChevronRight,
  CircleGauge,
  Copy,
  LockKeyhole,
  Plus,
  Minus,
  RefreshCw,
  Search,
  Settings2,
  ShieldCheck,
  Sparkles,
  Trash2,
  Unlock,
  Users,
  Wrench,
} from 'lucide-react';
import { toast } from 'sonner';
import { LoginHistory, Monitor, PresenceLabel } from './Monitoring';
import { useMonitor } from './useMonitor';
import { RecoveryPanel } from './RecoveryPanel';
import { ServiceControls } from './ServiceControls';
import { supabase } from '@/integrations/supabase/client';
import type { Tables } from '@/integrations/supabase/types';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import {
  admin,
  formatDate,
  fromAlmaty,
  inputTime,
  keys,
  num,
  percent,
  reached,
  useCopy,
  useNames,
  zone,
  type Account,
  type Action,
  type Dimension,
  type Directory,
  type Limits,
  type Profile,
  type Service,
} from './control';
import { storeLimits } from './quotaCheck';
import { useAccess } from './context';
import { priorUsage, savePriorLimit, priorLimit, syncDaily } from './priorUsage';
import { Countdown } from './Access';
import { blockDays, blockDuration } from './blockDuration';
import { blockReasons } from './accessCopy';
import './controls.css';

type Delete = (account: { user_id: string; email: string }) => void;
function useAction(close: () => void) {
  const t = useCopy();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ action, id, data }: { action: string; id?: string; data?: object }) =>
      admin(action, id, data),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ['oz-admin'] });
      void qc.invalidateQueries({ queryKey: ['oz-access'] });
      close();
      toast.success(t('Өзгерістер сақталды', 'Изменения сохранены', 'Changes saved'));
    },
    onError: () =>
      toast.error(
        t(
          'Сақталмады. Уақыт пен рұқсатты тексеріңіз.',
          'Не удалось сохранить. Проверьте время и права доступа.',
          'Could not save. Check the time and permissions.',
        ),
      ),
  });
}
function Modal({
  title,
  subtitle,
  close,
  children,
}: {
  title: string;
  subtitle: string;
  close: () => void;
  children: ReactNode;
}) {
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) close();
      }}
    >
      <DialogContent className="oz-admin oz-modal max-w-2xl">
        <DialogTitle>{title}</DialogTitle>
        <DialogDescription>{subtitle}</DialogDescription>
        {children}
      </DialogContent>
    </Dialog>
  );
}
function Feedback({
  error,
  refresh,
  details,
}: {
  error: boolean;
  refresh: () => void;
  details?: Error | null;
}) {
  const t = useCopy();
  return (
    <div className="oz-empty" role="status">
      {details?.message === 'pending-migration' ? (
        <>
          <AlertCircle />
          {t(
            'Бұл бөлімге қажетті серверлік функция әлі қолжетімсіз. Профильдерді «Қолданушылар» бөлімінен көре аласыз.',
            'Серверная функция для этого раздела пока недоступна. Профили можно посмотреть в разделе «Пользователи».',
            'The server function for this section is not available yet. Saved profiles are available under Users.',
          )}
          <button className="oz-button" onClick={refresh}>
            {t('Қайталау', 'Повторить', 'Retry')}
          </button>
        </>
      ) : error ? (
        <>
          <AlertCircle />
          {t('Дерек жүктелмеді.', 'Данные не загрузились.', 'Unable to load data.')}
          <button className="oz-button" onClick={refresh}>
            {t('Қайталау', 'Повторить', 'Retry')}
          </button>
        </>
      ) : (
        <RefreshCw className="animate-spin" />
      )}
    </div>
  );
}
function Pager({ page, set, more }: { page: number; set: (v: number) => void; more: boolean }) {
  const t = useCopy();
  return page > 0 || more ? (
    <div className="oz-pager">
      <button className="oz-button" disabled={!page} onClick={() => set(page - 1)}>
        <ArrowLeft />
        {t('Артқа', 'Назад', 'Back')}
      </button>
      <b>{page + 1}</b>
      <button className="oz-button" disabled={!more} onClick={() => set(page + 1)}>
        {t('Келесі', 'Далее', 'Next')}
        <ArrowRight />
      </button>
    </div>
  ) : null;
}
function State({ user: u }: { user: Account }) {
  const t = useCopy();
  return (
    <div className="oz-wrap">
      <span className={'oz-tag ' + (u.blocked ? 'red' : 'green')}>
        {!u.blocked
          ? t('Белсенді', 'Активен', 'Active')
          : u.blocked_until
            ? t('Уақытша бұғатталған', 'Временно заблокирован', 'Temporarily blocked')
            : t('Біржола бұғатталған', 'Заблокирован навсегда', 'Permanently blocked')}
      </span>
      {u.admin && <span className="oz-tag">Admin</span>}
      {keys.some((k) => reached(u, k)) && (
        <span className="oz-tag gold">{t('Лимит бітті', 'Лимит исчерпан', 'At limit')}</span>
      )}
    </div>
  );
}
function Meter({
  user: u,
  dimension: k,
  compact = false,
}: {
  user: Account;
  dimension: Dimension;
  compact?: boolean;
}) {
  const t = useCopy();
  const names = useNames();
  const limit = u.limits[k],
    used = u.used[k],
    pct = percent(used, limit);
  return (
    <div className={'oz-meter ' + (pct === 100 ? 'full' : pct >= 80 ? 'near' : '')}>
      <div className="oz-between">
        <span>{compact && k === 'total' ? 'AI' : names[k]}</span>
        <b>
          {k === 'tokens' && u.unknown_tokens > 0 && used === 0 ? '—' : num(used)} /{' '}
          {limit === null ? '∞' : num(limit)}
        </b>
      </div>
      {limit !== null && (
        <div
          role="progressbar"
          aria-label={names[k]}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={pct}
        >
          <i style={{ width: pct + '%' }} />
        </div>
      )}
      <small>
        {limit === null
          ? t('Шектеусіз', 'Без ограничений', 'Unlimited')
          : pct + '% · ' + t('Қалды', 'Осталось', 'Left') + ' ' + num(Math.max(0, limit - used))}
      </small>
    </div>
  );
}
function ActivityGraph({ week }: { week: number[] }) {
  const t = useCopy();
  const max = Math.max(1, ...week);
  return (
    <div className="oz-graph" aria-label={t('Соңғы 7 күн', 'Последние 7 дней', 'Last 7 days')}>
      {week.map((n, i) => {
        const d = new Intl.DateTimeFormat('ru-RU', {
          day: '2-digit',
          month: '2-digit',
          timeZone: zone,
        }).format(Date.now() - (6 - i) * 86400000);
        return (
          <span
            key={d}
            title={d + ' · ' + num(n)}
            aria-label={d + ' · ' + num(n)}
            style={{ height: Math.max(5, (n / max) * 100) + '%' }}
          />
        );
      })}
    </div>
  );
}
function Stats({ data: d }: { data: Directory }) {
  const t = useCopy();
  const cards = [
    { label: t('Қолданушылар', 'Пользователи', 'Users'), count: d.all, icon: Users },
    { label: t('Бүгінгі сұраныстар', 'Запросы сегодня', 'Requests today'), count: d.today, icon: Sparkles },
    {
      label: t('Лимиті біткендер', 'Исчерпали лимит', 'Reached a limit'),
      count: d.exhausted,
      icon: CircleGauge,
    },
    { label: t('Бұғатталғандар', 'Заблокированы', 'Blocked'), count: d.blocked, icon: LockKeyhole },
  ];
  return (
    <div className="oz-stats">
      {cards.map(({ label, count, icon: Icon }, i) => (
        <section className="oz-card" key={label}>
          <div className="oz-between">
            <span>{label}</span>
            <i>
              <Icon />
            </i>
          </div>
          <div className="oz-between">
            <b>{num(count)}</b>
            {i === 1 && <ActivityGraph week={d.week} />}
          </div>
        </section>
      ))}
    </div>
  );
}

type StoredProfile = Pick<Tables<'profiles'>, 'user_id' | 'email' | 'name' | 'created_at'> &
  Partial<
    Pick<
      Tables<'profiles'>,
      | 'full_name'
      | 'blocked_until'
      | 'blocked_reason'
      | 'ai_daily_limit'
      | 'ai_unlimited_access'
      | 'ai_unlimited_expires_at'
    >
  >;

function StoredDetails({ profile, close }: { profile: StoredProfile; close: () => void }) {
  const t = useCopy();
  const id = profile.user_id;
  const [page, setPage] = useState(0);
  const usage = useQuery({
    queryKey: ['oz-admin', 'profile-usage', id],
    queryFn: () => priorUsage(id),
    retry: 1,
    gcTime: 0,
  });
  const log = useQuery({
    queryKey: ['oz-admin', 'prior-log', id, page],
    queryFn: async ({ signal }) => {
      const { data, count, error } = await supabase
        .from('ai_consultations')
        .select('id,created_at', { count: 'exact' })
        .eq('user_id', id)
        .order('created_at', { ascending: false })
        .order('id')
        .range(page * 10, page * 10 + 9)
        .abortSignal(signal);
      if (error || !data) throw error ?? Error('History unavailable');
      return { data, count };
    },
    gcTime: 0,
    retry: 1,
  });
  const stats = usage.data;
  return (
    <Modal title={profile.full_name || profile.name || profile.email} subtitle={profile.email} close={close}>
      <code>{id}</code>
      <small>
        {t('Тіркелді', 'Регистрация', 'Joined')} · {formatDate(profile.created_at)} · {zone}
      </small>
      {stats ? (
        <>
          <div className="oz-metadata">
            <p>
              {t('Күндік сұраныстар', 'Запросы за день', 'Daily requests')}
              <b>
                {num(stats.count)} / {stats.daily === null ? '∞' : num(stats.daily)}
              </b>
            </p>
            <p>
              {t('Қалды', 'Осталось', 'Remaining')}
              <b>{stats.daily === null ? '∞' : num(Math.max(0, stats.daily - stats.count))}</b>
            </p>
            <p>
              {t('Барлық сұраныс', 'Всего запросов', 'All requests')}
              <b>{log.data?.count == null ? '—' : num(log.data.count)}</b>
            </p>
          </div>
          {stats.daily !== null && (
            <progress
              className="w-full accent-primary"
              max={100}
              value={percent(stats.count, stats.daily)}
              aria-label={t('Лимит', 'Лимит', 'Limit')}
            />
          )}
          <small>
            {t('Келесі жаңарту', 'Следующее обновление', 'Next reset')} · {formatDate(stats.next)} · {zone}
          </small>
          {stats.profile && <StoredLimit id={id} initial={stats} close={close} />}
        </>
      ) : (
        <Feedback error={usage.isError} refresh={usage.refetch} />
      )}
      <h3 className="font-bold">
        {t('Сақталған AI сұраныстары', 'Сохранённые запросы ИИ', 'Saved AI requests')}
      </h3>
      {!log.data ? (
        <Feedback error={log.isError} refresh={log.refetch} />
      ) : log.data.data.length === 0 ? (
        <small>{t('Сұраныс жоқ', 'Запросов пока нет', 'No requests')}</small>
      ) : (
        log.data.data.map((item, i) => (
          <div className="oz-between border-b py-1" key={item.id}>
            <small>#{page * 10 + i + 1}</small>
            <time dateTime={item.created_at}>{formatDate(item.created_at)}</time>
          </div>
        ))
      )}
      <Pager page={page} set={setPage} more={(page + 1) * 10 < (log.data?.count ?? 0)} />
    </Modal>
  );
}

function StoredLimit({
  id,
  initial,
  close,
}: {
  id: string;
  initial: Awaited<ReturnType<typeof priorUsage>>;
  close: () => void;
}) {
  const [baseline] = useState(initial.profile);
  const [daily, setDaily] = useState(String(baseline.ai_daily_limit));
  const [unlimited, setUnlimited] = useState(initial.daily === null);
  const [when, setWhen] = useState(initial.until ? inputTime(Date.parse(initial.until)) : '');
  const until = unlimited && when ? fromAlmaty(when) : null;
  const t = useCopy();
  const qc = useQueryClient();
  const invalidTime = unlimited && !!when && (!until || Date.parse(until) <= Date.now());
  const save = useMutation({
    mutationFn: () =>
      savePriorLimit(id, baseline, unlimited ? baseline.ai_daily_limit : Number(daily), unlimited, until),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['oz-admin'] });
      void qc.invalidateQueries({ queryKey: ['prior-usage', id] });
      toast.success(t('Лимит сақталды', 'Лимит сохранён', 'Limit saved'));
      close();
    },
  });
  return (
    <form
      className="oz-form border-y py-4 my-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (!invalidTime && (unlimited || daily.trim()) && !save.isPending) save.mutate();
      }}
    >
      <label>
        {t('Күндік AI лимиті', 'Лимит ИИ в день', 'Daily AI limit')}
        <input
          type="number"
          min="0"
          max="2147483647"
          step="1"
          required
          disabled={unlimited}
          value={daily}
          onChange={(e) => setDaily(e.target.value)}
        />
      </label>
      <label className="oz-inline">
        <input type="checkbox" checked={unlimited} onChange={(e) => setUnlimited(e.target.checked)} />
        {t('Шектеусіз', 'Безлимит', 'Unlimited')}
      </label>
      {unlimited && (
        <label>
          {t('Аяқталуы (міндетті емес)', 'До (необязательно)', 'Ends (optional)')} · {zone}
          <input
            type="datetime-local"
            min={inputTime(Date.now() + 60000)}
            value={when}
            onChange={(e) => setWhen(e.target.value)}
          />
        </label>
      )}
      {save.isError && (
        <p role="alert" className="oz-limit-warning">
          {t(
            'Сақталмады. Профильді қайта ашып, рұқсатты тексеріңіз.',
            'Не сохранено. Откройте профиль заново и проверьте права.',
            'Not saved. Reopen the profile and check access.',
          )}
        </p>
      )}
      <div className="oz-between">
        <small>{t('0 сұраныстарды тоқтатады', '0 отключает запросы', 'Zero disables requests')}</small>
        <button type="submit" className="oz-button primary" disabled={save.isPending || invalidTime}>
          <Check />
          {t('Сақтау', 'Сохранить', 'Save')}
        </button>
      </div>
    </form>
  );
}

// Only for the interval when the frontend has shipped but oz_admin is still absent.
// The existing admin route and the caller's profiles RLS policy both remain in effect.
function ExistingProfiles({ refresh, checking }: { refresh: () => void; checking: boolean }) {
  const t = useCopy();
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<StoredProfile>();
  const [status, setStatus] = useState('all');
  const [page, setPage] = useState(0);
  const { data, isError, isFetching, refetch } = useQuery({
    queryKey: ['oz-admin', 'existing-profiles'],
    queryFn: async ({ signal }) => {
      let basic = false;
      const rows: StoredProfile[] = [];
      let offset = 0;
      while (true) {
        const profiles = supabase.from('profiles');
        const request = basic
          ? profiles.select('user_id,name,email,created_at', { count: 'exact' })
          : profiles.select(
              'user_id,full_name,name,email,created_at,blocked_until,blocked_reason,ai_daily_limit,ai_unlimited_access,ai_unlimited_expires_at',
              { count: 'exact' },
            );
        const { data, count, error } = await request
          .order('created_at', { ascending: false })
          .order('user_id')
          .range(offset, offset + 499)
          .abortSignal(signal);
        // Early projects only have the original profile columns. Never retry access denials as schema errors.
        if (offset === 0 && !basic && error?.code === '42703') {
          basic = true;
          continue;
        }
        if (error || !data) throw error ?? new Error('Profiles unavailable');
        rows.push(...data);
        offset += data.length;
        if (!data.length || offset >= (count ?? Infinity)) return rows;
      }
    },
    retry: 1,
    gcTime: 0,
  });
  const query = search.trim().toLowerCase();
  const hasStatus = !!data?.length && 'blocked_until' in data[0];
  const isBlocked = (p: StoredProfile) => !!p.blocked_until && Date.parse(p.blocked_until) > Date.now();
  const matches = data?.filter(
    (p) =>
      (!hasStatus || status === 'all' || isBlocked(p) === (status === 'blocked')) &&
      [p.user_id, p.name, p.full_name, p.email].some((v) => v?.toLowerCase().includes(query)),
  );
  const current = Math.min(page, Math.max(0, Math.ceil((matches?.length ?? 0) / 20) - 1));
  const reload = () => {
    refresh();
    void refetch();
  };
  return (
    <div className="oz-admin">
      <section className="oz-card">
        <div className="oz-between">
          <h2>
            {t('Қолданушылар', 'Пользователи', 'Users')} <small>{matches?.length}</small>
          </h2>
          <button className="oz-button" onClick={reload} disabled={checking || isFetching}>
            <RefreshCw className={checking || isFetching ? 'animate-spin' : ''} />
            {t('Жаңарту', 'Обновить', 'Refresh')}
          </button>
        </div>
        <p className="oz-note">
          {t(
            'Профильден бұрынғы AI сұраныстарын қарап, күндік лимитті өзгерте аласыз. Қалған шектеулер сервер жаңарған соң қосылады.',
            'В профиле доступны история запросов и дневной лимит. Остальные ограничения появятся после обновления сервера.',
            'View saved requests and edit daily limits in a profile. Other controls need the server update.',
          )}
        </p>
        <div className="flex flex-col gap-2 sm:flex-row">
          <input
            type="search"
            value={search}
            placeholder={t('ID, аты-жөні немесе email', 'ID, имя или email', 'ID, name or email')}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(0);
            }}
          />
          {hasStatus && (
            <select
              aria-label={t('Сүзгі', 'Фильтр', 'Filter')}
              value={status}
              onChange={(e) => {
                setStatus(e.target.value);
                setPage(0);
              }}
            >
              <option value="all">{t('Барлығы', 'Все статусы', 'All statuses')}</option>
              <option value="active">{t('Белсенді', 'Активные', 'Active')}</option>
              <option value="blocked">{t('Бұғатталған', 'Заблокированные', 'Blocked')}</option>
            </select>
          )}
        </div>
        {isError || !matches ? (
          <Feedback error={isError} refresh={reload} />
        ) : !matches.length ? (
          <p className="oz-empty">
            {query || status !== 'all'
              ? t('Іздеу бойынша нәтиже жоқ', 'Нет совпадений', 'No matches')
              : t(
                  'Бұл аккаунтқа көрінетін профильдер жоқ.',
                  'Нет доступных профилей для этого аккаунта.',
                  'No profiles visible to this account.',
                )}
          </p>
        ) : (
          matches.slice(current * 20, (current + 1) * 20).map((p) => {
            const blocked = isBlocked(p);
            const unlimited = priorLimit(p).daily === null;
            return (
              <article key={p.user_id} className="oz-between border-b py-4">
                <div>
                  <b>{p.full_name || p.name || '—'}</b>
                  <small>{p.email}</small>
                  <code>{p.user_id}</code>
                </div>
                <div>
                  <small>
                    {t('Тіркелді', 'Регистрация', 'Joined')} · {formatDate(p.created_at)}
                  </small>
                  {'ai_daily_limit' in p && (
                    <small>
                      {t('Күндік AI лимиті', 'Лимит ИИ в день', 'Daily AI limit')} ·{' '}
                      {unlimited ? '∞' : (p.ai_daily_limit ?? '—')}
                      {unlimited &&
                        p.ai_unlimited_expires_at &&
                        ' · ' + formatDate(p.ai_unlimited_expires_at)}
                    </small>
                  )}
                </div>
                {hasStatus && (
                  <div>
                    <span className={'oz-tag ' + (blocked ? 'red' : 'green')}>
                      {blocked
                        ? t('Бұғатталған', 'Заблокирован', 'Blocked')
                        : t('Белсенді', 'Активен', 'Active')}
                    </span>
                    {blocked && (
                      <small>
                        {formatDate(p.blocked_until)} · {p.blocked_reason}
                      </small>
                    )}
                  </div>
                )}
                {'ai_daily_limit' in p && (
                  <button className="oz-button" onClick={() => setSelected(p)}>
                    <Settings2 />
                    {t('Ашу', 'Открыть', 'Open')}
                  </button>
                )}
              </article>
            );
          })
        )}
        {selected && <StoredDetails profile={selected} close={() => setSelected(undefined)} />}
        <Pager page={current} set={setPage} more={(current + 1) * 20 < (matches?.length ?? 0)} />
      </section>
    </div>
  );
}

export function UsersPanel({ onDelete }: { onDelete: Delete }) {
  const t = useCopy();
  const [input, setInput] = useState('');
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all');
  const [sort, setSort] = useState('new');
  const [page, setPage] = useState(0);
  const [id, setId] = useState('');
  const [editing, setEditing] = useState<Account>();
  useEffect(() => {
    const timer = setTimeout(() => {
      setSearch(input.trim());
      setPage(0);
    }, 250);
    return () => clearTimeout(timer);
  }, [input]);
  const { data, error, isError, isFetching, refetch } = useQuery({
    queryKey: ['oz-admin', 'list', search, filter, sort, page],
    queryFn: async () => {
      try {
        return await admin<Directory>('list', undefined, { search, filter, sort, page });
      } catch (err) {
        if (err instanceof Error && err.message === 'pending-migration') return null;
        throw err;
      }
    },
    refetchInterval: 30000,
    placeholderData: (old) => old,
    retry: 1,
    gcTime: 0,
  });
  const monitor = useMonitor(data?.items, !!data && !id);
  const current = monitor.isError ? undefined : monitor.data;
  if (!isError && data === null) {
    return <ExistingProfiles refresh={refetch} checking={isFetching} />;
  }
  const controls = (
    <div className="oz-tools">
      <label>
        <Search />
        <input
          type="search"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={t('ID, аты-жөні немесе email', 'ID, имя или email', 'ID, name or email')}
        />
      </label>
      <select
        aria-label={t('Сүзгі', 'Фильтр', 'Filter')}
        value={filter}
        onChange={(e) => {
          setFilter(e.target.value);
          setPage(0);
        }}
      >
        <option value="all">{t('Барлығы', 'Все статусы', 'All statuses')}</option>
        <option value="active">{t('Белсенді', 'Активные', 'Active')}</option>
        <option value="blocked">{t('Бұғатталған', 'Заблокированные', 'Blocked')}</option>
        <option value="exhausted">{t('Лимиті біткен', 'Лимит исчерпан', 'Out of quota')}</option>
        <option value="admins">{t('Әкімшілер', 'Администраторы', 'Admins')}</option>
      </select>
      <select
        aria-label={t('Сұрыптау', 'Сортировка', 'Sort')}
        value={sort}
        onChange={(e) => {
          setSort(e.target.value);
          setPage(0);
        }}
      >
        <option value="new">{t('Алдымен жаңалар', 'Сначала новые', 'Newest first')}</option>
        <option value="activity">{t('Соңғы белсенділік', 'По активности', 'Recent activity')}</option>
        <option value="requests">{t('Сұранысы көп', 'Больше запросов', 'Most requests')}</option>
        <option value="tokens">{t('Токені көп', 'Больше токенов', 'Most tokens')}</option>
        <option value="exhausted">
          {t('Алдымен лимиті біткендер', 'Сначала исчерпавшие лимит', 'At limit first')}
        </option>
      </select>
      <button
        className="oz-button"
        aria-label={t('Жаңарту', 'Обновить', 'Refresh')}
        onClick={() => refetch()}
      >
        <RefreshCw className={isFetching ? 'animate-spin' : ''} />
      </button>
    </div>
  );
  return (
    <div className="oz-admin">
      {id ? (
        <Details id={id} back={() => setId('')} onDelete={onDelete} />
      ) : (
        <>
          {data && <Stats data={data} />}
          <section className="oz-card oz-directory">
            <div className="oz-between">
              <h2>
                {t('Қолданушылар', 'Пользователи', 'Users')} <small>{data?.count}</small>
              </h2>
              <div className="oz-wrap">
                {current && (
                  <span className="oz-tag green oz-online">
                    <i />{t('Онлайн', 'Онлайн', 'Online')} · {num(current.online)}
                  </span>
                )}
                <small>Asia/Almaty</small>
              </div>
            </div>
            {controls}
            {isError || !data ? (
              <Feedback details={error} error={isError} refresh={refetch} />
            ) : !data.items.length ? (
              <p className="oz-empty">
                {t('Қолданушы табылмады', 'Пользователи не найдены', 'No users found')}
              </p>
            ) : (
              <table className="oz-directory-table">
                <thead>
                  <tr>
                    <th>{t('Профиль', 'Профиль', 'Profile')}</th>
                    <th>{t('Тіркелді / белсенділік', 'Регистрация / активность', 'Joined / active')}</th>
                    <th>{t('Сұраныстар', 'Запросы', 'Requests')}</th>
                    <th>{t('Токендер', 'Токены', 'Tokens')}</th>
                    <th>{t('Күйі', 'Статус', 'Status')}</th>
                    <th>AI</th>
                  </tr>
                </thead>
                <tbody>
                  {data.items.map((u) => (
                    <tr key={u.id}>
                      <td>
                        <button className="oz-who" onClick={() => setId(u.id)}>
                          <i>{u.name[0]?.toUpperCase()}</i>
                          <span>
                            <b>{u.name}</b>
                            <small>{u.email}</small>
                            <code title={u.id}>{u.id}</code>
                          </span>
                          <ChevronRight />
                        </button>
                      </td>
                      <td>
                        <small>{formatDate(u.created_at, true)}</small>
                        {current?.capacity && (
                          <small>
                            {t('Кіру', 'Вход', 'Sign-in')} · {formatDate(current.accounts[u.id]?.last_login)}
                          </small>
                        )}
                        <span>
                          {formatDate(current?.capacity ? current.accounts[u.id]?.last_seen : u.last_seen)}
                        </span>
                      </td>
                      <td>
                        <Meter user={u} dimension={u.limits.total === null ? 'daily' : 'total'} compact />
                        <small>Σ {num(u.used.total)}</small>
                      </td>
                      <td>
                        <span>{u.unknown_tokens > 0 && !u.used.tokens ? '—' : num(u.used.tokens)}</span>
                        <small>{t('токен', 'токенов', 'tokens')}</small>
                      </td>
                      <td>
                        <div className="oz-wrap">
                          <State user={u} />
                          {current?.accounts[u.id]?.online && <PresenceLabel />}
                        </div>
                      </td>
                      <td>
                        <div className="oz-wrap">
                          <button className="oz-button" onClick={() => setEditing(u)}>
                            <Settings2 />
                            {t('Лимит', 'Лимит', 'Limits')}
                          </button>
                          <button className="oz-button" onClick={() => setId(u.id)}>
                            {t('Ашу', 'Открыть', 'Open')}
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            <Pager page={page} set={setPage} more={!!data && (page + 1) * 20 < data.count} />
          </section>
          {editing && <LimitsDialog user={editing} close={() => setEditing(undefined)} />}
        </>
      )}
    </div>
  );
}

function LimitsDialog({ user: u, close }: { user: Account; close: () => void }) {
  const t = useCopy();
  const names = useNames();
  const [initial] = useState(() => ({
    id: u.id,
    limits: { ...u.limits },
    unlimited_until: u.unlimited_until,
  }));
  const [values, set] = useState<Limits>({ ...u.limits });
  const [previous, remember] = useState<Partial<Limits>>({});
  const modern = useAccess()?.access.ops === true;
  const qc = useQueryClient();
  const save = useMutation({
    mutationFn: (draft: Limits) =>
      storeLimits(u.id, draft, {
        initial,
        read: async () => (await admin<Profile>('profile', u.id)).user,
        write: () => admin<{ ok: boolean }>('limits', u.id, draft),
        syncDaily: modern ? undefined : (daily) => syncDaily(u.id, daily),
      }),
    onSuccess: () => {
      toast.success(t('Лимиттер сақталды', 'Лимиты сохранены', 'Limits saved'));
      close();
    },
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: ['oz-admin'] });
      void qc.invalidateQueries({ queryKey: ['oz-access'] });
    },
  });
  function change(k: Dimension, n: number | null) {
    set((old) => ({ ...old, [k]: n }));
  }
  return (
    <Modal
      title={t('AI лимиттерін өзгерту', 'Изменить лимиты ИИ', 'Edit AI limits')}
      subtitle={u.email}
      close={() => {
        if (!save.isPending) close();
      }}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!save.isPending) save.mutate(values);
        }}
      >
        <p className="oz-note">
          {t(
            '0 қызметті тоқтатады. ∞ шектеуді алып тастайды. Есеп сақталады.',
            '0 отключает функцию. ∞ снимает ограничение. Расход сохраняется.',
            'Zero disables access. ∞ removes the cap. Usage is preserved.',
          )}
        </p>
        {u.unlimited_until && (
          <p className="oz-note">
            {t(
              'Сақтағанда уақытша шектеусіз режим ауысады',
              'Сохранение заменит временный безлимит',
              'Saving replaces temporary unlimited access',
            )}{' '}
            · {formatDate(u.unlimited_until)}
          </p>
        )}
        {!modern && (
          <p className="oz-note">
            {t(
              'Күндік лимит бұрынғы AI қызметімен де синхрондалады. Сервер жаңарғанша токендер толық есептелмейді.',
              'Суточный лимит также сохраняется для прежней версии ИИ. До обновления сервера учёт токенов неполный.',
              'The daily cap is also saved for the previous AI service. Token counts remain incomplete until the server update.',
            )}
          </p>
        )}
        <div className="oz-edit-grid">
          {keys.map((k) => {
            const v = values[k],
              unlimited = v === null;
            return (
              <fieldset key={k} disabled={save.isPending}>
                <legend>{names[k]}</legend>
                <div className="oz-number">
                  <button
                    type="button"
                    disabled={unlimited || v === 0}
                    aria-label={'− ' + names[k]}
                    onClick={() => change(k, v - 1)}
                  >
                    <Minus />
                  </button>
                  {unlimited ? (
                    <b>∞</b>
                  ) : (
                    <input
                      aria-label={names[k]}
                      type="number"
                      inputMode="numeric"
                      min={0}
                      max={999999999999}
                      step={1}
                      required
                      value={Number.isNaN(v) ? '' : v}
                      onChange={(e) => change(k, e.target.valueAsNumber)}
                    />
                  )}
                  <button
                    type="button"
                    disabled={unlimited || v >= 999999999999}
                    aria-label={'+ ' + names[k]}
                    onClick={() => change(k, (v || 0) + 1)}
                  >
                    <Plus />
                  </button>
                </div>
                <div className="oz-between">
                  <button type="button" className="oz-link" onClick={() => change(k, 0)}>
                    {t('Нөлге', 'Обнулить', 'Set zero')}
                  </button>
                  <label>
                    <input
                      type="checkbox"
                      checked={unlimited}
                      onChange={() => {
                        if (!unlimited) remember((old) => ({ ...old, [k]: v }));
                        change(k, unlimited ? (previous[k] ?? u.limits[k] ?? 0) : null);
                      }}
                    />
                    {t('Шектеусіз', 'Безлимит', 'Unlimited')}
                  </label>
                </div>
              </fieldset>
            );
          })}
        </div>
        {save.isError && (
          <p role="alert" className="text-destructive">
            {save.error.message === 'daily-unsynced'
              ? t(
                  'Лимиттер сақталды, бірақ бұрынғы AI қызметіндегі күндік лимит расталмады. Қайта сақтап көріңіз.',
                  'Лимиты сохранены, но суточный лимит прежнего сервиса не подтверждён. Повторите сохранение.',
                  'Limits saved, but the old daily cap could not be verified. Retry saving.',
                )
              : save.error.message === 'changed'
                ? t(
                    'Лимиттер басқа терезеде өзгертілді. Қайта ашып, мәндерді тексеріңіз.',
                    'Лимиты изменены в другом окне. Откройте настройки заново.',
                    'Limits changed in another window. Reopen the settings.',
                  )
                : save.error.message === 'daily-range'
                  ? t(
                      'Күндік лимит 2 147 483 647-ден аспауы керек.',
                      'Суточный лимит не может превышать 2 147 483 647.',
                      'Daily cap cannot exceed 2,147,483,647.',
                    )
                  : t(
                      'Сервер лимиттерді растамады. Профильді қайта ашыңыз.',
                      'Сервер не подтвердил лимиты. Откройте профиль ещё раз.',
                      'Limits not confirmed. Reopen the profile.',
                    )}
          </p>
        )}
        <div className="oz-footer">
          <button type="button" className="oz-button" onClick={close} disabled={save.isPending}>
            {t('Бас тарту', 'Отмена', 'Cancel')}
          </button>
          <button className="oz-button primary" disabled={save.isPending}>
            <Check />
            {t('Сақтау', 'Сохранить', 'Save')}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function BlockDialog({ user: u, close }: { user: Account; close: () => void }) {
  const t = useCopy();
  const save = useAction(close);
  const reasons = blockReasons.map(({ kk, ru, en }) => t(kk, ru, en));
  const current = u.blocked && u.reason?.trim();
  let initialReason = current
    ? blockReasons.findIndex((r) => Object.values(r).includes(current))
    : 0;
  if (current && initialReason < 0) initialReason = reasons.push(current) - 1;
  const [days, setDays] = useState('1');
  // A timed block can be replaced directly, without briefly restoring access.
  const [permanent, setPermanent] = useState(Boolean(u.blocked && u.blocked_until));
  const [reasonIndex, setReasonIndex] = useState(initialReason);
  const [note, setNote] = useState(u.blocked ? u.note ?? '' : '');
  const [when, time] = useState('');
  const choice = permanent ? 'forever' : days;
  const until = choice === 'custom' ? fromAlmaty(when) : null;
  const invalid = !blockDuration(choice, until);
  return (
    <Modal
      title={t('Аккаунтты бұғаттау', 'Заблокировать аккаунт', 'Block account')}
      subtitle={u.email}
      close={close}
    >
      <form
        className="oz-form oz-block-form"
        onSubmit={(e) => {
          e.preventDefault();
          const duration = blockDuration(choice, until);
          if (!duration || save.isPending) return;
          save.mutate({
            action: 'block',
            id: u.id,
            data: { reason: reasons[reasonIndex], note, ...duration },
          });
        }}
      >
        <div className="oz-block-mode" role="group" aria-label={t('Бұғаттау түрі', 'Тип блокировки', 'Block type')}>
          <button type="button" aria-pressed={!permanent} onClick={() => setPermanent(false)}>
            <Clock3 /> {t('Уақытша', 'Временно', 'Temporary')}
          </button>
          <button type="button" aria-pressed={permanent} onClick={() => setPermanent(true)}>
            <ShieldBan /> {t('Біржола', 'Навсегда', 'Permanent')}
          </button>
        </div>
        <label>
          {t('Бұғаттау себебі', 'Причина', 'Reason')}
          <select value={reasonIndex} onChange={(e) => setReasonIndex(Number(e.target.value))}>
            {reasons.map((r, i) => (
              <option key={i} value={i}>{r}</option>
            ))}
          </select>
        </label>
        <label>
          {t('Пайдаланушыға түсіндірме', 'Комментарий для пользователя', 'Comment for user')}
          <textarea rows={3} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} />
        </label>
        {permanent ? (
          <div className="oz-forever-note" role="status">
            <ShieldBan />
            {t(
              'Аккаунт біржола бұғатталады. Оны тек әкімші қайта аша алады.',
              'Аккаунт будет заблокирован навсегда. Восстановить доступ сможет только администратор.',
              'This block has no end date. Only an administrator can restore access.',
            )}
          </div>
        ) : (
          <>
            <label>
              {t('Бұғаттау мерзімі', 'Срок блокировки', 'Duration')}
              <select value={days} onChange={(e) => setDays(e.target.value)}>
                {blockDays.map((n) => (
                  <option key={n} value={n}>
                    {n === 1 ? t('24 сағат', '24 часа', '24 hours') : n + ' ' + t('күн', n === 3 ? 'дня' : 'дней', 'days')}
                  </option>
                ))}
                <option value="custom">
                  {t('Күн мен уақытты таңдау', 'Указать дату и время', 'Custom date and time')}
                </option>
              </select>
            </label>
            {days === 'custom' && (
              <label>
                {t('Алматы уақытымен', 'По времени Алматы', 'Almaty time')}
                <input
                  type="datetime-local"
                  value={when}
                  required
                  min={inputTime(Date.now() + 60000)}
                  onChange={(e) => time(e.target.value)}
                />
              </label>
            )}
            <small>
              {t(
                'Мерзім аяқталған соң аккаунт автоматты түрде ашылады.',
                'По истечении срока доступ восстановится автоматически.',
                'Access will be restored when the block expires.',
              )}
            </small>
          </>
        )}
        <div className="oz-footer">
          <button type="button" className="oz-button" onClick={close}>
            {t('Бас тарту', 'Отмена', 'Cancel')}
          </button>
          <button className="oz-button danger" disabled={invalid || save.isPending}>
            {permanent ? <ShieldBan /> : <Ban />}
            {permanent
              ? t('Біржола бұғаттау', 'Заблокировать навсегда', 'Block permanently')
              : t('Бұғаттау', 'Заблокировать', 'Block')}
          </button>
        </div>
      </form>
    </Modal>
  );
}
function History({ items, page, set }: { items: Action[]; page: number; set: (n: number) => void }) {
  const t = useCopy();
  const names = useNames();
  const verbs: Record<string, string> = {
    limits: t('Лимит өзгерді', 'Лимиты изменены', 'Limits changed'),
    block: t('Бұғатталды', 'Блокировка', 'Blocked'),
    unblock: t('Бұғаттан шығарылды', 'Разблокировка', 'Unblocked'),
    expired: t('Мерзімі аяқталды', 'Блокировка истекла', 'Block expired'),
    pause: t('Жұмыс басталды', 'Работы начаты', 'Maintenance started'),
    resume: t('Сайт қосылды', 'Сайт запущен', 'Site resumed'),
    restarted: t('Автоматты түрде қосылды', 'Автоматический запуск', 'Automatic restart'),
    reset: t('Есеп жаңартылды', 'Расход сброшен', 'Usage reset'),
  };
  return (
    <div>
      {items.length === 0 && (
        <p className="oz-empty">{t('Әрекеттер жоқ', 'Пока нет действий', 'No activity yet')}</p>
      )}
      {items.slice(0, 20).map(({ id, at, action, actor, details: d }) => (
        <div key={id} className="oz-event">
          <div className="oz-between">
            <b>
              {action === 'block' && d.until === null
                ? t('Біржола бұғатталды', 'Заблокирован навсегда', 'Permanently blocked')
                : verbs[action] || action}
            </b>
            <small>{formatDate(at)}</small>
          </div>
          {d.reason && (
            <p>
              {d.reason}
              {d.note ? ' · ' + d.note : ''}
            </p>
          )}
          {d.until && <p>→ {formatDate(d.until)}</p>}
          {action === 'limits' && <p>{keys.map((k) => names[k] + ' ' + (d[k] ?? '∞')).join(' · ')}</p>}
          <small>{actor ? 'Admin · ' + actor : t('Жүйе', 'Система', 'System')}</small>
        </div>
      ))}
      <Pager page={page} set={set} more={items.length > 20} />
    </div>
  );
}

function Details({ id, back, onDelete }: { id: string; back: () => void; onDelete: Delete }) {
  const t = useCopy();
  const [page, setPage] = useState(0);
  const [historyPage, setHistory] = useState(0);
  const [modal, setModal] = useState<'block' | 'limits' | 'reset'>();
  const close = () => setModal(undefined);
  const save = useAction(close);
  const { data, error, isError, refetch } = useQuery({
    queryKey: ['oz-admin', 'profile', id, page, historyPage],
    queryFn: () => admin<Profile>('profile', id, { page, historyPage }),
    refetchInterval: 15000,
    retry: 1,
    gcTime: 0,
  });
  const nav = (
    <button className="oz-link" onClick={back}>
      <ArrowLeft />
      {t('Қолданушылар', 'Пользователи', 'Users')}
    </button>
  );
  if (!data || isError)
    return (
      <>
        {nav}
        <Feedback details={error} error={isError} refresh={refetch} />
      </>
    );
  const u = data.user;
  const kinds: Record<string, string> = {
    analysis: t('Талдау', 'Анализ', 'Analysis'),
    generation: t('Генерация', 'Генерация', 'Generation'),
    ocr: 'OCR',
    chat: 'AI',
    legacy: '—',
  };
  const statuses: Record<string, string> = {
    success: t('Орындалды', 'Выполнено', 'Completed'),
    failed: t('Қате', 'Ошибка', 'Failed'),
    timeout: t('Уақыты өтті', 'Тайм-аут', 'Timeout'),
    denied: t('Қабылданбады', 'Отклонено', 'Denied'),
    pending: t('Өңделуде', 'В процессе', 'Running'),
  };
  return (
    <>
      {nav}
      <section className="oz-card">
        <div className="oz-between">
          <div>
            <h2>{u.name}</h2>
            <p>{u.email}</p>
            <button
              className="oz-link"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(u.id);
                  toast.success(t('ID көшірілді', 'ID скопирован', 'ID copied'));
                } catch {
                  toast.error(t('ID нөмірін қолмен көшіріңіз', 'Скопируйте ID вручную', 'Copy ID manually'));
                }
              }}
            >
              <Copy />
              <code>{u.id}</code>
            </button>
          </div>
          <State user={u} />
        </div>
        <div className="oz-metadata">
          <p>
            {t('Тіркелді', 'Регистрация', 'Registered')}
            <b>{formatDate(u.created_at)}</b>
          </p>
          <p>
            {t('Белсенділік', 'Активность', 'Activity')}
            <b>{formatDate(u.last_seen)}</b>
          </p>
          <p>
            {t('Лимит өзгерді', 'Лимиты изменены', 'Limits updated')}
            <b>{formatDate(u.changed)}</b>
          </p>
        </div>
        {u.blocked && (
          <div className="oz-note">
            <b>{u.reason}</b>
            <p>{u.note}</p>
            {formatDate(u.blocked_at)} →{' '}
            {u.blocked_until ? formatDate(u.blocked_until) : t('Біржола', 'Навсегда', 'Permanent')}
          </div>
        )}
        <div className="oz-wrap">
          <button className="oz-button primary" onClick={() => setModal('limits')}>
            <Settings2 />
            {t('Лимиттер', 'Изменить лимиты', 'Edit limits')}
          </button>
          {!u.admin &&
            (u.blocked ? (
              <button
                className="oz-button"
                disabled={save.isPending}
                onClick={() => save.mutate({ action: 'unblock', id })}
              >
                <Unlock />
                {t('Бұғаттан шығару', 'Разблокировать', 'Unblock')}
              </button>
            ) : (
              <button className="oz-button warn" onClick={() => setModal('block')}>
                <Ban />
                {t('Бұғаттау', 'Заблокировать', 'Block')}
              </button>
            ))}
          {!u.admin && u.blocked && u.blocked_until && (
            <button className="oz-button warn" disabled={save.isPending} onClick={() => setModal('block')}>
              <ShieldBan />
              {t('Біржола бұғаттау', 'Заблокировать навсегда', 'Block permanently')}
            </button>
          )}
          <button className="oz-button" onClick={() => setModal('reset')}>
            <RefreshCw />
            {t('Есепті жаңарту', 'Сбросить расход', 'Reset usage')}
          </button>
          {!u.admin && (
            <button
              className="oz-button warn"
              aria-label={t('Жою', 'Удалить', 'Delete')}
              onClick={() => {
                back();
                onDelete({ user_id: id, email: u.email });
              }}
            >
              <Trash2 />
            </button>
          )}
        </div>
      </section>
      <RecoveryPanel key={u.id} id={u.id} email={u.email} />
      <LoginHistory user={u} />
      <ServiceControls user={u} />
      <section className="oz-card">
        <h2>{t('AI лимиттері', 'Лимиты ИИ', 'AI limits')}</h2>
        <div className="oz-usage">
          {keys.map((k) => (
            <Meter key={k} user={u} dimension={k} />
          ))}
        </div>
        <small>
          {t('Күндік жаңарту', 'Суточное обновление', 'Daily reset')} · {formatDate(u.next_day)} ·{' '}
          {t('Айлық', 'Ежемесячное', 'Monthly')} · {formatDate(u.next_month)} · {zone}
        </small>
        {u.reset_at && (
          <small>
            {t('Есеп басы', 'Начало учёта', 'Counting since')} · {formatDate(u.reset_at)}
          </small>
        )}
        {u.unknown_tokens > 0 && (
          <small>
            {t('Токен дерегі жоқ сұраныстар', 'Запросы без данных о токенах', 'Requests without token data')}{' '}
            · {u.unknown_tokens}
          </small>
        )}
      </section>
      <section className="oz-card">
        <div className="oz-between">
          <h2>{t('AI сұраныстары', 'Запросы к ИИ', 'AI requests')}</h2>
          <small>
            {t('Соңғы 7 күн', 'Последние 7 дней', 'Last 7 days')} · {zone}
          </small>
        </div>
        {data.week && (
          <div className="oz-week">
            {data.week.map((count, i) => (
              <div key={i}>
                <b>{num(count)}</b>
                <i style={{ height: Math.max(2, (56 * count) / Math.max(1, ...data.week)) }} />
                <small>
                  {new Intl.DateTimeFormat('ru-RU', {
                    timeZone: zone,
                    day: '2-digit',
                    month: '2-digit',
                  }).format(Date.now() - (6 - i) * 86400000)}
                </small>
              </div>
            ))}
          </div>
        )}
        {data.requests.length === 0 ? (
          <p className="oz-empty">{t('Сұраныс жоқ', 'Запросов пока нет', 'No requests')}</p>
        ) : (
          <div className="oz-table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Asia/Almaty</th>
                  <th>{t('Түрі', 'Тип', 'Type')}</th>
                  <th>{t('Модель', 'Модель', 'Model')}</th>
                  <th>{t('Токендер', 'Токены', 'Tokens')}</th>
                  <th>{t('Күйі', 'Статус', 'Status')}</th>
                </tr>
              </thead>
              <tbody>
                {data.requests.slice(0, 20).map((q) => (
                  <tr key={q.id}>
                    <td>{formatDate(q.at)}</td>
                    <td>{kinds[q.kind]}</td>
                    <td>{q.model || '—'}</td>
                    <td>{q.tokens == null ? '—' : num(q.tokens)}</td>
                    <td>
                      <span
                        className={
                          'oz-tag ' + (q.status === 'success' ? 'green' : q.status === 'pending' ? '' : 'red')
                        }
                      >
                        {statuses[q.status] || q.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <Pager page={page} set={setPage} more={data.requests.length > 20} />
      </section>
      <section className="oz-card">
        <h2>{t('Әрекеттер тарихы', 'История действий', 'Action history')}</h2>
        <History items={data.history} page={historyPage} set={setHistory} />
      </section>
      {modal === 'limits' && <LimitsDialog user={u} close={close} />}
      {modal === 'block' && <BlockDialog user={u} close={close} />}
      {modal === 'reset' && (
        <Modal title={t('Есепті жаңарту', 'Сбросить расход', 'Reset usage')} subtitle={u.email} close={close}>
          <p>
            {t(
              'Алты есептегіш нөлден басталады. Тарих пен лимиттер сақталады.',
              'Все шесть счётчиков начнут с нуля. История и лимиты сохранятся.',
              'All six counters restart at zero. Limits and history are kept.',
            )}
          </p>
          <button
            className="oz-button primary"
            disabled={save.isPending}
            onClick={() => save.mutate({ action: 'reset', id })}
          >
            {t('Растау', 'Подтвердить', 'Confirm')}
          </button>
        </Modal>
      )}
    </>
  );
}

export function SitePanel() {
  const t = useCopy();
  const [reason, setReason] = useState('');
  const [scheduled, schedule] = useState(true);
  const [until, setUntil] = useState('');
  const [confirm, setConfirm] = useState(false);
  const [page, setPage] = useState(0);
  const {
    data: d,
    error,
    isError,
    refetch,
  } = useQuery({
    queryKey: ['oz-admin', 'site', page],
    queryFn: () => admin<Service>('site', undefined, { page }),
    refetchInterval: 15000,
    retry: 1,
    gcTime: 0,
  });
  const save = useAction(() => {
    setConfirm(false);
    setReason('');
    setUntil('');
    setPage(0);
  });
  const iso = scheduled ? fromAlmaty(until) : null;
  const invalid = !reason.trim() || (scheduled && (!iso || Date.parse(iso) <= Date.now()));
  useEffect(() => {
    if (!d?.paused || !d.until) return;
    const ms = Date.parse(d.until) - Date.parse(d.now);
    if (ms > 2147483000) return;
    const timer = setTimeout(() => void refetch(), ms + 150);
    return () => clearTimeout(timer);
  }, [d, refetch]);
  if (!d || isError) return <Feedback details={error} error={isError} refresh={refetch} />;
  return (
    <div className="oz-admin oz-site">
      <Monitor />
      <ServiceControls />
      <section className="oz-card">
        <div className="oz-between">
          <h2>
            <Wrench />
            {t('Техникалық жұмыстар', 'Технические работы', 'Maintenance')}
          </h2>
          <span className={'oz-tag ' + (d.paused ? 'gold' : 'green')}>
            {d.paused
              ? t('Тоқтатылды', 'Приостановлен', 'Paused')
              : t('Сайт жұмыс істеп тұр', 'Сайт работает', 'Online')}
          </span>
        </div>
        <p className="oz-note">
          <ShieldCheck />
          {t(
            'Әкімшілер кіре алады. Сессиялар мен деректер сақталады.',
            'Администраторы сохранят доступ. Сессии и данные останутся на месте.',
            'Administrators keep access. User sessions and data are preserved.',
          )}
        </p>
        {d.paused ? (
          <div className="oz-form">
            <b>{d.reason}</b>
            <small>
              {formatDate(d.start)} →{' '}
              {d.until ? formatDate(d.until) : t('Қолмен іске қосу', 'Ручной запуск', 'Manual restart')} ·{' '}
              {zone}
            </small>
            {d.until && <Countdown until={d.until} serverTime={d.now} />}
            <button
              className="oz-button primary"
              disabled={save.isPending}
              onClick={() => save.mutate({ action: 'resume' })}
            >
              <Activity />
              {t('Сайтты іске қосу', 'Возобновить работу', 'Resume site')}
            </button>
          </div>
        ) : (
          <form
            className="oz-form"
            onSubmit={(e) => {
              e.preventDefault();
              if (!invalid) setConfirm(true);
            }}
          >
            <label>
              {t('Қолданушыларға көрсетілетін себеп', 'Причина для пользователей', 'Reason shown to users')}
              <textarea
                rows={4}
                required
                maxLength={500}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
              />
            </label>
            <label className="oz-inline">
              <input type="checkbox" checked={scheduled} onChange={(e) => schedule(e.target.checked)} />
              {t('Автоматты түрде іске қосу', 'Автоматическое возобновление', 'Automatic restart')}
            </label>
            {scheduled && (
              <label>
                {t('Ашылу уақыты', 'Время запуска', 'Restart time')} · {zone}
                <input
                  type="datetime-local"
                  required
                  value={until}
                  min={inputTime(Date.now() + 60000)}
                  onChange={(e) => setUntil(e.target.value)}
                />
              </label>
            )}
            <button className="oz-button warn" disabled={invalid || save.isPending}>
              <Wrench />
              {t('Сайтты уақытша тоқтату', 'Приостановить сайт', 'Pause site')}
            </button>
          </form>
        )}
      </section>
      <section className="oz-card">
        <h2>
          <Activity />
          {t('Жұмыс тарихы', 'История работ', 'Maintenance history')}
        </h2>
        <History items={d.history} page={page} set={setPage} />
      </section>
      {confirm && !d.paused && (
        <Modal
          title={t('Сайтты тоқтату керек пе?', 'Приостановить сайт?', 'Pause site?')}
          close={() => setConfirm(false)}
          subtitle={t(
            'Қолданушылар барлық қызметке қол жеткізе алмайды.',
            'Все сервисы станут недоступны пользователям.',
            'All services will be unavailable to users.',
          )}
        >
          <p>{reason}</p>
          <b>
            {iso
              ? formatDate(iso) + ' · ' + zone
              : t('Қолмен іске қосылады', 'До ручного запуска', 'Until manual restart')}
          </b>
          <div className="oz-footer">
            <button className="oz-button" onClick={() => setConfirm(false)}>
              {t('Бас тарту', 'Отмена', 'Cancel')}
            </button>
            <button
              className="oz-button danger"
              disabled={invalid || save.isPending}
              onClick={() => save.mutate({ action: 'pause', data: { reason, until: iso } })}
            >
              {t('Тоқтату', 'Приостановить', 'Pause')}
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}
