import { useAccess } from '@/components/admin/context';
import { useTranslation } from 'react-i18next';
import { Infinity as InfinityIcon, Sparkles } from 'lucide-react';
import { Header } from '@/components/Header';
import { Footer } from '@/components/Footer';
import { Badge } from '@/components/ui/badge';
import { useNames, useCopy, keys, reached, formatDate } from '@/components/admin/control';

import { locale } from '@/components/legal/labels';
import { LawyerChat } from '@/components/LawyerChat';

const DEFAULT_DAILY_LIMIT = 5;

const AILawyer = () => {
  const { t, i18n } = useTranslation();
  const { t: label } = locale(
    i18n.language.startsWith('kk') ? 'kk' : i18n.language.startsWith('en') ? 'en' : 'ru',
  );
  const { access, refresh } = useAccess()!;
  const names = useNames();
  const word = useCopy();
  const usedToday = access.used?.daily ?? 0;
  const unlimited = access.limits?.daily === null;
  const dailyLimit = access.limits?.daily ?? DEFAULT_DAILY_LIMIT;
  const unlimitedUntil = access.unlimited_until;
  const exhausted = keys.filter(k=>reached(access,k));

  return (
    <div className='min-h-screen flex flex-col bg-background'>
      <Header />
      <main className='flex-1 container mx-auto px-3 sm:px-4 py-4 sm:py-8 md:py-10'>
        <div className='max-w-6xl mx-auto space-y-6'>
          <div className='flex flex-wrap items-center gap-3 sm:gap-4'>
            <div className='inline-flex items-center justify-center w-12 h-12 rounded-full bg-primary/10'>
              <Sparkles className='h-6 w-6 text-primary' />
            </div>
            <div className='min-w-0 flex-1 basis-48'>
              <h1 className='text-2xl sm:text-3xl font-bold text-foreground'>{t('aiLawyer.title')}</h1>
              <p className='text-sm sm:text-base text-muted-foreground'>{label('tagline')}</p>
            </div>
            <div className='flex flex-wrap justify-center gap-2 mt-2'>
              {unlimited
                ? (
                  <Badge
                    variant='secondary'
                    className='gap-1 bg-emerald-500/15 text-emerald-600 border-emerald-500/30'
                  >
                    <InfinityIcon className='h-3.5 w-3.5' /> {label('unlimited')}
                  </Badge>
                )
                : (
                  <Badge variant={dailyLimit - usedToday > 0 ? 'secondary' : 'destructive'}>
                    {t('aiLawyer.usage', { used: usedToday, limit: dailyLimit })}
                  </Badge>
                )}
              {unlimited && unlimitedUntil && (
                <Badge variant='outline' className='text-xs'>
                  {formatDate(unlimitedUntil)}
                </Badge>
              )}
            </div>
          </div>

          {exhausted.map(key=><div className='oz-limit-warning' key={key} role='alert'>
            <b>{names[key]}</b> · {word('Лимит аяқталды','Лимит исчерпан','Limit reached')}
            {key==='daily' || key==='monthly' ? ' · ' + formatDate(key==='daily'?access.next_day:access.next_month) + ' (Алматы)' :
              ' · ' + word('Лимитті өзгерту үшін әкімшіге хабарласыңыз','Для изменения лимита обратитесь к администратору','Contact an administrator to change your limit')}
          </div>)}
          <LawyerChat
            usedToday={usedToday}
            dailyLimit={dailyLimit}
            unlimited={unlimited}
            onUsageChange={refresh}
          />
        </div>
      </main>
      <Footer />
    </div>
  );
};

export default AILawyer;
