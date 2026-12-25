import { useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { Loader2, FileText, PenLine, Download, CheckCircle2, ArrowDown, RefreshCw } from 'lucide-react';
import { SignatureModal } from '@/components/sign/SignatureModal';
import { loadPdf } from '@/utils/pdfjsLoader';
import { finalizeSignedPdf, uint8ToBase64 } from '@/utils/pdfFinalize';
import type { SignField, FieldValueMap, SignatureRequestPublic } from '@/types/sign';
import { toast } from 'sonner';

const FN_URL = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/sign-request`;
// The public function accepts the project key without a user session.
const AUTH_HEADER = { apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY };
type SigningPdf = Awaited<ReturnType<typeof loadPdf>>;
const SAVED_KEY = 'saved-signature-v1';
const SAVED_NAME_KEY = 'saved-signer-name-v1';

export default function SignPage() {
  const { token = '' } = useParams();
  return <SigningRequest key={token} token={token} />;
}

function SigningRequest({ token }: { token: string }) {
  const [req, setReq] = useState<SignatureRequestPublic | null>(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const [pdfBytes, setPdfBytes] = useState<ArrayBuffer | null>(null);
  const [pdf, setPdf] = useState<SigningPdf | null>(null);
  const [values, setValues] = useState<FieldValueMap>({});
  const [modalOpen, setModalOpen] = useState(false);
  const [savedSig, setSavedSig] = useState<string | null>(null);
  const [finalizing, setFinalizing] = useState(false);
  const [done, setDone] = useState<Blob | null>(null);
  const [signerName, setSignerName] = useState('');
  const [nameOpen, setNameOpen] = useState(false);

  const submitting = useRef(false);

  useEffect(() => {
    try {
      setSavedSig(localStorage.getItem(SAVED_KEY));
      setSignerName(localStorage.getItem(SAVED_NAME_KEY) || '');
    } catch { /* ignore */ }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    let loaded: SigningPdf | undefined;
    (async () => {
      try {
        const res = await fetch(`${FN_URL}?token=${encodeURIComponent(token)}`, {
          headers: AUTH_HEADER, cache: 'no-store', signal,
        });
        if (!res.ok) {
          const data = await res.json().catch(() => ({}));
          if (data.error === 'expired') setErr('Срок действия ссылки истёк');
          else if (res.status >= 500 || data.error === 'document_unavailable') setErr('Не удалось загрузить документ. Попробуйте ещё раз.');
          else setErr('Ссылка не найдена или недействительна');
          return;
        }
        const data: SignatureRequestPublic = await res.json();
        if (!data.pdfUrl) throw new Error('Missing PDF');
        if (data.status === 'signed' && !data.signedAt) {
          // Earlier versions of the endpoint returned the unsigned original here.
          setErr('Документ уже подписан. Запросите копию у отправителя.');
          return;
        }
        const pdfRes = await fetch(data.pdfUrl, { signal, cache: 'no-store' });
        if (!pdfRes.ok) throw new Error('PDF unavailable');
        const buf = await pdfRes.arrayBuffer();
        if (signal.aborted) return;
        setReq(data);
        if (data.status === 'signed') {
          setDone(new Blob([buf], { type: 'application/pdf' }));
          return;
        }
        if (data.status !== 'sent' || !data.fields.some(f => f.type === 'signature' || f.type === 'initials')) {
          setErr('В документе нет места для подписи. Запросите новую ссылку у отправителя.');
          return;
        }
        const doc = await loadPdf(buf.slice(0));
        loaded = doc;
        if (signal.aborted) { void doc.loadingTask.destroy(); return; }
        if (data.fields.some(f => !Number.isInteger(f.page) || f.page < 1 || f.page > doc.numPages)) {
          setErr('Не найдена страница для подписи. Запросите новую ссылку у отправителя.');
          return;
        }
        setPdfBytes(buf);
        setPdf(doc);
      } catch {
        if (!signal.aborted) setErr('Не удалось загрузить документ. Попробуйте ещё раз.');
      } finally {
        if (!signal.aborted) setLoading(false);
      }
    })();
    return () => { controller.abort(); void loaded?.loadingTask.destroy(); };
  }, [token]);

  const sigFields = (req?.fields || []).filter((f) => f.type === 'signature' || f.type === 'initials');
  const autoFields = (req?.fields || []).filter((f) => f.type === 'date');
  const filledCount = sigFields.filter((f) => values[f.id]).length;
  const allSigned = sigFields.length > 0 && filledCount === sigFields.length;

  const scrollToNext = () => {
    const next = sigFields.find((f) => !values[f.id]);
    if (!next) return;
    document.getElementById('sign-' + next.id)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  // Apply a signature everywhere it is needed — one tap, exact placement.
  const applySignature = (dataUrl: string) => {
    const next: FieldValueMap = { ...values };
    for (const f of sigFields) next[f.id] = dataUrl;
    for (const f of autoFields) next[f.id] = new Date().toLocaleDateString();
    setValues(next);
    try { localStorage.setItem(SAVED_KEY, dataUrl); } catch { /* ignore */ }
    setSavedSig(dataUrl);
    document.getElementById('sign-' + sigFields[0].id)?.scrollIntoView({ block: 'center' });
  };

  const handleFinish = async () => {
    if (!req || !pdf || !pdfBytes || submitting.current) return;
    if (!allSigned) { setModalOpen(true); return; }
    if (!signerName.trim()) { setNameOpen(true); return; }
    submitting.current = true;
    setFinalizing(true);
    try {
      const name = signerName.trim();
      try { localStorage.setItem(SAVED_NAME_KEY, name); } catch { /* ignore */ }
      const finalValues: FieldValueMap = { ...values };
      for (const f of req.fields) {
        if (f.type === 'name' && !finalValues[f.id]) finalValues[f.id] = name;
      }
      const bytes = await finalizeSignedPdf(pdfBytes, pdf, req.fields, finalValues, {
        documentId: req.id, signerName: name, signedAt: new Date().toISOString(),
        userAgent: navigator.userAgent,
      });
      const base64 = uint8ToBase64(bytes);
      const res = await fetch(FN_URL, {
        method: 'POST',
        headers: { ...AUTH_HEADER, 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, signedPdfBase64: base64, signerName: name }),
      });
      const data = await res.json();
      if (res.status === 409) {
        setErr('Документ уже подписан. Обновите страницу, чтобы скачать его.');
        return;
      }
      if (res.status === 410) { setErr('Срок действия ссылки истёк'); return; }
      if (!res.ok || data.ok !== true || data.signatureId !== req.id) throw new Error('Save failed');
      const blob = new Blob([bytes as BlobPart], { type: 'application/pdf' });
      setDone(blob);
      setPdfBytes(null);
      downloadBlob(blob, `${req.title || 'signed'}.pdf`);
    } catch {
      toast.error('Не удалось подтвердить сохранение. Проверьте соединение и попробуйте ещё раз.');
    } finally { submitting.current = false; setFinalizing(false); }
  };

  const downloadBlob = (blob: Blob, name: string) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  };

  if (loading) return <FullScreen><Loader2 className="w-8 h-8 animate-spin text-primary" /></FullScreen>;
  if (err) return <FullScreen><Card className="p-8 max-w-md text-center rounded-3xl"><div className="text-4xl mb-3">⚠️</div><h2 className="text-xl font-semibold mb-2">Недоступно</h2><p className="text-muted-foreground">{err}</p></Card></FullScreen>;
  if (!req) return null;

  if (done) return (
    <FullScreen>
      <Card className="p-8 max-w-md w-full text-center rounded-3xl shadow-2xl border-0">
        <div className="w-20 h-20 mx-auto mb-4 rounded-full bg-primary/10 flex items-center justify-center">
          <CheckCircle2 className="w-10 h-10 text-primary" />
        </div>
        <h2 className="text-2xl font-bold mb-2">Документ подписан</h2>
        <p className="text-muted-foreground mb-6">Готово. Отправитель уже получил подписанный документ.</p>
        <Button onClick={() => downloadBlob(done, `${req.title || 'signed'}.pdf`)} className="w-full h-12 rounded-2xl">
          <Download className="w-4 h-4 mr-2" />Скачать документ
        </Button>
      </Card>
    </FullScreen>
  );

  return (
    <div className="min-h-screen bg-muted/40 pb-28">
      <header className="sticky top-0 z-30 bg-background/95 backdrop-blur border-b">
        <div className="container mx-auto px-3 sm:px-6 py-3 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center shrink-0"><FileText className="w-5 h-5 text-primary" /></div>
          <div className="min-w-0 flex-1">
            <div className="font-semibold truncate">{req.title}</div>
            <div className="text-xs text-muted-foreground">{req.pageCount} стр. · подписей: {filledCount}/{sigFields.length}</div>
          </div>
          {!allSigned && (
            <Button variant="outline" size="sm" className="rounded-xl shrink-0" onClick={scrollToNext}>
              <ArrowDown className="w-4 h-4 mr-1" />К подписи
            </Button>
          )}
        </div>
      </header>

      <main className="container mx-auto px-3 sm:px-6 py-5 max-w-4xl space-y-4">
        <p className="text-sm text-muted-foreground">
          Подтверждая отправку, вы принимаете <a href="/terms#signing" target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">Пользовательское соглашение</a>. Изображение подписи не является ЭЦП.
        </p>
        {pdf && Array.from({ length: pdf.numPages }, (_, index) => (
          <PagePreview
            key={index}
            pdf={pdf}
            pageNum={index + 1}
            fields={req.fields.filter((f) => f.page === index + 1)}
            onError={setErr}
            values={values}
            onSignClick={() => setModalOpen(true)}
          />
        ))}
      </main>

      {/* One-tap action bar */}
      <div id="finish-bar" className="fixed bottom-0 inset-x-0 z-40 border-t bg-background/95 backdrop-blur pb-[env(safe-area-inset-bottom)]">
        <div className="container mx-auto px-3 sm:px-6 py-3 max-w-4xl flex items-center gap-2">
          {allSigned ? (
            <>
              <Button variant="outline" className="h-14 rounded-2xl px-4" disabled={finalizing} onClick={() => setModalOpen(true)} title="Изменить подпись">
                <RefreshCw className="w-4 h-4" />
              </Button>
              <Button onClick={handleFinish} disabled={finalizing} className="flex-1 min-w-0 h-14 rounded-2xl text-sm sm:text-base px-2 shadow-lg">
                {finalizing ? <Loader2 className="w-5 h-5 mr-2 animate-spin" /> : <CheckCircle2 className="w-5 h-5 mr-2" />}
                Готово — отправить
              </Button>
            </>
          ) : (
            <>
              {savedSig && (
                <Button variant="outline" className="h-14 rounded-2xl px-3" onClick={() => applySignature(savedSig)}>
                  <img src={savedSig} alt="Сохранённая подпись" className="h-8 max-w-[90px] object-contain" />
                </Button>
              )}
              <Button onClick={() => setModalOpen(true)} className="flex-1 min-w-0 h-14 rounded-2xl text-sm sm:text-base px-2 shadow-lg">
                <PenLine className="w-5 h-5 mr-2" />Подписать документ
              </Button>
            </>
          )}
        </div>
      </div>

      <SignatureModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        format="png"
        legacy
        publicSigning
        onSave={(res) => {
          const png = typeof res === 'string' ? res : res.dataUrl;
          applySignature(png);
          setModalOpen(false);
        }}
      />

      <Dialog open={nameOpen} onOpenChange={setNameOpen}>
        <DialogContent className="max-w-sm rounded-3xl">
          <DialogTitle>Ваше имя</DialogTitle>
          <p className="text-sm text-muted-foreground -mt-2">Укажите ФИО — оно будет в подписанном документе.</p>
          <Input
            autoFocus
            value={signerName}
            onChange={(e) => setSignerName(e.target.value)}
            placeholder="Иванов Иван"
            className="h-12 rounded-2xl"
            onKeyDown={(e) => { if (e.key === 'Enter' && signerName.trim()) { setNameOpen(false); setTimeout(handleFinish, 0); } }}
          />
          <Button
            className="h-12 rounded-2xl"
            disabled={!signerName.trim()}
            onClick={() => { setNameOpen(false); setTimeout(handleFinish, 0); }}
          >
            Подтвердить и подписать
          </Button>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function PagePreview({ pdf, pageNum, fields, values, onSignClick, onError }: {
  pdf: SigningPdf;
  pageNum: number;
  fields: SignField[];
  values: FieldValueMap;
  onSignClick: () => void;
  onError: (error: string) => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [size, setSize] = useState<{ width: number; height: number }>();

  // Keep the page's place in the scroll view but only allocate canvases near
  // the viewport. A phone need not render the whole file to show page one.
  useEffect(() => {
    const canvas = canvasRef.current!;
    let stopped = false;
    let observer: IntersectionObserver | undefined;
    let task: import('pdfjs-dist').RenderTask | undefined;
    const clear = () => {
      task?.cancel();
      task = undefined;
      canvas.width = canvas.height = 0;
    };
    const failed = () => { if (!stopped) onError('Не удалось отобразить страницу документа'); };
    pdf.getPage(pageNum).then(page => {
      if (stopped) return;
      const raw = page.getViewport({ scale: 1 });
      setSize({ width: raw.width, height: raw.height });
      const render = () => {
        if (task || stopped) return;
        const scale = Math.min(1.8, 2048 / Math.max(raw.width, raw.height));
        const viewport = page.getViewport({ scale });
        canvas.width = Math.ceil(viewport.width);
        canvas.height = Math.ceil(viewport.height);
        task = page.render({ canvas, canvasContext: canvas.getContext('2d')!, viewport });
        task.promise.catch(error => { if (error.name !== 'RenderingCancelledException') failed(); });
      };
      if (!('IntersectionObserver' in window)) { render(); return; }
      observer = new IntersectionObserver(([entry]) => {
        if (entry.isIntersecting) render();
        else clear();
      }, { rootMargin: '500px' });
      observer.observe(canvas);
    }).catch(failed);
    return () => { stopped = true; observer?.disconnect(); clear(); };
  }, [pdf, pageNum, onError]);

  return (
    <Card className="rounded-2xl overflow-hidden shadow-md border-0">
      <div className="px-4 py-2 bg-card border-b text-xs font-medium">Страница {pageNum}</div>
      <div className="relative bg-muted" style={{ aspectRatio: size ? `${size.width} / ${size.height}` : '210 / 297' }}>
        <canvas ref={canvasRef} width={0} height={0} className="absolute inset-0 w-full h-full" />
        {size && fields.map((f: SignField) => {
          const val = values[f.id];
          const hasVal = !!val;
          const isSig = f.type === 'signature' || f.type === 'initials';
          return (
            <div
              key={f.id}
              id={'sign-' + f.id}
              data-field-id={f.id}
              style={{
                left: `${100 * f.x / size.width}%`, top: `${100 * f.y / size.height}%`,
                width: `${100 * f.w / size.width}%`, height: `${100 * f.h / size.height}%`,
              }}
              className={`absolute rounded-md flex items-center justify-center overflow-hidden border-2 transition-colors ${
                hasVal ? 'border-primary/60 bg-transparent'
                       : isSig ? 'border-primary bg-primary/10 animate-pulse cursor-pointer'
                               : 'border-border bg-muted/60'
              }`}
              onClick={() => isSig && !hasVal && onSignClick()}
            >
              {isSig ? (
                hasVal ? <img src={val as string} className="max-w-full max-h-full object-contain pointer-events-none" alt="Подпись" />
                       : <span className="text-[11px] text-primary font-semibold px-1 truncate">Подписать здесь</span>
              ) : (
                <span className="text-xs px-1 truncate">{(val as string) || f.label}</span>
              )}
            </div>
          );
        })}
      </div>
    </Card>
  );
}

function FullScreen({ children }: { children: React.ReactNode }) {
  return <div className="min-h-screen flex items-center justify-center bg-muted/40 p-4">{children}</div>;
}
