import {useAppearance} from '@/appearance/context';
import {Pictogram} from '@/appearance/atlas/Pictogram';
import { useServiceAction } from '@/components/admin/useServiceAction';
import { useAccess } from '@/components/admin/context';
import { useState, useCallback, useRef, useEffect, lazy, Suspense } from 'react';
import { Header } from '@/components/Header';
import { Footer } from '@/components/Footer';
import { Button } from '@/components/ui/button';
import { Upload, ZoomIn, ZoomOut, Maximize2, Minimize2, RotateCw, PenLine, Download, Send, FileText, Loader2, ChevronLeft, ChevronRight, Trash2, ImageIcon, Pencil, FilePlus2, FileSpreadsheet, ShieldCheck } from 'lucide-react';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { toast } from 'sonner';
import { useNavigate, useLocation } from 'react-router-dom';
import { renderDocument, detectKind, type RenderedPage } from '@/utils/documentLoader';
import { place } from '@/components/documents/placement';
import type { SignatureResult } from '@/utils/signatureDraw';
import { SignatureModal } from '@/components/sign/SignatureModal';
import { PlacedSignature, type PlacedSig } from '@/components/documents/PlacedSignature';
import { exportToPdf, exportPageToImage, downloadBlob } from '@/utils/pdfExport';
import { useTranslation } from 'react-i18next';
import { DocumentEditor } from '@/components/editor/DocumentEditor';
import { EditableDrafts } from '@/components/editor/EditableDrafts';
import { editorLabels } from '@/components/editor/labels';
import { deliverFile } from '@/utils/editorDownload';
import type { EditorDraft } from '@/utils/editorModel';
import { studioLabels } from '@/components/studio/labels';
import type { Source } from '@/components/studio/model';
import '@/components/studio/studio.css';
import { textDocument } from '@/components/editor/textCopy';
import { workspaceLabels } from '@/components/editor/workspaceLabels';
import '@/components/editor/workspace.css';
const Studio = lazy(() => import('@/components/studio/Studio').then(m => ({ default: m.Studio })));

export default function Documents() {
  const navigate = useNavigate();
  const authorize=useServiceAction('documents');
  const showSigning=useAccess()?.access.services?.signing?.mode!=='hidden';
  const location = useLocation();
  const { i18n } = useTranslation();
  const l = editorLabels(i18n.language);
  const [editing, setEditing] = useState<EditorDraft | null>(null);
  const incoming=useRef(location.state?.editorDraft as EditorDraft|undefined);
  const openDraft=useCallback(async(draft:EditorDraft)=>{
    if(await authorize()){setEditorNotice(undefined);setEditing(draft)}
  },[authorize]);
  useEffect(()=>{
    if(!incoming.current)return;
    const draft=incoming.current;
    incoming.current=undefined;
    void openDraft(draft);
  },[openDraft]);
  const [editorNotice, setEditorNotice] = useState<string>();
  const [source, setSource] = useState<Source | null>(null);
  const w = workspaceLabels(i18n.language);
  const labels = studioLabels(i18n.language);
  const [file, setFile] = useState<File | null>(null);
  useEffect(() => () => source?.release?.(), [source]);
  const [originalFile, setOriginalFile] = useState<File | null>(null);
  const [pages, setPages] = useState<RenderedPage[]>([]);
  const [loading, setLoading] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [rotation, setRotation] = useState(0);
  const [currentPage, setCurrentPage] = useState(1);
  const [fullscreen, setFullscreen] = useState(false);
  const [sigs, setSigs] = useState<PlacedSig[]>([]);
  const [selectedSig, setSelectedSig] = useState<string | null>(null);
  const [sigModalOpen, setSigModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const pageRefs = useRef<Record<number, HTMLDivElement | null>>({});
  const scrollRef = useRef<HTMLDivElement>(null);

  const handleFile = async (f: File, preserveOriginal = false) => {
    if (loading) return;
    const txt = /\.txt$/i.test(f.name);
    if (/\.doc$/i.test(f.name)) { toast.info(w.oldWord); return; }
    if (!txt && detectKind(f) === 'unknown') { toast.error(labels.unsupported); return; }
    if (f.size > 25 * 1024 * 1024) { toast.error('25 MB'); return; }
    setLoading(true);
    try {
      let input = f;
      if (txt) {
        if (f.size > 1024 * 1024) throw Error('TEXT_SIZE');
        const content = new TextDecoder('utf-8', { fatal: true }).decode(await f.arrayBuffer());
        input = await textDocument(f.name, [content]);
      }
      const { openSource } = await import('@/components/studio/load');
      const opened = await openSource(input);
      if (!opened.sheets.length) { opened.release?.(); throw Error('EMPTY'); }
      if (!preserveOriginal && !(await authorize())) { opened.release?.(); return; }
      if (!preserveOriginal) { setOriginalFile(f); setSigs([]); }
      else setSigs(sigs.map(sig => {
        const old = pages[sig.pageNum - 1], next = opened.sheets[sig.pageNum - 1];
        const sx = next.width / old.width, sy = next.height / old.height;
        return { ...sig, x: sig.x*sx, y: sig.y*sy, w: sig.w*sx, h: sig.h*sy };
      }));
      setFile(input); setPages(opened.sheets); setSource(opened);
      if (!preserveOriginal) setCurrentPage(1);
      setZoom(1); setRotation(0);
    } catch (e) {
      toast.error(e instanceof Error && e.message === 'PAGE_SIZE' ? labels.area : txt ? w.invalid : l.importError);
    } finally { setLoading(false); }
  };

  // The existing viewer and signature tools receive only the prepared PDF.
  const preview = async (prepared: File) => {
    setLoading(true);
    try {
      const next = await renderDocument(prepared);
      setFile(prepared); setPages(next); setSource(null); setCurrentPage(1); setZoom(1); setRotation(0);
    } catch { toast.error(l.importError); }
    finally { setLoading(false); }
  };

  const goToPage = (n: number) => {
    setCurrentPage(n);
    pageRefs.current[n]?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  // Track visible page on scroll
  useEffect(() => {
    if (!pages.length) return;
    const obs = new IntersectionObserver(
      (entries) => {
        const visible = entries.filter((e) => e.isIntersecting).sort((a, b) => b.intersectionRatio - a.intersectionRatio);
        if (visible[0]) {
          const n = parseInt((visible[0].target as HTMLElement).dataset.page || '1', 10);
          setCurrentPage(n);
        }
      },
      { root: scrollRef.current, threshold: [0.3, 0.6] },
    );
    Object.values(pageRefs.current).forEach((el) => el && obs.observe(el));
    return () => obs.disconnect();
  }, [pages]);

  const onSignatureSave = (res: SignatureResult | string) => {
    setSigModalOpen(false);
    const page = pages.find((p) => p.pageNum === currentPage) || pages[0];
    if (!page || typeof res === 'string') return;
    const sig = place(res, page);
    setSigs((s) => [...s, sig]);
    setSelectedSig(sig.id);
  };

  const download = async (format: 'pdf' | 'png' | 'jpg') => {
    if (!file || !pages.length) return;
    setSaving(true);
    try {
      const base = file?.name?.replace(/\.[^.]+$/, '') || 'document';
      if (format === 'pdf') {
        if (file && detectKind(file) === 'pdf' && !sigs.length) await deliverFile(file, file.name);
        else {
          const bytes = await exportToPdf(file, pages, sigs);
          downloadBlob(bytes, `${base}-signed.pdf`, 'application/pdf');
        }
      } else {
        const mime = format === 'png' ? 'image/png' : 'image/jpeg';
        const page = pages.find((p) => p.pageNum === currentPage);
        if (!page) return;
        const blob = await exportPageToImage(page, sigs, mime);
        downloadBlob(blob, `${base}-p${currentPage}.${format}`, mime);
      }
      toast.success('Downloaded');
    } catch (e) {
      console.error(e);
      toast.error('Failed to save');
    } finally { setSaving(false); }
  };

  const reset = () => { setFile(null); setOriginalFile(null); setSource(null); setPages([]); setSigs([]); setFullscreen(false); };

  return (
    <div className={`min-h-screen flex flex-col bg-slate-50 dark:bg-background ${fullscreen ? 'fixed inset-0 z-50' : ''}`}>
      {!fullscreen && <Header />}
      <main className="flex-1 flex flex-col min-w-0">
        {source ? (
          <Suspense fallback={<Loader2 className="m-auto animate-spin" />}>
            <Studio showSigning={showSigning} source={source} original={originalFile || source.file} language={i18n.language}
              startPage={currentPage} onBack={reset} initialSignatures={sigs}
              onSend={(edited) => navigate('/sign-builder', { state: { preparedFile: edited } })} />
          </Suspense>
        ) : editing ? (
          <DocumentEditor showSigning={showSigning} key={editing.id} draft={editing} notice={editorNotice} onClose={() => { setEditing(null); setEditorNotice(undefined); }} onPdf={(prepared, send) => {
            if (send) navigate('/sign-builder', { state: { preparedFile: prepared } });
            else { setEditing(null); setOriginalFile(prepared); void preview(prepared); }
          }} />
        ) : !file ? (
          <><UploadPanel onCreate={() => void openDraft({
            version: 1, id: crypto.randomUUID(), name: w.untitled,
            html: '<section data-editor-page="true"><p></p></section>', updatedAt: new Date().toISOString(),
          })} onFile={handleFile} loading={loading} onSendToOther={showSigning?() => navigate('/sign-builder'):undefined} /><EditableDrafts onOpen={openDraft} /></>
        ) : (
          <div className="flex-1 flex flex-col min-h-0">
            {/* Toolbar */}
            <div className="border-b bg-white dark:bg-card sticky top-0 z-40 shadow-sm">
              <div className="flex items-center gap-1 sm:gap-2 px-2 sm:px-4 py-2 overflow-x-auto">
                <Button variant="ghost" size="sm" onClick={reset} className="shrink-0">
                  <ChevronLeft className="w-4 h-4 sm:mr-1" /><span className="hidden sm:inline">New</span>
                </Button>
                <Button size="sm" className="oz-open-editor shrink-0" title={l.edit} onClick={() => void handleFile(file, true)} disabled={loading}>
                  {loading ? <Loader2 className="animate-spin" /> : <Pencil />}{l.edit}
                </Button>
                <div className="w-px h-6 bg-border shrink-0" />
                <Button variant="ghost" size="icon" onClick={() => setZoom((z) => Math.max(0.5, z - 0.1))}><ZoomOut className="w-4 h-4" /></Button>
                <div className="text-xs font-medium tabular-nums w-12 text-center shrink-0">{Math.round(zoom * 100)}%</div>
                <Button variant="ghost" size="icon" onClick={() => setZoom((z) => Math.min(3, z + 0.1))}><ZoomIn className="w-4 h-4" /></Button>
                <Button variant="ghost" size="icon" onClick={() => setZoom(1)} title="Fit"><Maximize2 className="w-4 h-4" /></Button>
                <div className="w-px h-6 bg-border shrink-0" />
                <Button variant="ghost" size="icon" onClick={() => setRotation((r) => (r + 90) % 360)}><RotateCw className="w-4 h-4" /></Button>
                <div className="w-px h-6 bg-border shrink-0" />
                <div className="flex items-center gap-1 shrink-0">
                  <Button variant="ghost" size="icon" onClick={() => goToPage(Math.max(1, currentPage - 1))} disabled={currentPage <= 1}><ChevronLeft className="w-4 h-4" /></Button>
                  <div className="text-xs font-medium tabular-nums whitespace-nowrap">{currentPage} / {pages.length}</div>
                  <Button variant="ghost" size="icon" onClick={() => goToPage(Math.min(pages.length, currentPage + 1))} disabled={currentPage >= pages.length}><ChevronRight className="w-4 h-4" /></Button>
                </div>
                <div className="flex-1" />
                <Button size="sm" variant="outline" onClick={() => setFullscreen((f) => !f)} className="shrink-0 hidden sm:inline-flex">
                  {fullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
                </Button>
                <Button size="sm" onClick={() => setSigModalOpen(true)} className="shrink-0 gap-1 bg-gradient-to-r from-primary to-primary/80">
                  <PenLine className="w-4 h-4" /><span className="hidden sm:inline">Sign</span>
                </Button>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button size="sm" variant="secondary" className="shrink-0 gap-1" disabled={saving}>
                      {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
                      <span className="hidden sm:inline">Save</span>
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem onClick={() => void deliverFile(originalFile || file, (originalFile || file).name)}><Download className="w-4 h-4 mr-2" />{l.original}</DropdownMenuItem>
                    <DropdownMenuItem onClick={() => download('pdf')}><FileText className="w-4 h-4 mr-2" />PDF (all pages)</DropdownMenuItem>
                    <DropdownMenuItem onClick={() => download('png')}><ImageIcon className="w-4 h-4 mr-2" />PNG (current page)</DropdownMenuItem>
                    <DropdownMenuItem onClick={() => download('jpg')}><ImageIcon className="w-4 h-4 mr-2" />JPG (current page)</DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
                {showSigning && <Button size="sm" variant="outline" onClick={async () => {
                  if (!file) return;
                  if (!sigs.length && /\.pdf$/i.test(file.name)) navigate('/sign-builder', { state: { preparedFile: file } });
                  else {
                    setSaving(true);
                    try { const bytes = await exportToPdf(file, pages, sigs); navigate('/sign-builder', { state: { preparedFile: new File([new Uint8Array(bytes)], `${file.name.replace(/\.[^.]+$/, '')}.pdf`, { type: 'application/pdf' }) } }); }
                    catch { toast.error(l.exportError); } finally { setSaving(false); }
                  }
                }} className="shrink-0 gap-1" title={l.send} disabled={saving}>
                  <Send className="w-4 h-4" /> Send to signer
                </Button>}
              </div>
            </div>

            <div className="flex-1 flex min-h-0">
              {/* Thumbnails */}
              <aside className="hidden md:flex flex-col w-32 border-r bg-white dark:bg-card overflow-y-auto p-2 gap-2">
                {pages.map((p) => (
                  <button
                    key={p.pageNum}
                    onClick={() => goToPage(p.pageNum)}
                    className={`relative rounded-lg overflow-hidden border-2 transition ${currentPage === p.pageNum ? 'border-primary shadow-md' : 'border-transparent hover:border-primary/40'}`}
                  >
                    <ThumbnailCanvas source={p.canvas} />
                    <div className="absolute bottom-0 inset-x-0 bg-black/60 text-white text-[10px] py-0.5 text-center">{p.pageNum}</div>
                  </button>
                ))}
              </aside>

              {/* Pages viewport */}
              <div ref={scrollRef} className="flex-1 overflow-auto p-3 sm:p-6" onClick={() => setSelectedSig(null)}>
                <div className="flex flex-col items-center gap-4 sm:gap-6">
                  {pages.map((p) => (
                    <PageView
                      key={p.pageNum}
                      page={p}
                      zoom={zoom}
                      rotation={rotation}
                      sigs={sigs.filter((s) => s.pageNum === p.pageNum)}
                      selectedSig={selectedSig}
                      onSelectSig={setSelectedSig}
                      onChangeSig={(s) => setSigs((all) => all.map((x) => x.id === s.id ? s : x))}
                      onRemoveSig={(id) => { setSigs((all) => all.filter((x) => x.id !== id)); setSelectedSig(null); }}
                      innerRef={(el) => (pageRefs.current[p.pageNum] = el)}
                    />
                  ))}
                </div>
              </div>
            </div>

            {/* Floating action for mobile */}
            {sigs.length > 0 && selectedSig && (
              <div className="md:hidden fixed bottom-4 left-1/2 -translate-x-1/2 z-40 bg-white dark:bg-card shadow-2xl rounded-full px-4 py-2 border flex items-center gap-2">
                <span className="text-xs text-muted-foreground">Signature selected</span>
                <Button size="sm" variant="destructive" onClick={() => { setSigs((s) => s.filter((x) => x.id !== selectedSig)); setSelectedSig(null); }}>
                  <Trash2 className="w-3 h-3 mr-1" />Remove
                </Button>
              </div>
            )}
          </div>
        )}
      </main>
      {!fullscreen && !file && !editing && <Footer />}

      <SignatureModal open={sigModalOpen} onClose={() => setSigModalOpen(false)} onSave={onSignatureSave} />
    </div>
  );
}

function UploadPanel({ onFile, loading, onSendToOther, onCreate }: { onCreate: () => void; onFile: (f: File) => void; loading: boolean; onSendToOther?: () => void }) {
  const { t, i18n } = useTranslation();
  const s = studioLabels(i18n.language);
  const atlas=useAppearance().design==='atlas';
  const [drag, setDrag] = useState(false);
  return (
    <div className="oz-welcome">
      <h1>{s.title}</h1><p>{s.lead}</p>
      <div className="oz-drop-card">
        <label className={drag ? 'is-dragging' : ''} aria-busy={loading}
          onDragOver={e => { e.preventDefault(); if (!loading) setDrag(true); }}
          onDragLeave={() => setDrag(false)}
          onDrop={e => { e.preventDefault(); setDrag(false); const f = e.dataTransfer.files[0]; if (f && !loading) onFile(f); }}>
          <input type="file" accept=".pdf,.docx,.xlsx,.xls,.jpg,.jpeg,.png,.txt" disabled={loading}
            onChange={e => { const f = e.target.files?.[0]; if(f) onFile(f); e.target.value = ''; }}/>
          {loading ? <Loader2 className="animate-spin" size={40}/> :
            atlas?<Pictogram name="/documents"/>:<div className="oz-files"  aria-hidden="true"><FileText/><FileText/><FileSpreadsheet/></div>}
          <strong>{loading ? t('documents.opening') : s.drop}</strong>
          <div className="oz-extensions">PDF · DOCX · XLSX · JPG · PNG · TXT <span>{s.limit}</span></div>
          {!loading && <span className="oz-choose"><Upload size={18}/>{s.browse}</span>}
        </label>
        <div className="oz-other">
          <Button variant="ghost" onClick={onCreate} disabled={loading}><FilePlus2/>{workspaceLabels(i18n.language).create}</Button>
          {onSendToOther && <Button variant="ghost" onClick={onSendToOther} disabled={loading}><Send/>{t('documents.action.sendToSigner')}</Button>}
        </div>
      </div>
      <p className="oz-local"><ShieldCheck size={16}/>{s.private}</p>
    </div>
  );
}

function ThumbnailCanvas({ source }: { source: HTMLCanvasElement }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const w = 112;
    const scale = w / source.width;
    c.width = w;
    c.height = source.height * scale;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(source, 0, 0, c.width, c.height);
  }, [source]);
  return <canvas ref={ref} className="w-full block bg-white" />;
}

function PageView({
  page, zoom, rotation, sigs, selectedSig, onSelectSig, onChangeSig, onRemoveSig, innerRef,
}: {
  page: RenderedPage;
  zoom: number;
  rotation: number;
  sigs: PlacedSig[];
  selectedSig: string | null;
  onSelectSig: (id: string) => void;
  onChangeSig: (s: PlacedSig) => void;
  onRemoveSig: (id: string) => void;
  innerRef: (el: HTMLDivElement | null) => void;
}) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const [dispScale, setDispScale] = useState(1);
  const baseW = Math.min(800, page.width) * zoom;

  useEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap) return;
    wrap.querySelector('.original-page-content')?.remove();
    const content = document.createElement('div');
    content.className = 'original-page-content';
    content.style.position = 'relative';
    content.style.height = `${baseW * page.height / page.width}px`;
    const clone = page.canvas.cloneNode(false) as HTMLCanvasElement;
    clone.width = page.canvas.width;
    clone.height = page.canvas.height;
    const ctx = clone.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(page.canvas, 0, 0);
    clone.className = 'doc-canvas w-full h-auto block';
    if (!page.sourceElement?.classList.contains('original-docx-page')) content.appendChild(clone);
    if (page.sourceElement) {
      const source = page.sourceElement.cloneNode(true) as HTMLElement;
      source.style.position = 'absolute';
      source.style.top = '0'; source.style.left = '0';
      source.style.transformOrigin = 'top left';
      const nativeScale = source.classList.contains('original-docx-page') ? 2 : 1;
      source.style.transform = `scale(${baseW / page.width * nativeScale})`;
      source.style.width = `${page.width / nativeScale}px`;
      source.style.height = `${page.height / nativeScale}px`;
      content.appendChild(source);
    }
    wrap.prepend(content);
    setDispScale(baseW / page.width);
  }, [page, baseW]);

  const rotated = rotation % 180 !== 0;

  return (
    <div
      ref={innerRef}
      data-page={page.pageNum}
      className="shadow-xl rounded-lg overflow-hidden bg-white transition-transform"
      style={{
        width: baseW,
        transform: `rotate(${rotation}deg)`,
        transformOrigin: 'center',
        marginBlock: rotated ? Math.abs(baseW - baseW * (page.height / page.width)) / 4 : 0,
      }}
    >
      <div ref={wrapRef} className="relative" onClick={(e) => e.stopPropagation()}>
        {sigs.map((s) => (
          <PlacedSignature
            key={s.id}
            sig={s} page={page}
            dispScale={dispScale}
            selected={selectedSig === s.id}
            onSelect={() => onSelectSig(s.id)}
            onChange={onChangeSig}
            onRemove={() => onRemoveSig(s.id)}
          />
        ))}
      </div>
    </div>
  );
}
