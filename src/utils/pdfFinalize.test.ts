import assert from 'node:assert/strict';
import { test } from 'node:test';
import { degrees, PDFDocument } from 'pdf-lib';
import { getDocument, OPS, Util } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { finalizeSignedPdf } from './pdfFinalize';

// A one-pixel sample mark. No personal identification, network or real PDFs.
const mark = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';

test('the saved mark stays centered on the selected page for each crop and rotation', async t => {
  t.mock.method(globalThis, 'fetch', async () => new Response(null, { status: 404 }));
  const sample = await PDFDocument.create();
  sample.addPage([600, 800]);
  const fields = [0, 90, 180, 270].map((angle, index) => {
    const page = sample.addPage([600, 800]);
    page.setCropBox(20, 30, 540, 710);
    page.setRotation(degrees(angle));
    return { page: index + 2, type: 'signature' as const, id: String(angle), x: 225, y: 370, w: 180, h: 60 };
  });
  const bytes = (await sample.save()).slice();
  const original = bytes.slice();
  const preview = await getDocument({ data: bytes.slice() }).promise;
  t.after(() => preview.loadingTask.destroy());
  const signed = await finalizeSignedPdf(bytes.buffer, preview, fields,
    Object.fromEntries(fields.map(f => [f.id, mark])),
    { documentId: 'sample', signerName: 'Sample', signedAt: '2026-01-01T00:00:00Z' });
  assert.deepEqual(bytes, original);
  const result = await getDocument({ data: signed }).promise;
  t.after(() => result.loadingTask.destroy());
  assert.equal(result.numPages, preview.numPages + 1);
  const cover = await (await result.getPage(1)).getOperatorList();
  assert.ok(!cover.fnArray.includes(OPS.paintImageXObject));

  for (const field of fields) {
    const page = await result.getPage(field.page);
    const ops = await page.getOperatorList();
    let matrix = page.getViewport({ scale: 1 }).transform;
    const stack: number[][] = [];
    let marks = 0;
    ops.fnArray.forEach((op, index) => {
      if (op === OPS.save) stack.push(matrix);
      if (op === OPS.restore) matrix = stack.pop()!;
      if (op === OPS.transform) matrix = Util.transform(matrix, ops.argsArray[index]);
      if (op === OPS.paintImageXObject) {
        const [a, b, c, d, x, y] = matrix;
        assert.ok(Math.abs(x + (a + c) / 2 - (field.x + field.w / 2)) < 0.01);
        assert.ok(Math.abs(y + (b + d) / 2 - (field.y + field.h / 2)) < 0.01);
        marks++;
      }
    });
    assert.equal(marks, 1, 'One signature on page ' + field.page);
  }
});
