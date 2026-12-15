import { useEffect, useRef, useState } from 'react';
import { Download, FilePenLine, Loader2, ScanText } from 'lucide-react';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import type { RenderedPage } from '@/utils/documentLoader';
import { deliverFile } from '@/utils/editorDownload';
import { workspaceLabels } from './workspaceLabels';
import { editorLabels } from './labels';
import { layerText, readPages, textDocument } from './textCopy';

interface Props {
  name: string;
  language: string;
  pages: RenderedPage[];
  current: number;
  close: () => void;
  onOpen: (copy: File) => void;
}

export function TextCopyDialog({ name, language, pages, current, close, onOpen }: Props) {
  const t = workspaceLabels(language), l = editorLabels(language);
  const [all, setAll] = useState(false);
  const [lang, setLang] = useState(language.startsWith('en') ? 'eng' : 'kaz+rus');
  const [texts, setTexts] = useState<string[]>([]);
  const [page, setPage] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [progress, setProgress] = useState(0);
  const controller = useRef<AbortController | null>(null);
  useEffect(() => () => controller.current?.abort(), []);
  const selected = all ? pages : [pages[current - 1] || pages[0]];
  const [scan, setScan] = useState(!layerText(selected[0]));
  const run = async () => {
    const job = new AbortController();
    controller.current = job;
    setBusy(true); setError(''); setProgress(0);
    const timer = window.setTimeout(() => job.abort(), 90000 + 60000 * selected.length);
    try {
      const result = await readPages(selected, lang, scan, job.signal, setProgress);
      if (!result.some(text => text.trim())) setError(t.empty);
      else { setTexts(result); setPage(0); }
    } catch { setError(t.scanError); }
    finally { clearTimeout(timer); setBusy(false); controller.current = null; }
  };
  const deliver = async (open: boolean) => {
    if (!texts.some(text => text.trim())) { setError(t.empty); return; }
    setBusy(true); setError(''); setProgress(0);
    try {
      const copy = await textDocument(name, texts);
      if (open) onOpen(copy);
      else await deliverFile(copy, copy.name);
    } catch { setError(l.exportError); }
    finally { setBusy(false); }
  };
  return <Dialog open onOpenChange={open => { if (!open) close(); }}>
    <DialogContent className="oz-edit-dialog">
      <DialogTitle>{t.copy}</DialogTitle>
      <p>{t.copyInfo}</p>
      {texts.length ? <>
        {texts.length > 1 && <select aria-label={l.page} value={page} onChange={e => setPage(+e.target.value)}>
          {texts.map((_, i) => <option key={i} value={i}>{l.page} {i + 1}</option>)}
        </select>}
        <textarea rows={9} aria-label={t.text} value={texts[page]} onChange={e => setTexts(texts.map((s, i) => page === i ? e.target.value : s))} />
      </> : <>
        <div className="oz-edit-row">
          {pages.length > 1 && <select aria-label={l.page} value={all ? 'all' : 'this'} disabled={busy} onChange={e => setAll(e.target.value === 'all')}>
            <option value="this">{t.here} · {current}</option>
            <option value="all">{t.all} · {pages.length}</option>
          </select>}
          <select aria-label={t.languages} value={lang} disabled={busy} onChange={e => setLang(e.target.value)}>
            <option value="kaz+rus">Қазақша + Русский</option>
            <option value="kaz">Қазақша</option><option value="rus">Русский</option><option value="eng">English</option>
            <option value="kaz+rus+eng">ҚАЗ + РУС + ENG</option>
          </select>
        </div>
        <label className="oz-edit-row"><input type="checkbox" checked={scan} disabled={busy} onChange={e => setScan(e.target.checked)} />{t.scan} · OCR</label>
        <p>{t.scanInfo}</p>
      </>}
      {busy && <p className="oz-edit-row" role="status"><Loader2 size={16} className="animate-spin" />{progress ? t.scanning + ' · ' + progress : l.preparing}</p>}
      {error && <p role="alert">{error}</p>}
      <div className="oz-edit-row oz-edit-end">
        <Button variant="ghost" onClick={close}>{t.cancel}</Button>
        {texts.length ? <>
          <Button variant="outline" disabled={busy} onClick={() => void deliver(false)}><Download /> DOCX</Button>
          <Button disabled={busy} onClick={() => void deliver(true)}><FilePenLine />{t.open}</Button>
        </> : <Button disabled={busy} onClick={() => void run()}><ScanText />{scan ? t.scan : t.copy}</Button>}
      </div>
    </DialogContent>
  </Dialog>;
}
