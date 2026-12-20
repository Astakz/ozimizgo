import { useLayoutEffect, useRef } from 'react';
import type { Changes, Line, Sheet } from './model';
import { bindWordRuns, exceedsPage } from './wordFlow';

interface Props {
  sheet: Sheet;
  changes: Changes;
  active?: string;
  scale: number;
  disabled: boolean;
  label: string;
  select: (line: Line) => void;
  edit: (value: Partial<Line>) => void;
  commit: () => void;
  setOverflow: (overflow: boolean) => void;
}

export function WordPage(
  { sheet, changes, active, scale, disabled, label, select, edit, commit, setOverflow }: Props,
) {
  const host = useRef<HTMLDivElement>(null);
  const runs = useRef<ReturnType<typeof bindWordRuns>>([]);
  const focused = useRef<string>();
  const section = useRef<HTMLElement>();

  useLayoutEffect(() => {
    const root = host.current!;
    focused.current = undefined;
    root.replaceChildren(sheet.sourceElement!.cloneNode(true));
    section.current = root.querySelector('section')!;
    root.querySelectorAll('a').forEach((link) => link.removeAttribute('href'));
    runs.current = bindWordRuns(root, sheet);
    for (const { el } of runs.current) {
      el.setAttribute('contenteditable', 'plaintext-only');
      el.setAttribute('role', 'textbox');
      el.setAttribute('aria-label', label);
      el.tabIndex = -1;
    }
    const check = () => setOverflow(exceedsPage(section.current!, sheet.height));
    const observer = new ResizeObserver(check);
    observer.observe(section.current);
    return () => {
      observer.disconnect();
      root.replaceChildren();
    };
  }, [sheet, label, setOverflow]);

  useLayoutEffect(() => {
    host.current!.inert = disabled;
    let selected: HTMLElement | undefined;
    for (const { el, base, update } of runs.current) {
      update(changes);
      if (base.id === active) selected = el;
      el.toggleAttribute('data-active', base.id === active);
      // Browsers sometimes leave a placeholder br on a fully erased run.
      if (!el.textContent && el.childElementCount) el.replaceChildren();
    }
    if (focused.current !== active) {
      focused.current = active;
      if (selected && selected !== document.activeElement) {
        selected.focus({ preventScroll: true });
        const selection = window.getSelection();
        selection?.selectAllChildren(selected);
        selection?.collapseToEnd();
        selected.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      } else if (!selected && host.current!.contains(document.activeElement)) {
        (document.activeElement as HTMLElement).blur();
      }
    }
    setOverflow(exceedsPage(section.current!, sheet.height));
  });

  return (
    <div className='oz-word-viewport'>
      <div
        ref={host}
        className='oz-word'
        spellCheck={false}
        autoCapitalize='off'
        style={{ width: sheet.width / 2, transform: 'scale(' + scale * 2 + ')' }}
        onFocus={(e) => {
          const id = e.target.dataset.ozRun;
          if (!id || active === id || disabled) return;
          const line = changes[id]?.after ?? sheet.lines.find((l) => l.id === id);
          if (line) select(line);
        }}
        onInput={(e) => {
          const el = e.target as HTMLElement;
          if (!disabled && active && el.dataset.ozRun === active) edit({ text: el.textContent ?? '' });
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
            e.preventDefault();
            commit();
          }
        }}
        onDragStart={(e) => e.preventDefault()}
        onDrop={(e) => e.preventDefault()}
      />
    </div>
  );
}
