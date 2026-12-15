import { z } from 'zod';

export const modes = [
  'court',
  'issues',
  'response',
  'hearing',
  'application',
  'contract',
  'translate',
  'compare',
  'consult',
] as const;
export const fields = [
  'issuer',
  'document',
  'issued',
  'case',
  'claimant',
  'defendant',
  'victim',
  'applicant',
  'demand',
  'subject',
  'summons',
  'statutes',
  'liability',
  'requests',
  'deadlines',
  'duties',
  'hearing',
] as const;
export const categories = [
  'before',
  'during',
  'opening',
  'position',
  'rebuttal',
  'questions',
  'closing',
  'avoid',
] as const;
export const languages = ['kk', 'ru', 'en'] as const;
export const maxChars = 200_000;
export const maxFiles = 8;
const short = z.string().trim().min(1).max(3000);
const text = z.string().trim().min(1).max(20000);
const number = z.number().int().positive();
const page = z.object({
  part: number,
  method: z.enum(['pdf', 'ocr', 'docx', 'corrected']),
  text: z.string().max(maxChars),
});
export const fileSchema = z.object({ name: short, pages: z.array(page).min(1).max(300) });
export const inputSchema = z.object({
  mode: z.enum(modes),
  language: z.enum(languages),
  target: z.enum(languages),
  files: z.array(fileSchema).max(maxFiles),
  note: z.string().trim().max(20000),
  answers: z.array(z.object({ question: short, answer: text })).max(40),
  action: z.enum(['review', 'draft', 'prepare']),
}).superRefine((v, ctx) => {
  const bad = (message: string) => ctx.addIssue({ code: 'custom', message });
  if (!v.files.length && (!v.note || ['translate', 'compare'].includes(v.mode))) bad('empty');
  if (v.mode === 'compare' && v.files.length !== 2) bad('two');
  if (v.mode === 'translate' && (v.files.length !== 1 || v.action !== 'review')) bad('one');
  if (v.files.some((f) => !f.pages.some((p) => p.text.trim()))) bad('unreadable');
  const total = v.files.flatMap((f) => f.pages).reduce((n, p) => n + p.text.length, 0) + v.note.length +
    v.answers.reduce((n, a) => n + a.answer.length + a.question.length, 0);
  if (total > maxChars || (v.mode === 'translate' && total > 48000)) bad('size');
});

export const lawKey = z.object({
  code: z.string().regex(/^[A-Z][0-9A-Z_]{7,15}$/),
  article: z.string().regex(/^\d{1,4}(?:[-.]\d{1,3})?$/),
});
const statute = lawKey.extend({
  label: short,
  url: z.string().regex(/^https:\/\/(?:old\.)?adilet\.zan\.kz\/(?:kaz|rus)\/docs\/[A-Z0-9_]+$/),
  status: z.enum(['found', 'unavailable', 'uncertain', 'missing']),
  checkedAt: z.string().datetime(),
  heading: z.string(),
  excerpt: z.string(),
  revision: z.string(),
});
export const evidence = z.object({ source: short, quote: short });
export const fact = evidence.extend({ field: z.enum(fields) });
export const intakeSchema = z.object({
  facts: z.array(fact).max(200),
  lookups: z.array(lawKey).max(30),
  question: z.string().trim().max(1800),
  gaps: z.array(short).max(30),
});
const basis = z.array(z.string().regex(/^L[1-9]\d?$/)).max(12);
const issue = z.object({
  problem: short,
  reason: short,
  reply: short,
  proof: short,
  basis,
  evidence: z.array(evidence).min(1).max(12),
});
const strategy = z.object({ document: short, why: short, steps: text, basis });
const preparation = z.object(
  Object.fromEntries(categories.map((c) => [c, text])) as Record<typeof categories[number], typeof text>,
);
const draft = z.object({
  recipient: text,
  parties: text,
  caseNumber: z.string().max(300),
  title: short,
  circumstances: text,
  grounds: text,
  requests: text,
  attachments: text,
  date: short,
  signature: short,
});
export const analysisSchema = z.object({
  overview: text,
  issues: z.array(issue).max(40),
  strategy,
  question: z.string().trim().max(1800),
  hearing: preparation.nullish(),
  draft: draft.nullish(),
});
export const reportSchema = analysisSchema.extend({
  facts: z.array(fact),
  gaps: z.array(short),
  laws: z.array(statute),
  rejected: z.number().int().nonnegative(),
});
export const documentSchema = z.object({
  title: short,
  recipient: z.string(),
  parties: z.string(),
  caseNumber: z.string(),
  circumstances: z.string(),
  grounds: z.string(),
  requests: z.string(),
  attachments: z.string(),
  date: z.string(),
  signature: z.string(),
  translation: z.boolean(),
});
export const resultSchema = z.object({
  report: reportSchema.optional(),
  translation: text.or(z.string().min(1).max(180000)).optional(),
})
  .refine((r) => !!r.report !== !!r.translation);
export const stages = ['facts', 'laws', 'issues', 'strategy', 'hearing', 'draft', 'translate'] as const;
export type Stage = typeof stages[number];
export type Input = z.infer<typeof inputSchema>;
export type SourceFile = z.infer<typeof fileSchema>;
export type Mode = Input['mode'];
export type Language = Input['language'];
export type Statute = z.infer<typeof statute>;
export type Report = z.infer<typeof reportSchema>;
export type Result = z.infer<typeof resultSchema>;
export type LegalDocument = z.infer<typeof documentSchema>;
export type Evidence = z.infer<typeof evidence>;

// References are generated here. Client file names and model page numbers cannot choose a source.
export function sources(input: Pick<Input, 'files' | 'note' | 'answers'>) {
  const entries = input.files.flatMap((f, i) =>
    f.pages.map((p, j) => ({
      id: 'D' + (i + 1) + 'P' + (j + 1),
      text: p.text,
      file: i,
      part: p.part,
      method: p.method as string,
    }))
  );
  if (input.note) entries.push({ id: 'U0', text: input.note, file: -1, part: 0, method: 'user' });
  input.answers.forEach((a, i) =>
    entries.push({ id: 'U' + (i + 1), text: a.answer, file: -1, part: i + 1, method: 'user' })
  );
  return entries;
}

export const archiveSchema = z.object({
  version: z.literal(1),
  owner: z.string(),
  input: inputSchema,
  result: resultSchema.optional(),
  document: documentSchema.optional(),
  reviewed: z.boolean(),
});
