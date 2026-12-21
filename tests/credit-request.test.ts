import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PDFDocument } from 'pdf-lib';
import { todayAlmaty, fields, letter, validField } from '../src/components/creditRequest/letter';
import { layout, makeFonts, paper, printable, signedLetter } from '../src/components/creditRequest/pdf';

const fonts = makeFonts(
  readFileSync('public/fonts/legal/Regular.ttf'),
  readFileSync('public/fonts/legal/Bold.ttf'),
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
      const font = (row.bold ? fonts.bold : fonts.regular).metrics;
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
