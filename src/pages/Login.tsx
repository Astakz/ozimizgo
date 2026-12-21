import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { toast } from '@/hooks/use-toast';
import { CheckCircle2, LogIn, Loader2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';

const Login = () => {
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

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password.trim()) {
      toast({ title: t('common.error'), description: t('login.fillAll'), variant: 'destructive' });
      return;
    }
    setLoading(true);
    try {
      const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
      if (error) throw error;
      toast({ title: t('login.success'), description: t('login.successDesc') });
      navigate(window.location.pathname === '/admin' ? '/admin' : '/');
    } catch (err) {
      const message = err instanceof Error ? err.message : "";
      toast({
        title: t('login.error'),
        description: message === 'Invalid login credentials' ? t('login.invalidCreds') : message || t('common.tryLater'),
        variant: 'destructive',
      });
    } finally {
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
          {resetEmail && <p role="status" className="mb-4 flex items-start gap-2 rounded-xl bg-emerald-500/10 p-3 text-sm font-medium text-emerald-800 dark:text-emerald-300">
            <CheckCircle2 size={18} className="shrink-0" />
            {text('Құпиясөз сақталды. Жаңа құпиясөзбен кіріңіз.', 'Пароль сохранён. Войдите с новым паролем.', 'Password saved. Sign in with your new password.')}
          </p>}
          <form onSubmit={handleLogin} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="email">{t('login.email')}</Label>
              <Input id="email" autoComplete="username" type="email" placeholder="example@mail.com" value={email} onChange={(e) => setEmail(e.target.value)} disabled={loading} />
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
              <Input id="password" autoComplete="current-password" autoFocus={!!resetEmail} type="password" placeholder="••••••" value={password} onChange={(e) => setPassword(e.target.value)} disabled={loading} />
            </div>
            <Button type="submit" className="w-full" disabled={loading}>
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
