import { useEffect, useRef, useState } from 'react';
import WebViewer, { type WebViewerInstance } from '@pdftron/webviewer';
import { ArrowLeft, Download, Loader2, Send, Replace } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { editorLabels } from '@/components/editor/labels';
import { deliverFile } from '@/utils/editorDownload';
import { replaceNativePdfWord } from '@/utils/nativePdfEditing';
import { nativeLabels } from './nativeLabels';

interface PdfNativeEditorProps {
  file: File;
  language: string;
  onClose: () => void;
  onSaved: (file: File) => void;
  onSend: (file: File) => void;
}

/** Native PDF object editing is provided by Apryse, not by PDF.js or HTML overlays. */
export function PdfNativeEditor({ file, language, onClose, onSaved, onSend }: PdfNativeEditorProps) {
  const l = editorLabels(language);
  const n = nativeLabels(language);
  const host = useRef<HTMLDivElement>(null);
  const instance = useRef<WebViewerInstance | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [dirty, setDirty] = useState(false);
  const [replaceOpen, setReplaceOpen] = useState(false);
  const [sourceWord, setSourceWord] = useState('');
  const [newWord, setNewWord] = useState('');
  const [replaceError, setReplaceError] = useState('');

  useEffect(() => {
    let disposed = false;
    let viewer: WebViewerInstance | null = null;
    setLoading(true);
    setError('');
    if (!host.current) return;

    WebViewer({
      path: '/lib/webviewer',
      fullAPI: true,
      enableFilePicker: false,
      enableAnnotations: true,
    }, host.current).then(async (created) => {
      if (disposed) {
        created.UI.dispose();
        return;
      }
      viewer = created;
      instance.current = created;
      created.UI.setLanguage(language.startsWith('ru') ? 'ru' : 'en');
      created.UI.enableFeatures([created.UI.Feature.ContentEdit]);
      created.Core.documentViewer.addEventListener('documentLoaded', () => {
        if (disposed) return;
        void created.Core.documentViewer.getContentEditManager().startContentEditMode().then(() => {
          if (!disposed) setLoading(false);
        }).catch((reason: unknown) => {
          console.error('Native PDF edit mode failed', reason);
          setLoading(false);
          setError(l.nativeError);
        });
      });
      created.Core.documentViewer.addEventListener('documentChanged', () => setDirty(true));
      created.Core.documentViewer.addEventListener('pagesUpdated', () => { if (!disposed) setDirty(true); });
      await created.UI.loadDocument(file, { filename: file.name });
    }).catch((reason: unknown) => {
      console.error('Native PDF editor failed', reason);
      if (!disposed) {
        setLoading(false);
        setError(l.nativeError);
      }
    });

    return () => {
      disposed = true;
      instance.current = null;
      if (viewer) void viewer.UI.dispose();
      else host.current?.replaceChildren();
    };
  }, [file]);

  useEffect(() => {
    instance.current?.UI.setLanguage(language.startsWith('ru') ? 'ru' : 'en');
  }, [language]);

  useEffect(() => {
    const leave = (event: BeforeUnloadEvent) => {
      if (dirty) { event.preventDefault(); event.returnValue = ''; }
    };
    window.addEventListener('beforeunload', leave);
    return () => window.removeEventListener('beforeunload', leave);
  }, [dirty]);

  const replaceWord = async () => {
    const current = instance.current;
    if (!current) return;
    setSaving(true);
    setReplaceError('');
    try {
      await replaceNativePdfWord(current, sourceWord, newWord);
      setDirty(true);
      setReplaceOpen(false);
    } catch (reason) {
      const code = reason instanceof Error ? reason.message : '';
      setReplaceError(code === 'WORD_NOT_FOUND' ? n.notFound : code === 'AMBIGUOUS_WORD' ? n.ambiguous : code === 'SINGLE_WORD_REQUIRED' ? n.invalid : n.failed);
    } finally { setSaving(false); }
  };

  const exportPdf = async (): Promise<File> => {
    const current = instance.current;
    if (!current) throw new Error('PDF editor is not ready');
    const { documentViewer, annotationManager } = current.Core;
    const document = documentViewer.getDocument();
    if (!document) throw new Error('PDF document is not loaded');
    const xfdfString = await annotationManager.exportAnnotations();
    const data = await document.getFileData({ xfdfString, downloadType: 'pdf' });
    const bytes = new Uint8Array(data);
    const base = file.name.replace(/\.pdf$/i, '') || 'document';
    return new File([bytes], `${base}-edited.pdf`, { type: 'application/pdf' });
  };

  const save = async (send: boolean) => {
    setSaving(true);
    setError('');
    try {
      const edited = await exportPdf();
      setDirty(false);
      if (send) onSend(edited);
      else {
        await deliverFile(edited, edited.name);
        onSaved(edited);
      }
    } catch (reason) {
      console.error('Native PDF export failed', reason);
      setError(l.exportError);
    } finally {
      setSaving(false);
    }
  };

  const close = () => {
    if (!dirty || window.confirm(l.unsavedConfirm)) onClose();
  };

  return (
    <div className="flex-1 flex flex-col min-h-0 bg-muted">
      <div className="sticky top-0 z-40 border-b bg-card shadow-sm">
        <div className="flex flex-wrap items-center gap-2 px-3 py-2">
          <Button variant="ghost" size="sm" onClick={close} disabled={saving}>
            <ArrowLeft /><span className="hidden sm:inline">{l.back}</span>
          </Button>
          <div className="min-w-0 flex-1 basis-24 truncate px-1 text-sm font-medium">{file.name}</div>
          <Button variant="outline" size="icon" title={n.replace} aria-label={n.replace} onClick={() => { setReplaceError(''); setReplaceOpen(true); }} disabled={loading || saving}>
            <Replace />
          </Button>
          <Button variant="secondary" size="sm" title={l.downloadEdited} aria-label={l.downloadEdited} onClick={() => void save(false)} disabled={loading || saving}>
            {saving ? <Loader2 className="animate-spin" /> : <Download />}<span className="hidden sm:inline">{l.downloadEdited}</span>
          </Button>
          <Button size="sm" title={l.send} aria-label={l.send} onClick={() => void save(true)} disabled={loading || saving}>
            <Send /><span className="hidden sm:inline">{l.send}</span>
          </Button>
        </div>
        <div className="border-t px-3 py-2 text-xs text-muted-foreground">
          {n.demo}
        </div>
        {error && <div role="alert" className="border-t bg-destructive/10 px-3 py-2 text-xs text-destructive">{error}</div>}
      </div>
      <div className="relative flex-1 min-h-[70vh]">
        {loading && <div className="absolute inset-0 z-10 flex items-center justify-center gap-2 bg-card text-sm text-muted-foreground"><Loader2 className="animate-spin" />{l.loading}</div>}
        <div ref={host} className="absolute inset-0 h-full w-full" data-testid="native-pdf-editor" />
      </div>
      <Dialog open={replaceOpen} onOpenChange={open => { if (!saving) setReplaceOpen(open); }}>
        <DialogContent>
          <DialogTitle>{n.replace}</DialogTitle>
          <form className="space-y-4" onSubmit={event => { event.preventDefault(); void replaceWord(); }}>
            <div className="space-y-2"><Label htmlFor="pdf-source-word">{n.source}</Label><Input id="pdf-source-word" value={sourceWord} onChange={event => setSourceWord(event.target.value)} disabled={saving} autoComplete="off" /></div>
            <div className="space-y-2"><Label htmlFor="pdf-new-word">{n.replacement}</Label><Input id="pdf-new-word" value={newWord} onChange={event => setNewWord(event.target.value)} disabled={saving} autoComplete="off" /></div>
            <p className="text-xs text-muted-foreground">{n.limit}</p>
            {replaceError && <p role="alert" className="text-sm text-destructive">{replaceError}</p>}
            <Button type="submit" disabled={saving || !sourceWord.trim()}>{saving ? <Loader2 className="animate-spin" /> : <Replace />}{n.apply}</Button>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
