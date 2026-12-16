import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import JSZip from 'jszip';
import { PDFDocument } from 'pdf-lib';
import { lookup, parseAct } from '../supabase/functions/legal-case/adilet.ts';
import { categories, inputSchema } from '../supabase/functions/legal-case/schema.ts';
import { cite, runCase } from '../supabase/functions/legal-case/workflow.ts';
import { makePdf, makeWord } from '../src/components/legal/export.ts';

const signal = new AbortController().signal;
const silent = () => {};
const source = 'Іс № TEST-1234';
const doc = {
  name: 'test.pdf',
  pages: [{ part: 1, text: '123 ₸ Үлгі ' + 'Үлгі '.repeat(5000), method: 'pdf' }, {
    part: 2,
    text: source,
    method: 'pdf',
  }],
};
const base = inputSchema.parse({
  mode: 'court',
  files: [doc],
  language: 'kk',
  target: 'ru',
  note: '',
  answers: [],
  action: 'review',
});
const key = { code: 'K1500000377', article: '72' };
const ref = { source: 'D1P2', quote: source };
const entry = { field: 'case', ...ref };
const intake = { facts: [entry], lookups: [key], gaps: [], question: '' };
const response = {
  overview: 'Үлгі',
  strategy: { document: 'Пікір', why: 'Тест', steps: 'Дәлелді тексеру', basis: [] },
  issues: [],
  question: '',
};
const html =
  '<h1>Үлгі</h1><b>Кодекс Жаңартылған</b><h3>72-бап. Сынақ</h3><p>1. Бұл нақты заң мәтіні емес, тек оқшауланған сынақ.</p><h3>73-бап. Келесі</h3><p>Басқа мәтін.</p>';
const check: typeof lookup = (keys, lang, sig) => lookup(keys, lang, sig, async () => parseAct(html));
const draft = {
  recipient: 'Үлгі сот',
  parties: 'Талапкер және жауапкер',
  caseNumber: source,
  title: 'ҮЛГІ ҚҰЖАТ',
  circumstances: 'Әә Ғғ Ққ Ңң Өө Ұұ Үү Һһ Іі Ёё Ыы № 123 ₸',
  grounds: 'Негіз',
  requests: 'Өтініш',
  attachments: 'Тізім',
  date: '01.01.2026',
  signature: 'Қолы ____________',
};
test('validates the complete input instead of truncating it', () => {
  assert.ok(base.files[0].pages[0].text.length > 12000);
  assert.throws(() => inputSchema.parse({ ...base, mode: 'compare' }));
  assert.throws(() =>
    inputSchema.parse({ ...base, files: [{ ...doc, pages: [{ ...doc.pages[0], text: 'x'.repeat(200001) }] }] })
  );
  assert.throws(() => inputSchema.parse({ ...base, files: [], note: '' }));
});
test('real page quotes only, a question prevents an early filing', async () => {
  let calls = 0;
  const out = await runCase(
    { ...base, action: 'draft' },
    async (_, data) => {
      assert.ok(JSON.stringify(data).includes(source));
      return ++calls === 1
        ? { ...intake, facts: [entry, { ...entry, quote: 'invented' }], question: 'Істегі рөліңіз қандай?' }
        : { ...response, draft };
    },
    silent,
    signal,
    check,
  );
  assert.deepEqual(out.report?.facts, [entry]);
  assert.equal(out.report?.rejected, 1);
  assert.equal(out.report?.draft, undefined);
  assert.ok(out.report?.question);
});
test('checks active state, article boundaries and authority before citation', async () => {
  const [law] = await check([key], 'kk', signal);
  assert.equal(law.status, 'found');
  assert.doesNotMatch(law.excerpt, /Басқа/);
  assert.match(cite('[[L1]]', [law]), /72-бап/);
  for (const text of ['ст. 42', 'статья 111', '99-бап', 'Article 900', '[[L3]]', 'https://example.org']) {
    assert.throws(() => cite(text, [law]));
  }
  for (
    const modified of [
      html.replace('Жаңартылған', 'Күші жойылған'),
      html.replace('Сынақ', 'алып тасталды.'),
      html.replace('Жаңартылған', ''),
    ]
  ) {
    const [suspect] = await lookup([key], 'kk', signal, async () => parseAct(modified));
    assert.notEqual(suspect.status, 'found');
    assert.throws(() => cite('[[L1]]', [suspect]));
  }
  const [offline] = await lookup([key], 'kk', signal, async () => {
    throw Error('offline');
  });
  assert.equal(offline.status, 'unavailable');
  assert.equal(offline.excerpt, '');
  assert.equal(
    parseAct(
      '<h1>Act</h1><p>Действующий</p><h3>Статья 72-1. Тест</h3><p>Только тест, не является текстом правовой нормы.</p>',
    ).article('72'),
    null,
  );
});
test('incorporates sequential answers and excludes unsupported issues', async () => {
  const answers = [{ question: 'Рөліңіз?', answer: 'Жауапкермін' }];
  let calls = 0;
  const out = await runCase(
    { ...base, answers, action: 'draft' },
    async (_, context) => {
      assert.match(JSON.stringify(context), /Жауапкермін/);
      return ++calls === 1 ? intake : {
        ...response,
        draft: { ...draft, grounds: '[[L1]]' },
        issues: [{
          problem: 'Тест',
          reason: 'Тест',
          proof: 'Тест',
          reply: 'Тест',
          basis: [],
          evidence: [{ ...ref, quote: 'never there' }],
        }],
      };
    },
    silent,
    signal,
    check,
  );
  assert.match(out.report!.draft!.grounds, /72-бап/);
  assert.equal(out.report?.issues.length, 0);
  assert.equal(out.report?.rejected, 1);
});
test('comparison checks both sources and hearing requires all eight parts', async () => {
  let calls = 0;
  await assert.rejects(
    runCase(
      { ...base, mode: 'compare', files: [...base.files, ...base.files] },
      async () => ++calls === 1 ? intake : response,
      silent,
      signal,
      check,
    ),
    /evidence/,
  );
  calls = 0;
  const guide = Object.fromEntries(categories.map((k) => [k, 'sample ' + k]));
  const out = await runCase(
    { ...base, mode: 'hearing', note: 'Тест' },
    async () => ++calls === 1 ? intake : { ...response, hearing: guide },
    silent,
    signal,
    check,
  );
  assert.deepEqual(out.report?.hearing, guide);
});
test('translation processes every batch through the last page', async () => {
  const seen: string[] = [];
  const out = await runCase(
    { ...base, mode: 'translate' },
    async (_, data) => {
      const parts = data as string[];
      seen.push(...parts);
      return { parts };
    },
    silent,
    signal,
  );
  assert.ok(seen.length > 3);
  assert.ok(out.translation?.endsWith(source));
  assert.equal(
    out.translation?.replace(/\s/g, ''),
    base.files[0].pages.map((p) => p.text).join('').replace(/\s/g, ''),
  );
});
test('creates actual multi-page A4 PDF and editable paginated Word documents', async () => {
  const fontFiles = ['Regular', 'Bold'].map((name) =>
    new Uint8Array(readFileSync('public/fonts/legal/' + name + '.ttf')).buffer
  );
  const data = { ...draft, translation: false, circumstances: (draft.circumstances + '\n').repeat(100) };
  const pdf = await makePdf(data, 'kk', undefined, fontFiles);
  const parsed = await PDFDocument.load(await pdf.arrayBuffer());
  assert.ok(parsed.getPageCount() > 2);
  assert.ok(
    parsed.getPages().every((p) => Math.round(p.getWidth()) === 595 && Math.round(p.getHeight()) === 842),
  );
  const doc = await makeWord(data, 'kk');
  const zip = await JSZip.loadAsync(await doc.arrayBuffer());
  const xml = await zip.file('word/document.xml')!.async('string');
  assert.ok(xml.includes(draft.circumstances));
  assert.ok(xml.includes('11906'));
  assert.match(await zip.file('word/footer1.xml')!.async('string'), /NUMPAGES/);
});

test('archives encrypt the text and bind it to the owner and file ID', async () => {
  const { archive } = await import('../supabase/functions/legal-case/archive.ts');
  let raw = '';
  const mem = {
    put: async (_: string, v: string) => {
      raw = v;
    },
    read: async () => raw,
  };
  const key = 'unit-test-only-not-a-live-key'.repeat(2);
  const owner = 'test-owner';
  const data = { owner, input: base, reviewed: true, version: 1 };
  const out = await archive({ archive: 'save', data }, owner, [key], mem);
  assert.ok('name' in out);
  const name = out.name;
  assert.ok(!raw.includes(source));
  assert.deepEqual(await archive({ archive: 'open', name }, owner, ['new-test-key'.repeat(4), key], mem), data);
  await assert.rejects(archive({ archive: 'open', name }, 'another-user', [key], mem));
  await assert.rejects(archive({ archive: 'open', name: '../' + name }, owner, [key], mem));
  await assert.rejects(
    archive({ archive: 'open', name: 'court_' + crypto.randomUUID() + '.json' }, owner, [key], mem),
  );
  await assert.rejects(archive({ archive: 'save', data }, 'another-user', [key], mem));
});

test('refuses new amounts, calendar dates and long identifiers in a filing', async () => {
  const { validateNumbers } = await import('../supabase/functions/legal-case/workflow.ts');
  const sample = ['Талап 20 000 теңге', '10.09.2026', 'TEST-843920'];
  validateNumbers('20 000 ₸\n10.09.2026\nTEST-843920', sample);
  for (const value of ['30 000 ₸', '10.10.2026', 'TEST-843921']) {
    assert.throws(() => validateNumbers(value, sample));
  }
});

test('filings list only attachments selected by the user, never model claims of service', async () => {
  const { initialDraft, addAttachment } = await import('../src/components/legal/review.ts');
  const generated = initialDraft({ ...draft, attachments: '2. Доказательства направления копии отзыва истцу.' });
  assert.equal(generated.attachments, '');
  const item = addAttachment(generated.attachments, 'Үлгі.pdf');
  assert.equal(addAttachment(item, 'Үлгі.pdf'), 'Үлгі.pdf');
  assert.equal(addAttachment(item, 'Сынақ\nтізім.docx'), 'Үлгі.pdf\nСынақ тізім.docx');
});

test('limits unsupported categorical claims while retaining the factual discrepancy', async () => {
  const { provisional } = await import('../src/components/legal/review.ts');
  const problem = 'Суммы различаются. Без акта обязательство по оплате не возникает.';
  const limited = provisional(problem, false, 'ru');
  assert.ok(limited.includes('Суммы различаются.'));
  assert.doesNotMatch(limited, /не возникает/);
  assert.notEqual(provisional('Өтінішті беру міндетті.', false, 'kk'), 'Өтінішті беру міндетті.');
  assert.equal(provisional(problem, true, 'ru'), problem);
});

test('manual Adilet checks use only official catalogue codes and cannot upgrade prior analysis', async () => {
  const { recheck, articleLink } = await import('../src/components/legal/review.ts');
  const [missing] = await lookup([key], 'kk', signal, async () => { throw Error('offline'); });
  const data = [missing, { ...missing, code: 'Z1234567890' }, { ...missing, status: 'found' as const }];
  const checked = await recheck(data, 'kk', signal, async (keys, lang, abort) => {
    assert.deepEqual(keys, [key]);
    return check(keys, lang, abort);
  });
  assert.equal(checked[0].status, 'found');
  assert.equal(missing.status, 'unavailable');
  assert.match(decodeURIComponent(articleLink(missing, 'kk')), /#:~:text=72-бап\./);
});

test('keeps the signing line and date together at an A4 page boundary', async () => {
  const { getDocument } = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const fonts = ['Regular', 'Bold'].map((name) =>
    new Uint8Array(readFileSync('public/fonts/legal/' + name + '.ttf')).buffer
  );
  const file = { ...draft, translation: false, circumstances: 'Үлгі\n'.repeat(16) + 'Соңы', signature: 'Қолы ___' };
  const pdf = await makePdf(file, 'kk', undefined, fonts);
  const reader = await getDocument({ data: new Uint8Array(await pdf.arrayBuffer()) }).promise;
  try {
    assert.ok(reader.numPages >= 2);
    const page = await reader.getPage(reader.numPages);
    const text = (await page.getTextContent()).items.map((i) => 'str' in i ? i.str : '').join(' ');
    assert.ok(text.includes(file.signature) && text.includes(file.date) && text.includes(file.attachments));
  } finally {
    await reader.loadingTask.destroy();
  }
});

test('repairs an unsupported analysis citation in place without repeating intake or law lookup', async () => {
  let calls = 0, reads = 0;
  const result = await runCase(base, async (prompt) => {
    if (++calls === 1) return intake;
    if (calls === 2) return { ...response, overview: 'ст. 72' };
    assert.match(prompt, /citation failed validation/);
    assert.match(prompt, /No law texts were verified/);
    return response;
  }, silent, signal, async (keys, lang, sig) => {
    reads++;
    return lookup(keys, lang, sig, async () => { throw Error('offline'); });
  });
  assert.equal(calls, 3);
  assert.equal(reads, 1);
  assert.equal(result.report?.overview, response.overview);
  assert.equal(result.report?.laws[0].status, 'unavailable');
});

test('invalid filing fields trigger only a filing retry and never attach unconfirmed documents', async () => {
  let calls = 0;
  const result = await runCase({ ...base, action: 'draft', note: 'Үлгі' }, async (prompt) => {
    if (++calls === 1) return intake;
    if (calls === 2) return response;
    if (calls === 3) return { question: '', draft: { ...draft, requests: ['Қате'] } };
    assert.match(prompt, /draft.requests invalid_type/);
    return { question: '', draft };
  }, silent, signal, check);
  assert.equal(calls, 4);
  assert.equal(result.report?.draft?.attachments, '___');
  assert.equal(result.report?.draft?.title, draft.title);
});

test('never accepts an unsupported citation after the bounded correction attempt', async () => {
  let calls = 0;
  await assert.rejects(runCase({ ...base, note: 'Үлгі', action: 'draft' }, async () => {
    if (++calls === 1) return intake;
    if (calls === 2) return response;
    return { question: '', draft: { ...draft, grounds: '[[L8]]' } };
  }, silent, signal, check), /citation/);
  assert.equal(calls, 4);
});
