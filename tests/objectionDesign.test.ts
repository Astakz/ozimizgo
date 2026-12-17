import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { PageSizes, PDFDocument, PDFName } from 'pdf-lib';
import { designPdf, sections } from '../src/components/objection/designPdf';
import { generateObjectionDocumentText } from '../src/utils/generateObjection';

const sample = {
  notaryName: 'Нотариус Әлия Үсенқызы', notaryLicense: '00000000', notaryLicenseDate: '',
  debtorName: 'Тест Қанат Өмірұлы', debtorEmail: 'test@example.com', debtorIIN: '000000000000',
  enforcementNumber: '123', registryNumber: '123', enforcementDate: '15 декабря 2026',
  creditorName: 'ТОО «Пример»', debtAmount: '90 000', debtAmountWords: '',
  notaryExpenses: '7 500', totalAmount: '97 500', totalAmountWords: '',
  objectionDate: '17 декабря 2026 г.',
};
const body = generateObjectionDocumentText(sample);
const signature = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';

test('the existing objection text is preserved in full, including optional placeholders', () => {
  for (const text of [body, generateObjectionDocumentText({ ...sample, debtorEmail: '', objectionDate: '' })]) {
    const { header, heading, body: paragraphs, closing } = sections(text);
    assert.equal(heading[0], 'ВОЗРАЖЕНИЕ');
    assert.equal(closing[0], sample.debtorName);
    assert.deepEqual([...header, ...heading, ...paragraphs, ...closing], text.split('\n').map(s => s.trim()).filter(Boolean));
  }
  assert.deepEqual(sections('Другая форма\nВсе строки').body, ['Другая форма', 'Все строки']);
});

for (const style of ['classic', 'modern'] as const) {
  test(style + ' produces A4 pages and keeps a supplied mark on the final page', async () => {
    const family = style === 'classic' ? 'legal' : 'report';
    const font = (weight: string) => readFileSync('public/fonts/' + family + '/' + weight + '.ttf');
    const fonts = { regular: font('Regular'), bold: font('Bold') };
    const longText = generateObjectionDocumentText({
      ...sample, debtorEmail: 'long'.repeat(32) + '@example.org', creditorName: 'ӘІҢҒҮҰҚӨҺ '.repeat(160),
    });
    const pageCount = async (text: string, mark: string | null) => {
      const pdf = await PDFDocument.load(await designPdf(text, mark, style, fonts));
      for (const [i, page] of pdf.getPages().entries()) {
        assert.deepEqual([page.getWidth(), page.getHeight()], PageSizes.A4);
        const objects = page.node.Resources()?.lookup(PDFName.of('XObject'));
        const hasImage = objects?.toString().includes('/Image-') ?? false;
        assert.equal(hasImage, !!mark && i === pdf.getPageCount() - 1);
      }
      return pdf.getPageCount();
    };
    const normal = await pageCount(body, null);
    assert.ok(normal >= 1);
    assert.ok(await pageCount(longText, signature) > normal);
  });
}
