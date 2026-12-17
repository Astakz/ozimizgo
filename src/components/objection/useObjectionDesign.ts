import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useToast } from '@/hooks/use-toast';
import type { Design } from './designPdf';

type Input = { text: string; signature: string | null; style: Design };
type Result = { input: Input; url?: string; pages?: string[]; error?: string };

async function previews(url: string, cancelled: () => boolean) {
  const { loadPdf, renderPageToCanvas } = await import('@/utils/pdfjsLoader');
  const pdf = await loadPdf(url);
  const pages: string[] = [];
  try {
    for (let i = 1; i <= pdf.numPages && !cancelled(); i++) {
      const canvas = await renderPageToCanvas(pdf, i, 1.8);
      pages.push(canvas.toDataURL('image/png'));
      canvas.width = 0;
    }
  } finally {
    await pdf.loadingTask.destroy();
  }
  return pages;
}

export function useObjectionDesign(text: string, signature: string | null) {
  const { t } = useTranslation();
  const { toast } = useToast();
  const [style, setStyle] = useState<Design>('original');
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<Result>();
  const input = useMemo(() => ({ text, signature, style, attempt }), [text, signature, style, attempt]);
  const original = style === 'original';
  // Do not offer a stale download, even for one render after a signature changes.
  const current = result?.input === input ? result : undefined;

  useEffect(() => {
    setResult(undefined);
    if (input.style === 'original') return;
    const variant = input.style;
    let cancelled = false;
    let url: string | undefined;
    async function prepare() {
      try {
        const { designPdf } = await import('./designPdf');
        if (cancelled) return;
        const bytes = await designPdf(input.text, input.signature, variant);
        if (cancelled) return;
        url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: 'application/pdf' }));
        setResult({ input, url });
        const pages = await previews(url, () => cancelled);
        if (!cancelled) setResult({ input, url, pages });
      } catch {
        // If canvas rendering is unavailable, the completed PDF is still downloadable.
        if (!cancelled) setResult({ input, url, error: url ? 'pdfPreview.fallback' : 'objection.pdfError' });
      }
    }
    const timer = window.setTimeout(prepare, 100);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      if (url) URL.revokeObjectURL(url);
    };
  }, [input]);

  function download() {
    if (!current?.url) return;
    const link = document.createElement('a');
    link.href = current.url;
    link.download = 'Возражение_на_исполнительную_надпись_' + (style === 'classic' ? 'Классический' : 'Современный') + '.pdf';
    document.body.appendChild(link);
    link.click();
    link.remove();
    toast({ title: t('objection.pdfDownloaded'), description: t('objection.pdfDownloadedDesc') });
  }

  async function print() {
    if (!current?.pages) return;
    const popup = window.open('', '_blank');
    if (!popup) return;
    const doc = popup.document;
    doc.title = t('objection.title');
    const css = doc.createElement('style');
    css.textContent = '@page{size:A4;margin:0}body{margin:0}img{width:100%;display:block;break-after:page}img:last-child{break-after:auto}';
    doc.head.appendChild(css);
    await Promise.all(current.pages.map(src => {
      const image = doc.createElement('img');
      image.src = src;
      doc.body.appendChild(image);
      return image.decode();
    }));
    popup.print();
  }

  return {
    style, setStyle, original, download, print,
    ready: original || !!current?.url, url: current?.url ?? null,
    pages: current?.pages, error: current?.error, retry: () => setAttempt(value => value + 1),
  };
}
