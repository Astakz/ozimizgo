import { test } from 'node:test';
import assert from 'node:assert/strict';
import { decodePDFRawStream, degrees, PDFArray, PDFDocument, PDFRawStream } from 'pdf-lib';
import { drawnSignature, strokeToPathString } from './signatureDraw';
import { exportToPdf, viewMatrix } from './pdfExport';
import { constrain, place } from '../components/documents/placement';

const pen = { color: '#184db7', size: 3 };
const path = strokeToPathString([[5, 90, .5], [80, 0, .5], [120, 35, .5], [300, 20, .5]], pen);
const mark = drawnSignature([path], pen.color);
const frame = { width: 920, height: 1180, pageNum: 1 };

test('ink remains a smooth transparent vector in the preview, including dots', () => {
  assert.match(path, /^M .* C .* Z$/);
  assert.ok(atob(mark.dataUrl.split(',')[1]).includes(path));
  const dot = strokeToPathString([[11, 10, .2]], pen);
  assert.ok(drawnSignature([dot], pen.color).naturalWidth > 0);
});

test('placing, rotating and dragging near the edges preserves proportions and stays inside the page', () => {
  for (const rotation of [0, 33, 90, 180, 250, -44]) {
    const s = place(mark, frame);
    const after = constrain({ ...s, x: -400, y: 1500, rotation, w: s.w * 7, h: s.h * 7 }, frame);
    assert.ok(Math.abs(after.w / after.h - mark.naturalWidth / mark.naturalHeight) < 1e-9);
    const a = rotation * Math.PI / 180;
    for (const x of [-after.w / 2, after.w / 2]) {
      for (const y of [-after.h / 2, after.h / 2]) {
        const xx = after.x + after.w / 2 + x * Math.cos(a) - y * Math.sin(a);
        const yy = after.y + after.h / 2 + x * Math.sin(a) + y * Math.cos(a);
        assert.ok(xx >= -1e-6 && xx <= frame.width + 1e-6 && yy >= -1e-6 && yy <= frame.height + 1e-6);
      }
    }
  }
});

test('PDF view coordinates respect crop offsets and all four page rotations', async () => {
  const doc = await PDFDocument.create();
  const p = doc.addPage([600, 800]);
  p.setCropBox(30, 70, 460, 590);
  for (const [angle, x, y] of [[0, 30, 660], [90, 30, 70], [180, 490, 70], [270, 490, 660]]) {
    p.setRotation(degrees(angle));
    const [a, b, c, d, e, f] = viewMatrix(p, frame);
    assert.deepEqual([e, f], [x, y]);
    assert.deepEqual([a * frame.width + c * frame.height + e, b * frame.width + d * frame.height + f], [
      520 - x,
      730 - y,
    ]);
  }
});

test('signing appends paths to a copy without rasterizing the original content or replacing forms', async () => {
  const doc = await PDFDocument.create();
  const p = doc.addPage([460, 590]);
  p.drawText('Untouched text');
  const field = doc.getForm().createTextField('test');
  field.addToPage(p, { x: 40, y: 40, width: 160, height: 30 });
  field.setText('Sample');
  doc.addPage([310, 240]);
  const file = new File([new Uint8Array(await doc.save())], 'sample.pdf', { type: 'application/pdf' });
  const pages = [frame, { ...frame, pageNum: 2 }];
  const before = new Uint8Array(await file.arrayBuffer());
  assert.deepEqual(await exportToPdf(file, pages, []), before);
  const signed = await PDFDocument.load(await exportToPdf(file, pages, [place(mark, frame)]));
  assert.deepEqual(new Uint8Array(await file.arrayBuffer()), before);
  assert.equal(signed.getForm().getTextField('test').getText(), 'Sample');
  assert.deepEqual(
    signed.getPages().map((page) => page.getSize()),
    doc.getPages().map((page) => page.getSize()),
  );
  const contents = signed.getPage(0).node.Contents() as PDFArray;
  const operators = contents.asArray().map((ref) =>
    Buffer.from(decodePDFRawStream(signed.context.lookup(ref) as PDFRawStream).decode()).toString()
  ).join('\n');
  assert.match(operators, / Tj/);
  assert.match(operators, / c\n/);
  assert.doesNotMatch(operators, / Do\b/);
  await assert.rejects(exportToPdf(file, [frame], [place(mark, frame)]), /PAGE_MISMATCH/);
});
