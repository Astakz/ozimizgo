import { test } from 'node:test';
import assert from 'node:assert/strict';
import { encodeDraft, decodeDraft, pdfRunsToHtml } from './editorModel';
test('changed existing text survives editable draft save and reopen', async () => {
  const original = '<section data-editor-page="true"><p>Долг 10000 тенге</p></section>';
  const edited = original.replace('10000', '7500');
  const saved = encodeDraft({ version: 1, id: 'draft-1', name: 'contract.docx', html: edited, updatedAt: '2026-12-03T12:00:00Z' });
  const reopened = decodeDraft(await saved.text());
  assert.ok(reopened.html.includes('7500'));
  assert.ok(!reopened.html.includes('10000'));
});
test('PDF import exposes source text as editable paragraphs in reading order', () => {
  const html = pdfRunsToHtml([
    { str: 'Сумма 10000', transform: [14, 0, 0, 14, 20, 500] },
    { str: 'Договор', transform: [14, 0, 0, 14, 20, 700] },
  ]);
  assert.ok(html.indexOf('Договор') < html.indexOf('Сумма 10000'));
  assert.ok(html.includes('<p>'));
  assert.ok(!html.includes('<canvas'));
});
test('original PDF and DOCX uploads are not reconstructed into rich-text drafts', async () => {
  const { importEditable } = await import('./editorFiles');
  for (const name of ['source.pdf', 'source.docx']) {
    const file = new File(['unchanged original bytes'], name);
    await assert.rejects(importEditable(file), { message: 'NATIVE_EDITING_UNAVAILABLE' });
    assert.equal(await file.text(), 'unchanged original bytes');
  }
});
