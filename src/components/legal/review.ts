import { acts, lookup } from '../../../supabase/functions/legal-case/adilet';
import type { Language, Report, Statute } from '../../../supabase/functions/legal-case/schema';
import { locale } from './labels';

// The user, not the model, decides what is actually enclosed with a filing.
// Keep a non-empty blank in the protocol for compatibility with saved case v1.
export function initialDraft(draft: NonNullable<Report['draft']>) {
  return { ...draft, attachments: '', translation: false };
}

export function addAttachment(current: string, filename: string) {
  const item = filename.replace(/[\r\n\u2028\u2029]+/gu, ' ').trim();
  if (!item || current.split('\n').some((line) => line.trim() === item)) return current;
  return [current.trimEnd(), item].filter(Boolean).join('\n');
}

// A factual discrepancy alone cannot establish liability, invalidity, a court's
// duties or the outcome. Suppress categorical claims lacking a verified basis.
const categorical =
  /обяза(?:н|тельн)|бремя доказывания|не возникает|не подлежа|незакон|недействител|в силу закона|по закону|суд должен|гарантирован|міндетті|дәлелдеу міндет|туындамайды|заңсыз|жарамсыз|тиіс|кепілдік|\b(?:must|mandatory|legally required|burden of proof|cannot arise|unlawful|invalid|guaranteed)\b/iu;
export function provisional(text: string, verified: boolean, language: Language) {
  if (verified || !categorical.test(text)) return text;
  const lines = text.split(/(?<=[.!?])\s+|\n+/u).filter((s) => !categorical.test(s));
  return [...lines, locale(language).t('withheld')].join(' ');
}

export function hasBasis(report: Report, ids: string[]) {
  return ids.length > 0 && ids.every((id) => report.laws[Number(id.slice(1)) - 1]?.status === 'found');
}

// Browser retries are independent of the server's earlier analysis. Only
// catalogue identifiers and the selected language may leave the browser.
// Never turn a manual lookup into a citation in a previously generated answer.
export function canRecheck(law: Statute) {
  return law.status !== 'found' && Object.prototype.hasOwnProperty.call(acts, law.code);
}
export async function recheck(
  laws: Statute[],
  language: Language,
  signal: AbortSignal,
  check = lookup,
) {
  const keys = laws.filter(canRecheck).map(({ code, article }) => ({ code, article }));
  return check(keys, language, signal);
}

export function articleLink(law: Statute, language: Language) {
  const text = language === 'kk' ? law.article + '-бап.' : 'Статья ' + law.article + '.';
  return law.url + '#:~:text=' + encodeURIComponent(text);
}
