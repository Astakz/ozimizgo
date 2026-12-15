import { useEffect, useRef, useState } from 'react';
import type { WebViewerInstance } from '@pdftron/webviewer';
import { ArrowDown, ArrowUp, Bold, ChevronLeft, ChevronRight, Italic, Loader2, TextCursorInput, Trash2, Undo2 } from 'lucide-react';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { editorLabels } from '../editor/labels';
import { workspaceLabels, typeSizes } from '../editor/workspaceLabels';
import { addText, editParagraph, packParagraphs, paragraphs, plainText, restyle, textApi, textBoxes, type Box, type Format, type Paragraph } from './textBlocks';

interface Props {
  sdk: WebViewerInstance;
  language: string;
  mode: 'new' | 'edit';
  close: () => void;
  changed: () => void;
}

export function BlockEditor({ sdk, language, mode, close, changed }: Props) {
  const l = editorLabels(language), t = workspaceLabels(language);
  const adding = mode === 'new';
  const [{ boxes, index }] = useState(() => adding ? { boxes: [] as Box[], index: 0 } : textBoxes(sdk));
  const [boxIndex, setBoxIndex] = useState(index);
  const [group, setGroup] = useState(0);
  const [rows, setRows] = useState<Paragraph[]>(adding ? [[{ paragraphIndex: 0, text: '', fontSize: '12' }]] : []);
  const [fonts, setFonts] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [x, setX] = useState(12), [y, setY] = useState(15);
  const [styled, setStyled] = useState(false);
  const original = useRef(rows);
  const target = useRef<Box | null>(null);
  const area = useRef<HTMLTextAreaElement>(null);
  const row = rows[group];
  const value = row ? plainText(row) : '';
  const [caret, setCaret] = useState(0);
  let offset = 0;
  const style = row?.find(span => {
    offset += span.text.length;
    return caret < offset;
  }) || row?.[row.length - 1];
  const modified = adding ? !!value.trim() : rows !== original.current && rows.length > 0;

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => textApi(sdk).getContentEditingFonts()).then(list => {
      if (active && Array.isArray(list)) setFonts([...new Set(list.filter(f => typeof f === 'string' && f))].sort());
    }).catch(() => { /* Retain the original font if the catalog is unavailable. */ });
    return () => { active = false; };
  }, [sdk]);

  useEffect(() => {
    if (adding) return;
    let active = true;
    const box = boxes[boxIndex];
    target.current = null;
    setError(''); setRows([]); setGroup(0); setCaret(0); setStyled(false);
    if (!box) { setError(t.inline); return; }
    void Promise.resolve().then(() => textApi(sdk).getContent(box)).then(details => {
      if (!active) return;
      const groups = paragraphs(details.spanObjects);
      target.current = box;
      original.current = groups;
      setRows(groups);
    }).catch(() => { if (active) setError(t.inline); });
    return () => { active = false; };
  }, [sdk, adding, boxes, boxIndex, t.inline]);

  const update = (parts: Paragraph) => setRows(rows.map((r, i) => i === group ? parts : r));
  const format = (next: Format) => {
    const a = adding ? 0 : area.current?.selectionStart ?? 0;
    const b = adding ? 0 : area.current?.selectionEnd ?? 0;
    setCaret(a);
    update(restyle(row, a, b, next));
    setStyled(true);
    area.current?.focus();
  };
  const move = (offset: number) => {
    const to = group + offset;
    const copy = rows.slice();
    [copy[to], copy[group]] = [copy[group], copy[to]];
    setRows(copy); setGroup(to); setCaret(0);
  };
  const canLeave = () => !modified || window.confirm(l.unsavedConfirm);
  const save = async () => {
    if (!modified || saving) return;
    if (!adding && !rows.some(r => plainText(r).trim()) && !window.confirm(t.remove)) return;
    setSaving(true); setError('');
    try {
      if (adding) await addText(sdk, value, style.fontFamily || '', style.fontSize || '12', x, y);
      else {
        const box = target.current;
        if (!box || !sdk.Core.annotationManager.getAnnotationsList().includes(box)) throw new Error('STALE_BOX');
        const payload = packParagraphs(rows, original.current[0][0].paragraphIndex ?? 0);
        await textApi(sdk).setContent(box, payload, !payload.some(s => s.fontFamily || s.fontSize));
      }
      changed();
      close();
    } catch {
      setError(t.failed);
      setSaving(false);
    }
  };
  const size = String(parseFloat(style?.fontSize || '') || '');
  const family = style?.fontFamily || '';
  const bold = style?.fontWeight === 'bold' || Number(style?.fontWeight) >= 600;
  return <Dialog open onOpenChange={open => { if (!open && !saving && canLeave()) close(); }}>
    <DialogContent className="oz-edit-dialog">
      <DialogTitle>{adding ? t.add : t.edit}</DialogTitle>
      {!adding && boxes.length > 0 && <div className="oz-edit-row">
        <span>{t.block}</span>
        <Button size="icon" variant="ghost" aria-label={t.previous} disabled={saving || !boxIndex} onClick={() => canLeave() && setBoxIndex(boxIndex - 1)}><ChevronLeft /></Button>
        <span>{boxIndex + 1} / {boxes.length}</span>
        <Button size="icon" variant="ghost" aria-label={t.next} disabled={saving || boxIndex + 1 >= boxes.length} onClick={() => canLeave() && setBoxIndex(boxIndex + 1)}><ChevronRight /></Button>
      </div>}
      {row ? <fieldset disabled={saving} className="oz-block-fields">
        {rows.length > 1 && <div className="oz-edit-row">
          <select className="oz-paragraph" value={group} onChange={e => { setGroup(Number(e.target.value)); setCaret(0); }} aria-label={t.paragraph}>
            {rows.map((r, i) => <option key={i} value={i}>{i + 1}. {plainText(r).slice(0, 70)}</option>)}
          </select>
          <Button size="icon" variant="ghost" disabled={!group} onClick={() => move(-1)} title={l.previous} aria-label={l.previous}><ArrowUp /></Button>
          <Button size="icon" variant="ghost" disabled={group === rows.length - 1} onClick={() => move(1)} title={l.next} aria-label={l.next}><ArrowDown /></Button>
        </div>}
        <div className="oz-edit-row">
          <select aria-label={l.font} className="oz-font" value={family} onChange={e => format({ fontFamily: e.target.value })}>
            {!family && <option value="" disabled>{t.keep}</option>}
            {family && !fonts.includes(family) && <option value={family}>{family}</option>}
            {fonts.map(f => <option key={f} style={{ fontFamily: f }} value={f}>{f}</option>)}
          </select>
          <select aria-label={l.size} value={size} onChange={e => format({ fontSize: e.target.value + (!adding && style?.fontSize?.endsWith('px') ? 'px' : '') })}>
            {!typeSizes.includes(size) && <option value={size}>{size || l.size}</option>}
            {typeSizes.map(n => <option key={n}>{n}</option>)}
          </select>
          {!adding && <>
            <Button size="icon" variant="ghost" aria-label={l.bold} title={l.bold} aria-pressed={bold} onMouseDown={e => e.preventDefault()} onClick={() => format({ fontWeight: bold ? 'normal' : 'bold' })}><Bold /></Button>
            <Button size="icon" variant="ghost" aria-label={l.italic} title={l.italic} aria-pressed={style?.fontStyle === 'italic'} onMouseDown={e => e.preventDefault()} onClick={() => format({ fontStyle: style?.fontStyle === 'italic' ? 'normal' : 'italic' })}><Italic /></Button>
            <input type="color" aria-label={l.color} title={l.color} value={/^#[0-9a-f]{6}$/i.test(style?.color || '') ? style?.color : '#000000'} onChange={e => format({ color: e.target.value })} />
          </>}
        </div>
        <textarea key={group} ref={area} aria-label={t.text} autoFocus rows={5} value={value}
          onSelect={e => setCaret(e.currentTarget.selectionStart)}
          onChange={e => update(editParagraph(row, e.target.value))}
          style={row.length === 1 ? { fontFamily: family || undefined, fontStyle: style?.fontStyle, fontWeight: style?.fontWeight, fontSize: Math.min(26, Math.max(16, Number(size) || 16)) } : undefined} />
        {!adding && value && (styled || row.length > 1) && <div className="oz-format-preview" role="group" aria-label={t.styling}>
          {row.map((span, i) => <span key={i} style={{
            fontFamily: span.fontFamily, fontWeight: span.fontWeight, fontStyle: span.fontStyle,
            color: span.color, fontSize: Math.min(36, Math.max(11, parseFloat(span.fontSize || '') || 16)),
          }}>{span.text}</span>)}
        </div>}
        <div className="oz-edit-row">
          <Button variant="ghost" size="sm" onClick={() => { area.current?.focus(); area.current?.setSelectionRange(value.length, value.length); }}><TextCursorInput />{t.end}</Button>
          <Button variant="ghost" size="sm" title={t.reset} aria-label={t.reset} onClick={() => { setRows(original.current); setStyled(false); setGroup(0); setCaret(0); }}><Undo2 />{t.reset}</Button>
          <Button variant="ghost" size="icon" title={t.clear} aria-label={t.clear} onClick={() => update(editParagraph(row, ''))}><Trash2 /></Button>
        </div>
        {adding && <div className="oz-edit-row" role="group" aria-label={t.position}>
          <label>X · {x}% <input type="range" min={1} max={88} value={x} onChange={e => setX(+e.target.value)} /></label>
          <label>Y · {y}% <input type="range" min={1} max={88} value={y} onChange={e => setY(+e.target.value)} /></label>
        </div>}
        <p>{adding ? t.move : t.review}</p>
      </fieldset> : !error && <p role="status">{l.loading}</p>}
      {error && <p role="alert">{error}</p>}
      <div className="oz-edit-row oz-edit-end">
        <Button variant="outline" disabled={saving} onClick={() => canLeave() && close()}>{t.cancel}</Button>
        <Button disabled={saving || !modified} onClick={() => void save()}>{saving && <Loader2 className="animate-spin" />}{t.apply}</Button>
      </div>
    </DialogContent>
  </Dialog>;
}
