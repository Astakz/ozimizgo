import type {
  Input,
  Language,
  LegalDocument,
  Mode,
  Report,
  Result,
  SourceFile,
} from '../../../supabase/functions/legal-case/schema';
import { locale } from './labels';

export const copy = (language: Language) => (kk: string, ru: string, en: string) =>
  language === 'kk' ? kk : language === 'en' ? en : ru;

export type Action = Input['action'];
export type Turn = {
  text: string;
  added: SourceFile[];
  input: Input;
  result?: Result;
  document?: LegalDocument;
  previousQuestion?: string;
};

export const fileLimit = (mode: Mode) => mode === 'compare' ? 2 : mode === 'translate' ? 1 : 8;
export const needsCheck = (files: SourceFile[]) =>
  files.some((f) => f.pages.some((p) => p.method === 'ocr' || p.method === 'corrected'));

// Only an explicit command after analysis can shortcut the action buttons.
// A question about whether to object never triggers an automatic filing.
export function requestAction(message: string, reviewed: boolean): Action {
  if (!reviewed || /[?？]/.test(message)) return 'review';
  const words = message.toLowerCase().trim().replace(/[.!]+$/u, '');
  if (
    /^(?:(?:пожалуйста,? |теперь |енді |please ))?(?:(?:напиши(?:те)?|подготовь(?:те)?|составь(?:те)?) (?:мне )?(?:возражение|отзыв|проект ответа|заявление|жалобу)|(?:қарсылық|пікір|арыз|жауап|шағым)(?:ты|ті|ды|ді)? (?:жаз|жазып бер|дайында|дайындап бер)|(?:write|draft|prepare) (?:a |an |the )?(?:objection|response|reply|complaint))$/iu
      .test(words)
  ) return 'draft';
  if (/^(?:сотқа дайында|сотқа дайындалайық|подготовь меня к суду|prepare me for court)$/iu.test(words)) {
    return 'prepare';
  }
  return 'review';
}

export function fileQuestion(language: Language) {
  return copy(language)(
    'Бұл қандай құжат? Оны кім берген, кім жіберген, кімге арналған? Не талап етеді, мерзімі қандай? Қарсылық не басқа жауап қажет пе, кімге және неліктен? Тек құжаттағы деректерге сүйеніңіз.',
    'Что это за документ, кто его выдал, кто отправил и кому он адресован? Что требуют и в какие сроки? Нужны ли возражение или другой ответ, кому и почему? Опирайтесь на текст документа.',
    'What is this document? Identify the issuer, sender, recipient, demands and deadlines from the text. Is an objection or another response appropriate, to whom and why?',
  );
}

export function messageLanguage(text: string, fallback: Language): Language {
  if (/[әғқңөұүһі]/iu.test(text.replace(/«[^»]+»/gu, ''))) return 'kk';
  if (
    /(?:^|\s)(?:мне|меня|этот|нужно|пожалуйста|почему|возражение|что|как|договор|прошу)(?=\s|[.,?!]|$)/iu
      .test(text)
  ) return 'ru';
  if (
    /(?:^|\s)(?:маған|мен|бұл|керек|боламын|болды|қалай|бер|жаз|жауапкер|иә|емес)(?=\s|[.,?!]|$)/iu.test(text)
  ) return 'kk';
  if (/\b(?:what|does|why|please|help|how|should|can I)\b/i.test(text)) return 'en';
  return fallback;
}

// Preserve the server's evidence contract. Assistant summaries are never fed
// back as user statements and the original file indexes do not move.
export function nextTurn(args: {
  previous?: Turn;
  mode: Mode;
  target: Language;
  language: Language;
  text: string;
  added: SourceFile[];
  action: Action;
}): Turn {
  const { previous, mode, target, added, action } = args;
  const prior = previous?.input;
  const text = args.text.trim();
  const language = messageLanguage(text, prior?.language ?? args.language);
  const { t } = locale(language);
  const files = [...(prior?.files ?? []), ...added];
  const question = previous?.result?.report?.question || t('follow');
  const message = text ||
    (added.length && mode === 'consult' && !previous?.result?.report?.question ? fileQuestion(language) : '');
  const input: Input = {
    mode,
    target,
    language,
    files,
    action,
    note: mode === 'translate' ? '' : prior?.note || (prior ? '' : message),
    answers: mode === 'translate'
      ? []
      : !prior
      ? []
      : !message
      ? prior.answers
      : [...prior.answers, { question, answer: message }],
  };
  return {
    input,
    added,
    text: text ||
      (action === 'review'
        ? (added.length && mode === 'consult' ? '' : t(mode))
        : t(action === 'draft' ? 'draft' : 'hearing')),
  };
}

// Version-one encrypted archives contain the user turns and last complete
// analysis. Do not fabricate assistant replies that were not saved.
export function restoreTurns(input: Input, result?: Result, document?: LegalDocument): Turn[] {
  const visibleText = (text: string) =>
    input.files.length && ['kk', 'ru', 'en'].some((l) => text === fileQuestion(l as Language)) ? '' : text;
  const original = visibleText(input.note);
  const turns: Turn[] = [{ text: original, added: input.files, input }];
  for (const a of input.answers) {
    if (!visibleText(a.answer)) continue;
    turns.push({ previousQuestion: a.question, text: a.answer, added: [], input });
  }
  Object.assign(turns[turns.length - 1], { result, document });
  return turns;
}

export const factGroups = (files: SourceFile[], report: Report) =>
  files.map((file, i) => {
    const norm = (v: string) => v.normalize('NFC').replace(/\s+/gu, ' ').trim();
    const facts = report.facts.filter((f) => {
      const id = /^D([1-9]\d*)P([1-9]\d*)$/.exec(f.source);
      if (!id || Number(id[1]) !== i + 1) return false;
      const page = file.pages[Number(id[2]) - 1];
      return page && norm(f.quote) && norm(page.text).includes(norm(f.quote));
    });
    function field(...fields: Report['facts'][number]['field'][]) {
      const hits = fields.map((k) => facts.find((f) => f.field === k)).find(Boolean);
      if (!hits) return undefined;
      const index = Number(hits.source.split('P')[1]) - 1;
      const page = file.pages[index];
      return { text: hits.quote, part: page.part };
    }
    return {
      file: file.name,
      title: field('document'),
      issuer: field('issuer'),
      issued: field('issued'),
      id: field('case'),
      demand: field('demand', 'requests', 'duties', 'subject'),
      deadline: field('deadlines'),
      hearing: field('hearing'),
      claimant: field('claimant', 'applicant'),
      defendant: field('defendant'),
    };
  });
