import { useEffect, useRef, useState } from 'react';
import { Check, KeyRound, Loader2, Send } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { resendDelay, sendRecovery, type MailResult } from '@/recovery/actions';
import { admin, useCopy, type Profile } from './control';

function readCooldown(key: string) {
  try {
    const left = Number(sessionStorage.getItem(key)) - Date.now();
    return left > 0 && left <= resendDelay ? Math.ceil(left / 1000) : 0;
  } catch {
    return 0;
  }
}

export function RecoveryPanel({ id, email }: { id: string; email: string }) {
  const t = useCopy();
  const key = 'oz-recovery-cooldown:' + id;
  const ref = useRef(false);
  const [busy, setBusy] = useState(false);
  const [seconds, setSeconds] = useState(() => readCooldown(key));
  const [status, setStatus] = useState<MailResult>();
  useEffect(() => {
    if (!seconds) return;
    const timer = window.setTimeout(() => setSeconds((n) => Math.max(0, n - 1)), 1000);
    return () => clearTimeout(timer);
  }, [seconds]);
  async function send() {
    if (ref.current || seconds || !email) return;
    ref.current = true;
    setBusy(true);
    setStatus(undefined);
    try {
      const result = await sendRecovery(
        { id, email },
        async (uid) => (await admin<Profile>('profile', uid, { page: 0, historyPage: 0 })).user,
        (address, options) => supabase.auth.resetPasswordForEmail(address, options),
      );
      setStatus(result);
      if (result === 'requested' || result === 'limited') {
        setSeconds(resendDelay / 1000);
        try {
          sessionStorage.setItem(key, String(Date.now() + resendDelay));
        } catch {
          /* tab storage can be disabled */
        }
      }
    } finally {
      ref.current = false;
      setBusy(false);
    }
  }
  const feedback = {
    requested: t(
      'Хат жіберуге сұрау қабылданды. Қолданушы кіріс хаттары мен спамды тексерсін.',
      'Запрос принят. Попросите пользователя проверить входящие и спам.',
      'Request accepted. Ask the user to check their inbox and spam folder.',
    ),
    limited: t(
      'Хат жіберу шегіне жеттіңіз. Кейінірек қайталаңыз.',
      'Достигнут лимит отправки писем. Попробуйте позже.',
      'Email limit reached. Please try later.',
    ),
    stale: t(
      'Деректер өзгерді. Профильді қайта ашыңыз.',
      'Данные изменились. Откройте профиль заново.',
      'Details changed. Reopen the profile.',
    ),
    failed: t(
      'Сұрау орындалмады. Байланыс пен рұқсатты тексеріңіз.',
      'Не удалось отправить запрос. Проверьте подключение и права доступа.',
      'Could not request an email. Check your connection and access.',
    ),
  };
  return (
    <section className="oz-card grid gap-3">
      <div className="oz-between">
        <div className="min-w-0">
          <h2>
            <KeyRound />
            {t('Құпиясөзді қалпына келтіру', 'Восстановление пароля', 'Password recovery')}
          </h2>
          <p className="mt-1 font-semibold">{email || '—'}</p>
        </div>
        <button
          type="button"
          className="oz-button primary disabled:opacity-60"
          disabled={busy || !!seconds || !email}
          onClick={send}
        >
          {busy ? (
            <Loader2 className="animate-spin" />
          ) : status === 'requested' && seconds ? (
            <Check />
          ) : (
            <Send />
          )}
          {seconds
            ? t('Қайта жіберу', 'Отправить повторно', 'Resend') + ' · ' + seconds + ' ' + t('с', 'с', 's')
            : t('Сілтеме жіберу', 'Отправить ссылку', 'Send link')}
        </button>
      </div>
      <small>
        {t(
          'Бір реттік сілтеме тіркелген поштаға келеді. Қолданушы жаңа құпиясөзді өзі қояды.',
          'Одноразовая ссылка придёт на почту, указанную при регистрации. Пользователь сам задаст новый пароль.',
          'A one-time link goes to the registered email. The user chooses their own password.',
        )}
      </small>
      {status && (
        <p
          role="status"
          className={
            status === 'requested'
              ? 'font-semibold text-emerald-700 dark:text-emerald-300'
              : 'font-medium text-destructive'
          }
        >
          {feedback[status]}
        </p>
      )}
    </section>
  );
}
