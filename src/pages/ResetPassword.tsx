import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  ArrowRight,
  Check,
  CircleAlert,
  Eye,
  EyeOff,
  KeyRound,
  Link2Off,
  Loader2,
  LockKeyhole,
  Mail,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { LanguageSwitcher } from '@/components/LanguageSwitcher';
import { beginRecovery } from '@/recovery/client';
import { minimumLetters, registrationPassword } from '@/utils/registrationPassword';
import './Register.css';
import './ResetPassword.css';

type Flow = ReturnType<typeof beginRecovery>;
type ErrorCode = Exclude<Awaited<ReturnType<Flow['save']>>, 'busy' | 'saved' | 'expired'>;
type Phase = 'opening' | 'ready' | 'expired' | 'offline' | 'limited';

export default function ResetPassword() {
  const { i18n } = useTranslation();
  const t = (kk: string, ru: string, en: string) =>
    i18n.language.startsWith('kk') ? kk : i18n.language.startsWith('en') ? en : ru;
  const navigate = useNavigate();
  const flow = useRef<Flow>();
  const opening = useRef<ReturnType<Flow['open']>>();
  const [phase, setPhase] = useState<Phase>('opening');
  const [attempt, retry] = useState(0);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [visible, show] = useState([false, false]);
  const [issue, setIssue] = useState<ErrorCode>();
  const [busy, setBusy] = useState(false);
  const submitting = useRef(false);
  const strength = registrationPassword(password);
  const match = !!confirmation && password === confirmation;

  useEffect(() => {
    const session = (flow.current ??= beginRecovery());
    let active = true;
    const task = (opening.current ??= session.open());
    task.then((result) => {
      if (!active) return;
      if (result === 'network' || result === 'limited') opening.current = undefined;
      setPhase(result === 'network' ? 'offline' : result);
    });
    function expire() {
      if (!active || submitting.current) return;
      opening.current = undefined;
      void session.close();
      setPhase('expired');
      setPassword('');
      setConfirmation('');
      setEmail('');
    }
    const timer = window.setTimeout(expire, Math.max(session.deadline - Date.now(), 0));
    window.addEventListener('pagehide', expire);
    return () => {
      active = false;
      window.clearTimeout(timer);
      window.removeEventListener('pagehide', expire);
    };
  }, [attempt]);

  async function save(e: FormEvent) {
    e.preventDefault();
    if (!flow.current || phase !== 'ready' || submitting.current) return;
    submitting.current = true;
    setBusy(true);
    setIssue(undefined);
    show([false, false]);
    const result = await flow.current.save(email, password, confirmation);
    submitting.current = false;
    setBusy(false);
    if (result === 'saved') {
      setPassword('');
      setConfirmation('');
      navigate('/login', { replace: true, state: { resetEmail: email.trim() } });
    } else if (result === 'expired') {
      void flow.current.close();
      setPassword('');
      setConfirmation('');
      setEmail('');
      setPhase('expired');
    } else if (result !== 'busy') {
      setIssue(result);
      const id =
        result === 'email' || result === 'wrong' ? 'email' : result === 'mismatch' ? 'confirm' : 'new';
      requestAnimationFrame(() => document.getElementById('recovery-' + id)?.focus());
    }
  }
  const errors: Record<ErrorCode, string> = {
    email: t(
      'Пошта мекенжайын тексеріңіз.',
      'Проверьте адрес электронной почты.',
      'Check the email address.',
    ),
    wrong: t(
      'Бұл пошта сілтемеге сәйкес келмейді. Тіркелген мекенжайды енгізіңіз.',
      'Почта не совпадает. Введите адрес, на который пришла ссылка.',
      'Enter the registered address that received this link.',
    ),
    minimum: t(
      'Құпиясөзде кемінде 6 әріп болуы керек.',
      'В пароле должно быть не менее 6 букв.',
      'Use at least 6 letters.',
    ),
    mismatch: t('Құпиясөздер сәйкес келмейді.', 'Пароли не совпадают.', 'Passwords do not match.'),
    same: t(
      'Жаңа құпиясөз бұрынғысынан өзгеше болуы керек.',
      'Новый пароль должен отличаться от старого.',
      'Choose a different password from the previous one.',
    ),
    weak: t(
      'Жүйе бұл құпиясөзді қабылдамады. Басқа құпиясөз енгізіңіз.',
      'Система отклонила пароль. Выберите другой.',
      'The system rejected this password. Choose a different one.',
    ),
    rejected: t(
      'Құпиясөз сақталмады. Басқасын енгізіп көріңіз.',
      'Не удалось сохранить пароль. Попробуйте другой.',
      'Could not save this password. Try another one.',
    ),
    network: t(
      'Байланысты тексеріп, қайталаңыз.',
      'Проверьте подключение и повторите попытку.',
      'Check the connection and try again.',
    ),
    limited: t(
      'Сұрау тым көп. Сәлден кейін қайталаңыз.',
      'Слишком много запросов. Повторите позже.',
      'Too many requests. Try again later.',
    ),
  };
  const levels = [
    t('Кемінде 6 әріп', 'Не менее 6 букв', 'At least 6 letters'),
    t('Әлсіз', 'Слабый', 'Weak'),
    t('Орташа', 'Средний', 'Fair'),
    t('Сенімді', 'Надёжный', 'Strong'),
    t('Өте сенімді', 'Очень надёжный', 'Very strong'),
  ];
  const expired = phase === 'expired';
  const heading =
    phase === 'opening'
      ? t('Сілтеме тексерілуде…', 'Проверяем ссылку…', 'Checking the link…')
      : expired
        ? t('Сілтеме жарамсыз', 'Ссылка недействительна', 'Link unavailable')
        : phase !== 'ready'
          ? t('Сілтеме тексерілмеді', 'Не удалось проверить ссылку', 'Could not verify link')
          : t('Жаңа құпиясөз', 'Новый пароль', 'New password');
  const labels = [
    t('Жаңа құпиясөз', 'Новый пароль', 'New password'),
    t('Құпиясөзді қайталаңыз', 'Повторите пароль', 'Confirm password'),
  ];
  return (
    <main className="oz-register">
      <section className="oz-signup oz-recover" aria-labelledby="recovery-title">
        <header>
          <a href="/login" className="auth-brand">
            <img src="/ozimiz.svg" alt="" width="36" height="34" />
            <span>
              Ozimiz<span className="site-brand__go">GO</span>
            </span>
          </a>
          <LanguageSwitcher />
        </header>
        <div className="oz-recover-icon" data-expired={expired}>
          {phase === 'opening' ? <Loader2 className="animate-spin" /> : expired ? <Link2Off /> : <KeyRound />}
        </div>
        <h1 id="recovery-title" aria-live="polite">
          {heading}
        </h1>
        {expired ? (
          <p>
            {t(
              'Сілтеменің мерзімі өткен немесе ол қолданылған. Әкімшіден жаңа сілтеме сұраңыз.',
              'Возможно, ссылка уже использована или срок её действия истёк. Попросите администратора отправить новую.',
              'This link has expired or was already used. Ask your administrator for a new one.',
            )}
          </p>
        ) : phase === 'offline' || phase === 'limited' ? (
          <>
            <p>{errors[phase === 'limited' ? 'limited' : 'network']}</p>
            <button
              className="oz-join"
              type="button"
              onClick={() => {
                setPhase('opening');
                retry((x) => x + 1);
              }}
            >
              <RefreshCw size={18} />
              {t('Қайталау', 'Повторить', 'Retry')}
            </button>
          </>
        ) : phase === 'ready' ? (
          <>
            <p>
              {t(
                'Тіркелген поштаңызды көрсетіп, жаңа құпиясөзді екі рет енгізіңіз.',
                'Укажите почту, с которой вы регистрировались, и дважды введите новый пароль.',
                'Enter your registered email and your new password twice.',
              )}
            </p>
            <form onSubmit={save} noValidate>
              <div>
                <label htmlFor="recovery-email">
                  {t('Тіркелген пошта', 'Почта при регистрации', 'Registered email')}
                </label>
                <div className="oz-field">
                  <Mail />
                  <input
                    id="recovery-email"
                    type="email"
                    required
                    autoComplete="username"
                    autoCapitalize="none"
                    spellCheck={false}
                    inputMode="email"
                    disabled={busy}
                    placeholder="name@example.com"
                    value={email}
                    aria-invalid={issue === 'email' || issue === 'wrong'}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      setIssue(undefined);
                    }}
                  />
                </div>
              </div>
              {labels.map((title, i) => {
                const id = i ? 'recovery-confirm' : 'recovery-new';
                const toggle = visible[i] ? t('Жасыру', 'Скрыть', 'Hide') : t('Көрсету', 'Показать', 'Show');
                return (
                  <div key={id}>
                    <label htmlFor={id}>{title}</label>
                    <div className="oz-field">
                      <LockKeyhole />
                      <input
                        id={id}
                        type={visible[i] ? 'text' : 'password'}
                        autoComplete="new-password"
                        required
                        disabled={busy}
                        aria-invalid={
                          i
                            ? issue === 'mismatch'
                            : issue === 'minimum' ||
                              issue === 'weak' ||
                              issue === 'same' ||
                              issue === 'rejected'
                        }
                        value={i ? confirmation : password}
                        placeholder={
                          i ? t('Қайта енгізіңіз', 'Введите ещё раз', 'Enter it again') : '••••••••'
                        }
                        onChange={(e) => {
                          (i ? setConfirmation : setPassword)(e.target.value);
                          setIssue(undefined);
                        }}
                      />
                      <button
                        type="button"
                        disabled={busy}
                        aria-label={toggle + ' · ' + title}
                        aria-pressed={visible[i]}
                        onClick={() => show((values) => values.map((v, n) => (n === i ? !v : v)))}
                      >
                        {visible[i] ? <EyeOff /> : <Eye />}
                      </button>
                    </div>
                    {i === 0 && (
                      <div className="oz-password-guide" data-level={strength.level}>
                        <div className="oz-strength-line" role="status">
                          <span className="oz-strength-bars" aria-hidden="true">
                            {[1, 2, 3, 4].map((n) => (
                              <span key={n} data-filled={strength.level >= n} />
                            ))}
                          </span>
                          <span>
                            {strength.valid
                              ? levels[strength.level]
                              : levels[0] + (password ? ' · ' + strength.count + '/' + minimumLetters : '')}
                          </span>
                        </div>
                      </div>
                    )}
                    {i === 1 && confirmation && (
                      <div role="status" className="oz-match" data-ok={match}>
                        {match ? (
                          <>
                            <Check />
                            {t('Құпиясөздер сәйкес келеді', 'Пароли совпадают', 'Passwords match')}
                          </>
                        ) : (
                          errors.mismatch
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
              {issue && !(issue === 'mismatch' && confirmation) && (
                <p role="alert">
                  <CircleAlert />
                  {errors[issue]}
                </p>
              )}
              <button className="oz-join" type="submit" disabled={busy}>
                {busy ? <Loader2 className="animate-spin" /> : <ShieldCheck />}
                {t('Құпиясөзді сақтау', 'Сохранить пароль', 'Save password')}
                <ArrowRight />
              </button>
            </form>
          </>
        ) : null}
        <footer>
          <a href="/login">{t('Кіруге оралу', 'Вернуться ко входу', 'Back to sign in')}</a>
        </footer>
      </section>
    </main>
  );
}
