import { test, expect } from 'bun:test';
import { encodeDraft, decodeDraft, pdfRunsToHtml } from './editorModel';
test('changed existing text survives editable draft save and reopen', async () => {
  const original = '<section data-editor-page="true"><p>Долг 10000 тенге</p></section>';
  const edited = original.replace('10000', '7500');
  const saved = encodeDraft({ version: 1, id: 'draft-1', name: 'contract.docx', html: edited, updatedAt: '2026-12-03T12:00:00Z' });
  const reopened = decodeDraft(await saved.text());
  expect(reopened.html).toContain('7500');
  expect(reopened.html).not.toContain('10000');
});
test('PDF import exposes source text as editable paragraphs in reading order', () => {
  const html = pdfRunsToHtml([
    { str: 'Сумма 10000', transform: [14, 0, 0, 14, 20, 500] },
    { str: 'Договор', transform: [14, 0, 0, 14, 20, 700] },
  ]);
  expect(html.indexOf('Договор')).toBeLessThan(html.indexOf('Сумма 10000'));
  expect(html).toContain('<p>');
  expect(html).not.toContain('<canvas');
});
