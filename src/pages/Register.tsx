import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ArrowRight, BriefcaseBusiness, Check, CircleAlert, Eye, EyeOff, KeyRound, Link2Off, Loader2, LockKeyhole, Mail, Scale, ShieldCheck, UserRound } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { supabase } from '@/integrations/supabase/client';
import { LanguageSwitcher } from '@/components/LanguageSwitcher';
import { toast } from '@/hooks/use-toast';
import { confirmRedemption, parseInvitation } from '@/utils/registrationInvite';
import { minimumLetters, registrationPassword } from '@/utils/registrationPassword';
import './Register.css';

async function checkInvitation(code: string) {
  if (!code) return false;
  const { data, error } = await supabase.rpc('validate_invite_code', { invite_code_value: code });
  if (error) throw error;
  if (typeof data !== 'boolean') throw Error('Invalid invitation response');
  return data;
}

type Status = 'checking' | 'valid' | 'invalid' | 'offline';

export default function Register() {
  const { hash } = useLocation();
  const invitation = parseInvitation(hash);
  return <RegistrationForm key={invitation ?? 'manual'} invitation={invitation} />;
}

function RegistrationForm({ invitation }: { invitation: string | null }) {
  const { t, i18n } = useTranslation();
  const text = (ru: string, kk: string, en: string) =>
    i18n.language.startsWith('kk') ? kk : i18n.language.startsWith('en') ? en : ru;
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const passwordInput = useRef<HTMLInputElement>(null);
  const [showPasswordError, setShowPasswordError] = useState(false);
  const strength = registrationPassword(password);
  const [visible, setVisible] = useState(false);
  const [profession, setProfession] = useState('');
  const [inviteCode, setInviteCode] = useState('');
  const [status, setStatus] = useState<Status>('checking');
  const [retry, setRetry] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const pending = useRef(false);
  const fromLink = invitation !== null;

  useEffect(() => {
    if (invitation === null) return;
    let current = true;
    setStatus('checking');
    checkInvitation(invitation)
      .then(ok => { if (current) setStatus(ok ? 'valid' : 'invalid'); })
      .catch(() => { if (current) setStatus('offline'); });
    return () => { current = false; };
  }, [invitation, retry]);

  function invalid() {
    if (fromLink) setStatus('invalid');
    else setError(t('register.invalidInvite'));
  }

  async function register(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (pending.current || (fromLink && status !== 'valid')) return;
    const code = invitation ?? inviteCode.trim().toUpperCase();
    if (!code || !name.trim() || !email.trim() || !password || !profession) {
      setError(t('register.fillAll'));
      return;
    }
    if (!strength.valid) {
      setShowPasswordError(true);
      passwordInput.current?.focus();
      return;
    }

    setError('');
    pending.current = true;
    setBusy(true);
    const createAccount = async () => {
      if (!await checkInvitation(code)) return invalid();
      const { data, error: signUpError } = await supabase.auth.signUp({
        email: email.trim(), password,
        options: { data: { name: name.trim(), invite_code: code, profession } },
      });
      if (signUpError || !data.user || data.user.identities?.length === 0) {
        if (!await checkInvitation(code)) return invalid();
        if (signUpError?.code === 'user_already_exists' || data.user?.identities?.length === 0) {
          setError(text('Этот адрес уже зарегистрирован. Войдите в аккаунт.', 'Бұл пошта тіркелген. Аккаунтыңызға кіріңіз.', 'This email is already registered. Sign in instead.'));
        } else {
          setError(signUpError?.message || t('common.tryLater'));
        }
        return;
      }
      const userId = data.user.id;
      const confirmed = await confirmRedemption(async () => {
        const { error } = await supabase.rpc('use_invite_code', { invite_code_value: code, used_by_user_id: userId });
        if (error) throw error;
      }, () => checkInvitation(code));
      if (!confirmed) {
        toast({ title: t('register.success'), variant: 'destructive', description: text(
          'Аккаунт создан, но не удалось подтвердить использование приглашения. Сообщите администратору.',
          'Аккаунт ашылды, бірақ шақырудың қолданылғанын растау мүмкін болмады. Әкімшіге хабарлаңыз.',
          'Your account was created, but we could not confirm redemption. Please contact the administrator.',
        ) });
      } else {
        toast({ title: t('register.success'), description: data.session ? t('register.successDesc') :
          text('Подтвердите почту по ссылке в письме.', 'Поштаңызға келген сілтеме арқылы тіркелуді растаңыз.', 'Check your email to confirm your account.') });
      }
      navigate(data.session ? '/' : '/login', { replace: true });
    };
    try {
      // Recheck inside the lock so two tabs in one browser cannot submit together.
      if (navigator.locks?.request) await navigator.locks.request('ozimizgo-registration', createAccount);
      else await createAccount();
    } catch {
      setError(t('common.tryLater'));
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  const unavailable = fromLink && (status === 'invalid' || status === 'offline');
  const passwordToggle = visible ? text('Скрыть пароль', 'Құпия сөзді жасыру', 'Hide password') : text('Показать пароль', 'Құпия сөзді көрсету', 'Show password');
  const minimum = text(`Минимум ${minimumLetters} букв`, `Кемінде ${minimumLetters} әріп`, `At least ${minimumLetters} letters`);
  const strengthLabel = !strength.valid
    ? minimum + (password ? ` · ${strength.count}/${minimumLetters}` : '')
    : [
      '', text('Слабый пароль', 'Әлсіз құпия сөз', 'Weak password'),
      text('Средняя надёжность', 'Сенімділігі орташа', 'Fair password'),
      text('Надёжный пароль', 'Сенімді құпия сөз', 'Strong password'),
      text('Очень надёжный пароль', 'Өте сенімді құпия сөз', 'Very strong password'),
    ][strength.level];
  const passwordTip = showPasswordError && !strength.valid
    ? text('Введите хотя бы 6 букв. Цифры и знаки не считаются буквами.', 'Кемінде 6 әріп енгізіңіз. Сан мен таңба әріпке жатпайды.', 'Enter at least 6 letters. Numbers and symbols do not count as letters.')
    : strength.predictable
      ? text('Такой пароль легко угадать. Попробуйте сочетание разных слов.', 'Бұл құпия сөзді табу оңай. Бірнеше түрлі сөзді біріктіріп көріңіз.', 'This is easy to guess. Try combining unrelated words.')
      : text('Можно начать с заглавной буквы, а в конце добавить цифры и символ, например @.', 'Бас әріптен бастап, соңына сандар мен @ сияқты таңба қосуға болады.', 'You can start with a capital letter and add numbers and a symbol like @ at the end.');
  return (
    <main className="oz-register">
      <section className="oz-signup" aria-labelledby="signup-title">
        <header>
          <Link to="/auth" className="auth-brand"><img src="/ozimiz.svg" alt="" width="36" height="34" /><span>Ozimiz<span className="site-brand__go">GO</span></span></Link>
          <LanguageSwitcher />
        </header>
        {unavailable ? (
          <div className="oz-unavailable" role="alert">
            <span><Link2Off /></span>
            <h1 id="signup-title">{status === 'invalid'
              ? text('Ссылка недействительна', 'Сілтеме жарамсыз', 'Invitation unavailable')
              : text('Не удалось проверить ссылку', 'Сілтемені тексеру мүмкін болмады', 'Could not verify this link')}</h1>
            <p>{status === 'invalid' ? text(
              'Приглашение уже использовано, отозвано или срок его действия истёк. Попросите у администратора новую ссылку.',
              'Шақыру қолданылған, өшірілген немесе мерзімі өткен. Әкімшіден жаңа сілтеме сұраңыз.',
              'This invitation has been used, revoked or expired. Ask the administrator for a new link.',
            ) : t('common.tryLater')}</p>
            {status === 'offline' && <button type="button" className="oz-join" onClick={() => setRetry(n => n + 1)}>{text('Повторить', 'Қайталау', 'Try again')}</button>}
            <Link to="/register" replace>{text('Ввести инвайт-код', 'Шақыру кодын енгізу', 'Enter an invite code')}</Link>
          </div>
        ) : (
          <>
            <h1 id="signup-title">{t('register.title')}</h1>
            {fromLink ? (
              <div className="oz-invite-status" role="status" data-valid={status === 'valid'}>
                {status === 'checking' ? <><Loader2 className="animate-spin" />{text('Проверяем приглашение…', 'Шақыру тексерілуде…', 'Checking invitation…')}</>
                  : <><ShieldCheck />{text('Приглашение подтверждено', 'Шақыру расталды', 'Invitation verified')}</>}
              </div>
            ) : <p>{t('register.subtitle')}</p>}
            {(!fromLink || status === 'valid') && (
              <form onSubmit={register} onChange={() => setError('')}>
                {!fromLink && (
                  <label>{t('register.inviteCode')}
                    <span className="oz-field"><KeyRound /><input name="invite" required autoComplete="off" autoCapitalize="characters" spellCheck={false} placeholder={t('register.invitePlaceholder')} value={inviteCode} onChange={e => setInviteCode(e.target.value.toUpperCase())} disabled={busy} /></span>
                  </label>
                )}
                <label>{t('register.name')}
                  <span className="oz-field"><UserRound /><input name="name" autoComplete="name" required placeholder={text('Иван Петров', 'Әлия Серікқызы', 'Alex Smith')} value={name} onChange={e => setName(e.target.value)} disabled={busy} /></span>
                </label>
                <label>{t('register.email')}
                  <span className="oz-field"><Mail /><input name="email" type="email" autoComplete="email" required placeholder="name@example.com" value={email} onChange={e => setEmail(e.target.value)} disabled={busy} /></span>
                </label>
                <div>
                  <label htmlFor="new-password">{t('register.password')}</label>
                  <div className="oz-field"><LockKeyhole />
                    <input
                      ref={passwordInput} name="password" id="new-password" type={visible ? 'text' : 'password'}
                      autoComplete="new-password" autoCapitalize="none" autoCorrect="off" spellCheck={false} required
                      aria-describedby="password-guide" aria-invalid={showPasswordError && !strength.valid}
                      placeholder={text('Придумайте пароль', 'Құпия сөз ойлап табыңыз', 'Choose a password')}
                      value={password} onChange={e => { setPassword(e.target.value); setShowPasswordError(false); }} disabled={busy}
                    />
                    <button type="button" aria-label={passwordToggle} title={passwordToggle} aria-controls="new-password" onClick={() => setVisible(v => !v)}>{visible ? <EyeOff /> : <Eye />}</button>
                  </div>
                  <div className="oz-password-guide" id="password-guide" data-level={strength.level}>
                    <div className="oz-strength-line" role="status" aria-atomic="true">
                      <span className="oz-strength-bars" aria-hidden="true">
                        {[1, 2, 3, 4].map(n => <span key={n} data-filled={strength.level >= n} />)}
                      </span>
                      <span>{strength.level >= 3 && <ShieldCheck aria-hidden="true" />}{strengthLabel}</span>
                    </div>
                    <small role={showPasswordError && !strength.valid ? 'alert' : undefined}>{passwordTip}</small>
                  </div>
                </div>
                <fieldset disabled={busy}>
                  <legend>{t('register.profession')}</legend>
                  <div className="oz-professions">
                    {(['Юрист', 'Адвокат'] as const).map((value, i) => (
                      <label key={value}>
                        <input type="radio" name="profession" required value={value} checked={profession === value} onChange={() => setProfession(value)} />
                        {i ? <Scale /> : <BriefcaseBusiness />}{t(i ? 'register.advocate' : 'register.lawyer')}
                        {profession === value && <Check />}
                      </label>
                    ))}
                  </div>
                </fieldset>
                {error && <p role="alert"><CircleAlert />{error}</p>}
                <button className="oz-join" type="submit" disabled={busy}>
                  {busy ? <Loader2 className="animate-spin" /> : <>{t('register.submit')}<ArrowRight /></>}
                </button>
              </form>
            )}
          </>
        )}
        <footer>{t('register.hasAccount')} <Link to="/login">{t('register.login')}</Link></footer>
      </section>
    </main>
  );
}
