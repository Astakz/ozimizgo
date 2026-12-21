import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PDFDocument } from 'pdf-lib';
import {
  todayAlmaty,
  fields,
  letter,
  validField,
  templates,
  designs,
  defaults,
} from '../src/components/creditRequest/letter';
import {
  fieldIssue,
  layout,
  makeFonts,
  paper,
  printable,
  signedLetter,
} from '../src/components/creditRequest/pdf';

const fonts = makeFonts(
  readFileSync('public/fonts/legal/Regular.ttf'),
  readFileSync('public/fonts/legal/Bold.ttf'),
  readFileSync('public/fonts/report/Regular.ttf'),
  readFileSync('public/fonts/report/Bold.ttf'),
);
const data = {
  company: '«Үлгі» сынақ ұйымы',
  name: 'Тест Әлібекұлы',
  email: 'test@example.invalid',
  iin: '000000000000',
  contract: 'EX-01/Т',
  date: '2026-12-21',
  note: '',
};
const png =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M/wHwAF/gL+XxWpFQAAAABJRU5ErkJggg==';
test('required inputs, leading zeroes, dates, time zone and supported glyphs', () => {
  for (const field of fields) {
    assert.ok(validField(field, data[field]));
    if (field !== 'note') assert.equal(validField(field, ' '), false);
  }
  for (const v of ['01', '1234567890123', '+11111111111']) assert.equal(validField('iin', v), false);
  assert.equal(validField('email', 'example@'), false);
  assert.equal(validField('date', '2026-02-29'), false);
  assert.equal(todayAlmaty(new Date('2026-12-20T19:05:00Z')), '2026-12-21');
  assert.ok(printable('ӘәҒғҚқҢңӨөҰұҮүҺһІіЁё№', fonts));
  assert.ok(!printable('🚀', fonts));
});
for (const lang of ['kk', 'ru'] as const) {
  test('complete one-page ' + lang + ' letter carries the submitted fields and all requests', async () => {
    const doc = letter(data, lang);
    const pages = layout(data, lang, fonts);
    assert.equal(pages.length, 1);
    assert.equal(doc.requests.length, 6);
    const full = pages.flatMap((p) => p.lines.map((l) => l.text)).join(' ');
    for (const value of [
      data.company,
      data.name,
      data.contract,
      data.iin,
      data.email,
      doc.title,
      doc.reply,
      doc.end,
      '21.12.2026',
      ...doc.requests,
    ])
      assert.ok(full.includes(value), value);
    assert.ok(!full.includes('____'));
    assert.equal(full.split(data.email).length, 3);
    for (const row of pages[0].lines) {
      const font = fonts[row.face].metrics;
      const width = font.layout(row.text).glyphs.reduce((sum, g) => sum + g.advanceWidth, 0);
      assert.equal(row.length, (width * row.size) / font.unitsPerEm);
    }
    const bytes = await signedLetter(data, lang, png, fonts);
    const saved = await PDFDocument.load(bytes);
    assert.equal(saved.getPageCount(), 1);
    assert.ok(saved.getPage(0).node.Resources().toString().includes('Image'));
  });
  test('long fields wrap without clipping, signature stays with closing text ' + lang, () => {
    const pages = layout(
      {
        ...data,
        company: 'Ж'.repeat(160),
        contract: 'Д'.repeat(80),
        name: 'Ш'.repeat(120),
        email: 'a'.repeat(140) + '@example.test',
        note: 'Ж'.repeat(360),
      },
      lang,
      fonts,
    );
    for (const p of pages)
      for (const row of p.lines) {
        assert.ok(row.x >= 40 && row.x + row.length <= paper.width - 40);
        assert.ok(row.y >= 40 && row.y <= paper.height - 40);
      }
    assert.ok(pages.at(-1).signature);
    assert.equal(pages.filter((p) => p.signature).length, 1);
    assert.equal(
      pages
        .flatMap((p) => p.lines)
        .map((l) => l.text)
        .join('')
        .split('Ж').length -
        1 >=
        520,
      true,
    );
  });
}
test('no unsigned or incomplete exports', async () => {
  await assert.rejects(signedLetter(data, 'kk', '', fonts));
  await assert.rejects(signedLetter({ ...data, iin: '123' }, 'ru', png, fonts));
});

test('optional details remain in the language and words entered by the user', () => {
  const note = 'Есептегі күндер санын тексеріңіз.';
  for (const lang of ['kk', 'ru'] as const) {
    const doc = letter({ ...data, note }, lang);
    assert.ok(doc.note.endsWith(note));
    assert.equal(letter(data, lang).note, '');
    assert.ok(
      layout({ ...data, note }, lang, fonts)
        .flatMap((p) => p.lines)
        .map((l) => l.text)
        .join(' ')
        .includes(note),
    );
  }
});

const blank = async () => new Uint8Array(readFileSync('public/credit/request-kk.pdf')).buffer;
const dispute = {
  ...data,
  contract: 'QA-123456',
  reported: '20',
  expected: '730',
  reportDate: '2026-12-18',
  note: 'Қосымша дерек',
};
test('the original blank is clean and uses two printed sheets with the signature on page two', async () => {
  const original = await PDFDocument.load(await blank());
  assert.equal(original.getPageCount(), 2);
  for (const p of original.getPages()) {
    assert.ok(!p.node.Annots()?.size());
    assert.ok(!p.node.Resources()?.toString().includes('XObject'));
    assert.deepEqual(p.getSize(), paper);
  }
  const pages = layout(dispute, 'kk', fonts, defaults);
  assert.deepEqual(
    pages.map((p) => p.background),
    [1, 2],
  );
  assert.equal(pages[0].signature, undefined);
  assert.equal(pages[1].signature?.printed, true);
  assert.equal(pages[1].signature?.y, 248.5);
  assert.equal(pages[0].lines.at(-2)?.text, 'QA-');
  assert.equal(pages[0].lines.at(-1)?.text, '123456');
  assert.equal(pages[0].lines.at(-1)?.y, 233.2);
  assert.equal(letter(dispute, 'kk', 'sample').note, '');
});
test('a correction requires a valid report date and two different integer day counts', async () => {
  const selection = { template: 'correction', design: 'modern' } as const;
  for (const change of [
    { reportDate: '' },
    { reportDate: '2026-12-22' },
    { expected: '020' },
    { expected: '-1' },
    { reported: '' },
    { reported: '20.2' },
  ]) {
    await assert.rejects(signedLetter({ ...dispute, ...change }, 'kk', png, fonts, selection));
  }
  assert.equal(fieldIssue({ ...dispute, expected: '0' }, 'expected'), undefined);
  assert.equal(fieldIssue({ ...dispute, expected: '020' }, 'expected'), 'same');
});
for (const lang of ['kk', 'ru'] as const)
  for (const template of templates)
    for (const design of designs) {
      test(
        lang + ' ' + template + ' ' + design + ' exports a signed PDF and keeps long entries on the page',
        async () => {
          const selection = { template, design };
          const exact = lang === 'kk' && template === 'sample' && design === 'original';
          const pages = layout(dispute, lang, fonts, selection);
          assert.equal(!!pages[0].background, exact);
          assert.equal(pages.length, design === 'original' ? 2 : 1);
          const all = pages.flatMap((p) => p.lines.map((l) => l.text)).join(' ');
          for (const entry of [
            dispute.company,
            dispute.name,
            dispute.contract,
            dispute.iin,
            dispute.email,
            '21.12.2026',
          ]) {
            assert.ok(all.split(' ').join('').includes(entry.split(' ').join('')), entry);
          }
          if (!exact) {
            const doc = letter(dispute, lang, template);
            for (const text of [
              doc.title,
              doc.opening,
              ...doc.requests,
              doc.reminder,
              doc.reply,
              doc.end,
              doc.address,
            ]) {
              assert.ok(all.includes(text), text);
            }
          }
          assert.equal(all.includes(dispute.note), template !== 'sample');
          assert.equal(all.includes('730'), template === 'correction');
          const bytes = await signedLetter(dispute, lang, png, fonts, selection, blank);
          const pdf = await PDFDocument.load(bytes);
          assert.equal(pdf.getPageCount(), pages.length);
          assert.ok(pdf.getPages().at(-1)?.node.Resources()?.toString().includes('Image'));
          const long = layout(
            {
              ...dispute,
              name: 'Ж'.repeat(120),
              company: 'W'.repeat(160),
              contract: 'WW-' + 'Ш'.repeat(77),
              email: 'W'.repeat(140) + '@example.net',
              note: 'И'.repeat(360),
            },
            lang,
            fonts,
            selection,
          );
          for (const sheet of long)
            for (const line of sheet.lines) {
              assert.ok(line.x >= 36 && line.x + line.length <= paper.width - 36, line.text);
              assert.ok(line.y >= 32 && line.y <= paper.height - 36, line.text);
            }
          assert.ok(long.at(-1)?.signature);
          assert.equal(long.filter((p) => p.signature).length, 1);
          assert.equal(
            long
              .flatMap((p) => p.lines.map((l) => l.text))
              .join('')
              .split('Ш').length >= 78,
            true,
          );
        },
      );
    }
