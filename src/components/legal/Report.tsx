import { type ReactNode, useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  ChevronDown,
  Copy,
  ExternalLink,
  FileSearch,
  Gavel,
  ListChecks,
  type LucideIcon,
  MessageSquareText,
  Scale,
  ShieldAlert,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import {
  categories,
  type Evidence,
  fields,
  type Input,
  type Report,
  sources,
} from '../../../supabase/functions/legal-case/schema';
import { articleLink, canRecheck, hasBasis, provisional, recheck } from './review';
import { fieldNames, hearingNames, locale, type T } from './labels';

function Section(
  { title, icon: Icon, open, children, t }: {
    title: string;
    icon: LucideIcon;
    open?: boolean;
    children: ReactNode;
    t: T;
  },
) {
  const body = useRef<HTMLDivElement>(null);
  const details = useRef<HTMLDetailsElement>(null);
  const copy = async () => {
    if (!body.current || !details.current) return;
    details.current.open = true;
    try {
      await navigator.clipboard.writeText(body.current.innerText);
      toast.success(t('copied'));
    } catch {
      const r = document.createRange();
      r.selectNodeContents(body.current);
      const sel = window.getSelection();
      sel?.removeAllRanges();
      sel?.addRange(r);
    }
  };
  return (
    <div className='relative rounded-2xl border bg-card'>
      <details ref={details} open={open} className='group'>
        <summary className='flex cursor-pointer items-center gap-2 p-4 pr-16 text-sm font-semibold sm:text-base'>
          <Icon className='size-5 shrink-0 text-primary' />
          <span>{title}</span>
          <ChevronDown className='ml-auto size-4 shrink-0 transition-transform group-open:rotate-180' />
        </summary>
        <div
          ref={body}
          className='whitespace-pre-line border-t p-4 text-sm leading-6 [overflow-wrap:anywhere] sm:p-5'
        >
          {children}
        </div>
      </details>
      <Button
        className='absolute right-2 top-2'
        variant='ghost'
        size='icon'
        onClick={copy}
        title={t('copy')}
        aria-label={t('copy') + ' · ' + title}
      >
        <Copy className='size-4' />
      </Button>
    </div>
  );
}

export function CaseReport({ input, result }: { input: Input; result: Report }) {
  const lang = input.language;
  const { t } = locale(lang);
  const items = sources(input);
  const origin = (e: Evidence) => {
    const s = items.find((s) => s.id === e.source);
    if (!s) return '';
    if (s.file < 0) return s.part ? t('user') + ' · ' + s.part : t('user');
    const name = input.files[s.file].name;
    return name + ' · ' + t(/\.(docx|xlsx|txt|csv)$/i.test(name) ? 'part' : 'page') + ' ' + s.part +
      (s.method === 'corrected' ? ' · ' + t('changed') : s.method === 'ocr' ? ' · OCR' : '');
  };
  const basis = (ids: string[]) =>
    ids.length
      ? ids.map((id) => {
        const law = result.laws[Number(id.slice(1)) - 1];
        return law?.status === 'found'
          ? (
            <a
              key={id}
              className='block text-primary underline underline-offset-2'
              target='_blank'
              rel='noreferrer'
              href={articleLink(law, lang)}
            >
              {law.label}
            </a>
          )
          : null;
      })
      : <span className='text-amber-700 dark:text-amber-400'>{t('unverified')}</span>;
  const pair = (name: string, value: ReactNode) => (
    <div className='mt-2'>
      <p className='font-semibold'>{name}</p>
      <div>{value}</div>
    </div>
  );
  const quote = (e: Evidence, i: number) => (
    <blockquote key={i} className='my-2 border-l-2 border-primary/40 pl-3'>
      «{e.quote}»<footer className='text-xs text-muted-foreground'>{origin(e)}</footer>
    </blockquote>
  );
  const lawGap = !result.laws.length || result.laws.some((l) => l.status !== 'found');
  const planVerified = hasBasis(result, result.strategy.basis);
  const [updates, setUpdates] = useState<Report['laws']>([]);
  const [checking, setChecking] = useState(false);
  const [failed, setFailed] = useState(false);
  const pending = useRef<AbortController>();
  useEffect(() => {
    setUpdates([]);
    setChecking(false);
    setFailed(false);
    return () => pending.current?.abort();
  }, [result]);
  async function retry() {
    const ctl = new AbortController();
    pending.current = ctl;
    setChecking(true);
    setFailed(false);
    setUpdates([]);
    try {
      const changes = await recheck(result.laws, lang, ctl.signal);
      if (!ctl.signal.aborted) setUpdates(changes);
    } catch {
      if (!ctl.signal.aborted) setFailed(true);
    } finally {
      if (!ctl.signal.aborted) setChecking(false);
    }
  }
  return (
    <div className='space-y-3'>
      <Section t={t} title={t('overview')} icon={FileSearch} open={!result.hearing}>
        {provisional(result.overview, !lawGap && planVerified, lang)}
        {!!result.gaps.length &&
          pair(
            t('gaps'),
            <ul className='list-disc pl-5'>{result.gaps.map((g, i) => <li key={i}>{g}</li>)}</ul>,
          )}
        {!!result.rejected && (
          <p className='mt-2 text-amber-700 dark:text-amber-400'>{t('rejected')} · {result.rejected}</p>
        )}
        {(lawGap || !planVerified) && (
          <p className='mt-3 rounded-lg bg-amber-500/10 p-3 text-amber-800 dark:text-amber-300'>
            {t('provisional')}
          </p>
        )}
      </Section>
      {!!input.files.length && (
        <Section t={t} title={t('findings')} icon={ListChecks} open={!result.hearing && input.mode === 'court'}>
          <dl className='divide-y'>
            {fields.map((f, i) => {
              const matching = result.facts.filter((a) =>
                a.field === f
              );
              return (
                <div className='grid gap-1 py-2 sm:grid-cols-[32%_1fr]' key={f}>
                  <dt className='font-semibold'>{fieldNames[lang][i]}</dt>
                  <dd>
                    {matching.length
                      ? matching.map(quote)
                      : <span className='text-muted-foreground'>{t('absent')}</span>}
                  </dd>
                </div>
              );
            })}
          </dl>
        </Section>
      )}
      <Section
        t={t}
        title={t('risk') + ' · ' + result.issues.length}
        icon={ShieldAlert}
        open={['issues', 'contract', 'compare'].includes(input.mode)}
      >
        {!result.issues.length && t('risksNone')}
        <div className='divide-y'>
          {result.issues.map((issue, i) => {
            const supported = hasBasis(result, issue.basis);
            return (
              <article key={i} className='pb-4 pt-2'>
                <h4 className='text-base font-semibold'>
                  {i + 1}. {provisional(issue.problem, supported, lang)}
                </h4>
                {issue.evidence.map(quote)}
                {pair(t('reason'), provisional(issue.reason, supported, lang))}
                {pair(t('basis'), basis(issue.basis))}
                {pair(t('reply'), provisional(issue.reply, supported, lang))}
                {pair(t('proof'), provisional(issue.proof, supported, lang))}
              </article>
            );
          })}
        </div>
      </Section>
      <Section t={t} title={t('sources')} icon={BookOpen}>
        <p className='text-muted-foreground'>{t('sourcesNote')}</p>
        {!result.laws.length && <p>{t('unverified')}</p>}
        {result.laws.some(canRecheck) && (
          <div className='mt-3 space-y-2'>
            <Button
              variant='outline'
              className='h-auto whitespace-normal'
              disabled={checking}
              onClick={retry}
            >
              {t(checking ? 'laws' : 'recheck')}
            </Button>
            <p className='text-xs text-muted-foreground'>{t('retryNote')}</p>
            <p role='status'>{failed ? t('unavailable') : updates.length > 0 ? t('newCheck') : ''}</p>
          </div>
        )}
        {result.laws.map((original, i) => {
          const updated = updates.find((item) =>
            item.code === original.code && item.article === original.article
          );
          const law = updated ?? original;
          return (
            <div key={i} className='mt-4 border-t pt-3'>
              <a
                className='font-semibold text-primary hover:underline'
                href={articleLink(law, lang)}
                target='_blank'
                rel='noreferrer'
              >
                {law.label} <ExternalLink className='inline size-3.5' />
              </a>
              <p
                className={'text-xs ' + (law.status === 'found'
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : 'text-amber-700 dark:text-amber-400')}
              >
                {updated && t('newCheck') + ' · '}
                {t(law.status)} · {new Date(law.checkedAt).toLocaleString(lang)}
              </p>
              {law.revision && <p className='text-xs'>{law.revision}</p>}
              {law.status === 'found' && (
                <div className='mt-3'>
                  <b>{law.heading}</b>
                  <p>{law.excerpt}</p>
                </div>
              )}
              <span className='text-xs text-muted-foreground'>{law.url}</span>
            </div>
          );
        })}
      </Section>
      <Section t={t} title={t('plan')} icon={Scale} open={!result.hearing}>
        <h4 className='font-semibold text-base'>{result.strategy.document}</h4>
        <p className='mt-1'>{provisional(result.strategy.why, planVerified, lang)}</p>
        {pair(t('basis'), basis(result.strategy.basis))}
        {pair(t('other'), provisional(result.strategy.steps, planVerified, lang))}
      </Section>
      {result.hearing && (
        <Section t={t} title={t('hearingGuide')} icon={Gavel} open>
          {categories.map((c, i) => (
            <div className='mb-4' key={c}>
              {pair(
                hearingNames[lang][i],
                provisional(result.hearing?.[c] ?? '', !lawGap && planVerified, lang),
              )}
            </div>
          ))}
        </Section>
      )}
      {!!input.answers.length && (
        <Section t={t} title={t('answers')} icon={MessageSquareText}>
          {input.answers.map((a, i) => <div key={i}>{pair(a.question, a.answer)}</div>)}
        </Section>
      )}
    </div>
  );
}
