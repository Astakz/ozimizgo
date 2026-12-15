import { PDFDocument, StandardFonts, rgb, PDFFont, pushGraphicsState, popGraphicsState, concatTransformationMatrix } from 'pdf-lib';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import fontkit from '@pdf-lib/fontkit';
import type { SignField, FieldValueMap } from '@/types/sign';

const UNICODE_FONT_URLS = [
  'https://cdn.jsdelivr.net/npm/dejavu-fonts-ttf@2.37.3/ttf/DejaVuSans.ttf',
  'https://unpkg.com/dejavu-fonts-ttf@2.37.3/ttf/DejaVuSans.ttf',
];
const UNICODE_FONT_BOLD_URLS = [
  'https://cdn.jsdelivr.net/npm/dejavu-fonts-ttf@2.37.3/ttf/DejaVuSans-Bold.ttf',
  'https://unpkg.com/dejavu-fonts-ttf@2.37.3/ttf/DejaVuSans-Bold.ttf',
];

let fontCache: { regular: ArrayBuffer; bold: ArrayBuffer } | null = null;

async function fetchFirst(urls: string[]): Promise<ArrayBuffer | null> {
  for (const url of urls) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 4000);
    try {
      const res = await fetch(url, { signal: controller.signal });
      if (res.ok) return await res.arrayBuffer();
    } catch { /* try next */ } finally { clearTimeout(timeout); }
  }
  return null;
}

// Load Cyrillic-capable fonts; fall back to WinAnsi standard fonts when offline.
async function loadFonts(pdf: PDFDocument): Promise<{ font: PDFFont; fontBold: PDFFont }> {
  try {
    if (!fontCache) {
      const [regular, bold] = await Promise.all([
        fetchFirst(UNICODE_FONT_URLS),
        fetchFirst(UNICODE_FONT_BOLD_URLS),
      ]);
      if (regular && bold) fontCache = { regular, bold };
    }
    if (fontCache) {
      pdf.registerFontkit(fontkit);
      return {
        font: await pdf.embedFont(fontCache.regular.slice(0), { subset: true }),
        fontBold: await pdf.embedFont(fontCache.bold.slice(0), { subset: true }),
      };
    }
  } catch (e) {
    console.warn('Unicode font load failed, falling back to Helvetica', e);
  }
  return {
    font: await pdf.embedFont(StandardFonts.Helvetica),
    fontBold: await pdf.embedFont(StandardFonts.HelveticaBold),
  };
}

// Strip characters a font cannot encode so PDF generation never throws.
function safeText(text: string, font: PDFFont): string {
  try {
    font.encodeText(text);
    return text;
  } catch {
    return text.replace(/[^\x20-\x7E]/g, '?');
  }
}

// Embed field values and signature images into the original PDF, append audit page.
// Fields carry x, y, w, h in PDF-page space (points), page index (1-based).
export async function finalizeSignedPdf(
  originalBytes: ArrayBuffer,
  preview: PDFDocumentProxy,
  fields: SignField[],
  values: FieldValueMap,
  audit: {
    documentId: string;
    signerName: string;
    signedAt: string;
    openedAt?: string;
    ip?: string;
    userAgent?: string;
  },
): Promise<Uint8Array> {
  const pdf = await PDFDocument.load(originalBytes);
  const { font, fontBold } = await loadFonts(pdf);
  const pages = pdf.getPages();

  for (const f of fields) {
    const page = pages[f.page - 1];
    if (!page) throw new Error('Signing page not found');
    const val = values[f.id];
    if (val == null || val === '') continue;

    // Map the visible page back to the source PDF. PDF.js already accounts
    // for /Rotate, /CropBox and /UserUnit when building this viewport.
    const viewport = (await preview.getPage(f.page)).getViewport({ scale: 1 });
    const [ox, oy] = viewport.convertToPdfPoint(0, viewport.height);
    const [xx, xy] = viewport.convertToPdfPoint(1, viewport.height);
    const [yx, yy] = viewport.convertToPdfPoint(0, viewport.height - 1);
    page.pushOperators(pushGraphicsState(), concatTransformationMatrix(xx - ox, xy - oy, yx - ox, yy - oy, ox, oy));
    const x = f.x;
    const y = viewport.height - f.y - f.h;

    if (f.type === 'signature' || f.type === 'initials') {
      if (typeof val !== 'string' || !/^data:image\/(png|jpeg);base64,/.test(val)) throw new Error('Invalid signature image');
      const img = val.startsWith('data:image/jpeg') ? await pdf.embedJpg(val) : await pdf.embedPng(val);
      const dims = img.scaleToFit(f.w, f.h);
      page.drawImage(img, {
        x: x + (f.w - dims.width) / 2,
        y: y + (f.h - dims.height) / 2,
        width: dims.width,
        height: dims.height,
      });
    } else if (f.type === 'checkbox') {
      if (val) {
        page.drawRectangle({ x, y, width: f.w, height: f.h, borderColor: rgb(0, 0, 0), borderWidth: 1 });
        page.drawText('X', { x: x + 3, y: y + 3, size: f.h - 6, font: fontBold, color: rgb(0, 0, 0) });
      }
    } else {
      // text-like: name, initials, date, iin, email, phone, text
      const size = Math.min(f.h * 0.6, 14);
      const text = safeText(String(val), font);
      page.drawText(text, {
        x: x + 4,
        y: y + (f.h - size) / 2,
        size,
        font,
        color: rgb(0.05, 0.1, 0.25),
        maxWidth: f.w - 8,
      });
    }
    page.pushOperators(popGraphicsState());
  }

  // Audit page
  const audP = pdf.addPage();
  const { width, height } = audP.getSize();
  let cursor = height - 60;
  audP.drawText('Certificate of Completion', {
    x: 50, y: cursor, size: 22, font: fontBold, color: rgb(0.05, 0.15, 0.35),
  });
  cursor -= 12;
  audP.drawLine({
    start: { x: 50, y: cursor }, end: { x: width - 50, y: cursor },
    thickness: 1.5, color: rgb(0.83, 0.68, 0.21),
  });
  cursor -= 30;

  const lines: [string, string][] = [
    ['Document ID', audit.documentId],
    ['Signer', audit.signerName || '—'],
    ['Signed at', new Date(audit.signedAt).toLocaleString()],
    ['Opened at', audit.openedAt ? new Date(audit.openedAt).toLocaleString() : '—'],
    ['IP address', audit.ip || '—'],
    ['User agent', (audit.userAgent || '—').slice(0, 90)],
    ['Total fields signed', String(fields.length)],
  ];
  for (const [k, v] of lines) {
    audP.drawText(safeText(k, fontBold), { x: 50, y: cursor, size: 11, font: fontBold, color: rgb(0.3, 0.3, 0.3) });
    audP.drawText(safeText(v, font), { x: 200, y: cursor, size: 11, font, color: rgb(0.1, 0.1, 0.15), maxWidth: width - 260 });
    cursor -= 22;
  }

  cursor -= 20;
  audP.drawText('This certificate is generated automatically and confirms the electronic signing of the document.', {
    x: 50, y: cursor, size: 9, font, color: rgb(0.5, 0.5, 0.55), maxWidth: width - 100,
  });

  return await pdf.save();
}

export function uint8ToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}
