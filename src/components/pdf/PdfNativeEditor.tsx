import { useEffect, useRef, useState } from 'react';
import WebViewer, { type WebViewerInstance } from '@pdftron/webviewer';
import { ArrowLeft, Download, Loader2, Send } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { editorLabels } from '@/components/editor/labels';
import { deliverFile } from '@/utils/editorDownload';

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
  const host = useRef<HTMLDivElement>(null);
  const instance = useRef<WebViewerInstance | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [dirty, setDirty] = useState(false);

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
        setLoading(false);
        void created.Core.documentViewer.getContentEditManager().startContentEditMode().catch((reason: unknown) => {
          console.error('Native PDF edit mode failed', reason);
          setError(l.nativeError);
        });
      });
      created.Core.documentViewer.addEventListener('documentChanged', () => setDirty(true));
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
        <div className="flex items-center gap-2 overflow-x-auto px-3 py-2">
          <Button variant="ghost" size="sm" onClick={close} disabled={saving}>
            <ArrowLeft /><span className="hidden sm:inline">{l.back}</span>
          </Button>
          <div className="min-w-0 flex-1 truncate px-1 text-sm font-medium">{file.name}</div>
          <Button variant="secondary" size="sm" onClick={() => void save(false)} disabled={loading || saving || !!error}>
            {saving ? <Loader2 className="animate-spin" /> : <Download />}<span className="hidden sm:inline">{l.downloadEdited}</span>
          </Button>
          <Button size="sm" onClick={() => void save(true)} disabled={loading || saving || !!error}>
            <Send /><span className="hidden sm:inline">{l.send}</span>
          </Button>
        </div>
        <div className="border-t px-3 py-2 text-xs text-muted-foreground">
          <span className="font-medium text-foreground">{l.nativeTitle}.</span> {l.nativeHelp} {l.nativeDemo}
        </div>
        {error && <div role="alert" className="border-t bg-destructive/10 px-3 py-2 text-xs text-destructive">{error}</div>}
      </div>
      <div className="relative flex-1 min-h-[70vh]">
        {loading && <div className="absolute inset-0 z-10 flex items-center justify-center gap-2 bg-card text-sm text-muted-foreground"><Loader2 className="animate-spin" />{l.loading}</div>}
        <div ref={host} className="absolute inset-0 h-full w-full" data-testid="native-pdf-editor" />
      </div>
    </div>
  );
}
