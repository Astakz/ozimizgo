import { useState } from 'react';
import { Loader2, LogOut } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { useCopy } from './control';
import type { ScreenLanguage } from './accessCopy';

type Props = { language?: ScreenLanguage };

export function AccessSignOut({ language }: Props) {
  const { user } = useAuth();
  return user ? <SignOutButton key={user.id} language={language} /> : null;
}

function SignOutButton({ language }: Props) {
  const navigate = useNavigate();
  const siteCopy = useCopy();
  const t = language ? (kk: string, ru: string) => (language === 'kk' ? kk : ru) : siteCopy;
  const [status, setStatus] = useState<'idle' | 'pending' | 'error'>('idle');

  const busy = status === 'pending';
  const leave = async () => {
    if (busy) return;
    setStatus('pending');
    try {
      // Only end this device's session. The access policy remains in force.
      const { error } = await supabase.auth.signOut({ scope: 'local' });
      if (error) throw error;
    } catch {
      setStatus('error');
      return;
    }
    toast.success(t('Аккаунттан шықтыңыз', 'Вы вышли из аккаунта', 'Signed out'));
    navigate('/login', { replace: true });
  };

  return (
    <div className="oz-exit">
      <button type="button" className="oz-button" onClick={leave} disabled={busy} aria-busy={busy}>
        {busy ? <Loader2 className="motion-safe:animate-spin" /> : <LogOut />}
        {t('Аккаунттан шығу', 'Выйти из аккаунта', 'Sign out')}
      </button>
      {status === 'error' && (
        <p role="alert">
          {t('Аккаунттан шығу мүмкін болмады. Қайталап көріңіз.', 'Не удалось выйти. Попробуйте ещё раз.', 'Could not sign out. Try again.')}
        </p>
      )}
    </div>
  );
}
