import { useEffect, useLayoutEffect, useMemo, useRef, useState, type MouseEvent, type PointerEvent } from 'react';
import { ArrowLeft, Copy, Bold, Check, ChevronDown, ChevronLeft, ChevronRight, Download, Eye, FileText, Italic, Loader2, Move, PenLine, Redo2, ScanText, Send, Trash2, Type, Undo2, X, ZoomIn, ZoomOut } from 'lucide-react';
import { deliverFile } from '@/utils/editorDownload';
import { editorLabels } from '../editor/labels';
import { documentFonts, typeSizes, workspaceLabels } from '../editor/workspaceLabels';
import { textDocument } from '../editor/textCopy';
import { WordPage } from './WordPage';
import { studioLabels } from './labels';
import { saveImage, savePdf } from './export';
import { recogniseWords } from './scan';
import { box, canSaveOffice, defaults, inkWidth, makeCanvas, originalScale, paint, revise, setFont, visible, type Changes, type Line, type Sheet, type Source } from './model';
import { SignatureModal } from '../sign/SignatureModal';
import { signLabels } from '../sign/labels';
import { PlacedSignature } from '../documents/PlacedSignature';
import { constrain, place, type PlacedSig } from '../documents/placement';
import type { SignatureResult } from '@/utils/signatureDraw';
import './studio.css';

interface Props {
  source: Source;
  original: File;
  language: string;
  startPage: number;
  onBack: () => void;
  initialSignatures?: PlacedSig[];
  showSigning?: boolean;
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

export function Studio({ showSigning=true, source, original, language, startPage, onBack, onSend, initialSignatures = [] }: Props) {
  const { sheets, file } = source;
  const t = studioLabels(language), l = editorLabels(language), w = workspaceLabels(language);
  const [page, setPage] = useState(clamp(startPage, 1, sheets.length));
  const ink = signLabels(language);
  const [history, setHistory] = useState([{ edits: empty, signatures: initialSignatures }]), [at, setAt] = useState(0);
  const [saved, setSaved] = useState(history[0]);
  const [signOpen, setSignOpen] = useState(false);
  const [selected, setSelected] = useState<string>();
  const [scans, setScans] = useState<Record<number,Line[]>>({});
  const raw = sheets[page - 1];
  const sheet: Sheet = useMemo(() => scans[page] ?
    { ...raw, lines: [...raw.lines, ...scans[page]] } : raw, [raw, scans, page]);
  const { edits, signatures } = history[at];
  const active = signatures.find(s => s.id === selected && s.pageNum === page);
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
  const count = Object.keys(working).length + signatures.length;
  const dirty = (working !== saved.edits || signatures !== saved.signatures) && (count > 0 || Object.keys(saved.edits).length > 0 || saved.signatures.length > 0);
  const native = !signatures.length && office && canSaveOffice(working) && !Object.values(working).some(c => c.after.kind !== 'word' && c.after.text.includes('\n'));
  const scale = Math.min(space, Math.max(700, sheet.width / sheet.units * 1.4), 1150) * zoom / sheet.width;
  const word = !!raw.wordRows && raw.lines.length > 0 &&
    (raw.lines.some(line => line.text.trim()) || !raw.sourceElement?.querySelector('img'));
  const [wordTools,setWordTools] = useState<HTMLDivElement | null>(null);
  const [wordOverflow, setWordOverflow] = useState(false);
  const extras = word && !compare && Object.values(edits).some(c => c.page === page && c.after.kind !== 'word');
  const metrics = draft && draft.kind !== 'word' && fieldMetrics(draft, originalLine);
  const index = lines.findIndex(line => line.id === draft?.id);
  const cut = word && wordOverflow || modified && draft && draft.kind !== 'word' && draft.text && (draft.x + inkWidth(draft, originalLine) > sheet.width + 1 ||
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
  // Selecting a line must not replace its real glyphs with a system font.
  const editingId = draft && draft.kind !== 'word' && modified ? draft.id : undefined;
  useLayoutEffect(() => {
    let current = true;
    if (compare || (word && !extras)) setImage(raw.canvas);
    else {
      const original = sheet.lines.find(line => line.id === editingId);
      const pending = original ? { ...edits, [original.id]: { before: original, after: original, page } } : edits;
      void paint(sheet, pending, editingId, word).then(result => { if (current) setImage(result); })
        .catch(() => { if (current) { setDraft(null); setError(l.importError); } });
    }
    return () => { current = false; };
    // Typing updates the textarea only. The backing page depends on the selection, not each letter.
  }, [raw, page, edits, compare, editingId, sheet, l.importError, word, extras]);

  // Re-render only the visible page at high zoom. The print/export coordinate
  // system stays unchanged even when a long file uses small overview canvases.
  const detailed = raw.detail && !editingId && (compare || !Object.values(edits).some(e => e.page === page));
  const detailWidth = Math.ceil(raw.width * scale * Math.min(2, window.devicePixelRatio || 1));
  const [detail, setDetail] = useState<{sheet:Sheet; canvas:HTMLCanvasElement}>();
  useEffect(() => {
    setDetail(undefined);
    if (!detailed || !raw.detail || detailWidth <= raw.width * 1.05) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      void raw.detail!(detailWidth, controller.signal).then(canvas => {
        if (!controller.signal.aborted) setDetail({sheet:raw,canvas});
      }).catch(() => { /* retain the original overview */ });
    }, 130);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [detailed, raw, detailWidth]);
  useLayoutEffect(() => {
    const el = area.current;
    if (el) {
      el.focus({ preventScroll: true });
      el.setSelectionRange(caret.current, caret.current);
      const frame = display.current!.getBoundingClientRect(), rect = el.getBoundingClientRect();
      if (rect.bottom > frame.bottom - 4 || rect.top < frame.top + 30) el.scrollIntoView({ block:'center', inline:'nearest' });
    }
  }, [draft?.id]);
  const record = (next:typeof saved, group = false) => {
    const merge = group && at > 0 && at === history.length-1 && history[at].edits !== saved.edits &&
      history[at].signatures === history[at-1].signatures;
    const list = [...history.slice(0,merge ? at : at+1),next].slice(-100);
    setHistory(list); setAt(list.length - 1);
  };
  const commit = (line = draft) => {
    setSelected(undefined);
    if (line && (modified || line !== draft)) {
      const next = line === draft ? working : revise(edits, sheet, line);
      record({ edits: next, signatures });
    }
    setDraft(null); setAdd(false);
  };
  const startSigning = () => {
    if (cut) { setError(t.cut); return; }
    commit(); setCompare(false); setError(''); setSignOpen(true);
  };
  const addSignature = (value:SignatureResult|string) => {
    setSignOpen(false);
    if (typeof value === 'string') return;
    const rect = paper.current!.getBoundingClientRect(), view = display.current!.getBoundingClientRect();
    const cx = (Math.max(rect.left,view.left)+Math.min(rect.right,view.right))/2;
    const cy = (Math.max(rect.top,view.top)+Math.min(rect.bottom,view.bottom))/2;
    const sig = place(value, sheet, (cx-rect.left)/scale, (cy-rect.top)/scale);
    record({edits,signatures:[...signatures,sig]}); setSelected(sig.id);
  };
  const remove = (id:string) => {
    record({edits,signatures:signatures.filter(s=>s.id!==id)}); setSelected(undefined);
  };
  const duplicate = (s:PlacedSig) => {
    const next = constrain({...s,id:crypto.randomUUID(),x:s.x+18/scale,y:s.y+(s.y+s.h*2<sheet.height?1:-1)*s.h},sheet);
    record({edits,signatures:[...signatures,next]}); setSelected(next.id);
  };
  const jump = (p: number) => {
    if (cut) { setError(t.cut); return; }
    commit(); setPage(clamp(p, 1, sheets.length)); setError('');
    display.current?.scrollTo(0, 0);
  };
  const undo = (step: number) => {
    setDraft(null); setAdd(false);
    setSelected(undefined);
    if (!modified || step > 0) setAt(clamp(at + step, 0, history.length-1));
  };
  const select = (line: Line, offset = line.text.length) => {
    commit(); caret.current = offset; setDraft(line); setError('');
  };
  const edit = (next: Partial<Line>) => { setError(''); if (draft) setDraft({ ...draft, ...next }); };
  const handleClick = (e: MouseEvent<HTMLDivElement>) => {
    if (busy || compare || !paper.current?.contains(e.target as Node)) return;
    if (active) { setSelected(undefined); return; }
    if (cut) { setError(t.cut); return; }
    const rect = paper.current!.getBoundingClientRect();
    const x = (e.clientX - rect.left)/scale, y = (e.clientY - rect.top)/scale;
    if (add) {
      const size = 14 * sheet.units;
      select({ ...defaults, kind: 'new', id: crypto.randomUUID(), text: '', size, width: 0,
        x: clamp(x,0,sheet.width-size), y: clamp(y + size*.34, size, sheet.height - size*.25) });
      return;
    }
    // Word uses the browser's live caret and wrapping, never the old row boxes.
    const candidates = lines.filter(line => line.kind !== 'word').map(line => {
      const current = edits[line.id];
      const [left, top, width, height] = current ?
        [line.x,line.y-line.size*.9,inkWidth(line,current.before),line.size*1.22*line.text.split('\n').length] : box(line);
      const dx = Math.max(0,left-x,x-left-width), dy = Math.max(0,top-y,y-top-height);
      return { line, dist: dx*dx + dy*dy, mid: Math.abs(top+height/2-y) };
    }).filter(hit => hit.dist <= (4/scale)**2).sort((a,b) => a.dist-b.dist || a.mid-b.mid);
    const line = candidates[0]?.line;
    if (!line) {
      if (word && !draft) return;
      commit(); return;
    }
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
    edit({ x: clamp(d.left + (e.clientX-d.x)/scale, 0, sheet.width - (draft.kind === 'word' ? draft.width : inkWidth(draft,originalLine))),
      y: clamp(d.top + (e.clientY-d.y)/scale, draft.size, sheet.height - draft.size*.25) });
  };
  const grip = draft && <button title={t.move} aria-label={t.move}
    className="oz-grip"  onPointerDown={e => {
      e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId);
      move.current={x:e.clientX,y:e.clientY,left:draft.x,top:draft.y};
    }} onPointerMove={drag} onLostPointerCapture={() => {move.current=null;}}><Move/></button>;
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
  type Action = 'pdf' | 'send' | 'png' | 'jpg' | 'original' | 'office' | 'copy';
  const save = async (act: Action) => {
    setMenu(false);
    if (busy) return;
    const sameImage = act === 'jpg' ? /\.jpe?g$/i.test(original.name) : act === 'png' && /\.png$/i.test(original.name);
    if (act === 'original' || (sameImage && !count)) { await deliverFile(original, original.name); return; }
    if (word && wordOverflow && act !== 'office') { setError(t.cut); return; }
    const overflow = Object.values(working).find(({ page, before, after }) => {
      const s = sheets[page - 1];
      return after.kind !== 'word' && after.text && (after.x + inkWidth(after, before) > s.width + 1 ||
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
        act === 'png' || act === 'jpg' ? await saveImage(sheet,working,file.name,act,signatures) : await savePdf(source,working,signatures);
      if (act === 'send') onSend(result);
      else {
        await deliverFile(result, result.name);
        if (act === 'pdf' || act === 'office') setSaved({edits:working,signatures});
      }
    } catch (err) { setError(err instanceof Error && err.message === 'WORD_OVERFLOW' ? t.cut : l.exportError); }
    finally { setBusy(''); }
  };
  const switchCompare = () => { if (!cut) { commit(); setCompare(v => !v); } };
  const scanPage = !sheet.lines.length || (!!raw.wordRows && !word && !scans[page]);
  const missingFormula = sheets.some(s => s.missingFormula);
  return <section className="oz-studio" onKeyDown={e => {
    if (signOpen || busy) return;
    if (e.key === 'Escape') { setSelected(undefined); setDraft(null); setMenu(false); setAdd(false); setCompare(false); }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); void save('pdf'); }
    if (!draft && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); undo(e.shiftKey ? 1 : -1); }
  }}>
    <SignatureModal open={signOpen} onClose={()=>setSignOpen(false)} onSave={addSignature}/>
    <link rel="stylesheet" referrerPolicy="no-referrer" href="https://fonts.googleapis.com/css2?family=Arimo:wght@400;700&family=Cousine:wght@400;700&family=Inter:wght@400;700&family=Montserrat:wght@400;700&family=Noto+Sans:wght@400;700&family=Noto+Serif:wght@400;700&family=Open+Sans:wght@400;700&family=PT+Sans:wght@400;700&family=PT+Serif:wght@400;700&family=Roboto:wght@400;700&family=Tinos:wght@400;700&display=swap" />
    <header>
      <button title={t.new} aria-label={l.back} disabled={!!busy} onClick={() => { if (!dirty || confirm(l.unsavedConfirm)) onBack(); }}><ArrowLeft /></button>
      <div className="oz-title"><strong>{original.name}</strong><small>{count ? t.change+' · '+count : ink.original}{dirty ? ' • ' + l.unsaved : ''}</small></div>
      <button title={compare ? t.return : t.compare} aria-pressed={compare} disabled={!!busy} onClick={switchCompare}><Eye/><span>{compare ? t.return : w.original}</span></button>
      <button className="oz-sign-action" title={l.sign} disabled={!!busy} onClick={startSigning}><PenLine/><span>{ink.sign}</span></button>
      {showSigning && <button aria-label={l.send} title={l.send} disabled={!!busy} onClick={() => void save('send')}><Send/><span>{l.send}</span></button>}
      <button className="oz-accent" aria-label={t.save} aria-expanded={menu} title={t.save} disabled={!!busy} onClick={() => setMenu(!menu)}><Download/><span>{t.save}</span><ChevronDown/></button>
      {menu && <><div className="oz-dismiss" onClick={() => setMenu(false)}/><div className="oz-download">
        <button onClick={() => void save('pdf')}><Download/>{signatures.length ? ink.signed : t.pdf}</button>
        {native && <button onClick={() => void save('office')}><FileText/>{file.name.split('.').pop()?.toUpperCase()}</button>}
        <button onClick={() => void save('png')}>PNG · {t.current}</button>
        <button onClick={() => void save('jpg')}>JPG · {t.current}</button>
        {!signatures.length && !office && lines.length > 0 && <button onClick={() => void save('copy')}>{w.copy} · DOCX · {page}</button>}
        <button onClick={() => void save('original')}><FileText/>{l.original}</button>
        {missingFormula && <small role="alert">{t.missing}</small>}
        <small>{signatures.length ? ink.note : office ? native ? t.office : t.flat : t.exportNote}</small>
      </div></>}
    </header>
    {!draft && <fieldset onMouseDown={e=>{if(word && (e.target as Element).closest('button'))e.preventDefault()}} disabled={!!busy || compare} className={scanPage ? 'oz-actions oz-photo' : 'oz-actions'}>
      <button title={l.undo} disabled={!at && !modified} onClick={() => undo(-1)}><Undo2/></button>
      <button title={l.redo} disabled={modified || at+1 === history.length} onClick={() => undo(1)}><Redo2/></button>
      <i/>
      {active ? <div className="oz-ink-ops">
        <button title={ink.duplicate} onClick={()=>duplicate(active)}><Copy/><span>{ink.duplicate}</span></button>
        <button title={ink.remove} onClick={()=>remove(active.id)}><Trash2/><span>{ink.remove}</span></button>
        <button className="oz-accent" onClick={()=>setSelected(undefined)}><Check/>{t.finish}</button>
      </div> : <>
      {word ? <div className="oz-word-tools" ref={setWordTools} onMouseDown={e=>{if ((e.target as Element).closest('button')) e.preventDefault();}}/> :
      <button aria-pressed={!add} onClick={() => { setAdd(false); if (!draft && lines.length) select(lines[0]); }} disabled={!lines.length}><Type/>{w.edit}</button>}
      <button aria-pressed={add} onClick={() => { commit(); setAdd(!add); }}><span>＋</span>{w.add}</button>
      {!word && !scans[page] && <>
        <i/><button className={scanPage ? 'oz-accent' : ''} onClick={() => void scan()}><ScanText/>{t.scan}</button>
        <select value={lang} aria-label={w.languages} onChange={e => setLang(e.target.value)}>
          <option value="kaz+rus">ҚАЗ + РУС</option><option value="kaz">Қазақша</option><option value="rus">Русский</option>
          <option value="eng">English</option><option value="kaz+rus+eng">ҚАЗ + РУС + ENG</option>
        </select>
      </>}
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
      <button title={t.remove} onClick={()=>commit({...draft,text:''})}><Trash2/></button>
      <i/><button title={t.prev} disabled={!!cut || index<=0} onClick={() => select(lines[index-1])}><ChevronLeft/></button>
      <button title={t.next} disabled={!!cut || index<0 || index+1>=lines.length} onClick={() => select(lines[index+1])}><ChevronRight/></button>
    </div>}
    <div className="oz-studio-note" role={error || cut ? 'alert' : 'status'}>
      {busy ? <><Loader2 className="animate-spin"/>{busy}{controller.current && <button onClick={() => controller.current?.abort()}>{w.cancel}</button>}</> :
      error || (cut ? t.cut : compare ? t.compare : active ? ink.move : missingFormula ? t.missing : add ? t.add : scanPage ? t.photo : word ? t.wordHint : t.hint)}
      {error && <button aria-label={w.cancel} onClick={() => setError('')}><X/></button>}
    </div>
    <div className="oz-view">
      {sheets.length > 1 && <aside aria-label={t.pages}>{sheets.map(s => <button key={s.pageNum} aria-pressed={page === s.pageNum} disabled={!!busy}
        onClick={() => jump(s.pageNum)}><Picture image={s.pageNum === page && !draft && !word ? image : s.canvas} small/>{s.label || s.pageNum}{!compare && signatures.some(sig=>sig.pageNum===s.pageNum) && <PenLine className="oz-signed-mark"/>}</button>)}</aside>}
      <div ref={display} className="oz-scroll">
        <div className="oz-centre">
          <div ref={paper} className="oz-paper" data-mode={compare ? 'view' : add ? 'add' : 'edit'}
            style={{width:sheet.width*scale, height:sheet.height*scale}} onClick={handleClick}>
            {word ? <>
              <WordPage key={page} sheet={sheet} changes={compare ? empty : edits} scale={scale} label={w.text}
                tools={wordTools} language={language} disabled={!!busy || compare || add || !!active || !!draft}
                onEdit={(changes,group)=>{setError('');record({edits:changes,signatures},group)}}
                undo={undo} setOverflow={setWordOverflow}/>
              {extras && image !== raw.canvas && <Picture image={image}/>}
            </> : <Picture image={detailed && detail?.sheet === raw ? detail.canvas : image}/>}
            {!compare && signatures.filter(s=>s.pageNum===page).map(sig=>
              <PlacedSignature key={sig.id} sig={sig} page={sheet} selected={selected===sig.id} disabled={!!busy || !!draft}
                dispScale={scale} onSelect={()=>{setSelected(sig.id);setAdd(false)}}
                onChange={next=>record({edits,signatures:signatures.map(s=>s.id===next.id?next:s)})}
                onRemove={()=>remove(sig.id)} />)}
            {draft && metrics && <div className="oz-line" onClick={e => e.stopPropagation()}
              style={{left:draft.x*scale, top:(draft.y-metrics.baseline)*scale, width:Math.min((sheet.width-draft.x)*scale,Math.max(52,(inkWidth(draft,originalLine)+draft.size*.8)*scale))}}>
              <textarea ref={area} aria-label={w.text} value={draft.text} rows={Math.max(1,draft.text.split('\n').length)}
                spellCheck={false} wrap="off" autoCapitalize="off" onChange={e => edit({text:e.target.value})}
                onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); if (!cut) commit(); } }}
                style={{fontFamily:draft.font,fontSize:draft.size*scale,fontStyle:draft.italic?'italic':'normal',fontWeight:draft.bold?700:400,
                  color:modified ? draft.color : 'transparent', width:(100/metrics.scale)+'%', transform:'scaleX('+metrics.scale+')', height:draft.size*scale*1.22*draft.text.split('\n').length}}/>
              {grip}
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
