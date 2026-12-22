import { useEffect, useState, type ReactNode } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useQuery } from '@tanstack/react-query';
import {
  CalendarDays,
  Clock3,
  Info,
  LockKeyhole,
  Loader2,
  MessageSquareText,
  ShieldCheck,
} from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import Login from '@/pages/Login';
import { reportNavigation, getAccess, useCopy, formatDate, type Access } from './control';
import { AccessContext } from './context';
import { displayReason, screenCopy, type ScreenLanguage } from './accessCopy';
import { AccessSignOut } from './AccessSignOut';
import { StatusIcon } from './StatusIcon';
import { services, serviceRoute, pageDuration } from './services';
import './controls.css';
let reported = false;

export function Countdown({
  until,
  serverTime,
  units,
}: {
  until: string;
  serverTime: string;
  units?: string[];
}) {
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
  const labels = units ?? [
    t('Күн', 'Дни', 'Days'),
    t('Сағат', 'Часы', 'Hours'),
    t('Минут', 'Минуты', 'Minutes'),
    t('Секунд', 'Секунды', 'Seconds'),
  ];
  return (
    <div className="oz-clock" role="timer">
      {[Math.floor(s / 86400), Math.floor(s / 3600) % 24, Math.floor(s / 60) % 60, s % 60].map((n, i) => (
        <div key={i}>
          <b className={n >= 1000 ? 'oz-long-count' : undefined}>{String(n).padStart(2, '0')}</b>
          <small>{labels[i]}</small>
        </div>
      ))}
    </div>
  );
}

export function StopScreen({ data }: { data: Access }) {
  const { i18n } = useTranslation();
  const language: ScreenLanguage = i18n.language.startsWith('kk') ? 'kk' : 'ru';
  const blocked = data.state === 'blocked';
  const copy = screenCopy[language];
  const status = blocked ? copy.blocked : copy.maintenance;
  const reason = displayReason(data.reason, blocked, language);
  return (
    <main className={'oz-stopped ' + (blocked ? 'locked' : 'maintenance')} lang={language}>
      <article aria-labelledby="oz-status-title">
        <header>
          <div className="oz-wordmark">
            <img src="/ozimiz.svg" width="28" height="26" alt="" />
            <span>
              Ozimiz<b>GO</b>
            </span>
          </div>
          <div className="oz-languages" role="group" aria-label={copy.language}>
            {(['ru', 'kk'] as const).map((code) => (
              <button
                type="button"
                key={code}
                lang={code}
                aria-pressed={language === code}
                onClick={() => void i18n.changeLanguage(code)}
              >
                {code === 'ru' ? 'Русский' : 'Қазақша'}
              </button>
            ))}
          </div>
        </header>
        <StatusIcon blocked={blocked} />
        <h1 id="oz-status-title">{status.title}</h1>
        <p className="oz-status-summary">{data.until ? status.timed : status.manual}</p>
        <dl>
          <div>
            <dt>
              <Info />
              {copy.reason}
            </dt>
            <dd dir="auto">{reason}</dd>
          </div>
          {data.note?.trim() && (
            <div className="oz-status-comment">
              <dt>
                <MessageSquareText />
                {copy.comment}
              </dt>
              <dd dir="auto">{data.note}</dd>
            </div>
          )}
          {data.start && (
            <div>
              <dt>
                <CalendarDays />
                {status.start}
              </dt>
              <dd>
                <time dateTime={data.start}>{formatDate(data.start)}</time>
              </dd>
            </div>
          )}
          {data.until && (
            <div>
              <dt>
                <Clock3 />
                {status.end}
              </dt>
              <dd>
                <time dateTime={data.until}>{formatDate(data.until)}</time>
              </dd>
            </div>
          )}
        </dl>
        {data.until && (
          <section className="oz-remaining" aria-label={status.timer}>
            <h2>{status.timer}</h2>
            <Countdown until={data.until} serverTime={data.now} units={copy.units} />
          </section>
        )}
        <AccessSignOut language={language} />
        <footer>
          <span>
            <ShieldCheck />
            {copy.saved}
          </span>
          <span title="Asia/Almaty">{copy.timeZone}</span>
        </footer>
      </article>
    </main>
  );
}

export function AccessGate({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  const { pathname, state } = useLocation();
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
    if (!user || !data?.ops || data.state !== 'ok' || reported) return;
    const send = () => {
      const ms = pageDuration();
      if (!ms || reported) return;
      reported = true;
      void reportNavigation(ms).catch(() => undefined);
    };
    // loadEventEnd is populated only after the load event handlers have returned.
    let timer: number;
    const schedule = () => {
      timer = window.setTimeout(send, 0);
    };
    if (document.readyState === 'complete') schedule();
    else window.addEventListener('load', schedule, { once: true });
    return () => {
      window.removeEventListener('load', schedule);
      window.clearTimeout(timer);
    };
  }, [data?.ops, data?.state, user]);
  useEffect(() => {
    if (!data) return;
    const times = [
      data.until,
      data.next_day,
      data.next_month,
      data.unlimited_until,
      ...Object.values(data.services ?? {}).map((r) => r.until),
    ]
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
  // Covers restored sessions and administrators blocking an already open tab.
  // Never render a protected route while the local session is being removed.
  if (user && data.state === 'blocked' && data.until == null) {
    if (pathname !== '/login' || !state?.permanentBlock) {
      return <Navigate to="/login" replace state={{ permanentBlock: true }} />;
    }
    return <Login endBlockedSession />;
  }
  if (data.state !== 'ok') return <StopScreen key={data.state} data={data} />;
  const item = serviceRoute(pathname, !!user);
  const rule = item && data.services?.[item.key];
  if (rule && item.key !== 'objection')
    return (
      <main className="min-h-screen grid place-items-center p-4 bg-muted/30">
        <section className="oz-admin oz-card w-full max-w-lg text-center">
          <span className="mx-auto font-bold text-lg">
            Ozimiz<span className="text-primary">GO</span>
          </span>
          <div className="mx-auto rounded-2xl bg-primary/10 p-5 text-primary">
            {rule.until ? (
              <Clock3 style={{ width: 32, height: 32 }} />
            ) : (
              <LockKeyhole style={{ width: 32, height: 32 }} />
            )}
          </div>
          <div>
            {rule.mode !== 'hidden' && <small>{t(item.labels[0], item.labels[1], item.labels[2])}</small>}
            <h1 className="text-xl font-bold mt-1">
              {rule.until
                ? t('Қызмет уақытша тоқтатылды', 'Сервис временно приостановлен', 'Service paused')
                : t('Қызмет қолжетімсіз', 'Сервис недоступен', 'Service unavailable')}
            </h1>
            {rule.reason && <p className="mt-2 text-muted-foreground">{rule.reason}</p>}
          </div>
          {rule.until && (
            <div>
              <p>
                {t('Қайта қосылады', 'Возобновление', 'Resumes')} · {formatDate(rule.until)}
              </p>
              <small>Asia/Almaty</small>
              <Countdown serverTime={data.now} until={rule.until} />
            </div>
          )}
          <div className="oz-wrap justify-center">
            {user &&
              services
                .filter((x) => !data.services?.[x.key])
                .map((x) => (
                  <Link className="oz-button" key={x.key} to={x.path}>
                    {t(x.labels[0], x.labels[1], x.labels[2])}
                  </Link>
                ))}
            <Link className="oz-button" to={user ? '/history' : '/login'}>
              {user ? t('Тарих', 'История', 'History') : t('Кіру', 'Войти', 'Sign in')}
            </Link>
            <button className="oz-button primary" onClick={() => void refetch()}>
              {t('Қайта тексеру', 'Проверить снова', 'Check again')}
            </button>
            <AccessSignOut />
          </div>
        </section>
      </main>
    );
  return (
    <AccessContext.Provider value={{ access: data, refresh: () => void refetch() }}>
      {children}
    </AccessContext.Provider>
  );
}
