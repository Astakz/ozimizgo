import {
  type Input,
  type LegalDocument,
  type Report,
  sources,
} from '../../../supabase/functions/legal-case/schema';
import { copy, factGroups } from './conversation';
import { locale } from './labels';

export type Position = { recipient: string; position: string; requests: string };
const clean = (s: string) => s.normalize('NFC').replace(/\s+/gu, ' ').trim();
// Only allow text that can be traced to an uploaded document. A model's
// description of an issue and a U-source are not quotes from the file.
export function excerpts(input: Input, report: Report) {
  if (report.question || !input.files.length) return [];
  const pages = new Map(
    sources(input).filter((p) => p.file >= 0).map((p) => [p.id, { ...p, text: clean(p.text) }]),
  );
  const selected = [
    ...report.facts.filter((f) => ['demand', 'requests', 'duties', 'deadlines'].includes(f.field)),
    ...report.issues.flatMap((i) => i.evidence),
  ];
  const seen = new Set<string>();
  const rows: string[] = [];
  const { t } = locale(input.language);
  for (const e of selected) {
    const p = pages.get(e.source);
    const q = clean(e.quote);
    if (!p || !q || !p.text.includes(q) || seen.has(e.source + ' ' + q)) continue;
    // Do not carry citations or links from the source over as legal grounds.
    if (
      /(?:стать[а-яё]*|(?:^|\s)ст\.?|articles?|art\.|§)\s*№?\s*\d|\d+\s*[-– ]?\s*бап|бап\s*№?\s*\d|https?:\/\/|www\./iu
        .test(q)
    ) continue;
    seen.add(e.source + ' ' + q);
    const name = input.files[p.file].name.replace(/[\r\n\u2028\u2029]/g, ' ');
    rows.push(
      '«' + q + '» (' + name + ', ' + t(/\.(docx|xlsx|txt|csv)$/i.test(name) ? 'part' : 'page') + ' ' +
        p.part + ').',
    );
  }
  return rows;
}

// This is a separate, user-authored response. Never recover or print a
// rejected completion, infer an addressee, or blend unrelated case files.
export function outline(input: Input, report: Report, form: Position): LegalDocument | undefined {
  const quotes = excerpts(input, report);
  if (!quotes.length || !form.recipient.trim() || !form.position.trim() || !form.requests.trim()) return;
  const say = copy(input.language);
  const facts = input.files.length === 1 ? factGroups(input.files, report)[0] : undefined;
  const supported = [...new Set(report.strategy.basis)].flatMap((id) => {
    const law = report.laws[Number(id.slice(1)) - 1];
    return law?.status === 'found' ? [law.label + ' — ' + law.heading + '\n' + law.url] : [];
  });
  return {
    title: say('ЖОБА', 'ПРОЕКТ', 'DRAFT') + ' · ' + report.strategy.document.slice(0, 2950),
    recipient: form.recipient.trim(),
    parties: [facts?.claimant?.text, facts?.defendant?.text].filter(Boolean).join('\n'),
    caseNumber: facts?.id?.text ?? '',
    circumstances: [
      form.position.trim(),
      say(
        'Құжаттағы мына мәліметтерді назарға алуды сұраймын.',
        'Прошу учесть следующие сведения из документов.',
        'Please consider the following information in the documents.',
      ),
      ...quotes,
    ].join('\n\n'),
    grounds: supported.length && supported.length === new Set(report.strategy.basis).size
      ? supported.join('\n')
      : say(
        'Құқықтық негіз расталмады. Құжатты ұсынар алдында тексеріңіз.',
        'Правовое основание не подтверждено. Проверьте его перед подачей.',
        'Legal grounds are unconfirmed. Verify them before filing.',
      ),
    requests: form.requests.trim(),
    attachments: '',
    date: '__ . __ . ____',
    signature: '____________________',
    translation: false,
  };
}
