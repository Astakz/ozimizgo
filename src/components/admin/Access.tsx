import { useEffect, useState, type ReactNode } from 'react';
import { useLocation } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Loader2, LockKeyhole, Wrench } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import Login from '@/pages/Login';
import { getAccess, useCopy, formatDate, type Access } from './control';
import { AccessContext } from './context';
import './controls.css';

export function Countdown({ until, serverTime }: { until: string; serverTime: string }) {
  const t = useCopy();
  const [now, setNow] = useState(() => Date.parse(serverTime));
  useEffect(() => {
    const delta = Date.parse(serverTime) - Date.now();
    const tick = () => setNow(Date.now() + delta);
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [serverTime]);
  const s = Math.max(0, Math.ceil((Date.parse(until) - now) / 1000));
  const labels = [
    t('Күн', 'Дни', 'Days'),
    t('Сағат', 'Часы', 'Hours'),
    t('Минут', 'Минуты', 'Minutes'),
    t('Секунд', 'Секунды', 'Seconds'),
  ];
  return (
    <div className="oz-clock" role="timer">
      {[Math.floor(s / 86400), Math.floor(s / 3600) % 24, Math.floor(s / 60) % 60, s % 60].map((n, i) => (
        <div key={i}>
          <b>{String(n).padStart(2, '0')}</b>
          <small>{labels[i]}</small>
        </div>
      ))}
    </div>
  );
}

export function StopScreen({ data }: { data: Access }) {
  const t = useCopy();
  const blocked = data.state === 'blocked';
  const Icon = blocked ? LockKeyhole : Wrench;
  return (
    <main className={'oz-stopped ' + (blocked ? 'locked' : '')}>
      <article>
        <div className="oz-orbit">
          <Icon size={46} strokeWidth={1.7} />
        </div>
        <small>
          Ozimiz<span>GO</span>
        </small>
        <h1>{blocked ? 'АККАУНТ БЛОКТАЛДЫ' : 'САЙТ УАҚЫТША ҚОЛЖЕТІМСІЗ'}</h1>
        <p>{data.reason || t('Әкімшілік шешімі', 'Решение администрации', 'Administrative decision')}</p>
        {data.note && (
          <div className="oz-note">
            <strong>{t('Әкімші түсініктемесі', 'Комментарий администратора', 'Admin comment')}</strong>
            <p>{data.note}</p>
          </div>
        )}
        <dl>
          <div>
            <dt>
              {blocked
                ? t('Бұғатталды', 'Заблокирован', 'Blocked')
                : t('Жұмыс басталды', 'Начало работ', 'Started')}
            </dt>
            <dd>{formatDate(data.start)}</dd>
          </div>
          {data.until && (
            <div>
              <dt>{t('Қайта ашылады', 'Возобновление', 'Resumes')}</dt>
              <dd>{formatDate(data.until)}</dd>
            </div>
          )}
        </dl>
        {data.until ? (
          <Countdown until={data.until} serverTime={data.now} />
        ) : (
          <p className="oz-note">
            {blocked
              ? t(
                  'Мерзімсіз бұғатталды. Аккаунтты әкімші аша алады.',
                  'Бессрочная блокировка. Доступ может вернуть администратор.',
                  'Indefinite block. An administrator can restore access.',
                )
              : t(
                  'Жұмыс аяқталғанда сайт қайта ашылады.',
                  'Сайт откроется по завершении работ.',
                  'Access will resume after maintenance.',
                )}
          </p>
        )}
        <footer>
          Asia/Almaty · {t('Деректеріңіз сақтаулы', 'Ваши данные сохранены', 'Your data is preserved')}
        </footer>
      </article>
    </main>
  );
}

export function AccessGate({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  const { pathname } = useLocation();
  const t = useCopy();
  const { data, refetch, isError } = useQuery({
    queryKey: ['oz-access', user?.id || 'guest'],
    queryFn: () => getAccess(user?.id),
    enabled: !loading,
    refetchInterval: 15000,
    refetchOnWindowFocus: 'always',
    retry: 1,
    gcTime: 0,
  });
  useEffect(() => {
    if (!data) return;
    const times = [data.until, data.next_day, data.next_month, data.unlimited_until]
      .filter(Boolean)
      .map(Date.parse);
    const delay = Math.min(...times) - Date.parse(data.now);
    if (!(delay >= 0 && delay < 2147483000)) return;
    const timer = setTimeout(() => void refetch(), delay + 100);
    return () => clearTimeout(timer);
  }, [data, refetch]);
  useEffect(() => {
    const refresh = () => void refetch();
    window.addEventListener('oz-access', refresh);
    return () => window.removeEventListener('oz-access', refresh);
  }, [refetch]);
  if (loading || !data)
    return (
      <div className="min-h-screen grid place-items-center">
        {isError ? (
          <button className="oz-button" onClick={() => refetch()}>
            {t('Байланысты қайта тексеру', 'Повторить соединение', 'Retry connection')}
          </button>
        ) : (
          <Loader2 className="animate-spin text-primary" />
        )}
      </div>
    );
  if (data.state === 'maintenance' && !user && pathname === '/admin') return <Login />;
  if (data.state !== 'ok') return <StopScreen data={data} />;
  return (
    <AccessContext.Provider value={{ access: data, refresh: () => void refetch() }}>
      {children}
    </AccessContext.Provider>
  );
}
