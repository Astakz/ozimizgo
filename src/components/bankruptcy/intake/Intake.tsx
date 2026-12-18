import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, CheckCircle2, Copy, FileSearch, Link2, Loader2, ScanLine, Upload } from 'lucide-react';
import { copySigningLink, signingUrl } from '@/utils/signingLink';
import type { FileData } from '../assessment';
import { type Lang, say } from '../content';
import { Checklist, Files } from './Files';
import { keypair, lifetime } from './packet';
import { listen } from './transfer';
import { Review } from './Review';
import type { read } from './read';
import './style.css';

type Mode = 'invite' | 'local' | null;
type Props = {
  lang: Lang;
  author: string;
  mode: Mode;
  change: (mode: Mode) => void;
  apply: (data: FileData) => void;
};
function Invitation({ lang, receive }: { lang: Lang; receive: (files: File[]) => void }) {
  const t = say(lang);
  const [link, setLink] = useState('');
  const [until, setUntil] = useState(0);
  const [copied, setCopied] = useState<boolean>();
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<'expired' | 'connect' | 'origin'>();
  const [ready, setReady] = useState(false);
  const [retry, setRetry] = useState(0);
  const language = useRef(lang);
  useEffect(() => {
    const task = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    async function start() {
      setError(undefined);
      setCopied(undefined);
      setReady(false);
      setProgress(0);
      setLink('');
      let url: URL;
      try {
        url = new URL('/bankruptcy/upload', signingUrl('origin'));
      } catch {
        setError('origin');
        return;
      }
      const pair = await keypair();
      const expires = Date.now() + lifetime;
      task.signal.throwIfAborted();
      timer = setTimeout(() => {
        task.abort();
        setError('expired');
      }, lifetime);
      await listen({ ...pair, expires }, task.signal, setReady, setProgress, (files) => {
        clearTimeout(timer);
        timer = setTimeout(() => task.abort(), 12000);
        receive(files);
      });
      task.signal.throwIfAborted();
      url.hash = ['bk1', language.current, expires, pair.id].join('.');
      setLink(url.href);
      setUntil(expires);
    }
    void start().catch(() => {
      if (!task.signal.aborted) {
        task.abort();
        clearTimeout(timer);
        setError('connect');
      }
    });
    return () => {
      clearTimeout(timer);
      task.abort();
    };
  }, [receive, retry]);
  return (
    <div className='bi-stack'>
      {error
        ? (
          <>
            <p role='alert' className='bk-alert'>
              {error === 'expired'
                ? t('Сілтеме мерзімі аяқталды', 'Срок ссылки истёк', 'Link expired')
                : error === 'origin'
                ? t(
                  'Сілтемені жарияланған сайтта жасаңыз.',
                  'Создайте ссылку на опубликованном сайте.',
                  'Create the link on the published site.',
                )
                : t(
                  'Қосылу мүмкін болмады. Байланысты тексеріңіз.',
                  'Нет подключения. Проверьте сеть.',
                  'Could not connect. Check your network.',
                )}
            </p>
            {error !== 'origin' && (
              <button
                type='button'
                className='bk-soft'
                onClick={() => setRetry((x) => x + 1)}
              >
                {t('Жаңа сілтеме', 'Новая ссылка', 'New link')}
              </button>
            )}
          </>
        )
        : !link
        ? (
          <p role='status'>
            <Loader2 className='animate-spin' />
          </p>
        )
        : (
          <>
            <div className='bi-actions'>
              <div className='bi-code'>
                {link.slice(-8)} · {t('Мерзімі', 'До', 'Until')}{' '}
                {new Date(until).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
              </div>
              <span role='status'>
                {!ready
                  ? t('Қайта қосылуда…', 'Переподключение…', 'Reconnecting…')
                  : progress
                  ? t('Қабылдау', 'Получение', 'Receiving') + ' ' + progress + '%'
                  : t('Құжат күтілуде', 'Ожидание документов', 'Waiting for files')}
              </span>
            </div>
            {progress > 0 && <progress value={progress} max={100} />}
            <div className='bi-actions'>
              <input
                readOnly
                aria-label={t('Клиент сілтемесі', 'Ссылка клиента', 'Client link')}
                value={link}
                onFocus={(e) => e.currentTarget.select()}
              />
              <button
                type='button'
                className='bk-primary'
                disabled={!ready}
                onClick={async () => setCopied(await copySigningLink(link))}
              >
                <Copy size={16} />
                {copied
                  ? t('Көшірілді', 'Скопировано', 'Copied')
                  : t('Сілтемені көшіру', 'Скопировать ссылку', 'Copy link')}
              </button>
            </div>
            {copied === false && (
              <p>
                {t(
                  'Сілтемені белгілеп, қолмен көшіріңіз.',
                  'Выделите и скопируйте ссылку вручную.',
                  'Select and copy the link manually.',
                )}
              </p>
            )}
            <p className='bk-demo'>
              {t(
                'Сілтемені бір клиентке ғана жіберіп, кодты онымен салыстырыңыз. 30 минут ішінде бір топтама қабылданады. Құжат келгенше осы бетті ашық ұстаңыз. Бет жабылса не жаңартылса, сілтеме жарамсыз болады.',
                'Передайте ссылку одному клиенту и сверьте код. Одна отправка в течение 30 минут. Не закрывайте и не обновляйте страницу до получения файлов, иначе ссылка перестанет работать.',
                'Send the link to one client and compare the code. One submission within 30 minutes. Closing or refreshing the page ends the session.',
              )}
            </p>
          </>
        )}
    </div>
  );
}

export function Intake({ lang, author, mode, change, apply }: Props) {
  const t = say(lang);
  const [received, setReceived] = useState<File[]>([]);
  const [local, setLocal] = useState<File[]>([]);
  const [supplement, setSupplement] = useState<File[]>([]);
  const [request, setRequest] = useState(false);
  const [ai, setAi] = useState(false);
  const [permission, setPermission] = useState(false);
  const [results, setResults] = useState<Awaited<ReturnType<typeof read>> & { batch: number }>();
  const [busy, setBusy] = useState('');
  const [failed, setFailed] = useState(false);
  const controller = useRef<AbortController>();
  const waiting = mode === 'invite' && !received.length;
  const primary = mode === 'invite' ? received : local;
  const files = [...primary, ...supplement];
  const waitingMore = request && !supplement.length;
  useEffect(() => () => controller.current?.abort(), []);
  async function analyze() {
    const task = new AbortController();
    controller.current = task;
    setBusy('…');
    setResults(undefined);
    setFailed(false);
    try {
      const { read } = await import('./read');
      const data = await read(
        files,
        ai,
        (i, page, count, ocr) => setBusy((ocr ? 'AI · ' : '') + files[i].name + ' · ' + page + ' / ' + count),
        task.signal,
        primary.length,
      );
      task.signal.throwIfAborted();
      setResults({ ...data, batch: supplement.length });
    } catch {
      if (!task.signal.aborted) setFailed(true);
    } finally {
      if (!task.signal.aborted) setBusy('');
    }
  }
  const title = t('Клиентті автоматты тексеру', 'Автопроверка клиента', 'Automatic client review');
  return (
    <section className='bk-card bi-panel bi-stack'>
      <div className='bi-intro'>
        <div>
          <div className='bi-heading'>
            <ScanLine size={22} />
            <h3>{title}</h3>
          </div>
          {!mode && (
            <p className='bk-desc'>
              {t(
                'ГКБ немесе 1CB есебін PDF түрінде алыңыз. Деректерді тексеріп, сауалнамаға енгізіңіз.',
                'Получите PDF из ГКБ или 1CB. Проверьте данные и перенесите в анкету.',
                'Receive a GKB or 1CB PDF, review the details and fill the form.',
              )}
            </p>
          )}
        </div>
        {!mode
          ? (
            <div className='bi-actions'>
              <button type='button' className='bk-primary' onClick={() => change('invite')}>
                <Link2 size={17} />
                {t('Сілтеме жасау', 'Создать ссылку', 'Create link')}
              </button>
              <button type='button' className='bk-soft' onClick={() => change('local')}>
                <Upload size={17} />
                {t('Өзім жүктеймін', 'Загрузить самому', 'Upload here')}
              </button>
            </div>
          )
          : (
            <button
              className='bk-soft'
              type='button'
              onClick={() => {
                if (
                  (!files.length && !waiting) ||
                  window.confirm(
                    t(
                      'Сілтеме мен файлдар осы беттен өшеді. Жалғастырасыз ба?',
                      'Ссылка и файлы будут удалены с этой страницы. Продолжить?',
                      'Discard this link and the files?',
                    ),
                  )
                ) change(null);
              }}
            >
              <ArrowLeft size={16} />
              {t('Сауалнамаға оралу', 'Вернуться к анкете', 'Back to form')}
            </button>
          )}
      </div>
      {mode === 'invite' && (
        <div hidden={!waiting}>
          <Invitation lang={lang} receive={setReceived} />
        </div>
      )}
      {mode && !waiting && (
        <>
          {mode === 'local'
            ? (
              <div>
                <Checklist lang={lang} />
              </div>
            )
            : (
              <div className='bi-heading'>
                <CheckCircle2 size={20} />
                {t('Клиенттің құжаттары келді', 'Документы клиента получены', 'Client files received')}
              </div>
            )}
          <Files
            lang={lang}
            files={primary}
            removeOnly={mode === 'invite'}
            locked={!!busy || waitingMore}
            change={mode === 'invite' && primary.length === 1 ? undefined : (next) => {
              setResults(undefined);
              setPermission(false);
              setFailed(false);
              if (mode === 'invite') setReceived(next);
              else setLocal(next);
            }}
          />
          {request && (
            <div hidden={!waitingMore} className='bi-more'>
              <h3>
                {t(
                  'Қосымша құжаттарға сілтеме',
                  'Ссылка для дополнительных документов',
                  'Link for supporting files',
                )}
              </h3>
              <Invitation lang={lang} receive={setSupplement} />
              {waitingMore && (
                <button type='button' className='bk-link' onClick={() => setRequest(false)}>
                  {t('Сұрауды тоқтату', 'Отменить запрос', 'Cancel request')}
                </button>
              )}
            </div>
          )}
          {!!supplement.length && (
            <div>
              <b>
                {t(
                  'Қосымша файлдар келді. Құжаттарды қайта оқыңыз.',
                  'Дополнительные файлы получены. Повторите чтение.',
                  'Additional files received. Read the documents again.',
                )}
              </b>
              <Files
                lang={lang}
                files={supplement}
                locked={!!busy}
                removeOnly
                change={(next) => {
                  setResults(undefined);
                  setSupplement(next);
                  if (!next.length) setRequest(false);
                }}
              />
            </div>
          )}
          {!waitingMore && files.length > 0 && (
            <>
              {mode === 'local' && (
                <label className='bk-confirm'>
                  <input
                    type='checkbox'
                    disabled={!!busy}
                    checked={permission}
                    onChange={(e) => setPermission(e.target.checked)}
                  />
                  {t(
                    'Клиент деректерін өңдеуге келісім алдым',
                    'Получено согласие клиента на обработку данных',
                    'I have the client’s consent to process this data',
                  )}
                </label>
              )}
              <label className='bk-confirm'>
                <input
                  type='checkbox'
                  disabled={!!busy}
                  checked={ai}
                  onChange={(e) => {
                    setAi(e.target.checked);
                    setResults(undefined);
                  }}
                />
                {t(
                  'Клиент келісімімен фото мен сканды Lovable AI (Google Gemini) арқылы тану. AI лимиті жұмсалады.',
                  'С согласия клиента распознать фото и сканы через Lovable AI (Google Gemini). Расходуется лимит ИИ.',
                  'Recognize photos and scans with Lovable AI (Google Gemini) with the client’s consent. Counts toward AI usage.',
                )}
              </label>
              <p className='bk-desc'>
                {t(
                  'Мәтіндік PDF осы браузерде оқылады. Бір PDF үшін 100 бетке дейін. AI бір талдауда 10 бетке дейін таниды.',
                  'Текстовые PDF читаются в браузере. До 100 страниц на PDF. ИИ распознает до 10 страниц за анализ.',
                  'Text PDFs are read in this browser. Up to 100 pages per PDF and 10 AI scans per run.',
                )}
              </p>
              <button
                type='button'
                className='bk-primary'
                disabled={!!busy || (mode === 'local' && !permission) ||
                  (!ai && files.every((f) => !f.name.toLowerCase().endsWith('.pdf')))}
                onClick={analyze}
              >
                {busy
                  ? (
                    <>
                      <Loader2 className='animate-spin' size={18} />
                      {busy}
                    </>
                  )
                  : (
                    <>
                      <FileSearch size={18} />
                      {t('Құжаттарды оқу', 'Прочитать документы', 'Read documents')}
                    </>
                  )}
              </button>
              {failed && (
                <p className='bk-alert' role='alert'>
                  {t(
                    'Құжаттар оқылмады. Қайталап көріңіз.',
                    'Не удалось прочитать файлы. Повторите попытку.',
                    'Could not read the files. Retry.',
                  )}
                </p>
              )}
              {results && (results.batch === supplement.length) && (mode === 'invite' || permission) && (
                <Review
                  lang={lang}
                  author={author}
                  files={files}
                  results={results}
                  apply={apply}
                  supplement={!request && (
                    <button
                      type='button'
                      className='bk-soft'
                      onClick={() => {
                        setRequest(true);
                        window.scrollTo(0, 0);
                      }}
                    >
                      <Link2 size={16} />
                      {t(
                        'Қосымша құжат сұрату',
                        'Запросить дополнительные документы',
                        'Request supporting documents',
                      )}
                    </button>
                  )}
                />
              )}
            </>
          )}
        </>
      )}
    </section>
  );
}
