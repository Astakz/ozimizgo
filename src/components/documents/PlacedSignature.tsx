import { type PointerEvent, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Maximize2, RotateCw, X } from 'lucide-react';
import { signLabels } from '../sign/labels';
import { constrain, type PlacedSig } from './placement';
export type { PlacedSig } from './placement';

interface Props {
  sig: PlacedSig;
  dispScale: number;
  page: { width: number; height: number };
  selected: boolean;
  onSelect: () => void;
  onChange: (s: PlacedSig) => void;
  onRemove: () => void;
  disabled?: boolean;
}

export function PlacedSignature(
  { sig, page, dispScale, selected, onSelect, onChange, onRemove, disabled }: Props,
) {
  const { i18n } = useTranslation();
  const t = signLabels(i18n.language);
  const [preview, setPreview] = useState<PlacedSig>();
  const s = preview ?? sig;
  const drag = useRef<
    {
      id: number;
      x: number;
      y: number;
      angle: number;
      cx: number;
      cy: number;
      action: string;
      next?: PlacedSig;
    }
  >();
  function start(e: PointerEvent<HTMLDivElement>) {
    if (disabled || e.button !== 0 || !e.isPrimary) return;
    e.preventDefault();
    e.stopPropagation();
    const action = (e.target as Element).closest('[data-action]')?.getAttribute('data-action') || 'move';
    if (action === 'remove') return;
    e.currentTarget.focus({ preventScroll: true });
    e.currentTarget.setPointerCapture(e.pointerId);
    const r = e.currentTarget.getBoundingClientRect();
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    drag.current = {
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      angle: Math.atan2(e.clientY - cy, e.clientX - cx),
      cx,
      cy,
      action,
    };
    onSelect();
  }
  function move(e: PointerEvent<HTMLDivElement>) {
    const d = drag.current;
    if (!d || e.pointerId !== d.id) return;
    const dx = (e.clientX - d.x) / dispScale, dy = (e.clientY - d.y) / dispScale;
    if (!dx && !dy && !d.next) return;
    let next = { ...sig, x: sig.x + dx, y: sig.y + dy };
    if (d.action === 'rotate') {
      const angle = sig.rotation + (Math.atan2(e.clientY - d.cy, e.clientX - d.cx) - d.angle) * 180 / Math.PI;
      const snap = Math.round(angle / 90) * 90;
      next = { ...sig, rotation: Math.abs(snap - angle) < 3 ? snap : angle };
    }
    if (d.action === 'resize') {
      const angle = sig.rotation * Math.PI / 180;
      const ux = sig.w * Math.cos(angle) - sig.h * Math.sin(angle),
        uy = sig.w * Math.sin(angle) + sig.h * Math.cos(angle);
      const factor = Math.max(
        Math.min(1, 28 / dispScale / Math.max(sig.w, sig.h)),
        1 + (dx * ux + dy * uy) / (ux * ux + uy * uy),
      );
      next = {
        ...sig,
        w: sig.w * factor,
        h: sig.h * factor,
        x: sig.x + (ux - sig.w) * (factor - 1) / 2,
        y: sig.y + (uy - sig.h) * (factor - 1) / 2,
      };
    }
    d.next = constrain(next, page);
    setPreview(d.next);
  }
  function end(e: PointerEvent<HTMLDivElement>) {
    if (drag.current?.id !== e.pointerId) return;
    if (e.type === 'pointerup') {
      move(e);
      if (drag.current.next) onChange(drag.current.next);
    }
    drag.current = undefined;
    setPreview(undefined);
  }
  return (
    <div
      tabIndex={0}
      aria-label={t.pen}
      className='oz-ink'
      data-selected={selected}
      style={{
        position: 'absolute',
        left: s.x * dispScale,
        top: s.y * dispScale,
        width: s.w * dispScale,
        height: s.h * dispScale,
        transform: 'rotate(' + s.rotation + 'deg)',
        zIndex: selected ? 6 : 4,
        touchAction: 'none',
        cursor: preview ? 'grabbing' : 'grab',
        pointerEvents: disabled ? 'none' : 'auto',
      }}
      onPointerDown={start}
      onPointerMove={move}
      onPointerUp={end}
      onPointerCancel={end}
      onLostPointerCapture={end}
      onClick={(e) => e.stopPropagation()}
      onKeyDown={(e) => {
        if (disabled || e.target !== e.currentTarget) return;
        if (e.key === 'Delete' || e.key === 'Backspace') {
          e.preventDefault();
          onRemove();
          return;
        }
        if (e.key === 'Enter') {
          onSelect();
          return;
        }
        if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return;
        e.preventDefault();
        onSelect();
        const step = (e.shiftKey ? 10 : 1) / dispScale;
        onChange(
          constrain({
            ...sig,
            x: sig.x + (Number(e.key === 'ArrowRight') - Number(e.key === 'ArrowLeft')) * step,
            y: sig.y + (Number(e.key === 'ArrowDown') - Number(e.key === 'ArrowUp')) * step,
          }, page),
        );
      }}
    >
      <img
        alt={t.pen}
        src={s.dataUrl}
        draggable={false}
        className='block size-full select-none pointer-events-none'
      />
      {selected && (
        <>
          <button
            title={t.rotate}
            aria-label={t.rotate}
            data-action='rotate'
            onClick={(e) => {
              if (!e.detail) onChange(constrain({ ...sig, rotation: sig.rotation + 15 }, page));
            }}
          >
            <RotateCw />
          </button>
          <button title={t.remove} aria-label={t.remove} data-action='remove' onClick={onRemove}>
            <X />
          </button>
          <button
            title={t.resize}
            aria-label={t.resize}
            data-action='resize'
            onClick={(e) => {
              if (!e.detail) onChange(constrain({ ...sig, w: sig.w * 1.1, h: sig.h * 1.1 }, page));
            }}
          >
            <Maximize2 />
          </button>
        </>
      )}
    </div>
  );
}
