import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { toast } from '@/hooks/use-toast';
import { ArrowRight, CheckCircle2, LogIn, Loader2 } from 'lucide-react';
import { loginWithAccess } from '@/auth/passwordAccess';
import { PermanentShield } from '@/components/admin/StatusIcon';
import { screenCopy } from '@/components/admin/accessCopy';
import { useTranslation } from 'react-i18next';
import './Login.css';

const Login = ({ endBlockedSession = false }: { endBlockedSession?: boolean }) => {
  const { t, i18n } = useTranslation();
  const text = (kk: string, ru: string, en: string) =>
    i18n.language.startsWith('kk') ? kk : i18n.language.startsWith('en') ? en : ru;
  const { state } = useLocation();
  const resetEmail = typeof state?.resetEmail === 'string' ? state.resetEmail : '';
  const [help, setHelp] = useState(false);
  const navigate = useNavigate();
  const [email, setEmail] = useState(resetEmail);
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);

  const emailInput = useRef<HTMLInputElement>(null);
  const pending = useRef<AbortController | null>(null);
  const closing = useRef(false);
  const [closeFailed, setCloseFailed] = useState(false);
  const [blocked, setBlocked] = useState(() => endBlockedSession || state?.permanentBlock === true);
  const disabled = loading || endBlockedSession;

  async function endSession() {
    if (closing.current) return;
    closing.current = true;
    setCloseFailed(false);
    try {
      const { error } = await supabase.auth.signOut({ scope: 'local' });
      if (error) throw error;
    } catch {
      closing.current = false;
      setCloseFailed(true);
    }
  }

  useEffect(() => {
    if (endBlockedSession) void endSession();
    else if (state?.permanentBlock) navigate('/login', { replace: true, state: null });
  }, [endBlockedSession, navigate, state]);

  useEffect(() => () => pending.current?.abort(), []);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (disabled || pending.current) return;
    if (!email.trim() || !password.trim()) {
      toast({ title: t('common.error'), description: t('login.fillAll'), variant: 'destructive' });
      return;
    }
    const attempt = new AbortController();
    pending.current = attempt;
    setBlocked(false);
    setLoading(true);
    try {
      const result = await loginWithAccess(
        {
          url: import.meta.env.VITE_SUPABASE_URL,
          key: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
          destination: supabase.auth,
        },
        { email: email.trim(), password },
        attempt.signal,
      );
      if (result === 'ok' || result === 'temporary') {
        if (result === 'ok') toast({ title: t('login.success'), description: t('login.successDesc') });
        navigate(window.location.pathname === '/admin' ? '/admin' : '/', { replace: true });
        return;
      }
      if (attempt.signal.aborted) return;
      if (result === 'permanent') {
        setPassword('');
        setHelp(false);
        setBlocked(true);
        return;
      }
      const description = result === 'invalid' ? t('login.invalidCreds')
        : result === 'maintenance' ? text(screenCopy.kk.maintenance.title, screenCopy.ru.maintenance.title, 'Maintenance in progress')
        : result === 'limited' ? text('Кіру әрекеті тым көп. Кейінірек қайталаңыз.', 'Слишком много попыток. Повторите позже.', 'Too many attempts. Try again later.')
        : t('common.tryLater');
      toast({ title: t('login.error'), description, variant: 'destructive' });
    } catch {
      toast({ title: t('login.error'), description: t('common.tryLater'), variant: 'destructive' });
    } finally {
      pending.current = null;
      setLoading(false);
    }
  };

  return (
    <div className="account-page min-h-screen flex items-center justify-center bg-background px-4 py-8">
      <Card className="w-full max-w-md shadow-elevated animate-fade-in">
        <CardHeader className="text-center">
          <div className="mx-auto mb-3 w-12 h-12 rounded-2xl bg-secondary flex items-center justify-center">
            <LogIn className="w-6 h-6 text-secondary-foreground" />
          </div>
          <CardTitle className="text-2xl">{t('login.title')}</CardTitle>
          <CardDescription>{t('login.subtitle')}</CardDescription>
        </CardHeader>
        <CardContent>
          {resetEmail && !blocked && <p role="status" className="mb-4 flex items-start gap-2 rounded-xl bg-emerald-500/10 p-3 text-sm font-medium text-emerald-800 dark:text-emerald-300">
            <CheckCircle2 size={18} className="shrink-0" />
            {text('Құпиясөз сақталды. Жаңа құпиясөзбен кіріңіз.', 'Пароль сохранён. Войдите с новым паролем.', 'Password saved. Sign in with your new password.')}
          </p>}
          <form onSubmit={handleLogin} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="email">{t('login.email')}</Label>
              <Input ref={emailInput} id="email" autoComplete="username" type="email" placeholder="example@mail.com" value={email} onChange={(e) => { setEmail(e.target.value); setBlocked(false); }} disabled={disabled} />
            </div>
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Label htmlFor="password">{t('login.password')}</Label>
                <button type="button" className="text-xs font-semibold text-primary hover:underline py-1"
                  aria-expanded={help} aria-controls="recovery-help" onClick={() => setHelp(!help)}>
                  {text('Құпиясөзді ұмыттыңыз ба?', 'Забыли пароль?', 'Forgot password?')}
                </button>
              </div>
              <p id="recovery-help" hidden={!help} className="rounded-xl bg-primary/5 px-3 py-2 text-sm text-muted-foreground">
                {text('Әкімшіден тіркелген поштаңызға бір реттік сілтеме жіберуді сұраңыз. Сілтемені ашып, жаңа құпиясөз қойыңыз.', 'Попросите администратора отправить одноразовую ссылку на вашу почту. Откройте её и задайте новый пароль.', 'Ask the administrator to send a one-time link to your registered email. Open it to choose a new password.')}
              </p>
              <Input aria-describedby={blocked ? "blocked-login" : undefined} id="password" autoComplete="current-password" autoFocus={!!resetEmail} type="password" placeholder={blocked ? '' : '••••••'} value={password} onChange={(e) => setPassword(e.target.value)} disabled={disabled} />
            </div>
            {blocked && (
              <div className="oz-login-alert" id="blocked-login" role="alert">
                <PermanentShield />
                <div>
                  <strong>
                    {text(screenCopy.kk.blocked.permanentTitle, screenCopy.ru.blocked.permanentTitle, 'Account permanently blocked')}
                  </strong>
                  <p>{text('Аккаунтыңызды тек әкімші қайта аша алады.', 'Восстановить доступ может только администратор.', 'Only an administrator can restore access.')}</p>
                  {endBlockedSession ? (
                    closeFailed && (
                      <button type="button" onClick={endSession}>
                        {text('Қайта шығып көру', 'Повторить выход', 'Retry sign-out')}
                      </button>
                    )
                  ) : (
                    <button type="button" onClick={() => {
                      setBlocked(false);
                      setEmail('');
                      setPassword('');
                      emailInput.current?.focus();
                    }}>
                      {text('Басқа аккаунтпен кіру', 'Сменить аккаунт', 'Use another account')}
                      <ArrowRight size={15} aria-hidden="true" />
                    </button>
                  )}
                </div>
              </div>
            )}
            <Button type="submit" className="w-full" disabled={disabled || (blocked && !password)}>
              {loading ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : null}
              {t('login.submit')}
            </Button>
            <p className="text-center text-sm text-muted-foreground">
              {t('login.noAccount')}{' '}
              <Link to="/register" className="text-primary underline-offset-4 hover:underline">{t('login.register')}</Link>
            </p>
          </form>
        </CardContent>
      </Card>
    </div>
  );
};

export default Login;
