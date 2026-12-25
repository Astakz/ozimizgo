import { useAccess } from '@/components/admin/context';
import { reached } from '@/components/admin/control';
import { lazy, type ReactNode, Suspense, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  ArrowUp,
  AudioLines,
  BookOpen,
  Check,
  ChevronDown,
  FileSearch,
  FilePlus2,
  FileText,
  FolderOpen,
  Gavel,
  GitCompareArrows,
  Info,
  Languages,
  Loader2,
  type LucideIcon,
  MessageSquareText,
  Paperclip,
  PenLine,
  RotateCcw,
  Save,
  Scale,
  ShieldAlert,
  SlidersHorizontal,
  Square,
  SquarePen,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useAuth } from '@/hooks/useAuth';
import {
  inputSchema,
  type Language,
  languages,
  type Mode,
  modes,
  type SourceFile,
} from '../../supabase/functions/legal-case/schema';
import { ask, list, restore, save, toDocument } from './legal/data';
import { locale, type T } from './legal/labels';
import { accepted, readFile } from './legal/reader';
import { Attachment } from './legal/Materials';
import { OutlineDialog } from './legal/OutlineDialog';
import { ChatReply, Mark } from './legal/ChatReply';
import './voice/layout.css';
import {
  type Action,
  copy,
  fileLimit,
  needsCheck,
  nextTurn,
  requestAction,
  restoreTurns,
  type Turn,
} from './legal/conversation';

const Draft = lazy(() => import('./legal/Draft'));
const CallStage = lazy(() => import('./voice/CallStage'));
const icons: Record<Mode, LucideIcon> = {
  court: FileSearch,
  issues: ShieldAlert,
  response: Scale,
  hearing: Gavel,
  application: PenLine,
  contract: BookOpen,
  translate: Languages,
  compare: GitCompareArrows,
  consult: MessageSquareText,
};
function SavedList(
  { owner, t, open, fail }: { owner: string; t: T; open: (name: string) => void; fail: string },
) {
  const [files, setFiles] = useState<Awaited<ReturnType<typeof list>>>();
  const [failed, setFailed] = useState(false);
  const [offset, setOffset] = useState(0);
  useEffect(() => {
    let alive = true;
    setFiles(undefined);
    setFailed(false);
    list(owner, offset).then((rows) => {
      if (alive) setFiles(rows);
    }).catch(() => {
      if (alive) setFailed(true);
    });
    return () => {
      alive = false;
    };
  }, [owner, offset]);
  return (
    <section className='space-y-3 rounded-2xl border bg-card p-5'>
      <h2 className='text-xl font-semibold'>{t('saved')}</h2>
      <p className='text-sm text-muted-foreground'>{t('savedNote')}</p>
      {failed
        ? <p role='alert'>{fail}</p>
        : !files
        ? <Loader2 className='animate-spin' />
        : !files.length && <p>{t('emptyList')}</p>}
      {files?.map((file) => {
        const m = modes.find((mode) => file.name.startsWith(mode + '_'));
        return (
          <button
            key={file.name}
            className='flex w-full items-center gap-3 rounded-xl border p-4 text-left hover:bg-muted'
            onClick={() => open(file.name)}
          >
            <FileText className='size-5 shrink-0 text-primary' />
            <span className='flex-1 text-sm font-semibold'>
              {t(m ?? 'saved')}
              <span className='mt-1 block text-xs font-normal text-muted-foreground'>
                {new Date(file.created_at).toLocaleString()}
              </span>
            </span>
            <ArrowRight className='size-4' />
          </button>
        );
      })}
      <div className='flex justify-between'>
        {offset > 0 && <Button variant='outline' onClick={() => setOffset(offset - 30)}>←</Button>}
        {files?.length === 30 && <Button variant='outline' onClick={() => setOffset(offset + 30)}>→</Button>}
      </div>
    </section>
  );
}

interface LawyerChatProps {
  title: string;
  usage: ReactNode;
  usedToday: number;
  dailyLimit: number;
  unlimited: boolean;
  onUsageChange: (n: number) => void;
}
export function LawyerChat(props: LawyerChatProps) {
  const { user } = useAuth();
  return user ? <Workspace key={user.id} {...props} owner={user.id} /> : null;
}
function Workspace(
  { title, usage, usedToday, dailyLimit, unlimited, onUsageChange, owner }: LawyerChatProps & {
    owner: string;
  },
) {
  const { i18n, t: translate } = useTranslation();
  const lang = languages.find((l) => i18n.language.startsWith(l)) ?? 'ru';
  const { t, error } = locale(lang);
  const say = copy(lang);
  const { access, refresh } = useAccess()!;
  const [turns, setTurns] = useState<Turn[]>([]);
  const [message, setMessage] = useState('');
  const [picked, setPicked] = useState<SourceFile[]>([]);
  const [reviewed, setReviewed] = useState(false);
  const [mode, setMode] = useState<Mode>('consult');
  const [target, setTarget] = useState<Language>(lang === 'kk' ? 'ru' : 'kk');
  const [busy, setBusy] = useState('');
  const [pending, setPending] = useState<Turn>();
  const [draftRejected, setDraftRejected] = useState(false);
  const [failure, setFailure] = useState('');
  const [retry, setRetry] = useState<Action>();
  const [saved, setSaved] = useState(false);
  const [library, setLibrary] = useState(false);
  const [drag, setDrag] = useState(false);
  const [privacy, setPrivacy] = useState(false);
  const [epoch, setEpoch] = useState(0);
  const [far, setFar] = useState(false);
  const [voice, setVoice] = useState(false);
  const [callLanguage, setCallLanguage] = useState<Language>(lang);
  useEffect(() => setCallLanguage(lang), [lang]);
  const controller = useRef<AbortController>();
  const box = useRef<HTMLTextAreaElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const thread = useRef<HTMLDivElement>(null);
  const tail = useRef<HTMLDivElement>(null);
  const latest = turns[turns.length - 1];
  const current = latest?.input;
  const report = latest?.result?.report;
  const active = !!turns.length || !!pending;
  const hasChanges = !!(picked.length || message.trim() || (!saved && latest));
  const total = (current?.files.length ?? 0) + picked.length;
  const askOCR = needsCheck(picked);
  const atLimit = (!unlimited && usedToday >= dailyLimit) || reached(access, 'monthly') ||
    reached(access, 'total') || reached(access, 'tokens');
  const unavailable = (action: Action) =>
    atLimit ||
    (action === 'draft' ? reached(access, 'generation') : total > 0 && reached(access, 'analysis'));
  const waiting = report?.question && mode === current?.mode;
  const nextAction = waiting
    ? current.action
    : requestAction(message, !!report && !picked.length && mode === current?.mode);
  const hasText = !!message.trim();
  const canSend = !busy &&
    (hasText || picked.length > 0 ||
      !!(latest && total && (mode === 'translate' || (mode !== current.mode && mode !== 'consult')))) &&
    (!askOCR || reviewed) && !unavailable(nextAction);
  const titleNew = say('Жаңа чат', 'Новый чат', 'New chat');
  const attach = say('Құжат тіркеу', 'Прикрепить документ', 'Attach document');
  const send = say('Жіберу', 'Отправить', 'Send');
  const tools = say('Құралдар', 'Инструменты', 'Tools');
  const thinking = say('Ойланып жатырмын', 'Обдумываю ответ', 'Thinking');
  const callTitle = say('Дауыстық кеңес', 'Голосовая консультация', 'Voice consultation');
  const greeting = copy(callLanguage)('Сәлеметсіз бе! Сізге қалай көмектесе аламын?', 'Здравствуйте! Чем могу помочь?', 'Hello! How can I help?');
  const transcript = say('Әңгіме мәтіні', 'Текст разговора', 'Transcript');
  const backToChat = say('Чатқа оралу', 'Вернуться в чат', 'Back to chat');
  const startCall = () => {
    setCallLanguage(lang);
    setVoice(true);
    setFar(false);
  };
  const showFiles = () => picker.current?.click();
  const clearError = () => {
    setDraftRejected(false);
    setFailure('');
    setRetry(undefined);
  };
  const scrollEnd = () => {
    if (thread.current) thread.current.scrollTop = thread.current.scrollHeight;
  };
  useEffect(() => () => controller.current?.abort(), []);
  useLayoutEffect(() => {
    if (!box.current) return;
    box.current.style.height = 'auto';
    box.current.style.height = Math.min(145, box.current.scrollHeight) + 'px';
  }, [message, active, mode]);
  useLayoutEffect(() => {
    if (pending || failure) scrollEnd();
    else if (turns.length && thread.current && tail.current) {
      const pane = thread.current;
      const top = tail.current.getBoundingClientRect().top - pane.getBoundingClientRect().top;
      pane.scrollTop += top - 24;
    }
  }, [pending, turns.length, epoch, failure, voice]);
  function reset() {
    if (busy || (hasChanges && !window.confirm(t('reset')))) return;
    setTurns([]);
    setMessage('');
    setPicked([]);
    setReviewed(false);
    setMode('consult');
    setSaved(false);
    clearError();
    setLibrary(false);
    setEpoch((n) => n + 1);
    setFar(false);
    requestAnimationFrame(() => box.current?.focus());
  }
  async function perform(label: string, work: (signal: AbortSignal) => Promise<void>, again?: Action) {
    if (controller.current) return;
    const c = new AbortController();
    controller.current = c;
    clearError();
    setBusy(label);
    try {
      await work(c.signal);
    } catch (e) {
      if (!c.signal.aborted) {
        setFailure(error(e));
        if (again) setRetry(again);
        if (
          again === 'draft' && e instanceof Error && ['format', 'citation', 'evidence'].includes(e.message)
        ) setDraftRejected(true);
      }
    } finally {
      if (controller.current === c) {
        controller.current = undefined;
        setBusy('');
        setPending(undefined);
        refresh();
      }
    }
  }
  function stop() {
    controller.current?.abort();
    controller.current = undefined;
    setBusy('');
    setPending(undefined);
    refresh();
  }
  function choose(m: Mode) {
    if (busy) return;
    if (m === 'translate' && message.trim()) {
      setFailure(
        say(
          'Аудармаға көшу үшін мәтінді алып тастаңыз.',
          'Перед переводом уберите текст сообщения.',
          'Clear the message before translating.',
        ),
      );
      return;
    }
    if (total > fileLimit(m)) {
      setFailure(error(m === 'translate' ? 'one' : 'two'));
      return;
    }
    setMode(m);
    clearError();
    if (!total && (m === 'translate' || m === 'compare' || m === 'contract' || m === 'court')) showFiles();
    else requestAnimationFrame(() => box.current?.focus());
  }
  function add(files: File[]) {
    if (!files.length || busy) return;
    clearError();
    if (total + files.length > fileLimit(mode)) {
      setFailure(error(mode === 'translate' ? 'one' : mode === 'compare' ? 'two' : 'size'));
      return;
    }
    void perform(t('read'), async (signal) => {
      const batch: SourceFile[] = [];
      for (const file of files) {
        try {
          batch.push(
            await readFile(file, (n, count, ocr) => {
              if (!signal.aborted) setBusy(t(ocr ? 'ocr' : 'read') + ' · ' + n + '/' + count);
            }, signal),
          );
        } catch (e) {
          if (e instanceof Error && ['ocr', 'size', 'type', 'limit', 'unreadable'].includes(e.message)) {
            throw e;
          }
          throw Error('unreadable');
        }
      }
      signal.throwIfAborted();
      setPicked((prev) => [...prev, ...batch]);
      setReviewed(false);
    });
  }
  function submit(action: Action = nextAction, text = message) {
    if (busy || controller.current) return;
    if (unavailable(action)) {
      setFailure(error('limit'));
      return;
    }
    if (askOCR && !reviewed) {
      setFailure(t('checkOCR'));
      return;
    }
    if (mode === 'translate' && hasText) {
      setFailure(
        say(
          'Аудару үшін файлды ғана жіберіңіз.',
          'Для перевода отправьте только файл.',
          'Send the file alone to translate it.',
        ),
      );
      return;
    }
    const turn = nextTurn({
      previous: latest,
      mode,
      target,
      language: lang,
      added: picked,
      text,
      action,
    });
    if (voice) turn.input.language = callLanguage;
    const validated = inputSchema.safeParse(turn.input);
    if (!validated.success) {
      setFailure(error(validated.error.issues.find((i) => i.code === 'custom')?.message ?? 'invalid'));
      return;
    }
    turn.input = validated.data;
    setPending(turn);
    void perform(thinking, async (signal) => {
      const response = await ask(turn.input, signal, (stage, n, count) => {
        if (!signal.aborted) setBusy(t(stage) + (n ? ' · ' + n + '/' + count : ''));
      });
      signal.throwIfAborted();
      const document = toDocument(turn.input, response.result, locale(turn.input.language).t('translation'));
      const context = turn.input.mode === 'translate' && current
        ? { ...turn.input, note: current.note, answers: current.answers }
        : turn.input;
      setTurns((prev) => [...prev, { ...turn, input: context, result: response.result, document }]);
      setMessage('');
      setPicked([]);
      setReviewed(false);
      setSaved(false);
      if (mode === 'translate') setMode('consult');
      onUsageChange(response.used);
    }, action);
    return true;
  }
  function dictated(text: string, automatic: boolean) {
    if (controller.current || busy || mode === 'translate') return false;
    clearError();
    const next = [message.trimEnd(), text].filter(Boolean).join(' ');
    setMessage(next);
    // Never submit an existing draft, an attachment, or a filing command due to speech alone.
    if (!automatic || hasText || picked.length || mode !== 'consult' ||
      (waiting && current.action !== 'review') || requestAction(text, !!report) !== 'review') {
      requestAnimationFrame(() => box.current?.focus());
      return false;
    }
    return !!submit('review', next);
  }
  function saveChat() {
    if (!current) return;
    void perform(t('save'), async (signal) => {
      const withDoc = [...turns].reverse().find((turn) => turn.document && !turn.document.translation);
      await save({
        owner,
        version: 1,
        input: current,
        result: latest.result,
        document: latest.document ?? withDoc?.document,
        reviewed: true,
      });
      signal.throwIfAborted();
      setSaved(true);
      toast.success(t('stored'), { position: 'top-center', duration: 1600 });
    });
  }
  function open(name: string) {
    if (hasChanges && !window.confirm(t('reset'))) return;
    setLibrary(false);
    void perform(t('read'), async (signal) => {
      const data = await restore(owner, name);
      signal.throwIfAborted();
      setEpoch((i) => i + 1);
      setMode(data.input.mode === 'translate' ? 'consult' : data.input.mode);
      setTarget(data.input.target);
      if (data.result || data.document) {
        setTurns(restoreTurns(data.input, data.result, data.document));
        setPicked([]);
        setMessage('');
      } else {
        setTurns([]);
        setPicked(data.input.files);
        setMessage(data.input.note);
      }
      setSaved(true);
      setReviewed(data.reviewed);
    });
  }

  const placeholder = waiting
    ? t('answer')
    : mode === 'translate'
    ? say('Аударылатын файлды таңдаңыз', 'Выберите файл для перевода', 'Select a file to translate')
    : picked.length
    ? say(
      'Құжатты жіберіңіз немесе сұрақ қосыңыз…',
      'Отправьте документ или добавьте вопрос…',
      'Send the document or add a question…',
    )
    : mode !== 'consult'
    ? t(mode) + '…'
    : active
    ? say('Хабарлама жазыңыз…', 'Напишите сообщение…', 'Write a message…')
    : say(
      'Сұрағыңызды жазыңыз немесе құжат тіркеңіз…',
      'Задайте вопрос или прикрепите документ…',
      'Ask a question or attach a document…',
    );
  const starters: [Mode, string][] = [
    ['consult', say('Құжатты талдау', 'Разобрать документ', 'Review a document')],
    ['response', say('Қарсылық жазу', 'Составить возражение', 'Draft an objection')],
    ['contract', t('contract')],
  ];
  function sent(turn: Turn) {
    return (
      <div className='lc-out'>
        {!!turn.added.length && (
          <div className='lc-files'>
            {turn.added.map((file, i) => <Attachment key={i} file={file} language={lang} />)}
          </div>
        )}
        {turn.text && <p>{turn.text}</p>}
      </div>
    );
  }
  const working = busy && (
    <div className='lc-working' role='status'>
      <Mark thinking />
      <span>{busy}</span>
      <i aria-hidden='true'>
        <b />
        <b />
        <b />
      </i>
    </div>
  );
  const disabled = !!busy;
  const modeLabel = mode === 'consult' ? tools : t(mode);
  return (
    <div
      className={'lc-work' + (active || voice ? ' has-chat' : '') + (voice ? ' av-call' : '')}
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes('Files')) {
          e.preventDefault();
          setDrag(true);
        }
      }}
      onDragLeave={(e) => {
        if (!(e.relatedTarget instanceof Node) || !e.currentTarget.contains(e.relatedTarget)) {
          setDrag(
            false,
          );
        }
      }}
      onDrop={(e) => {
        e.preventDefault();
        setDrag(false);
        add(Array.from(e.dataTransfer.files));
      }}
    >
      <div className='lc-bar layout-width'>
        <div className='lc-identity'>
          <h1>{voice ? callTitle : title}</h1>
          {usage}
        </div>
        <div className='lc-controls'>
          {voice ? (
            <button className='lc-action lc-new' title={attach} aria-label={attach}
              disabled={disabled || total >= fileLimit(mode)} onClick={showFiles}>
              <FilePlus2 size={18} /><span>{attach}</span>
            </button>
          ) : (
            <button className='lc-action av-start' title={callTitle} aria-label={callTitle}
              disabled={disabled} onClick={startCall}>
              <AudioLines size={18} /><span>{callTitle}</span>
            </button>
          )}
          {latest && (
            <button
              className='lc-action'
              aria-label={saved ? t('stored') : t('save')}
              title={saved ? t('stored') : t('save')}
              disabled={disabled || saved}
              onClick={saveChat}
            >
              {saved ? <Check size={17} /> : <Save size={17} />}
              <span>{saved ? t('stored') : t('save')}</span>
            </button>
          )}
          {!voice && <button
            className='lc-action'
            aria-label={t('saved')}
            title={t('saved')}
            disabled={disabled}
            onClick={() => setLibrary(true)}
          >
            <FolderOpen size={18} />
            <span>{t('saved')}</span>
          </button>}
          {!voice && <button
            className='lc-action lc-new'
            aria-label={titleNew}
            title={titleNew}
            disabled={disabled}
            onClick={reset}
          >
            <SquarePen size={16} />
            <span>{titleNew}</span>
          </button>}
        </div>
      </div>

      {voice && (
        <>
          <Suspense fallback={<div className='av-stage grid place-items-center'><Loader2 className='animate-spin' /></div>}>
            <CallStage
              language={callLanguage} onLanguage={setCallLanguage} greeting={greeting} busy={busy} last={latest} count={turns.length}
              disabled={unavailable('review') || mode === 'translate' || !!failure || access.state !== 'ok'}
              onFinal={dictated}
              end={() => {
                if (controller.current) stop();
                setVoice(false);
              }}
            />
          </Suspense>
          <div className='av-heading'>
            <MessageSquareText size={20} />{transcript}
            <button title={backToChat} aria-label={backToChat}
              onClick={() => setVoice(false)}><X size={19} /></button>
          </div>
        </>
      )}
      {(active || voice) && (
        <div
          className='lc-thread'
          ref={thread}
          role='log'
          aria-label={voice ? transcript : title}
          aria-live='polite'
          onScroll={(e) => {
            const node = e.currentTarget;
            setFar(node.scrollHeight - node.scrollTop - node.clientHeight > 360);
          }}
        >
          <div className='lc-width'>
            {voice && !turns.length && <div className='av-greeting'>
              <b>OzimizGO AI</b><p>{greeting}</p>
              <small>{say('Микрофонды басыңыз немесе сұрағыңызды төменге жазыңыз.',
                'Нажмите на микрофон или напишите вопрос ниже.',
                'Tap the mic or type your question below.')}</small>
              <small>{say('Жауап дауыстап оқылады. Дыбысты өшіруге болады.',
                'Ответ прозвучит вслух. При желании отключите звук.',
                'Replies are read aloud. You can mute the speaker.')}</small>
            </div>}
            {turns.map((turn, index) => (
              <div key={epoch + '-' + index} className='lc-turn'>
                {turn.previousQuestion && (
                  <div className='lc-answer'>
                    <Mark />
                    <p>{turn.previousQuestion}</p>
                  </div>
                )}
                {sent(turn)}
                {(turn.result || turn.document) && (
                  <div className='lc-answer' ref={index === turns.length - 1 ? tail : undefined}>
                    <Mark />
                    <div className='lc-answer-body'>
                      {voice && <b className='av-label'>OzimizGO AI</b>}
                      <ChatReply turn={turn} first={index === 0 || !!turn.previousQuestion} />
                      {turn.document && (
                        <Suspense fallback={<Loader2 className='animate-spin' />}>
                          <fieldset className='min-w-0' disabled={disabled}>
                            <Draft
                              doc={turn.document}
                              lang={turn.input.language}
                              ui={lang}
                              files={turn.input.files.map((f) => f.name)}
                              update={(document) => {
                                setTurns((all) =>
                                  all.map((a, i) =>
                                    i === index ? { ...a, document } : a
                                  )
                                );
                                setSaved(false);
                              }}
                            />
                          </fieldset>
                        </Suspense>
                      )}
                      {index === turns.length - 1 && turn.result?.report && !turn.result.report.question &&
                        mode === current.mode && !pending && !picked.length && !hasText &&
                        (
                          <div className='lc-suggestions'>
                            {!turn.document && (
                              <button
                                disabled={disabled || unavailable('draft')}
                                onClick={() => submit('draft')}
                              >
                                <PenLine />
                                {t('draft')}
                              </button>
                            )}
                            {!turn.result.report.hearing && (
                              <button
                                disabled={disabled || unavailable('prepare')}
                                onClick={() => submit('prepare')}
                              >
                                <Gavel />
                                {t('hearing')}
                              </button>
                            )}
                          </div>
                        )}
                    </div>
                  </div>
                )}
              </div>
            ))}
            {pending && sent(pending)}
            {working}
          </div>
        </div>
      )}

      <div className='lc-dock'>
        <div className='lc-width'>
          {!active && !voice && (
            <>
              <div className='lc-intro'>
                <Mark />
                <h2>{say('Қалай көмектесейін?', 'Чем могу помочь?', 'How can I help?')}</h2>
                <button className='av-mobile' onClick={startCall} disabled={disabled}>
                  <AudioLines size={17} />{callTitle}
                </button>
                <p>
                  {say(
                    'Құжат жіберіңіз. Кімнен келгенін, не талап етілетінін және қалай жауап беруге болатынын түсіндіремін.',
                    'Пришлите документ. Я объясню, от кого он, что от вас требуют и как ответить.',
                    'Send a document. I’ll explain who it’s from, what it asks of you and how to respond.',
                  )}
                </p>
              </div>
              {working}
            </>
          )}
          {active && far && (
            <button
              className='lc-down'
              title={say('Соңына', 'Вниз', 'Latest')}
              aria-label={say('Соңына', 'Вниз', 'Latest')}
              onClick={scrollEnd}
            >
              <ChevronDown size={19} />
            </button>
          )}
          {failure && (
            <div role='alert' className='lc-error'>
              <span>{failure}</span>
              {draftRejected && !disabled && !picked.length && !waiting && report && !report.question &&
                current.mode === mode && !latest.document && !unavailable('draft') &&
                (!hasText || requestAction(message, true) === 'draft') &&
                (
                  <OutlineDialog
                    input={current}
                    report={report}
                    language={lang}
                    accept={(document) => {
                      clearError();
                      setMessage('');
                      setTurns((prev) => prev.map((turn) => turn === latest ? { ...turn, document } : turn));
                      setSaved(false);
                      requestAnimationFrame(() =>
                        tail.current?.querySelector('fieldset')?.scrollIntoView({ block: 'start' })
                      );
                    }}
                  />
                )}
              {retry && (
                <button onClick={() => submit(retry)}>
                  <RotateCcw size={15} />
                  {say('Қайталау', 'Повторить', 'Retry')}
                </button>
              )}
              <button aria-label={t('remove')} onClick={clearError}>
                <X size={16} />
              </button>
            </div>
          )}

          <div className={'lc-composer' + (drag ? ' dragging' : '')}>
            {!pending && !!picked.length && (
              <div className='lc-files'>
                {picked.map((file, i) => (
                  <Attachment
                    key={i + '-' + file.name}
                    file={file}
                    language={lang}
                    remove={disabled ? undefined : () => {
                      setPicked(picked.filter((_, j) => i !== j));
                      setReviewed(false);
                      clearError();
                    }}
                    change={disabled ? undefined : (f) => {
                      setPicked(picked.map((p, j) => i === j ? f : p));
                      setReviewed(false);
                      clearError();
                    }}
                  />
                ))}
              </div>
            )}
            {!pending && askOCR && (
              <label className='lc-check' title={t('checkOCR')}>
                <input type='checkbox' checked={reviewed} onChange={(e) => setReviewed(e.target.checked)} />
                {t('reviewed')}
              </label>
            )}
            {mode !== 'consult' && !pending && (
              <div className='lc-selected'>
                <button
                  onClick={() => choose('consult')}
                  disabled={disabled}
                  aria-label={t('remove') + ' ' + t(mode)}
                >
                  {t(mode)}
                  <X size={14} />
                </button>
                {mode === 'compare' && <span>{t('two')} · {total}/2</span>}
                {mode === 'translate' && (
                  <label>
                    {t('target')}{' '}
                    <select
                      disabled={disabled}
                      value={target}
                      onChange={(e) => setTarget(e.target.value as Language)}
                    >
                      {languages.map((l) => (
                        <option key={l} value={l}>
                          {l === 'kk' ? 'Қазақша' : l === 'ru' ? 'Русский' : 'English'}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
              </div>
            )}
            <textarea
              ref={box}
              rows={1}
              aria-label={t('note')}
              value={pending ? '' : message}
              readOnly={!!pending || mode === 'translate'}
              placeholder={pending ? thinking + '…' : placeholder}
              maxLength={20000}
              onChange={(e) => {
                setMessage(e.target.value);
                clearError();
              }}
              onKeyDown={(e) => {
                if (
                  e.key === 'Enter' && !e.nativeEvent.isComposing && !e.shiftKey &&
                  (!window.matchMedia('(pointer: coarse)').matches || e.ctrlKey || e.metaKey)
                ) {
                  e.preventDefault();
                  if (canSend) submit();
                }
              }}
              onPaste={(e) => {
                const added = Array.from(e.clipboardData.files);
                if (added.length) {
                  e.preventDefault();
                  add(added);
                }
              }}
            />
            <div className='lc-toolbar'>
              <input
                type='file'
                hidden
                multiple={mode !== 'translate'}
                ref={picker}
                accept={accepted}
                onChange={(e) => {
                  add(Array.from(e.target.files ?? []));
                  e.target.value = '';
                }}
              />
              <button
                className='lc-attach'
                type='button'
                aria-label={attach}
                title={attach}
                disabled={disabled || total >= fileLimit(mode)}
                onClick={showFiles}
              >
                <Paperclip size={18} />
                <span>{say('Файл қосу', 'Прикрепить', 'Attach')}</span>
              </button>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button className='lc-tools' title={modeLabel} aria-label={tools} disabled={disabled}>
                    <SlidersHorizontal size={16} />
                    <span>{tools}</span>
                    <ChevronDown size={13} />
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent
                  align='start'
                  side='top'
                  sideOffset={10}
                  className='max-h-[min(60dvh,420px)] overflow-y-auto rounded-2xl p-1.5'
                >
                  {modes.map((m) => {
                    const Icon = icons[m];
                    return (
                      <DropdownMenuItem
                        key={m}
                        className='cursor-pointer gap-3 rounded-xl p-2.5'
                        onSelect={() => choose(m)}
                      >
                        <Icon size={17} />
                        {t(m)}
                        {mode === m && <Check size={15} className='ml-auto text-primary' />}
                      </DropdownMenuItem>
                    );
                  })}
                </DropdownMenuContent>
              </DropdownMenu>
              {busy
                ? (
                  <button
                    className='lc-send stop'
                    onClick={stop}
                    aria-label={t('cancel')}
                    title={t('cancel')}
                  >
                    <Square size={14} fill='currentColor' />
                  </button>
                )
                : (
                  <button
                    className='lc-send'
                    aria-label={send}
                    title={send}
                    disabled={!canSend}
                    onClick={() => submit()}
                  >
                    <ArrowUp size={22} strokeWidth={2.4} />
                  </button>
                )}
            </div>
          </div>

          {!voice && !active && !picked.length && mode === 'consult' && (
            <div className='lc-suggestions lc-starters'>
              {starters.map(([m, label]) => {
                const Icon = m === 'consult' ? FileSearch : icons[m];
                return (
                  <button
                    key={m}
                    disabled={disabled}
                    onClick={() => m === 'consult' ? showFiles() : choose(m)}
                  >
                    <Icon />
                    <span>{label}</span>
                  </button>
                );
              })}
            </div>
          )}
          <div className='lc-meta'>
            {!active && !voice && <Link to='/terms#ai' target='_blank' rel='noopener noreferrer' className='underline underline-offset-2'>{translate('terms.link')}</Link>}
            {!active && !voice && <span>PDF · DOCX · XLSX · TXT · CSV · JPG · PNG · WEBP</span>}
            <button onClick={() => setPrivacy(true)}>
              <Info size={13} />
              {voice ? say('AI қателесуі мүмкін · Құпиялылық', 'ИИ может ошибаться · Конфиденциальность', 'AI can make mistakes · Privacy') : say(
                'Фото мен скан жүктелгенде AI-ға жіберіледі',
                'Фото и сканы передаются ИИ при загрузке',
                'Photos and scans go to AI on upload',
              )}
            </button>
          </div>
        </div>
      </div>
      {!active && !voice && (
        <p className='lc-foot'>
          {say(
            'AI қателесуі мүмкін. Маңызды деректерді тексеріңіз.',
            'AI может ошибаться. Проверяйте важные сведения.',
            'AI can make mistakes. Check important information.',
          )}
        </p>
      )}
      {drag && (
        <div className='lc-drop'>
          <Paperclip />
          {attach}
        </div>
      )}

      <Dialog open={library} onOpenChange={setLibrary}>
        <DialogContent className='max-h-[80dvh] w-[94vw] max-w-xl overflow-auto rounded-2xl'>
          <DialogTitle className='sr-only'>{t('saved')}</DialogTitle>
          <DialogDescription className='sr-only'>{t('savedNote')}</DialogDescription>
          <SavedList owner={owner} t={t} open={open} fail={error('storage')} />
        </DialogContent>
      </Dialog>
      <Dialog open={privacy} onOpenChange={setPrivacy}>
        <DialogContent className='w-[94vw] rounded-2xl'>
          <DialogTitle>{t('files')}</DialogTitle>
          <DialogDescription className='leading-6'>{t('privacy')}</DialogDescription>
          {voice && <p className='text-sm'>{say('Дауыс пен мәтінді браузердің сөйлеу сервистері өңдеуі мүмкін.',
            'Голос и текст могут обрабатываться речевыми сервисами браузера.',
            'Browser speech services may process your audio and text.')}</p>}
          <p className='text-sm'>{t('limits')} · {say('8 файлға дейін', 'До 8 файлов', 'Up to 8 files')}</p>
          <p className='text-sm text-muted-foreground'>{t('savedNote')}</p>
          <p className='text-sm'>{t('disclaimer')}</p>
          <Link to='/terms#ai' target='_blank' rel='noopener noreferrer' className='text-sm text-primary underline'>{translate('terms.link')}</Link>
        </DialogContent>
      </Dialog>
    </div>
  );
}
