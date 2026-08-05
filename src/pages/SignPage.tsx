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
const AUTH_HEADER = { apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY, Authorization: `Bearer ${import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY}` };
const SAVED_KEY = 'saved-signature-v1';
const SAVED_NAME_KEY = 'saved-signer-name-v1';

export default function SignPage() {
  const { token } = useParams();
  const [req, setReq] = useState<SignatureRequestPublic | null>(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const [pdfBytes, setPdfBytes] = useState<ArrayBuffer | null>(null);
  const [pages, setPages] = useState<{ pageNum: number; canvas: HTMLCanvasElement; scale: number }[]>([]);
  const [values, setValues] = useState<FieldValueMap>({});
  const [modalOpen, setModalOpen] = useState(false);
  const [savedSig, setSavedSig] = useState<string | null>(null);
  const [finalizing, setFinalizing] = useState(false);
  const [done, setDone] = useState<{ signedAt: string; signatureId: string; blob: Blob } | null>(null);
  const [signerName, setSignerName] = useState('');
  const [nameOpen, setNameOpen] = useState(false);

  const RENDER_SCALE = 1.8;

  useEffect(() => {
    try {
      setSavedSig(localStorage.getItem(SAVED_KEY));
      setSignerName(localStorage.getItem(SAVED_NAME_KEY) || '');
    } catch { /* ignore */ }
  }, []);

  useEffect(() => {
    (async () => {
      try {
        const res = await fetch(`${FN_URL}?token=${token}`, { headers: AUTH_HEADER });
        if (!res.ok) {
          const d = await res.json().catch(() => ({}));
          setErr(d.error === 'expired' ? 'Срок действия ссылки истёк' : 'Ссылка не найдена или недействительна');
          setLoading(false); return;
        }
        const data: SignatureRequestPublic = await res.json();
        setReq(data);
        if (data.pdfUrl) {
          const pdfRes = await fetch(data.pdfUrl);
          const buf = await pdfRes.arrayBuffer();
          setPdfBytes(buf);
          const pdf = await loadPdf(buf.slice(0));
          const out = [];
          for (let i = 1; i <= pdf.numPages; i++) {
            const p = await pdf.getPage(i);
            const vp = p.getViewport({ scale: RENDER_SCALE });
            const canvas = document.createElement('canvas');
            canvas.width = vp.width; canvas.height = vp.height;
            await p.render({ canvas, canvasContext: canvas.getContext('2d')!, viewport: vp } as any).promise;
            out.push({ pageNum: i, canvas, scale: RENDER_SCALE });
          }
          setPages(out);
        }
      } catch (e) {
        console.error(e); setErr('Не удалось загрузить документ');
      } finally { setLoading(false); }
    })();
  }, [token]);

  const sigFields = (req?.fields || []).filter((f) => f.type === 'signature' || f.type === 'initials');
  const autoFields = (req?.fields || []).filter((f) => f.type === 'date');
  const filledCount = sigFields.filter((f) => values[f.id]).length;
  const allSigned = sigFields.length > 0 && filledCount === sigFields.length;

  const scrollToNext = () => {
    const next = sigFields.find((f) => !values[f.id]);
    if (!next) return;
    document.querySelector(`[data-field-id="${next.id}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  // Apply a signature everywhere it is needed — one tap, exact placement.
  const applySignature = (dataUrl: string) => {
    const next: FieldValueMap = { ...values };
    for (const f of sigFields) next[f.id] = dataUrl;
    for (const f of autoFields) next[f.id] = new Date().toLocaleDateString();
    setValues(next);
    try { localStorage.setItem(SAVED_KEY, dataUrl); } catch { /* ignore */ }
    setSavedSig(dataUrl);
    setTimeout(() => document.getElementById('finish-bar')?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 250);
  };

  const handleFinish = async () => {
    if (!req || !pdfBytes) return;
    if (!allSigned) { setModalOpen(true); return; }
    if (!signerName.trim()) { setNameOpen(true); return; }
    setFinalizing(true);
    try {
      const name = signerName.trim();
      try { localStorage.setItem(SAVED_NAME_KEY, name); } catch { /* ignore */ }
      const finalValues: FieldValueMap = { ...values };
      for (const f of req.fields) {
        if (f.type === 'name' && !finalValues[f.id]) finalValues[f.id] = name;
      }
      const bytes = await finalizeSignedPdf(pdfBytes.slice(0), req.fields, finalValues, {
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
      if (!res.ok) throw new Error(data.error || 'Failed');
      const blob = new Blob([bytes as BlobPart], { type: 'application/pdf' });
      setDone({ signedAt: data.signedAt, signatureId: data.signatureId, blob });
      downloadBlob(blob, `${req.title || 'signed'}.pdf`);
    } catch (e: any) {
      console.error(e); toast.error(e.message || 'Не удалось сохранить подпись');
    } finally { setFinalizing(false); }
  };

  const downloadBlob = (blob: Blob, name: string) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = name; a.click();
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
        <Button onClick={() => downloadBlob(done.blob, `${req.title || 'signed'}.pdf`)} className="w-full h-12 rounded-2xl">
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
            <Button variant="outline" size="sm" className="rounded-xl hidden sm:flex" onClick={scrollToNext}>
              <ArrowDown className="w-4 h-4 mr-1" />К подписи
            </Button>
          )}
        </div>
      </header>

      <main className="container mx-auto px-3 sm:px-6 py-5 max-w-4xl space-y-4">
        {pages.map((p) => (
          <PagePreview
            key={p.pageNum}
            info={p}
            fields={req.fields.filter((f) => f.page === p.pageNum)}
            values={values}
            onSignClick={() => setModalOpen(true)}
          />
        ))}
      </main>

      {/* One-tap action bar */}
      <div id="finish-bar" className="fixed bottom-0 inset-x-0 z-40 border-t bg-background/95 backdrop-blur">
        <div className="container mx-auto px-3 sm:px-6 py-3 max-w-4xl flex items-center gap-2">
          {allSigned ? (
            <>
              <Button variant="outline" className="h-14 rounded-2xl px-4" onClick={() => setModalOpen(true)} title="Изменить подпись">
                <RefreshCw className="w-4 h-4" />
              </Button>
              <Button onClick={handleFinish} disabled={finalizing} className="flex-1 h-14 rounded-2xl text-base shadow-lg">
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
              <Button onClick={() => setModalOpen(true)} className="flex-1 h-14 rounded-2xl text-base shadow-lg">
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

function PagePreview({ info, fields, values, onSignClick }: any) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const [displayW, setDisplayW] = useState(0);

  useEffect(() => {
    const wrap = wrapRef.current!;
    wrap.querySelector('canvas')?.remove();
    wrap.prepend(info.canvas);
    info.canvas.style.width = '100%';
    info.canvas.style.height = 'auto';
    info.canvas.style.display = 'block';
    const update = () => setDisplayW(wrap.getBoundingClientRect().width);
    update();
    const ro = new ResizeObserver(update); ro.observe(wrap);
    return () => ro.disconnect();
  }, [info]);

  const pdfToDisp = (displayW / info.canvas.width) * info.scale;

  return (
    <Card className="rounded-2xl overflow-hidden shadow-md border-0">
      <div className="px-4 py-2 bg-card border-b text-xs font-medium">Страница {info.pageNum}</div>
      <div ref={wrapRef} className="relative bg-muted">
        {fields.map((f: SignField) => {
          const val = values[f.id];
          const hasVal = !!val;
          const isSig = f.type === 'signature' || f.type === 'initials';
          return (
            <div
              key={f.id}
              data-field-id={f.id}
              style={{ left: f.x * pdfToDisp, top: f.y * pdfToDisp, width: f.w * pdfToDisp, height: f.h * pdfToDisp }}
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
