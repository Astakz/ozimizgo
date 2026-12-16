import { useRef, useState } from 'react';
import { Check, ChevronDown, Copy, ListChecks } from 'lucide-react';
import type { Report } from '../../../supabase/functions/legal-case/schema';
import { copy, factGroups, type Turn } from './conversation';
import { hasBasis, provisional } from './review';
import { locale } from './labels';
import { CaseReport } from './Report';

export function Mark({ thinking = false }: { thinking?: boolean }) {
  return (
    <picture className='lc-mark' aria-hidden='true'>
      {thinking && <source media='(prefers-reduced-motion: no-preference)' srcSet='/legal/thinking.gif' />}
      <img alt='' src='/legal/assistant.png' width={72} height={72} />
    </picture>
  );
}

function FileFacts({ turn, report }: { turn: Turn; report: Report }) {
  const { input } = turn;
  const say = copy(input.language);
  const { t } = locale(input.language);
  return (
    <>
      {factGroups(input.files, report).map((item, i) => {
        const rows: [string, typeof item.title, boolean?][] = [
          [
            say(
              'Құжатта аталған орган не жіберуші',
              'Указанный орган или отправитель',
              'Named authority or sender',
            ),
            item.issuer,
            true,
          ],
          [say('Күні', 'Дата', 'Date'), item.issued],
          [say('Іс нөмірі', 'Номер дела', 'Case number'), item.id],
          [say('Талапкер немесе арыз беруші', 'Истец или заявитель', 'Claimant or applicant'), item.claimant],
          [say('Жауапкер', 'Ответчик', 'Defendant'), item.defendant],
          [say('Талаптың мәні', 'Суть требования', 'Request'), item.demand],
          [say('Мерзімі', 'Срок', 'Deadline'), item.deadline],
          [say('Отырыс', 'Заседание', 'Hearing'), item.hearing],
        ];
        return (
          <section key={i} className='lc-facts'>
            {input.files.length > 1 && <small>{item.file}</small>}
            <h3>
              {item.title?.text ??
                say(
                  'Құжаттың атауы анықталмады',
                  'Название документа не установлено',
                  'Document title not established',
                )}
            </h3>
            <dl>
              {rows.map(([label, hit, required]) =>
                hit || required
                  ? (
                    <div key={label}>
                      <dt>{label}</dt>
                      <dd>
                        {hit
                          ? (
                            <>
                              {hit.text}{' '}
                              <small>
                                {t(/\.(docx|xlsx|txt|csv)$/i.test(item.file) ? 'part' : 'page')} {hit.part}
                              </small>
                            </>
                          )
                          : t('absent')}
                      </dd>
                    </div>
                  )
                  : null
              )}
            </dl>
          </section>
        );
      })}
    </>
  );
}

export function ChatReply({ turn, first }: { turn: Turn; first: boolean }) {
  const { result, input, added } = turn;
  const r = result?.report;
  const say = copy(input.language);
  const { t } = locale(input.language);
  const body = useRef<HTMLDivElement>(null);
  const [copied, setCopied] = useState(false);
  const [expanded, setExpanded] = useState(!!r?.hearing);
  if (!r) return null;
  const supported = hasBasis(r, r.strategy.basis);
  const unconfirmed = !supported || r.laws.some((l) => l.status !== 'found');
  const explain = (v: string) => provisional(v, !unconfirmed, input.language);
  const copySummary = async () => {
    if (!body.current) return;
    try {
      await navigator.clipboard.writeText(body.current.innerText);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      const range = document.createRange();
      range.selectNodeContents(body.current);
      window.getSelection()?.removeAllRanges();
      window.getSelection()?.addRange(range);
    }
  };
  return (
    <div className='lc-reply'>
      <div ref={body} className='lc-prose'>
        {input.files.length > 0 && (first || !!added.length) && <FileFacts turn={turn} report={r} />}
        <p>{explain(r.overview)}</p>
        {(!r.question || input.files.length > 0) && (
          <div className='lc-plan'>
            <strong>{say('Ұсыныс', 'Рекомендация', 'Suggested action')} · {r.strategy.document}</strong>
            <p>{provisional(r.strategy.why, supported, input.language)}</p>
          </div>
        )}
        {unconfirmed && (
          <p className='lc-caution'>
            {say(
              'Құқықтық негіз толық расталмады. Жауапты жібермес бұрын заңның қолданыстағы мәтінін тексеріңіз.',
              'Правовое основание подтверждено не полностью. Перед отправкой сверьте действующую редакцию закона.',
              'Legal grounds are not fully verified. Check the current text of the law before filing.',
            )}
          </p>
        )}
        {r.question && <p className='lc-question'>{r.question}</p>}
      </div>
      <div className='lc-reply-actions'>
        <button className='lc-detail-toggle' aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
          <ListChecks size={16} />
          {say('Толық талдау және дереккөздер', 'Весь разбор и источники', 'Full analysis and sources')}
          <ChevronDown size={14} />
        </button>
        <button
          className='lc-icon'
          aria-label={copied ? t('copied') : t('copy')}
          title={copied ? t('copied') : t('copy')}
          onClick={copySummary}
        >
          {copied ? <Check size={16} /> : <Copy size={16} />}
        </button>
      </div>
      {expanded && <CaseReport input={input} result={r} />}
    </div>
  );
}
