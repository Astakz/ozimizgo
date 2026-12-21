import { useState, useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Activity, Clock3, Database, Gauge, LogIn, RefreshCw, Users } from 'lucide-react';
import { operations, useCopy, formatDate, num, percent, type Account } from './control';
import { useAccess } from './context';
import { pageDuration } from './services';
import { useMonitor, type Presence } from './useMonitor';
import './operations.css';

export function PresenceLabel() {
  const t = useCopy();
  return (
    <span className="oz-tag green oz-online">
      <i />
      {t('Онлайн', 'Онлайн', 'Online')}
    </span>
  );
}

export function Monitor() {
  const t = useCopy();
  const { data, isError, refetch, isFetching } = useMonitor();
  const [work, setWork] = useState<{ count: number; at: number; rate?: number }>();
  const [samples, setSamples] = useState<number[]>([]);
  const ms = t('мс', 'мс', 'ms');
  useEffect(() => {
    if (!data) return;
    setSamples((old) => [...old.slice(-19), data.latency]);
    const count = data.transactions;
    const at = Date.parse(data.now);
    if (count != null)
      setWork((prev) => {
        const elapsed = prev ? at - prev.at : 0;
        return {
          count,
          at,
          rate:
            prev && elapsed >= 1000 && count >= prev.count
              ? ((count - prev.count) * 1000) / elapsed
              : undefined,
        };
      });
  }, [data]);
  const peak = Math.max(1, ...samples);
  const page = pageDuration();
  const retry = (
    <button
      className="oz-button"
      aria-label={t('Жаңарту', 'Обновить', 'Refresh')}
      onClick={() => void refetch()}
      disabled={isFetching}
    >
      <RefreshCw className={isFetching ? 'animate-spin' : ''} />
    </button>
  );
  if (isError || !data)
    return (
      <section className="oz-card oz-wide oz-between">
        {isError
          ? t('Өлшемдерді алу мүмкін болмады', 'Не удалось получить показатели', 'Metrics unavailable')
          : '…'}
        {retry}
      </section>
    );
  const load = data.speed?.ms ?? page;
  const hasDb = data.capacity > 0;
  return (
    <section className="oz-card oz-wide oz-ops">
      <div className="oz-between">
        <div>
          <h2>
            <Activity />
            {t('Сайттың жұмысы', 'Работа сайта', 'Site performance')}
          </h2>
          <small>
            {formatDate(data.now)} · Asia/Almaty · {t('Жаңарту', 'Обновление', 'Refresh')} {hasDb ? 15 : 30}{' '}
            {t('с', 'с', 's')}
          </small>
        </div>
        {retry}
      </div>
      <div className="oz-kpis">
        <div>
          <span>
            <Users />
            {t('Онлайн', 'Онлайн', 'Online')}
          </span>
          <strong>{num(data.online)}</strong>
          <small>{t('Соңғы 90 секундта', 'За последние 90 секунд', 'Past 90 seconds')}</small>
        </div>
        <div>
          <span>
            <Clock3 />
            {t('Сервер жауабы', 'Отклик сервера', 'Server response')}
          </span>
          <strong>
            {num(data.latency)} <em>{ms}</em>
          </strong>
          {samples.length > 1 ? (
            <div
              className="oz-pulse"
              aria-label={t('Соңғы өлшемдер', 'Последние замеры', 'Recent measurements')}
            >
              {samples.map((sample, i) => (
                <i
                  key={i}
                  title={sample + ' ' + ms}
                  style={{ height: Math.max(2, (100 * sample) / peak) + '%' }}
                />
              ))}
            </div>
          ) : (
            <small>
              {t('Браузерден серверге және кері', 'От браузера до сервера и обратно', 'Browser round trip')}
            </small>
          )}
        </div>
        <div>
          <span>
            <Gauge />
            {t('Беттің жүктелуі', 'Загрузка страницы', 'Page load')}
          </span>
          <strong>
            {load == null ? '—' : num(load)} {load != null && <em>{ms}</em>}
          </strong>
          <small>
            {data.speed?.samples
              ? t('15 мин медианасы', 'Медиана за 15 мин', '15 min median') + ' · ' + num(data.speed.samples)
              : t('Осы браузерде', 'В этом браузере', 'This browser')}
          </small>
        </div>
        <div>
          <span>
            <Database />
            {t('Базаға қосылымдар', 'Подключения к БД', 'DB connections')}
          </span>
          {hasDb ? (
            <>
              <strong>
                {data.connections} <em>/ {data.capacity}</em>
              </strong>
              <div className="oz-db-track">
                <i style={{ width: percent(data.connections, data.capacity) + '%' }} />
              </div>
            </>
          ) : (
            <>
              <strong>—</strong>
              <small>{t('Дерек қолжетімсіз', 'Данные недоступны', 'Data unavailable')}</small>
            </>
          )}
        </div>
      </div>
      {hasDb && (
        <div className="oz-db-meta">
          {data.transactions != null && (
            <span>
              {t('Секундына транзакциялар', 'Транзакции БД в секунду', 'DB transactions per second')}{' '}
              <b>{work?.rate == null ? '…' : work.rate.toFixed(1)}</b>
            </span>
          )}
          <span>
            {t('Орындалып жатқан SQL', 'Активные запросы SQL', 'Running SQL')} <b>{data.active}</b>
          </span>
          <span>
            {t('Бұғаттың алынуын күтуде', 'Ожидают снятия блокировки', 'Waiting on locks')}{' '}
            <b>{data.waiting}</b>
          </span>
          <span>
            {t('Орындалып жатқан AI сұраныстары', 'Запросы ИИ в работе', 'AI requests in progress')}{' '}
            <b>{data.pending}</b>
          </span>
        </div>
      )}
    </section>
  );
}

export function LoginHistory({ user }: { user: Account }) {
  const t = useCopy();
  const live = !!useAccess()?.access.ops;
  const [page, setPage] = useState(0);
  const { data, isError, refetch } = useQuery({
    queryKey: ['oz-admin', 'logins', user.id, page],
    queryFn: () => operations<Presence & { times: string[] }>('logins', user.id, { page }),
    enabled: live,
    refetchInterval: 30000,
    gcTime: 0,
    retry: 1,
  });
  if (!live) return null;
  return (
    <section className="oz-card oz-ops">
      <div className="oz-between">
        <h2>
          <LogIn />
          {t('Кіру тарихы', 'История входов', 'Sign-in history')}
        </h2>
        {data?.online && <PresenceLabel />}
        <small>Asia/Almaty</small>
      </div>
      {isError ? (
        <button className="oz-button" onClick={() => void refetch()}>
          {t('Қайталау', 'Повторить', 'Retry')}
        </button>
      ) : !data ? (
        '…'
      ) : (
        <>
          <div className="oz-db-meta">
            <span>
              {t('Соңғы кіру', 'Последний вход', 'Last sign-in')} <b>{formatDate(data.last_login)}</b>
            </span>
            <span>
              {t('Соңғы белсенділік', 'Последняя активность', 'Last activity')}{' '}
              <b>{formatDate(data.last_seen)}</b>
            </span>
          </div>
          <details>
            <summary>{t('Сақталған кіру уақыттары', 'Сохранённые входы', 'Recorded sign-ins')}</summary>
            <ol className="oz-login-times">
              {data.times.slice(0, 10).map((iso) => (
                <li key={iso}>
                  <time dateTime={iso}>{formatDate(iso)}</time>
                </li>
              ))}
            </ol>
            {data.times.length === 0 && <small>{t('Жазбалар жоқ', 'Нет записей', 'No entries')}</small>}
            {(page > 0 || data.times.length > 10) && (
              <div className="oz-wrap">
                <button className="oz-button" disabled={!page} onClick={() => setPage(page - 1)}>
                  {t('Артқа', 'Назад', 'Back')}
                </button>
                {page + 1}
                <button
                  className="oz-button"
                  disabled={data.times.length <= 10}
                  onClick={() => setPage(page + 1)}
                >
                  {t('Келесі', 'Далее', 'Next')}
                </button>
              </div>
            )}
          </details>
        </>
      )}
    </section>
  );
}
