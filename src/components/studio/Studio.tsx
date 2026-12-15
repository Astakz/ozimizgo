import { useEffect, useLayoutEffect, useRef, useState, type MouseEvent, type PointerEvent } from 'react';
import { ArrowLeft, Bold, Check, ChevronDown, ChevronLeft, ChevronRight, Download, Eye, FileText, Italic, Loader2, Move, PenLine, Redo2, ScanText, Send, Trash2, Type, Undo2, X, ZoomIn, ZoomOut } from 'lucide-react';
import { deliverFile } from '@/utils/editorDownload';
import { editorLabels } from '../editor/labels';
import { documentFonts, typeSizes, workspaceLabels } from '../editor/workspaceLabels';
import { textDocument } from '../editor/textCopy';
import { studioLabels } from './labels';
import { saveImage, savePdf } from './export';
import { recogniseWords } from './scan';
import { box, canSaveOffice, defaults, inkWidth, makeCanvas, originalScale, paint, revise, setFont, visible, type Changes, type Line, type Sheet, type Source } from './model';
import './studio.css';

interface Props {
  source: Source;
  original: File;
  language: string;
  startPage: number;
  onBack: () => void;
  onPreview: (file: File) => void;
  onSend: (file: File) => void;
}

function Picture({ image, small = false }: { image: HTMLCanvasElement; small?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => {
    const el = ref.current!;
    el.width = small ? 160 : image.width;
    el.height = Math.round(el.width * image.height / image.width);
    const ctx = el.getContext('2d')!;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(image, 0, 0, el.width, el.height);
  }, [image, small]);
  return <canvas ref={ref} aria-hidden="true" />;
}
const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));
const empty: Changes = {};
function fieldMetrics(line: Line, before?: Line) {
  const ctx = makeCanvas(1,1).getContext('2d')!;
  setFont(ctx, line);
  const m = ctx.measureText('Hg');
  return { scale: originalScale(ctx, line, before), baseline:
    m.fontBoundingBoxAscent ? (m.fontBoundingBoxAscent - m.fontBoundingBoxDescent) / 2 + line.size * .61 : line.size * .95 };
}

export function Studio({ source, original, language, startPage, onBack, onSend, onPreview }: Props) {
  const { sheets, file } = source;
  const t = studioLabels(language), l = editorLabels(language), w = workspaceLabels(language);
  const [page, setPage] = useState(clamp(startPage, 1, sheets.length));
  const [history, setHistory] = useState<Changes[]>([empty]), [at, setAt] = useState(0);
  const [saved, setSaved] = useState<Changes>(empty);
  const [scans, setScans] = useState<Record<number,Line[]>>({});
  const raw = sheets[page - 1];
  const sheet: Sheet = scans[page] ? { ...raw, lines: [...raw.lines, ...scans[page]] } : raw;
  const edits = history[at];
  const [draft, setDraft] = useState<Line | null>(null);
  const [compare, setCompare] = useState(false);
  const [add, setAdd] = useState(false);
  const [menu, setMenu] = useState(false);
  const [zoom, setZoom] = useState(1), [space, setSpace] = useState(760);
  const [image, setImage] = useState(raw.canvas);
  const [busy, setBusy] = useState(''), [error, setError] = useState('');
  const [lang, setLang] = useState(language.startsWith('en') ? 'eng' : 'kaz+rus');
  const controller = useRef<AbortController | null>(null);
  const area = useRef<HTMLTextAreaElement>(null);
  const display = useRef<HTMLDivElement>(null), paper = useRef<HTMLDivElement>(null);
  const move = useRef<{ x: number; y: number; left: number; top: number } | null>(null);
  const caret = useRef(0);
  const office = /\.(docx|xlsx)$/i.test(file.name);
  const originalLine = sheet.lines.find(line => line.id === draft?.id);
  const lines = visible(sheet, edits).filter(line => line.text);
  const before = draft && (edits[draft.id]?.after ?? originalLine);
  const modified = !!draft && (before ? JSON.stringify(before) !== JSON.stringify(draft) : !!draft.text);
  const working = draft && modified ? revise(edits, sheet, draft) : edits;
  const count = Object.keys(working).length;
  const dirty = working !== saved && (count > 0 || Object.keys(saved).length > 0);
  const native = office && canSaveOffice(working) && !Object.values(working).some(c => c.after.text.includes('\n'));
  const scale = Math.min(space, Math.max(700, sheet.width / sheet.units * 1.4), 1150) * zoom / sheet.width;
  const metrics = draft && fieldMetrics(draft, originalLine);
  const index = lines.findIndex(line => line.id === draft?.id);
  const cut = draft && draft.text && (draft.x + inkWidth(draft, originalLine) > sheet.width + 1 ||
    draft.y + draft.size * ((draft.text.split('\n').length - 1) * 1.22 + .15) > sheet.height);
  const fonts = draft && !documentFonts.includes(draft.font) ? [draft.font, ...documentFonts] : documentFonts;
  const amount = draft ? String(Math.round(draft.size / sheet.units * 10) / 10) : '14';
  useEffect(() => {
    const viewport = display.current!;
    const resize = () => setSpace(Math.max(120, viewport.clientWidth - (viewport.clientWidth < 640 ? 24 : 76)));
    const ob = new ResizeObserver(resize);
    ob.observe(viewport); resize();
    return () => { ob.disconnect(); controller.current?.abort(); };
  }, []);
  useEffect(() => {
    const leave = (event: BeforeUnloadEvent) => { if (dirty) { event.preventDefault(); event.returnValue = ''; } };
    window.addEventListener('beforeunload', leave);
    return () => window.removeEventListener('beforeunload', leave);
  }, [dirty]);
  useLayoutEffect(() => {
    let current = true;
    if (compare) setImage(raw.canvas);
    else {
      const pending = draft && originalLine ? { ...edits, [draft.id]: { before: originalLine, after: draft, page } } : edits;
      void paint(sheet, pending, draft?.id).then(result => { if (current) setImage(result); })
        .catch(() => { if (current) { setDraft(null); setError(l.importError); } });
    }
    return () => { current = false; };
    // Typing updates the textarea only. The backing page depends on the selection, not each letter.
  }, [raw, page, edits, compare, draft?.id]);
  useLayoutEffect(() => {
    const el = area.current;
    if (el) {
      el.focus({ preventScroll: true });
      el.setSelectionRange(caret.current, caret.current);
      const frame = display.current!.getBoundingClientRect(), rect = el.getBoundingClientRect();
      if (rect.bottom > frame.bottom - 4 || rect.top < frame.top + 30) el.scrollIntoView({ block:'center', inline:'nearest' });
    }
  }, [draft?.id]);
  const commit = (line = draft) => {
    if (line && (modified || line !== draft)) {
      const next = line === draft ? working : revise(edits, sheet, line);
      const list = [...history.slice(0, at+1), next].slice(-100);
      setHistory(list); setAt(list.length - 1);
    }
    setDraft(null); setAdd(false);
  };
  const jump = (p: number) => {
    if (cut) { setError(t.cut); return; }
    commit(); setPage(clamp(p, 1, sheets.length)); setError('');
    display.current?.scrollTo(0, 0);
  };
  const undo = (step: number) => {
    setDraft(null); setAdd(false);
    if (!modified || step > 0) setAt(clamp(at + step, 0, history.length-1));
  };
  const select = (line: Line, offset = line.text.length) => {
    commit(); caret.current = offset; setDraft(line); setError('');
  };
  const edit = (next: Partial<Line>) => { setError(''); if (draft) setDraft({ ...draft, ...next }); };
  const handleClick = (e: MouseEvent<HTMLDivElement>) => {
    if (busy || compare) return;
    if (cut) { setError(t.cut); return; }
    const rect = paper.current!.getBoundingClientRect();
    const x = (e.clientX - rect.left)/scale, y = (e.clientY - rect.top)/scale;
    if (add) {
      const size = 14 * sheet.units;
      select({ ...defaults, kind: 'new', id: crypto.randomUUID(), text: '', size, width: 0,
        x: clamp(x,0,sheet.width-size), y: clamp(y + size*.34, size, sheet.height - size*.25) });
      return;
    }
    const candidates = lines.map(line => {
      const current = edits[line.id];
      const [left, top, width, height] = current ?
        [line.x,line.y-line.size*.9,inkWidth(line,current.before),line.size*1.22*line.text.split('\n').length] : box(line);
      const dx = Math.max(0,left-x,x-left-width), dy = Math.max(0,top-y,y-top-height);
      return { line, dist: dx*dx + dy*dy, mid: Math.abs(top+height/2-y) };
    }).filter(hit => hit.dist <= (4/scale)**2).sort((a,b) => a.dist-b.dist || a.mid-b.mid);
    const line = candidates[0]?.line;
    if (!line) { commit(); return; }
    const ctx = makeCanvas(1,1).getContext('2d')!;
    setFont(ctx,line);
    const target = (x - line.x) / originalScale(ctx,line,edits[line.id]?.before ?? line);
    let pos = 0, prev = 0;
    const rows = line.text.split('\n');
    const row = clamp(Math.round((y - line.y + line.size * .32) / (line.size * 1.22)), 0, rows.length-1);
    for (const ch of rows[row]) {
      const width = prev + ctx.measureText(ch).width;
      if (target < (prev + width) / 2) break;
      pos += ch.length; prev = width;
    }
    pos += rows.slice(0,row).reduce((sum, text) => sum + text.length + 1, 0);
    select(line, pos);
  };
  const drag = (e: PointerEvent<HTMLButtonElement>) => {
    const d = move.current;
    if (!d || !draft) return;
    edit({ x: clamp(d.left + (e.clientX-d.x)/scale, 0, sheet.width - inkWidth(draft,originalLine)),
      y: clamp(d.top + (e.clientY-d.y)/scale, draft.size, sheet.height - draft.size*.25) });
  };
  const scan = async () => {
    commit(); setError(''); setBusy(w.scanning);
    const c = new AbortController(); controller.current = c;
    const timer = setTimeout(() => { c.abort(); setError(w.scanError); }, 120000);
    try {
      const items = await recogniseWords(raw,lang,c.signal);
      const fresh = items.filter(line => !raw.lines.some(l => {
        const [x,y,width,height] = box(l);
        return line.x + line.width/2 >= x && line.x + line.width/2 <= x+width && Math.abs(line.y - (y+height*.8)) < height;
      }));
      if (!fresh.length) setError(w.empty);
      else setScans(prev => ({ ...prev, [page]: fresh }));
    } catch { if (!c.signal.aborted) setError(w.scanError); }
    finally { clearTimeout(timer); setBusy(''); controller.current = null; }
  };
  type Action = 'pdf' | 'send' | 'sign' | 'png' | 'jpg' | 'original' | 'office' | 'copy';
  const save = async (act: Action) => {
    setMenu(false);
    if (busy) return;
    if (act === 'original') { await deliverFile(original, original.name); return; }
    const overflow = Object.values(working).find(({ page, before, after }) => {
      const s = sheets[page - 1];
      return after.text && (after.x + inkWidth(after, before) > s.width + 1 ||
        after.y + after.size * ((after.text.split('\n').length - 1)*1.22 + .15) > s.height);
    });
    if (overflow) {
      commit(); setPage(overflow.page); setCompare(false); setDraft(overflow.after); setError(t.cut); return;
    }
    commit(); setError(''); setBusy(l.preparing);
    try {
      if (act === 'copy') {
        const rows = visible(sheet, working).filter(line => line.text)
          .sort((a, b) => Math.abs(a.y - b.y) < Math.min(a.size,b.size) / 2 ? a.x - b.x : a.y - b.y);
        const text = rows.map((line, i) => (i ? Math.abs(line.y - rows[i-1].y) < line.size / 2 ? ' ' : '\n' : '') + line.text).join('');
        const copy = await textDocument(file.name, [text]);
        await deliverFile(copy, copy.name);
        return;
      }
      const result = act === 'office' ? await (await import('./office')).officeCopy(file,working,sheets) :
        act === 'png' || act === 'jpg' ? await saveImage(sheet,working,file.name,act) : await savePdf(source,working);
      if (act === 'sign') await onPreview(result);
      else if (act === 'send') onSend(result);
      else {
        await deliverFile(result, result.name);
        if (act === 'pdf' || act === 'office') setSaved(working);
      }
    } catch { setError(l.exportError); }
    finally { setBusy(''); }
  };
  const switchCompare = () => { if (!cut) { commit(); setCompare(v => !v); } };
  const scanPage = !sheet.lines.length;
  return <section className="oz-studio" onKeyDown={e => {
    if (e.key === 'Escape') { setDraft(null); setMenu(false); setAdd(false); setCompare(false); }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); void save('pdf'); }
    if (!draft && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); undo(e.shiftKey ? 1 : -1); }
  }}>
    <link rel="stylesheet" referrerPolicy="no-referrer" href="https://fonts.googleapis.com/css2?family=Arimo:wght@400;700&family=Cousine:wght@400;700&family=Inter:wght@400;700&family=Montserrat:wght@400;700&family=Noto+Sans:wght@400;700&family=Noto+Serif:wght@400;700&family=Open+Sans:wght@400;700&family=PT+Sans:wght@400;700&family=PT+Serif:wght@400;700&family=Roboto:wght@400;700&family=Tinos:wght@400;700&display=swap" />
    <header>
      <button title={t.new} aria-label={l.back} disabled={!!busy} onClick={() => { if (!dirty || confirm(l.unsavedConfirm)) onBack(); }}><ArrowLeft /></button>
      <div className="oz-title"><strong>{file.name}</strong><small>{t.change} · {count}{dirty ? ' • ' + l.unsaved : ''}</small></div>
      <button title={compare ? t.return : t.compare} aria-pressed={compare} disabled={!!busy} onClick={switchCompare}><Eye/><span>{compare ? t.return : w.original}</span></button>
      <button title={l.sign} disabled={!!busy} onClick={() => void save('sign')}><PenLine/><span>{l.sign}</span></button>
      <button title={l.send} disabled={!!busy} onClick={() => void save('send')}><Send/><span>{l.send}</span></button>
      <button className="oz-accent" aria-expanded={menu} title={t.save} disabled={!!busy} onClick={() => setMenu(!menu)}><Download/><span>{t.save}</span><ChevronDown/></button>
      {menu && <><div className="oz-dismiss" onClick={() => setMenu(false)}/><div className="oz-download">
        <button onClick={() => void save('pdf')}><Download/>{t.pdf}</button>
        {native && <button onClick={() => void save('office')}><FileText/>{file.name.split('.').pop()?.toUpperCase()}</button>}
        <button onClick={() => void save('png')}>PNG · {t.current}</button>
        <button onClick={() => void save('jpg')}>JPG · {t.current}</button>
        {!office && lines.length > 0 && <button onClick={() => void save('copy')}>{w.copy} · DOCX · {page}</button>}
        <button onClick={() => void save('original')}><FileText/>{l.original}</button>
        <small>{office ? native ? t.office : t.flat : t.exportNote}</small>
      </div></>}
    </header>
    {!draft && <fieldset disabled={!!busy || compare} className={scanPage ? 'oz-actions oz-photo' : 'oz-actions'}>
      <button title={l.undo} disabled={!at && !modified} onClick={() => undo(-1)}><Undo2/></button>
      <button title={l.redo} disabled={modified || at+1 === history.length} onClick={() => undo(1)}><Redo2/></button>
      <i/>
      <button aria-pressed={!add} onClick={() => { setAdd(false); if (!draft && lines.length) select(lines[0]); }} disabled={!lines.length}><Type/>{w.edit}</button>
      <button aria-pressed={add} onClick={() => { commit(); setAdd(!add); }}><span>＋</span>{w.add}</button>
      {!scans[page] && <>
        <i/><button className={scanPage ? 'oz-accent' : ''} onClick={() => void scan()}><ScanText/>{t.scan}</button>
        <select value={lang} aria-label={w.languages} onChange={e => setLang(e.target.value)}>
          <option value="kaz+rus">ҚАЗ + РУС</option><option value="kaz">Қазақша</option><option value="rus">Русский</option>
          <option value="eng">English</option><option value="kaz+rus+eng">ҚАЗ + РУС + ENG</option>
        </select>
      </>}
    </fieldset>}
    {draft && <div className="oz-actions oz-format" onMouseDown={e => { if ((e.target as Element).closest('button')) e.preventDefault(); }}>
      <button className="oz-accent" title={w.apply} disabled={!!cut} onClick={() => commit()}><Check/>{t.finish}</button>
      <button title={w.cancel} onClick={() => setDraft(null)}><X/></button>
      <select aria-label={l.font} value={draft.font} onChange={e => edit({font:e.target.value})}>{fonts.map(f => <option key={f} style={{fontFamily:f}}>{f}</option>)}</select>
      <select aria-label={l.size} value={amount} onChange={e => edit({size:+e.target.value*sheet.units})}>{[...new Set([amount,...typeSizes])].sort((a,b)=>+a-+b).map(s => <option key={s}>{s}</option>)}</select>
      <button aria-pressed={draft.bold} title={l.bold} onClick={() => edit({ bold: !draft.bold })}><Bold/></button>
      <button aria-pressed={draft.italic} title={l.italic} onClick={() => edit({ italic: !draft.italic })}><Italic/></button>
      <input type="color" aria-label={l.color} value={draft.color} onChange={e => edit({color:e.target.value})}/>
      <button title={t.remove} onClick={() => commit({...draft, text:''})}><Trash2/></button>
      <i/><button title={t.prev} disabled={!!cut || index<=0} onClick={() => select(lines[index-1])}><ChevronLeft/></button>
      <button title={t.next} disabled={!!cut || index<0 || index+1>=lines.length} onClick={() => select(lines[index+1])}><ChevronRight/></button>
    </div>}
    <div className="oz-note" role={error || cut ? 'alert' : 'status'}>
      {busy ? <><Loader2 className="animate-spin"/>{busy}{controller.current && <button onClick={() => controller.current?.abort()}>{w.cancel}</button>}</> :
      error || (cut ? t.cut : compare ? t.compare : add ? t.add : scanPage ? t.photo : t.hint)}
      {error && <button aria-label={w.cancel} onClick={() => setError('')}><X/></button>}
    </div>
    <div className="oz-view">
      {sheets.length > 1 && <aside aria-label={t.pages}>{sheets.map(s => <button key={s.pageNum} aria-pressed={page === s.pageNum} disabled={!!busy}
        onClick={() => jump(s.pageNum)}><Picture image={s.pageNum === page && !draft ? image : s.canvas} small/>{s.label || s.pageNum}</button>)}</aside>}
      <div ref={display} className="oz-scroll">
        <div className="oz-centre">
          <div ref={paper} className="oz-paper" data-mode={compare ? 'view' : add ? 'add' : 'edit'}
            style={{width:sheet.width*scale, height:sheet.height*scale}} onClick={handleClick}>
            <Picture image={image}/>
            {draft && metrics && <div className="oz-line" onClick={e => e.stopPropagation()}
              style={{left:draft.x*scale, top:(draft.y-metrics.baseline)*scale, width:Math.min((sheet.width-draft.x)*scale,Math.max(52,(inkWidth(draft,originalLine)+draft.size*.8)*scale))}}>
              <textarea ref={area} aria-label={w.text} value={draft.text} rows={Math.max(1,draft.text.split('\n').length)}
                spellCheck={false} wrap="off" autoCapitalize="off" onChange={e => edit({text:e.target.value})}
                onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); if (!cut) commit(); } }}
                style={{fontFamily:draft.font,fontSize:draft.size*scale,fontStyle:draft.italic?'italic':'normal',fontWeight:draft.bold?700:400,
                  color:draft.color, width:(100/metrics.scale)+'%', transform:'scaleX('+metrics.scale+')', height:draft.size*scale*1.22*draft.text.split('\n').length}}/>
              <button title={t.move} aria-label={t.move} className="oz-grip" onPointerDown={e => {
                e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId);
                move.current={x:e.clientX,y:e.clientY,left:draft.x,top:draft.y};
              }} onPointerMove={drag} onLostPointerCapture={() => {move.current=null;}}><Move/></button>
            </div>}
          </div>
        </div>
      </div>
    </div>
    {draft && !draft.text.includes('\n') && draft.size * scale < 14 && <div className="oz-readable">
      <input type="text" aria-label={w.text + ' · ' + l.zoom} value={draft.text} onChange={e => edit({text:e.target.value})}
        onKeyDown={e => { if (e.key === 'Enter' && !cut && !e.nativeEvent.isComposing) commit(); }} />
      <button title={t.finish} disabled={!!cut} onClick={() => commit()}><Check/></button>
    </div>}
    <footer>
      <button title={w.previous} disabled={page===1 || !!busy} onClick={() => jump(page-1)}><ChevronLeft/></button>
      <span>{page} / {sheets.length}</span><button title={w.next} disabled={page===sheets.length || !!busy} onClick={() => jump(page+1)}><ChevronRight/></button>
      <i/><button title={l.zoom+' −'} onClick={() => setZoom(Math.max(.4,zoom-.2))}><ZoomOut/></button>
      <button title={t.fit} onClick={() => setZoom(1)}>{Math.round(zoom*100)}%</button>
      <button title={l.zoom+' +'} onClick={() => setZoom(Math.min(5,zoom+.2))}><ZoomIn/></button>
    </footer>
  </section>;
}
