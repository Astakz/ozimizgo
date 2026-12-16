import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as XLSX from 'xlsx';
import { inputSchema, type Report, type SourceFile } from '../supabase/functions/legal-case/schema.ts';
import {
  factGroups,
  fileQuestion,
  messageLanguage,
  needsCheck,
  nextTurn,
  requestAction,
  restoreTurns,
} from '../src/components/legal/conversation.ts';
import { sheetText } from '../src/components/legal/tables.ts';

const sample: SourceFile = {
  name: 'sample.pdf',
  pages: [
    { method: 'pdf', part: 1, text: 'Сынақ соты\nХабарлама' },
    { method: 'pdf', part: 2, text: '10\nжелтоқсан, 2026' },
  ],
};
const note: SourceFile = { name: 'second.txt', pages: [{ method: 'docx', part: 1, text: 'Төлем кестесі' }] };
const args = {
  mode: 'consult',
  language: 'kk',
  target: 'ru',
  action: 'review',
  text: '',
  added: [sample],
} as const;
const start = () => nextTurn({ ...args, added: [sample] });
test('a file alone requests identification and next steps without inventing a user statement in the transcript', () => {
  const t = start();
  assert.equal(t.text, '');
  assert.equal(t.input.note, fileQuestion('kk'));
  assert.match(t.input.note, /кім жіберген/);
  assert.deepEqual(t.input.answers, []);
  assert.equal(inputSchema.safeParse(t.input).success, true);
  assert.equal(restoreTurns(t.input)[0].text, '');
  assert.equal(needsCheck([sample]), false);
  for (const method of ['ocr', 'corrected'] as const) {
    assert.equal(needsCheck([{ ...sample, pages: [{ ...sample.pages[0], method }] }]), true);
  }
});
test('clarifications and further documents keep their order and never turn an AI summary into evidence', () => {
  const first = start();
  first.result = {
    report: { question: 'Сіздің рөліңіз қандай?', overview: 'Do not repeat as a fact.' } as Report,
  };
  const second = nextTurn({ ...args, previous: first, text: 'Мен жауапкермін.', added: [] });
  assert.deepEqual(second.input.answers, [{
    question: 'Сіздің рөліңіз қандай?',
    answer: 'Мен жауапкермін.',
  }]);
  const last = nextTurn({ ...args, previous: second, added: [note] });
  assert.deepEqual(last.input.files, [sample, note]);
  assert.deepEqual(first.input.files, [sample]);
  assert.equal(JSON.stringify(last.input).includes('Do not repeat'), false);
  const restored = restoreTurns(last.input);
  assert.deepEqual(restored.map((t) => t.text), ['', 'Мен жауапкермін.']);
  assert.equal(restored[1].previousQuestion, 'Сіздің рөліңіз қандай?');
  assert.equal(inputSchema.safeParse(last.input).success, true);
});
test('a plain question can precede attachments and switching languages retains the actual user text', () => {
  const initial = nextTurn({ ...args, added: [], text: '  Что это за договор?  ' });
  assert.equal(initial.input.note, 'Что это за договор?');
  assert.equal(initial.input.language, 'ru');
  const reply = nextTurn({ ...args, added: [sample], previous: initial, text: 'Қалай жауап беремін?' });
  assert.equal(reply.input.language, 'kk');
  assert.equal(reply.input.note, initial.input.note);
  assert.equal(reply.input.answers[0].answer, 'Қалай жауап беремін?');
  assert.equal(messageLanguage('123', 'kk'), 'kk');
  assert.equal(messageLanguage('What does this mean?', 'ru'), 'en');
});
test('requesting advice or attaching a first document never skips review', () => {
  assert.equal(requestAction('қарсылық жаз', false), 'review');
  assert.equal(requestAction('Қарсылық жазу керек пе?', true), 'review');
  assert.equal(requestAction('Напиши возражение?', true), 'review');
  assert.equal(requestAction('Қарсылық жазып бер.', true), 'draft');
  assert.equal(requestAction('Подготовьте возражение', true), 'draft');
  assert.equal(requestAction('Сотқа дайында', true), 'prepare');
});
test('file summary only accepts literal quotes on the cited part of the correct document', () => {
  const rows = factGroups([sample, note], {
    facts: [
      { field: 'issuer', source: 'D10P1', quote: 'Сынақ соты' },
      { field: 'issuer', source: 'D1P2', quote: 'Сынақ соты' },
      { field: 'document', source: 'D2P1', quote: 'Төлем кестесі' },
      { field: 'document', source: 'D1P1', quote: 'Хабарлама' },
      { field: 'case', source: 'D1P1', quote: 'TEST-123' },
      { field: 'claimant', source: 'U0', quote: 'Сынақ соты' },
      { field: 'deadlines', source: 'D1P2', quote: '10 желтоқсан, 2026' },
    ],
  } as Report);
  assert.equal(rows[0].issuer, undefined);
  assert.equal(rows[0].claimant, undefined);
  assert.equal(rows[0].id, undefined);
  assert.equal(rows[0].title?.text, 'Хабарлама');
  assert.equal(rows[0].deadline?.part, 2);
  assert.equal(rows[1].deadline, undefined);
  assert.equal(rows[1].title?.text, 'Төлем кестесі');
});
test('XLSX includes visible cell addresses and values, excludes hidden sheets and respects cancellation', async () => {
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['hidden']]), 'Hidden');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['Төлем', 1234]]), 'Сынақ');
  wb.Workbook = { Sheets: [{ Hidden: 1 }, { Hidden: 0 }] };
  const bytes = XLSX.write(wb, { type: 'array', bookType: 'xlsx' });
  const ac = new AbortController();
  const items = await sheetText(bytes, ac.signal);
  assert.equal(items.length, 1);
  assert.equal(items[0].part, 2);
  assert.equal(items[0].text, 'Сынақ\nA1 · Төлем\nB1 · 1234');
  ac.abort();
  await assert.rejects(sheetText(bytes, ac.signal), { name: 'AbortError' });
  await assert.rejects(
    sheetText(new TextEncoder().encode('<html>not a workbook</html>').buffer, new AbortController().signal),
  );
});

import { excerpts, outline } from '../src/components/legal/outline.ts';
test('an editable response uses the last analysis and the user’s position, with no unverified claims or unconfirmed enclosures', () => {
  const { input } = start();
  const form = {
    recipient: 'Сынақ сотына',
    position: 'Талаппен келіспеймін.',
    requests: 'Есепті сұратуды сұраймын.',
  };
  const report = {
    question: '',
    facts: [{ field: 'issuer', source: 'D1P1', quote: 'Сынақ соты' }],
    strategy: { document: 'Пікір', basis: ['L1'] },
    laws: [{ status: 'unavailable', label: 'UNVERIFIED' }],
    issues: [{
      problem: 'UNCHECKED',
      evidence: [{ source: 'D1P1', quote: 'Хабарлама' }, { source: 'D1P1', quote: 'Хабарлама' }, {
        source: 'D1P1',
        quote: 'INVENTED',
      }, { source: 'U0', quote: input.note }],
    }],
  } as unknown as Report;
  const doc = outline(input, report, form);
  assert.ok(doc);
  assert.equal(doc.recipient, form.recipient);
  assert.equal(doc.attachments, '');
  assert.equal(doc.requests, form.requests);
  assert.equal(doc.title, 'ЖОБА · Пікір');
  assert.equal(doc.circumstances.split('Хабарлама').length, 2);
  assert.match(doc.circumstances, /sample.pdf, Бет 1/);
  assert.doesNotMatch(JSON.stringify(doc), /UNVERIFIED|UNCHECKED|INVENTED/);
  assert.match(doc.grounds, /расталмады/);
  assert.equal(outline(input, report, { ...form, recipient: '  ' }), undefined);
  assert.equal(outline(input, { ...report, question: 'Кім?' }, form), undefined);
  assert.deepEqual(excerpts({ ...input, files: [] }, report), []);
});
