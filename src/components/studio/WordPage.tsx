import { type KeyboardEvent, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  Bold,
  Italic,
  Move,
  Underline,
} from 'lucide-react';
import { editorLabels } from '../editor/labels';
import { documentFonts, typeSizes } from '../editor/workspaceLabels';
import { studioLabels } from './labels';
import type { Changes, Ink, Line, Sheet } from './model';
import {
  caret,
  changeText,
  collapsed,
  deletion,
  inkAt,
  type SelectionRange,
  styleRange,
  writeLines,
} from './wordEdit';
import { exceedsPage, layoutEdits } from './wordFlow';
import { readRange, restoreRange } from './wordSelection';

interface Props {
  sheet: Sheet;
  changes: Changes;
  scale: number;
  disabled: boolean;
  label: string;
  language: string;
  tools: HTMLDivElement | null;
  onEdit: (changes: Changes, group: boolean) => void;
  undo: (direction: number) => void;
  setOverflow: (value: boolean) => void;
}

export function WordPage(
  { sheet, changes, scale, disabled, label, language, tools, onEdit, undo, setOverflow }: Props,
) {
  const root = useRef<HTMLDivElement>(null);
  const surface = useRef<HTMLElement>();
  const displayed = useRef<Line[]>();
  const lines = sheet.lines.map((l) => changes[l.id]?.after ?? l);
  const [selection, setSelection] = useState(() =>
    caret(Math.max(0, lines.findIndex((l) => l.text.trim())), 0)
  );
  const [typing, setTyping] = useState<Ink>({});
  const positions = useRef(new WeakMap<Changes, SelectionRange>());
  const next = useRef<SelectionRange>();
  const lastKey = useRef({ mode: '', time: 0 });
  const composing = useRef<SelectionRange>();
  const move = useRef<{ x: number; y: number; line: Line }>();
  const l = editorLabels(language), t = studioLabels(language);
  const current = lines[selection.start.index] ?? lines[0];
  const format = { ...current, ...inkAt(current, selection.start.offset), ...typing };

  useLayoutEffect(() => {
    const host = root.current!;
    host.replaceChildren(sheet.sourceElement!.cloneNode(true));
    const section = host.querySelector('section')!;
    surface.current = section;
    displayed.current = undefined;
    section.setAttribute('contenteditable', 'true');
    section.setAttribute('role', 'textbox');
    section.setAttribute('aria-multiline', 'true');
    section.setAttribute('aria-label', label);
    const observer = new ResizeObserver(() => setOverflow(exceedsPage(section, sheet.height)));
    observer.observe(section);
    return () => {
      observer.disconnect();
      host.replaceChildren();
    };
  }, [sheet, label, setOverflow]);

  // Keep one focus/selection host, even when edits span styles or paragraphs.
  // Only clean renderer nodes are used for saving, never pasted markup.
  function draw() {
    const section = surface.current!;
    // Fast path for typing. Leave unrelated content (especially large
    // embedded images) mounted when only a single text node changed.
    const prior = displayed.current;
    displayed.current = lines;
    if (prior && !composing.current) {
      const changed = lines.filter((line, i) => line !== prior[i]);
      if (changed.length === 1) {
        const line = changed[0], old = prior[lines.indexOf(line)];
        if (
          old.text && line.text && !line.pieces && !old.pieces &&
          !/[\n\r]/.test(old.text + line.text) && old.align === line.align && old.joined === line.joined &&
          old.x === line.x && old.y === line.y && old.text !== line.text
        ) {
          const el = section.querySelector('[data-oz-run="' + line.id + '"]');
          if (
            el?.childNodes.length === 1 && el.firstChild instanceof Text && el.firstChild.data === old.text
          ) {
            el.firstChild.data = line.text;
            setOverflow(exceedsPage(section, sheet.height));
            return;
          }
        }
      }
    }
    const fresh = sheet.sourceElement!.querySelector('section')!.cloneNode(true) as HTMLElement;
    layoutEdits(fresh, sheet, changes);
    fresh.querySelectorAll('a').forEach((a) => a.removeAttribute('href'));
    section.replaceChildren(...Array.from(fresh.childNodes));
    section.closest('.oz-word-viewport')!.scrollTop = 0;
    setOverflow(exceedsPage(section, sheet.height));
  }
  useLayoutEffect(() => {
    draw();
    const section = surface.current!;
    const wanted = next.current ??
      (document.activeElement === section ? positions.current.get(changes) : undefined);
    next.current = undefined;
    if (wanted && !disabled) restoreRange(section, lines, wanted);
    // Changing selection, scrolling and zooming must not rebuild the text.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sheet, label, changes]);
  useLayoutEffect(() => {
    root.current!.inert = disabled;
  }, [disabled]);

  function remember(r: SelectionRange) {
    if (JSON.stringify(selection) !== JSON.stringify(r)) {
      setSelection(r);
      setTyping({});
      lastKey.current.mode = '';
    }
  }
  const range = () => readRange(surface.current!, lines) ?? selection;
  function apply(updated: Line[], before: SelectionRange, after: SelectionRange, mode = '') {
    if (disabled || !updated.length) return;
    const result = writeLines(sheet, changes, updated);
    positions.current.set(changes, before);
    positions.current.set(result, after);
    next.current = after;
    setSelection(after);
    const time = performance.now();
    const group = !!mode && lastKey.current.mode === mode && time - lastKey.current.time < 900;
    lastKey.current = { mode, time };
    onEdit(result, group);
  }
  function replace(r: SelectionRange, text: string, mode = '') {
    const result = changeText(lines, r, text, typing);
    apply(result.next, r, result.selection, mode);
  }
  function remove(back: boolean, selected = range()) {
    const r = collapsed(selected) ? deletion(lines, selected.start, back) : selected;
    if (!r) return;
    const result = changeText(lines, r, '');
    apply(result.next, selected, result.selection, collapsed(selected) ? back ? 'back' : 'delete' : '');
  }
  function style(patch: Ink) {
    const r = range();
    if (collapsed(r)) {
      setTyping({ ...typing, ...patch });
      restoreRange(surface.current!, lines, r);
    } else apply(styleRange(lines, r, patch), r, r);
  }
  function history(direction: number) {
    lastKey.current.mode = '';
    setTyping({});
    undo(direction);
  }
  function key(e: KeyboardEvent) {
    if (disabled || e.nativeEvent.isComposing || composing.current) return;
    const cmd = e.metaKey || e.ctrlKey;
    // Keep Ctrl+Z/B/I working on Kazakh and Russian layouts.
    const k = cmd && /^Key[A-Z]$/.test(e.code) ? e.code.slice(3).toLowerCase() : e.key.toLowerCase();
    if (cmd && ['z', 'y', 'b', 'i', 'u', 'a'].includes(k)) {
      e.preventDefault();
      e.stopPropagation();
      if (k === 'a') {
        const end = lines.length - 1;
        const r = { start: { index: 0, offset: 0 }, end: { index: end, offset: lines[end].text.length } };
        restoreRange(surface.current!, lines, r);
        remember(r);
      } else if (k === 'z' || k === 'y') history(e.shiftKey || k === 'y' ? 1 : -1);
      else if (k === 'b') style({ bold: !format.bold });
      else if (k === 'i') style({ italic: !format.italic });
      else style({ underline: !format.underline });
      return;
    }
    if (k === 'enter') {
      e.preventDefault();
      replace(range(), e.shiftKey ? '\r' : '\n');
    }
    if (!cmd && !e.altKey && (k === 'backspace' || k === 'delete')) {
      e.preventDefault();
      remove(k === 'backspace');
    }
    if (k === 'escape') surface.current?.blur();
  }
  useLayoutEffect(() => {
    const section = surface.current!;
    const changed = () => {
      if (composing.current || disabled) return;
      const r = readRange(section, lines);
      if (r) remember(r);
    };
    const input = (e: InputEvent) => {
      if (e.isComposing || composing.current) return;
      if (e.cancelable) e.preventDefault();
      else displayed.current = undefined;
      if (disabled) return;
      const kind = e.inputType;
      const r = readRange(section, lines, e.getTargetRanges?.()[0]) ?? range();
      if (kind === 'insertText' || kind === 'insertReplacementText' || kind === 'insertFromPaste') {
        const text = e.data ?? e.dataTransfer?.getData('text/plain');
        if (text != null) replace(r, text, collapsed(r) && !text.match(/\s/) ? 'type' : '');
      } else if (kind === 'insertParagraph' || kind === 'insertLineBreak') {
        replace(r, kind === 'insertParagraph' ? '\n' : '\r');
      } else if (kind.startsWith('delete')) remove(!kind.includes('Forward'), r);
      else if (kind === 'historyUndo' || kind === 'historyRedo') history(kind === 'historyUndo' ? -1 : 1);
      else if (kind === 'formatBold') style({ bold: !format.bold });
      else if (kind === 'formatItalic') style({ italic: !format.italic });
      else if (kind === 'formatUnderline') style({ underline: !format.underline });
    };
    section.addEventListener('beforeinput', input);
    document.addEventListener('selectionchange', changed);
    return () => {
      section.removeEventListener('beforeinput', input);
      document.removeEventListener('selectionchange', changed);
    };
  });
  const amount = String(Math.round(format.size / sheet.units * 10) / 10);
  return (
    <div className='oz-word-viewport'>
      {tools && createPortal(
        <>
          <select aria-label={l.font} value={format.font} onChange={(e) => style({ font: e.target.value })}>
            {[...new Set([format.font, ...documentFonts])].map((f) => (
              <option key={f} style={{ fontFamily: f }}>{f}</option>
            ))}
          </select>
          <select
            aria-label={l.size}
            value={amount}
            onChange={(e) => style({ size: +e.target.value * sheet.units })}
          >
            {[...new Set([amount, ...typeSizes])].sort((a, b) => +a - +b).map((f) => (
              <option key={f}>{f}</option>
            ))}
          </select>
          {([['bold', Bold], ['italic', Italic], ['underline', Underline]] as const).map(([name, Icon]) => (
            <button
              key={name}
              aria-label={l[name]}
              title={l[name]}
              aria-pressed={!!format[name]}
              onClick={() => style({ [name]: !format[name] })}
            >
              <Icon />
            </button>
          ))}
          <input
            type='color'
            aria-label={l.color}
            value={format.color}
            onChange={(e) => style({ color: e.target.value })}
          />
          <i />
          {([['left', AlignLeft], ['center', AlignCenter], ['right', AlignRight], [
            'justify',
            AlignJustify,
          ]] as const).map(([align, Icon]) => (
            <button
              key={align}
              aria-label={l[align]}
              title={l[align]}
              aria-pressed={format.align === align}
              onClick={() => {
                const r = range();
                const first = lines[r.start.index].block!, last = lines[r.end.index].block!;
                apply(
                  lines.filter((x) => x.block! >= first && x.block! <= last).map((x) => ({ ...x, align })),
                  r,
                  r,
                );
              }}
            >
              <Icon />
            </button>
          ))}
          <i />
          <button
            title={t.move}
            aria-label={t.move}
            className='oz-word-grip'
            onPointerDown={(e) => {
              e.preventDefault();
              e.currentTarget.setPointerCapture(e.pointerId);
              move.current = { x: e.clientX, y: e.clientY, line: current };
            }}
            onPointerMove={(e) => {
              const d = move.current;
              if (!d) return;
              const x = Math.max(
                0,
                Math.min(sheet.width - d.line.width, d.line.x + (e.clientX - d.x) / scale),
              );
              const y = Math.max(
                d.line.size,
                Math.min(sheet.height - d.line.size * .25, d.line.y + (e.clientY - d.y) / scale),
              );
              apply([{ ...d.line, x, y }], selection, selection, 'move');
            }}
            onLostPointerCapture={() => {
              move.current = undefined;
              lastKey.current.mode = '';
            }}
          >
            <Move />
          </button>
        </>,
        tools,
      )}
      <div
        ref={root}
        className='oz-word'
        spellCheck={false}
        autoCapitalize='off'
        style={{ width: sheet.width / 2, transform: 'scale(' + scale * 2 + ')' }}
        onKeyDown={key}
        onCompositionStart={() => {
          displayed.current = undefined;
          composing.current = range();
        }}
        onCompositionEnd={(e) => {
          const r = composing.current;
          composing.current = undefined;
          if (r && e.data) replace(r, e.data);
          else if (r) {
            draw();
            restoreRange(surface.current!, lines, r);
          }
        }}
        onPaste={(e) => {
          e.preventDefault();
          const text = e.clipboardData.getData('text/plain');
          if (text) replace(range(), text.replace(/\r\n?/g, '\n'));
        }}
        onCut={(e) => {
          e.preventDefault();
          const r = range();
          if (collapsed(r)) return;
          e.clipboardData.setData('text/plain', window.getSelection()?.toString() || '');
          replace(r, '');
        }}
        onDragStart={(e) => e.preventDefault()}
        onDrop={(e) => e.preventDefault()}
      />
    </div>
  );
}
