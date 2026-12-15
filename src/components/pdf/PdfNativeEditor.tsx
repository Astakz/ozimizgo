import { useEffect, useRef, useState } from 'react';
import WebViewer, { type WebViewerInstance } from '@pdftron/webviewer';
import { ArrowLeft, Download, Loader2, Send, Replace, RotateCw, TextCursorInput, Type, FileText, ScanText, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { editorLabels } from '@/components/editor/labels';
import { deliverFile } from '@/utils/editorDownload';
import { replaceNativePdfWord } from '@/utils/nativePdfEditing';
import { prepareNativePdfEditing } from '@/utils/nativePdfStartup';
import { workspaceLabels } from '../editor/workspaceLabels';
import { BlockEditor } from './BlockEditor';
import { nativeLabels } from './nativeLabels';

interface PdfNativeEditorProps {
  file: File;
  language: string;
  original: File;
  onTextCopy?: (page: number) => void;
  onClose: () => void;
  onSaved: (file: File) => void;
  onSend: (file: File) => void;
}

/** Native PDF object editing is provided by Apryse, not by PDF.js or HTML overlays. */
export function PdfNativeEditor({ file, language, original, onTextCopy, onClose, onSaved, onSend }: PdfNativeEditorProps) {
  const l = editorLabels(language);
  const n = nativeLabels(language);
  const t = workspaceLabels(language);
  const word = /\.docx$/i.test(file.name);
  const sheet = /\.xlsx$/i.test(file.name);
  const office = word || sheet;
  const extension = word ? 'docx' : sheet ? 'xlsx' : 'pdf';
  const [block, setBlock] = useState<'new' | 'edit' | null>(null);
  const [editedBlock, setEditedBlock] = useState(false);
  const [actionError, setActionError] = useState('');
  const host = useRef<HTMLDivElement>(null);
  const instance = useRef<WebViewerInstance | null>(null);
  const [loading, setLoading] = useState(true);
  const [preparing, setPreparing] = useState(false);
  const [ready, setReady] = useState(false);
  const [attempt, setAttempt] = useState(0);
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
    let failed = false;
    const container = host.current;
    if (!container) return;
    setLoading(true);
    setPreparing(false);
    setReady(false);
    setError('');
    const fail = (reason: unknown) => {
      if (disposed) return;
      failed = true;
      clearTimeout(startupTimer);
      console.error('Native PDF editor failed', reason);
      setLoading(false);
      setPreparing(false);
      setReady(false);
      setError(reason instanceof Error && reason.message === 'PDF_STARTUP_TIMEOUT' ? n.timeout : office ? l.importError : l.nativeError);
    };
    const startupTimer = setTimeout(() => fail(new Error('PDF_STARTUP_TIMEOUT')), 60000);

    WebViewer.Iframe({
      path: '/lib/webviewer',
      fullAPI: !office,
      ...(office ? { enableOfficeEditing: true, initialMode: sheet ? 'spreadsheetEditor' : 'docxEditor' } : {}),
      enableFilePicker: false,
      enableAnnotations: true,
      backendType: 'ems',
      useDownloader: false,
      mobileRedirect: false,
    }, container).then(async (created) => {
      if (disposed || failed) {
        created.UI.dispose();
        return;
      }
      viewer = created;
      instance.current = created;
      created.UI.setLanguage(language.startsWith('ru') ? 'ru' : 'en');
      if (!office) created.UI.enableFeatures([created.UI.Feature.ContentEdit]);
      created.UI.addEventListener(created.UI.Events.LOAD_ERROR, fail);
      created.Core.documentViewer.addEventListener('documentLoaded', () => {
        if (disposed || failed) return;
        clearTimeout(startupTimer);
        const viewer = created.Core.documentViewer;
        const track = () => { if (!disposed && !failed) setDirty(true); };
        if (office) {
          try {
            const document = viewer.getDocument();
            if (word) {
              const editor = document.getOfficeEditor();
              if (!editor) throw new Error('OFFICE_EDITOR_NOT_READY');
              (editor as typeof editor & { addEventListener(event: string, listener: () => void): void }).addEventListener('officeDocumentEdited', track);
            } else {
              if (!document.getSpreadsheetEditorDocument()) throw new Error('SPREADSHEET_EDITOR_NOT_READY');
              viewer.getSpreadsheetEditorManager().addEventListener('dataChanged', track);
            }
            setLoading(false);
            setReady(true);
          } catch (reason) { fail(reason); }
          return;
        }
        void prepareNativePdfEditing(() => {
          setLoading(false);
          setPreparing(true);
        }, () => {
          const manager = viewer.getContentEditManager();
          for (const event of ['contentBoxAdded', 'contentBoxDeleted', 'contentBoxEditEnded', 'contentBoxTransformed', 'textContentUpdated']) {
            manager.addEventListener?.(event, track);
          }
          return manager.startContentEditMode();
        }).then(() => {
          if (disposed || failed) return;
          setPreparing(false);
          setReady(true);
        }).catch(fail);
      });
      created.Core.documentViewer.addEventListener('documentChanged', () => { if (!disposed && !failed) setDirty(true); });
      created.Core.documentViewer.addEventListener('pagesUpdated', () => { if (!disposed && !failed) setDirty(true); });
      await created.UI.loadDocument(file, { filename: file.name, extension, ...(office ? { enableOfficeEditing: true } : {}) });
    }).catch(fail);

    return () => {
      disposed = true;
      clearTimeout(startupTimer);
      instance.current = null;
      if (viewer) void viewer.UI.dispose();
      else container.replaceChildren();
    };
  }, [file, attempt]);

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

  const openBlock = async (mode: 'edit' | 'new') => {
    const sdk = instance.current;
    if (!sdk || !ready || saving) return;
    setSaving(true);
    setActionError('');
    try {
      const manager = sdk.Core.documentViewer.getContentEditManager();
      if (!manager.isInContentEditMode()) {
        await prepareNativePdfEditing(() => setPreparing(true), () => manager.startContentEditMode());
      }
      setBlock(mode);
    } catch { setActionError(t.inline); }
    finally { setSaving(false); setPreparing(false); }
  };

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

  const exportFile = async (sourceFormat = false): Promise<File> => {
    const current = instance.current;
    if (!current) throw new Error('PDF editor is not ready');
    const { documentViewer, annotationManager } = current.Core;
    const document = documentViewer.getDocument();
    if (!document) throw new Error('PDF document is not loaded');
    if (!office) {
      const manager = documentViewer.getContentEditManager();
      if (manager.isInContentEditMode()) await manager.endContentEditMode();
    }
    const data = sourceFormat
      ? await document.getFileData({ downloadType: 'office' })
      : await document.getFileData({ xfdfString: await annotationManager.exportAnnotations(), downloadType: 'pdf' });
    const bytes = new Uint8Array(data);
    const base = file.name.replace(/\.(pdf|docx|xlsx)$/i, '') || 'document';
    if (sourceFormat) {
      if (bytes[0] !== 0x50 || bytes[1] !== 0x4b) throw new Error('INVALID_OFFICE_EXPORT');
      const type = word ? 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
        : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
      return new File([bytes], `${base}-edited.${extension}`, { type });
    }
    if (String.fromCharCode(...bytes.subarray(0, 5)) !== '%PDF-') throw new Error('INVALID_PDF_EXPORT');
    return new File([bytes], `${base}-edited.pdf`, { type: 'application/pdf' });
  };

  const save = async (send: boolean, sourceFormat = false) => {
    setSaving(true);
    setActionError('');
    try {
      const edited = await exportFile(sourceFormat);
      if (send) onSend(edited);
      else {
        await deliverFile(edited, edited.name);
        if (!office) onSaved(edited);
      }
      setDirty(false);
    } catch (reason) {
      console.error('Native PDF export failed', reason);
      setActionError(l.exportError);
      const manager = !office && instance.current?.Core.documentViewer.getContentEditManager();
      if (manager && !manager.isInContentEditMode()) {
        await prepareNativePdfEditing(() => setPreparing(true), () => manager.startContentEditMode())
          .catch(() => setActionError(t.inline)).finally(() => setPreparing(false));
      }
    } finally {
      setSaving(false);
    }
  };

  const close = () => {
    if (!dirty || window.confirm(l.unsavedConfirm)) onClose();
  };

  return (
    <div className="oz-document-workspace oz-native">
      <div className="oz-document-bar">
        <div className="oz-edit-row oz-file-actions">
          <Button variant="ghost" size="icon" onClick={close} disabled={saving} aria-label={l.back} title={l.back}><ArrowLeft /></Button>
          <div className="oz-file-name" title={file.name}>
            <b>{extension.toUpperCase()}</b>
            <span>{file.name}</span>
            {dirty && <i aria-label={l.unsaved} title={l.unsaved} />}
          </div>
          <Button variant="ghost" size="sm" title={l.original} aria-label={l.original} onClick={() => void deliverFile(original, original.name)}><FileText /><span className="oz-wide">{t.original}</span></Button>
          {office && <Button variant="outline" title={word ? l.docx : 'XLSX'} size="sm" disabled={!ready || saving} onClick={() => void save(false, true)}><Download />{extension.toUpperCase()}</Button>}
          <Button variant="secondary" size="sm" title={l.downloadEdited} aria-label={l.downloadEdited} onClick={() => void save(false)} disabled={!ready || saving}>
            {saving ? <Loader2 className="animate-spin" /> : <Download />}<span className="oz-wide">{l.downloadEdited}</span><span className="oz-small">PDF</span>
          </Button>
          <Button size="sm" title={l.send} aria-label={l.send} onClick={() => void save(true)} disabled={!ready || saving}>
            <Send /><span className="oz-wide">{l.send}</span>
          </Button>
        </div>
        {!office && <div className="oz-edit-row oz-command-strip">
          <Button size="sm" variant="secondary" disabled={!ready || saving} onClick={() => void openBlock('edit')}><TextCursorInput />{t.edit}</Button>
          <Button size="sm" variant="ghost" disabled={!ready || saving} onClick={() => void openBlock('new')}><Type />{t.add}</Button>
          <Button size="sm" variant="ghost" disabled={!ready || saving} onClick={() => { setReplaceError(''); setReplaceOpen(true); }}><Replace />{n.replace}</Button>
          {onTextCopy && <Button size="sm" variant="ghost" disabled={saving} onClick={() => {
            if (dirty && !window.confirm(l.unsavedConfirm)) return;
            onTextCopy(instance.current?.Core.documentViewer.getCurrentPage() || 1);
          }}><ScanText />{t.copy} · OCR</Button>}
        </div>}
        {preparing && <div role="status" className="oz-editor-info"><Loader2 className="animate-spin" />{n.preparing}</div>}
        {error && <div role="alert" className="oz-editor-info">{error}<Button variant="outline" size="sm" onClick={() => setAttempt(value => value + 1)} disabled={saving}><RotateCw />{n.retry}</Button></div>}
        {actionError && <div role="alert" className="oz-editor-info">{actionError}<Button variant="ghost" size="icon" aria-label={t.cancel} onClick={() => setActionError('')}><X /></Button></div>}
        {!error && !loading && !preparing && <div className="oz-editor-info">
          {editedBlock ? t.review : office ? t.word : t.hint}
        </div>}
      </div>
      <div className="oz-editor-frame">
        {loading && <div role="status" className="absolute inset-0 z-10 flex items-center justify-center gap-2 bg-card text-sm text-muted-foreground"><Loader2 className="animate-spin" />{l.loading}</div>}
        <div key={attempt} ref={host} className="absolute inset-0 h-full w-full" data-testid={office ? 'native-office-editor' : 'native-pdf-editor'} />
      </div>
      <div className="oz-editor-info oz-demo">{n.demo}</div>
      {block && instance.current && <BlockEditor key={block} sdk={instance.current} language={language} mode={block} close={() => setBlock(null)} changed={() => { setDirty(true); setEditedBlock(true); }} />}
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
