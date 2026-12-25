import { useEffect, useRef, useState } from 'react';
import { CheckCircle2, LockKeyhole, Send } from 'lucide-react';
import { type Lang, say } from '../content';
import { Checklist, Files } from './Files';
import { invitation } from './packet';
import { transmit } from './transfer';
import '../styles.css';
import './style.css';

export default function Upload() {
  const [session] = useState(() => invitation(window.location.hash));
  const [lang, setLang] = useState<Lang>(session?.lang || 'kk');
  const [consent, setConsent] = useState(false);
  const [files, setFiles] = useState<File[]>([]);
  const [expired, setExpired] = useState(!session);
  const [progress, setProgress] = useState<number | null>(null);
  const [done, setDone] = useState(false);
  const [error, setError] = useState(false);
  const sending = progress !== null;
  const controller = useRef<AbortController>();
  const t = say(lang);
  useEffect(() => {
    if (!session) return;
    const timer = setTimeout(() => {
      controller.current?.abort();
      setFiles([]);
      setExpired(true);
    }, Math.max(0, session.expires - Date.now()));
    return () => {
      clearTimeout(timer);
      controller.current?.abort();
    };
  }, [session]);
  async function send() {
    if (!session || !consent || !files.length || sending || expired) return;
    const task = new AbortController();
    controller.current = task;
    setError(false);
    setProgress(0);
    try {
      await transmit(session, files, consent, task.signal, setProgress);
      setDone(true);
      setFiles([]);
      window.history.replaceState(null, '', window.location.pathname);
    } catch {
      setError(true);
    } finally {
      task.abort();
      setProgress(null);
    }
  }
  return (
    <div className='bk-page' lang={lang}>
      <main className='bk-main bi-upload'>
        <header className='bk-top'>
          <div className='bk-brand'>
            <img src='/ozimiz.svg' width='30' height='30' alt='' />OzimizGO
          </div>
          <div className='bi-actions'>
            {(['kk', 'ru', 'en'] as const).map((l) => (
              <button
                type='button'
                key={l}
                className='bk-link'
                aria-pressed={lang === l}
                onClick={() => setLang(l)}
              >
                {l === 'kk' ? 'ҚАЗ' : l.toUpperCase()}
              </button>
            ))}
          </div>
        </header>
        <section className='bk-card bi-stack'>
          <div className='bk-eyebrow'>
            <LockKeyhole size={16} />
            {t('Банкроттықты талдау', 'Анализ банкротства', 'Bankruptcy assessment')}
          </div>
          {done
            ? (
              <div role='status' className='bi-success'>
                <CheckCircle2 size={36} />
                <h1>{t('Құжаттар қабылданды', 'Документы получены', 'Documents received')}</h1>
                <p>
                  {t(
                    'Маман файлдарды алды. Бұл бетті жабуға болады.',
                    'Специалист получил файлы. Страницу можно закрыть.',
                    'Your specialist received the files. You can close this page.',
                  )}
                </p>
              </div>
            )
            : expired
            ? (
              <p role='alert'>
                {t(
                  'Сілтеме жарамсыз немесе мерзімі аяқталған. Маманнан жаңа сілтеме сұраңыз.',
                  'Ссылка неверна или истекла. Запросите у специалиста новую ссылку.',
                  'Invalid or expired link. Ask for a new link.',
                )}
              </p>
            )
            : (
              <>
                <div>
                  <h1>{t('Құжаттарды жіберу', 'Отправить документы', 'Send documents')}</h1>
                  <p className='bk-desc'>
                    {t(
                      'Сілтемені жіберген маманмен кодты салыстырыңыз. Ол осы бетте онлайн болуы керек.',
                      'Сверьте код со специалистом, приславшим ссылку. Его страница должна быть открыта.',
                      'Check the code with your specialist. They must keep this page open.',
                    )}
                  </p>
                  <div className='bi-code'>
                    {session.id.slice(-8)} · {t('Мерзімі', 'До', 'Until')}{' '}
                    {new Date(session.expires).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </div>
                </div>
                <div>
                  <Checklist lang={lang} />
                </div>
                <Files
                  lang={lang}
                  files={files}
                  locked={sending}
                  change={(list) => {
                    setFiles(list);
                    setConsent(false);
                    setError(false);
                  }}
                />
                <a href={'/terms?lang=' + lang + '#data'} target='_blank' rel='noopener noreferrer' className='text-sm underline underline-offset-2'>
                  {t('Пайдаланушы келісімі', 'Пользовательское соглашение', 'User Agreement')}
                </a>
                <label className='bk-confirm'>
                  <input
                    type='checkbox'
                    disabled={sending}
                    checked={consent}
                    onChange={(e) => setConsent(e.target.checked)}
                  />
                  {t(
                    'Құжаттарымды сілтеме берген маманға шифрлап жіберуге және банкроттықты талдау үшін деректерімді өңдеуге келісемін. Фото мен сканды тану үшін маман оларды Lovable AI (Google Gemini) қызметіне жібере алады.',
                    'Согласен на зашифрованную передачу документов специалисту, который дал ссылку, и обработку данных для анализа банкротства. Для распознавания фото и сканов специалист может отправить их в Lovable AI (Google Gemini).',
                    'I consent to sending my documents encrypted to the specialist who provided the link and processing my data for bankruptcy assessment. The specialist may send photos and scans to Lovable AI (Google Gemini) for recognition.',
                  )}
                </label>
                {error && (
                  <p className='bk-alert' role='alert'>
                    {t(
                      'Қабылдау расталмады. Маманмен байланысып, сілтемені тексеріңіз.',
                      'Получение не подтверждено. Уточните у специалиста, активна ли ссылка.',
                      'No confirmation. Check with the specialist before resending.',
                    )}
                  </p>
                )}
                {sending && <progress value={progress} max={100} />}
                <button className='bk-primary' disabled={!consent || !files.length || sending} onClick={send}>
                  <Send size={18} />
                  {sending
                    ? t('Жіберілуде', 'Отправка', 'Sending') + ' ' + progress + '%'
                    : t('Маманға жіберу', 'Отправить специалисту', 'Send to specialist')}
                </button>
              </>
            )}
        </section>
      </main>
    </div>
  );
}
