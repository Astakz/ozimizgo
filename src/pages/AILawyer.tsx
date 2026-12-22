import { useAccess } from '@/components/admin/context';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/hooks/useAuth';
import { priorUsage } from '@/components/admin/priorUsage';
import { useTranslation } from 'react-i18next';
import { Header } from '@/components/Header';
import '@/components/legal/chat.css';
import { Badge } from '@/components/ui/badge';
import { formatDate, keys, reached, useCopy, useNames } from '@/components/admin/control';

import { LawyerChat } from '@/components/LawyerChat';

const DEFAULT_DAILY_LIMIT = 5;

const AILawyer = () => {
  const { t } = useTranslation();
  const { access, refresh } = useAccess()!;
  const { user } = useAuth();
  const legacy = !access.limits;
  const usage = useQuery({
    queryKey: ['prior-usage', user?.id],
    queryFn: () => priorUsage(user!.id),
    enabled: legacy && !!user,
    refetchInterval: 15000,
    retry: 1,
    gcTime: 0,
  });
  const names = useNames();
  const word = useCopy();
  const usedToday = (legacy ? usage.data?.count : access.used?.daily) ?? 0;
  const cap = legacy ? usage.data?.daily : access.limits?.daily;
  const unlimited = cap === null;
  const dailyLimit = cap ?? DEFAULT_DAILY_LIMIT;
  const nextDay = legacy ? usage.data?.next : access.next_day;
  const exhausted = keys.filter((k) => reached(access, k));
  if (legacy && cap != null && usedToday >= cap) exhausted.push('daily');

  const usageBadge = unlimited ? null : (
    <div className='lc-usage'>
      {legacy && !usage.data
        ? (
          usage.isError
            ? (
              <button className='oz-button' onClick={() => usage.refetch()}>
                {word('Лимитті қайта тексеру', 'Проверить лимит ещё раз', 'Retry limit check')}
              </button>
            )
            : <Badge variant='secondary'>…</Badge>
        )
        : (
          <Badge variant={dailyLimit - usedToday > 0 ? 'secondary' : 'destructive'}>
            {t('aiLawyer.usage', { used: usedToday, limit: dailyLimit })}
          </Badge>
        )}
    </div>
  );
  return (
    <div className='lc-page'>
      <Header />
      <main className='lc-main'>
        {exhausted.map((key) => (
          <div className='oz-limit-warning' key={key} role='alert'>
            <b>{names[key]}</b> · {word('Лимит аяқталды', 'Лимит исчерпан', 'Limit reached')}
            {key === 'daily' || key === 'monthly'
              ? ' · ' + formatDate(key === 'daily' ? nextDay : access.next_month) + ' (Алматы)'
              : ' · ' +
                word(
                  'Лимитті өзгерту үшін әкімшіге хабарласыңыз',
                  'Для изменения лимита обратитесь к администратору',
                  'Contact an administrator to change your limit',
                )}
          </div>
        ))}
        <LawyerChat
          title={t('aiLawyer.title')}
          usage={usageBadge}
          usedToday={usedToday}
          dailyLimit={dailyLimit}
          unlimited={unlimited}
          onUsageChange={() => {
            refresh();
            if (legacy) void usage.refetch();
          }}
        />
      </main>
    </div>
  );
};
export default AILawyer;
