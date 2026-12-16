import { useAccess } from '@/components/admin/context';
import { reached } from '@/components/admin/control';
import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ArrowRight,
  BookOpen,
  Check,
  ChevronDown,
  CircleHelp,
  FileSearch,
  FileText,
  FolderOpen,
  Gavel,
  GitCompareArrows,
  Languages,
  Loader2,
  type LucideIcon,
  MessageSquareText,
  PenLine,
  Plus,
  Save,
  Scale,
  Send,
  ShieldAlert,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { useAuth } from '@/hooks/useAuth';
import {
  type Input,
  inputSchema,
  type Language,
  languages,
  type LegalDocument,
  maxFiles,
  type Mode,
  modes,
  type Result,
  type SourceFile,
} from '../../supabase/functions/legal-case/schema';
import { ask, list, restore, save, toDocument } from './legal/data';
import { locale, type T } from './legal/labels';
import { readFile } from './legal/reader';
import { Materials } from './legal/Materials';
import { CaseReport } from './legal/Report';

const Draft = lazy(() => import('./legal/Draft'));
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
const initial = (language: Language, mode: Mode = 'court'): Input => ({
  language,
  mode,
  files: [],
  answers: [],
  note: '',
  target: language === 'kk' ? 'ru' : 'kk',
  action: 'review',
});
const needsCheck = (files: SourceFile[]) =>
  files.some((f) => f.pages.some((p) => p.method === 'ocr' || p.method === 'corrected'));
const modeLimit = (mode: Mode) => mode === 'translate' ? 1 : mode === 'compare' ? 2 : maxFiles;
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
  { usedToday, dailyLimit, unlimited, onUsageChange, owner }: LawyerChatProps & { owner: string },
) {
  const { i18n } = useTranslation();
  const lang = languages.find((l) => i18n.language.startsWith(l)) ?? 'ru';
  const { t, error } = locale(lang);
  const [input, setInput] = useState<Input>(() => initial(lang));
  const [reviewed, setReviewed] = useState(false);
  const [result, setResult] = useState<Result>();
  const [doc, setDoc] = useState<LegalDocument>();
  const [answer, setAnswer] = useState('');
  const [busy, setBusy] = useState('');
  const [problem, setProblem] = useState('');
  const [library, setLibrary] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [edited, setEdited] = useState(false);
  const [stored, setStored] = useState(false);
  const [mobileMenu, setMobileMenu] = useState(false);
  const [revision, setRevision] = useState(0);
  const current = useRef<AbortController>();
  const output = useRef<HTMLDivElement>(null);
  const next = useRef<HTMLDivElement>(null);
  const { mode, files } = input;
  const report = result?.report;
  const question = report?.question;
  const {access,refresh} = useAccess()!;
  const atLimit = (!unlimited && usedToday >= dailyLimit) || reached(access,'monthly') ||
    reached(access,'total') || reached(access,'tokens');
  const unavailable = (action:Input['action']) => atLimit ||
    (action==='draft' ? reached(access,'generation') : input.files.length>0 && reached(access,'analysis'));
  const hasContent = !!(files.length || input.note.trim() || result);
  const ready = !needsCheck(files) || reviewed;
  useEffect(() => () => current.current?.abort(), []);
  const clearReport = () => {
    setEdited(false);
    setResult(undefined);
    setDoc(undefined);
    setAnswer('');
    setStored(false);
    setRevision((r) => r + 1);
  };
  const scroll = (target: 'top' | 'next') =>
    requestAnimationFrame(() => {
      (target === 'top' ? output : next).current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  const reset = () => {
    if (dirty && !window.confirm(t('reset'))) return;
    setInput(initial(lang));
    clearReport();
    setDirty(false);
    setReviewed(false);
    setLibrary(false);
    setProblem('');
    setMobileMenu(false);
  };
  const modify = (patch: Partial<Input>) => {
    if (result && !window.confirm(t('invalidate'))) return false;
    if (result) clearReport();
    setInput((prev) => ({ ...prev, ...patch, action: 'review' }));
    setDirty(true);
    setProblem('');
    if (patch.files) setReviewed(false);
    return true;
  };
  const select = (m: Mode) => {
    setMobileMenu(false);
    if (m !== mode) {
      if (files.length > modeLimit(m)) {
        setLibrary(false);
        setProblem(error(m === 'translate' ? 'one' : 'two'));
        return;
      }
      if (!modify({ mode: m })) return;
    }
    setLibrary(false);
  };
  async function execute(title: string, job: (signal: AbortSignal) => Promise<void>) {
    if (current.current) return;
    const ctl = new AbortController();
    current.current = ctl;
    setProblem('');
    setBusy(title);
    try {
      await job(ctl.signal);
    } catch (err) {
      if (!ctl.signal.aborted) {
        const message = error(err);
        setProblem(message);
        toast.error(message);
      }
    } finally {
      refresh();
      if (current.current === ctl) {
        setBusy('');
        current.current = undefined;
      }
    }
  }
  function upload(added: File[]) {
    if (added.length + files.length > modeLimit(mode)) {
      setProblem(error(mode === 'compare' ? 'two' : mode === 'translate' ? 'one' : 'size'));
      return;
    }
    if (result && !window.confirm(t('invalidate'))) return;
    execute(t('read'), async (signal) => {
      const batch: SourceFile[] = [];
      for (const file of added) {
        try {
          batch.push(
            await readFile(file, (p, total, ocr) => {
              if (!signal.aborted) {
                setBusy(t(ocr ? 'ocr' : 'read') + ' · ' + file.name + ' · ' + p + '/' + total);
              }
            }, signal),
          );
        } catch (e) {
          if (e instanceof Error && ['size', 'type', 'ocr'].includes(e.message)) throw e;
          throw Error('unreadable');
        }
      }
      signal.throwIfAborted();
      clearReport();
      setReviewed(false);
      setDirty(true);
      setInput((prev) => ({ ...prev, files: [...files, ...batch], action: 'review' }));
    });
  }
  function analyze(action: Input['action'], follow = false) {
    if (!ready) {
      setProblem(t('checkOCR'));
      return;
    }
    if (unavailable(action)) {
      setProblem(error('limit'));
      return;
    }

    const updated: Input = {
      ...input,
      action,
      language: lang,
      note: mode === 'translate' ? '' : input.note,
      answers: mode === 'translate'
        ? []
        : follow
        ? [...input.answers, { question: question || t('follow'), answer: answer.trim() }]
        : input.answers,
    };
    const checked = inputSchema.safeParse(updated);
    if (!checked.success) {
      const message = error(
        checked.error.issues.find((issue) => issue.code === 'custom')?.message ?? 'invalid',
      );
      setProblem(message);
      toast.error(message);
      return;
    }
    if (doc && edited && action !== 'prepare' && !window.confirm(t('invalidate'))) return;
    execute(t('read'), async (signal) => {
      const response = await ask(checked.data, signal, (stage, p, total) => {
        if (!signal.aborted) setBusy(t(stage) + (p ? ' · ' + p + '/' + total : ''));
      });
      signal.throwIfAborted();
      const fresh = response.result;
      if (!follow && action === 'draft' && fresh.report && report?.hearing && lang === input.language) {
        fresh.report.hearing = report.hearing;
      }
      setInput(checked.data);
      setResult(fresh);
      setAnswer('');
      setDirty(true);
      setStored(false);
      if (action !== 'prepare' || follow || !doc) {
        setDoc(toDocument(checked.data, fresh, t('translation')));
        setEdited(false);
      }
      setRevision((r) => r + 1);
      onUsageChange(response.used);
      scroll(
        response.result.report?.question || response.result.report?.draft || response.result.translation
          ? 'next'
          : 'top',
      );
    });
  }
  function open(name: string) {
    if (dirty && !window.confirm(t('reset'))) return;
    execute(t('read'), async (signal) => {
      const state = await restore(owner, name);
      signal.throwIfAborted();
      setInput(state.input);
      setDoc(state.document);
      setResult(state.result);
      setReviewed(state.reviewed);
      setAnswer('');
      setDirty(false);
      setEdited(!!state.document);
      setStored(true);
      setLibrary(false);
      setRevision((r) => r + 1);
      scroll('top');
    });
  }
  function storeCase() {
    execute(t('save'), async (signal) => {
      await save({ version: 1, owner, input, reviewed, result, document: doc });
      signal.throwIfAborted();
      setStored(true);
      setDirty(false);
      toast.success(t('stored'));
    });
  }

  const Active = library ? FolderOpen : icons[mode];
  const saveButton = (
    <Button
      type='button'
      variant='outline'
      size='sm'
      onClick={storeCase}
      disabled={!!busy || !hasContent || (stored && !dirty)}
    >
      {stored && !dirty ? <Check className='size-4' /> : <Save className='size-4' />}
      {t(stored && dirty ? 'newCopy' : 'save')}
    </Button>
  );
  return (
    <div className='grid items-start gap-4 lg:grid-cols-[270px_minmax(0,1fr)] lg:gap-6'>
      <aside className='min-w-0 rounded-2xl border bg-card p-2 shadow-sm lg:sticky lg:top-24 lg:p-3'>
        <button
          type='button'
          disabled={!!busy}
          className='flex w-full items-center gap-2 p-2 text-left font-semibold lg:hidden'
          aria-expanded={mobileMenu}
          onClick={() => setMobileMenu(!mobileMenu)}
        >
          <Active className='size-5 shrink-0 text-primary' />
          <span className='flex-1'>{t(library ? 'saved' : mode)}</span>
          <ChevronDown className='size-4' />
        </button>
        <nav aria-label={t('service')} className={(mobileMenu ? 'block' : 'hidden') + ' space-y-1 lg:block'}>
          <p className='px-3 pb-1 pt-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground'>
            {t('service')}
          </p>
          {modes.map((m) => {
            const Icon = icons[m];
            return (
              <button
                type='button'
                key={m}
                disabled={!!busy}
                aria-pressed={!library && m === mode}
                onClick={() => select(m)}
                className='flex min-h-11 w-full items-center gap-3 rounded-xl px-3 py-2 text-left text-sm font-medium transition-colors hover:bg-muted aria-pressed:bg-primary/10 aria-pressed:text-primary'
              >
                <Icon className='size-[18px] shrink-0' />
                {t(m)}
              </button>
            );
          })}
          <div className='mt-2 border-t pt-2'>
            <button
              disabled={!!busy}
              aria-pressed={library}
              className='flex w-full items-center gap-3 rounded-xl p-3 text-left text-sm font-semibold hover:bg-muted aria-pressed:bg-primary/10 aria-pressed:text-primary'
              onClick={() => {
                setLibrary(true);
                setProblem('');
                setMobileMenu(false);
              }}
            >
              <FolderOpen className='size-5' />
              {t('saved')}
            </button>
          </div>
        </nav>
      </aside>
      <div className='min-w-0 space-y-4'>
        {library ? <SavedList owner={owner} t={t} open={open} fail={error('storage')} /> : (
          <>
            <section className='rounded-2xl border bg-card shadow-sm'>
              <div className='flex flex-wrap items-center justify-end gap-2 border-b px-3 py-1 lg:justify-between lg:px-6 lg:py-3'>
                <h2 className='hidden items-center gap-2 font-semibold lg:flex'>
                  <Active className='size-5 text-primary' />
                  {t(mode)}
                </h2>
                <Button type='button' disabled={!!busy} variant='ghost' size='sm' onClick={reset}>
                  <Plus className='size-4' />
                  {t('start')}
                </Button>
              </div>
              <details open={!result} className='p-4 sm:p-6'>
                <summary className='mb-3 cursor-pointer text-sm font-semibold text-muted-foreground'>
                  {t('files')} · {files.length}
                </summary>
                <fieldset disabled={!!busy} className='min-w-0 space-y-4'>
                  <Materials
                    input={input}
                    t={t}
                    upload={upload}
                    reviewed={reviewed}
                    onCheck={(v) => {
                      setReviewed(v);
                      setDirty(true);
                    }}
                    update={(files) => modify({ files })}
                  />
                  <p className='text-xs leading-5 text-muted-foreground'>{t('privacy')}</p>
                  {mode === 'translate'
                    ? (
                      <label className='block text-sm font-medium'>
                        {t('target')}
                        <select
                          value={input.target}
                          onChange={(e) => modify({ target: e.target.value as Language })}
                          className='ml-3 rounded-lg border bg-background p-2'
                        >
                          <option value='kk'>Қазақша</option>
                          <option value='ru'>Русский</option>
                          <option value='en'>English</option>
                        </select>
                      </label>
                    )
                    : (
                      <label className='block space-y-2 text-sm font-semibold'>
                        {t('note')}
                        <Textarea
                          value={input.note}
                          maxLength={20000}
                          className='mt-2 min-h-24 resize-y rounded-xl bg-background font-normal leading-6'
                          onChange={(e) => modify({ note: e.target.value })}
                          placeholder={t('placeholder')}
                        />
                      </label>
                    )}
                  <div className='flex flex-wrap items-center justify-between gap-3'>
                    {saveButton}
                    <Button
                      className='h-11 w-full rounded-xl px-6 sm:w-auto'
                      disabled={!ready || unavailable('review')}
                      onClick={() => analyze('review')}
                    >
                      {t(mode === 'translate' ? 'translate' : 'run')}
                      <ArrowRight className='size-4' />
                    </Button>
                  </div>
                </fieldset>
              </details>
            </section>

            <div ref={output} className='scroll-mt-24 space-y-3'>
              {report && <CaseReport key={revision} input={input} result={report} />}
            </div>
            <div ref={next} className='scroll-mt-24 space-y-4'>
              {report && (
                <section className='space-y-3 rounded-2xl border border-primary/25 bg-primary/[.04] p-4 sm:p-5'>
                  {question
                    ? (
                      <h3 className='flex gap-2 font-semibold'>
                        <CircleHelp className='mt-0.5 size-5 shrink-0 text-primary' />
                        {question}
                      </h3>
                    )
                    : (
                      <div className='flex flex-wrap gap-2'>
                        <Button
                          disabled={!!busy || unavailable('draft')}
                          onClick={() => analyze('draft')}
                        >
                          <PenLine className='size-4' />
                          {t('draft')}
                        </Button>
                        <Button
                          variant='outline'
                          disabled={!!busy || unavailable('prepare')}
                          onClick={() => analyze('prepare')}
                        >
                          <Gavel className='size-4' />
                          {t('hearing')}
                        </Button>
                      </div>
                    )}
                  <div className='flex flex-wrap items-end gap-2'>
                    <Textarea
                      rows={2}
                      className='min-h-16 flex-1 basis-48 rounded-xl bg-card'
                      value={answer}
                      maxLength={20000}
                      placeholder={t(question ? 'answer' : 'follow')}
                      disabled={!!busy}
                      onChange={(e) => setAnswer(e.target.value)}
                    />
                    <Button
                      disabled={!answer.trim() || !!busy || unavailable(question ? input.action : 'review')}
                      onClick={() => analyze(question ? input.action : 'review', true)}
                    >
                      <Send className='size-4' />
                      {t('send')}
                    </Button>
                  </div>
                </section>
              )}
              {doc && (
                <Suspense fallback={<Loader2 className='animate-spin' />}>
                  <fieldset disabled={!!busy} className='min-w-0'>
                    <Draft
                      key={revision}
                      doc={doc}
                      files={files.map((f) => f.name)}
                      lang={input.language}
                      ui={lang}
                      update={(d) => {
                        setDoc(d);
                        setDirty(true);
                        setEdited(true);
                      }}
                    />
                  </fieldset>
                </Suspense>
              )}
              {result && (
                <div className='flex flex-wrap items-center justify-between gap-2'>
                  {saveButton}
                  <span className='max-w-lg text-xs leading-5 text-muted-foreground'>{t('savedNote')}</span>
                </div>
              )}
            </div>
          </>
        )}
        {problem && (
          <p role='alert' className='rounded-xl border border-destructive/30 p-3 text-sm text-destructive'>
            {problem}
          </p>
        )}
        {busy && (
          <div
            className='fixed left-3 right-3 bottom-20 z-40 mx-auto max-w-2xl shadow-lg lg:bottom-5 flex items-center gap-3 rounded-xl border border-primary/30 bg-card p-3 shadow-lg'
            role='status'
          >
            <Loader2 className='size-5 shrink-0 animate-spin text-primary' />
            <span className='min-w-0 flex-1 break-words text-sm font-medium'>{busy}</span>
            <Button variant='ghost' size='sm' onClick={() => current.current?.abort()}>{t('cancel')}</Button>
          </div>
        )}
        <p className='text-xs leading-5 text-muted-foreground'>{t('disclaimer')}</p>
      </div>
    </div>
  );
}
