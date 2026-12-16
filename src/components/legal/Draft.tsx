import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Copy, Download, FilePenLine, Loader2, PenLine, ScanEye } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { SignaturePad } from '@/components/SignaturePad';
import { deliverFile } from '@/utils/editorDownload';
import { loadPdf, renderPageToCanvas } from '@/utils/pdfjsLoader';
import type { Language, LegalDocument } from '../../../supabase/functions/legal-case/schema';
import { locale } from './labels';
import { addAttachment } from './review';
import { makePdf, makeWord, order, paragraphs, titles } from './export';

function Preview({ blob, fail }: { blob: Blob; fail: string }) {
  const node = useRef<HTMLDivElement>(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    const host = node.current!;
    let cancelled = false;
    let doc: Awaited<ReturnType<typeof loadPdf>> | undefined;
    (async () => {
      doc = await loadPdf(await blob.arrayBuffer());
      if (cancelled) {
        await doc.loadingTask.destroy();
        return;
      }
      for (let i = 1; i <= doc.numPages && !cancelled; i++) {
        const canvas = await renderPageToCanvas(doc, i, 1.25);
        canvas.className = 'w-full max-w-[745px] mx-auto shadow-md bg-white';
        canvas.setAttribute('aria-label', 'PDF ' + i + ' / ' + doc.numPages);
        if (!cancelled) host.appendChild(canvas);
      }
    })().catch(() => {
      if (!cancelled) setError(true);
    });
    return () => {
      cancelled = true;
      host.replaceChildren();
      void doc?.loadingTask.destroy();
    };
  }, [blob]);
  return (
    <div className='overflow-auto rounded-lg bg-slate-200 p-2 dark:bg-zinc-900 sm:p-4'>
      {error && <p role='alert'>{fail}</p>}
      <div className='max-h-[75vh] space-y-3' ref={node} />
    </div>
  );
}

export default function Draft(
  { doc, lang, ui, update, files }: {
    files: string[];
    doc: LegalDocument;
    lang: Language;
    ui: Language;
    update: (d: LegalDocument) => void;
  },
) {
  const { t, error } = locale(ui);
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState<Blob>();
  const [signed, setSigned] = useState(false);
  const [signature, setSignature] = useState<string | null>(null);
  const navigate = useNavigate();
  async function exportFile(type: 'preview' | 'pdf' | 'docx' | 'sign') {
    if (!doc.title.trim() || !doc.circumstances.trim()) {
      toast.error(error('invalid'));
      return;
    }
    setBusy(true);
    try {
      const name = doc.title.replace(/[^\p{L}\p{N} ._-]/gu, '_').slice(0, 90);
      const ink = signed && signature ? signature : undefined;
      const blob = type === 'docx'
        ? await makeWord(doc, lang, ink)
        : preview ?? await makePdf(doc, lang, ink);
      if (type === 'preview') setPreview(blob);
      else if (type === 'sign') {
        navigate('/sign-builder', {
          state: { preparedFile: new File([blob], name + '.pdf', { type: 'application/pdf' }) },
        });
      } else await deliverFile(blob, name + '.' + type);
    } catch (err) {
      toast.error(error(err));
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className='min-w-0 space-y-4 rounded-2xl border bg-card p-4 sm:p-5'>
      <h2 className='flex items-center gap-2 font-semibold'>
        <FilePenLine className='size-5 text-primary' />
        {t(doc.translation ? 'translation' : 'output')}
        {busy && <Loader2 className='size-4 animate-spin' />}
      </h2>
      {preview
        ? <Preview blob={preview} fail={error('failed')} />
        : (
          <fieldset className='space-y-3' disabled={busy}>
            {order.map((k, i) => {
              if (doc.translation && k !== 'title' && k !== 'circumstances') return null;
              const label = doc.translation && k === 'circumstances' ? t('translation') : titles[ui][i];
              return (
                <div key={k} className='space-y-1'>
                  <label className='block space-y-1 text-sm font-medium'>
                    {label}
                    <Textarea
                      aria-label={label}
                      className='min-h-11 bg-background font-normal leading-6'
                      rows={k === 'circumstances' ? 9 : i >= 4 && i <= 7 ? 4 : i < 2 ? 2 : 1}
                      value={doc[k]}
                      onChange={(e) => update({ ...doc, [k]: e.target.value })}
                    />
                  </label>
                  {k === 'attachments' && (
                    <>
                      <p className='text-xs text-muted-foreground'>{t('enclosures')}</p>
                      <div className='flex flex-wrap gap-2'>
                        {[...new Set(files)].map((file) => {
                          const next = addAttachment(doc.attachments, file);
                          return (
                            <Button
                              key={file}
                              variant='outline'
                              size='sm'
                              className='h-auto min-w-0 whitespace-normal py-2 [overflow-wrap:anywhere]'
                              disabled={next === doc.attachments}
                              onClick={() => update({ ...doc, attachments: next })}
                            >
                              + {file}
                            </Button>
                          );
                        })}
                      </div>
                    </>
                  )}
                </div>
              );
            })}
          </fieldset>
        )}
      {!preview && !doc.translation && (
        <label className='flex gap-2 text-sm'>
          <input
            type='checkbox'
            checked={signed}
            disabled={busy}
            onChange={(e) => {
              setSigned(e.target.checked);
              setSignature(null);
            }}
          />
          {t('addSign')}
        </label>
      )}
      {signed && (
        <div className={preview ? 'hidden' : ''}>
          <SignaturePad onSignatureChange={setSignature} />
        </div>
      )}
      <div className='flex flex-wrap gap-2'>
        <Button
          variant='outline'
          disabled={busy}
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(paragraphs(doc, lang).map((p) => p.text).join('\n'));
              toast.success(t('copied'));
            } catch {
              toast.error(error('failed'));
            }
          }}
        >
          <Copy className='size-4' />
          {t('copy')}
        </Button>
        <Button
          variant='outline'
          disabled={busy}
          onClick={() => preview ? setPreview(undefined) : exportFile('preview')}
        >
          <ScanEye className='size-4' />
          {t(preview ? 'edit' : 'preview')}
        </Button>
        {(['pdf', 'docx'] as const).map((type) => (
          <Button
            key={type}
            disabled={busy}
            onClick={() => exportFile(type)}
          >
            <Download className='size-4' />
            {t('download')} {type.toUpperCase()}
          </Button>
        ))}
        <Button disabled={busy} variant='outline' onClick={() => exportFile('sign')}>
          <PenLine className='size-4' />
          {t('sign')}
        </Button>
      </div>
    </section>
  );
}
