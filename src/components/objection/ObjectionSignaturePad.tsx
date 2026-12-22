import { useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Check, Eraser, PenLine, Redo2, Signature, Undo2 } from 'lucide-react';
import { strokeToPathString, type Point } from '@/utils/signatureDraw';
import { signLabels } from '../sign/labels';

const colors = ['#164bc0', '#141822', '#153969'];
const widths = [1.8, 3, 4.6];
const width = 360, height = 176;
type Stroke = { points: Point[]; stylus: boolean };
type Props = { language?: string; onSignatureChange: (png: string | null) => void };

function outline(stroke: Stroke, size: number, color: string) {
  return strokeToPathString(stroke.points, { size, color, simulatePressure: !stroke.stylus });
}

// All three objection templates reserve a horizontal slot for a transparent PNG.
// Fit the actual ink uniformly, independent of screen size, without enlarging tiny marks excessively.
function renderInk(paths: string[], color: string, bounds: DOMRect) {
  const canvas = document.createElement('canvas');
  canvas.width = 1200;
  canvas.height = 480;
  const ctx = canvas.getContext('2d')!;
  const scale = Math.min((canvas.width - 32) / bounds.width, (canvas.height - 32) / bounds.height, 7);
  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.scale(scale, scale);
  ctx.translate(-bounds.x - bounds.width / 2, -bounds.y - bounds.height / 2);
  ctx.fillStyle = color;
  for (const path of paths) ctx.fill(new Path2D(path));
  return canvas.toDataURL('image/png');
}

export function ObjectionSignaturePad({ onSignatureChange, language }: Props) {
  const { i18n } = useTranslation();
  const label = signLabels(language ?? i18n.language);
  const [color, setColor] = useState(colors[0]);
  const [size, setSize] = useState(widths[1]);
  const [strokes, setStrokes] = useState<Stroke[]>([]);
  const [count, setCount] = useState(0);
  const [live, setLive] = useState('');
  const ink = useRef<SVGGElement>(null);
  const active = useRef<{ id: number; stroke: Stroke } | null>(null);
  const frame = useRef(0);
  const paths = useMemo(() => strokes.slice(0, count).map(s => outline(s, size, color)),
    [strokes, count, size, color]);

  useEffect(() => () => cancelAnimationFrame(frame.current), []);
  // Commit synchronously on pen-up so an immediate download always gets the latest stroke.
  useLayoutEffect(() => {
    onSignatureChange(paths.length ? renderInk(paths, color, ink.current!.getBBox()) : null);
  }, [paths, color, onSignatureChange]);

  function sample(e: PointerEvent<SVGSVGElement>) {
    const current = active.current;
    if (current?.id !== e.pointerId) return;
    const matrix = e.currentTarget.getScreenCTM()?.inverse();
    if (!matrix) return;
    const { points } = current.stroke;
    const samples = e.nativeEvent.getCoalescedEvents?.() ?? [];
    for (const event of [...samples, e.nativeEvent]) {
      const p = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix);
      const x = Math.max(3, Math.min(width - 3, p.x));
      const y = Math.max(3, Math.min(height - 3, p.y));
      const last = points[points.length - 1];
      if (!last || Math.hypot(x - last[0], y - last[1]) > .4) {
        points.push([x, y, event.pressure || last?.[2] || .5]);
      }
    }
    if (!frame.current) {
      frame.current = requestAnimationFrame(() => {
        frame.current = 0;
        if (active.current === current) setLive(outline(current.stroke, size, color));
      });
    }
  }

  function start(e: PointerEvent<SVGSVGElement>) {
    if (active.current || e.button !== 0 || !e.isPrimary) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    active.current = { id: e.pointerId, stroke: { points: [], stylus: e.pointerType === 'pen' } };
    sample(e);
  }

  function finish(e: PointerEvent<SVGSVGElement>) {
    const current = active.current;
    if (current?.id !== e.pointerId) return;
    if (e.type === 'pointerup') {
      sample(e);
      const { points } = current.stroke;
      // A stray tap on an empty sheet must not mark the document as signed.
      if (points.length && (count || points.some(([x, y]) => Math.hypot(x - points[0][0], y - points[0][1]) >= 3))) {
        setStrokes([...strokes.slice(0, count), current.stroke]);
        setCount(count + 1);
      }
    }
    active.current = null;
    cancelAnimationFrame(frame.current);
    frame.current = 0;
    setLive('');
  }

  return (
    <div className="objection-pen">
      <div className="objection-pen__head">
        <h3><PenLine size={18} aria-hidden="true" />{label.title}</h3>
        <button type="button" disabled={!count} onClick={() => { setStrokes([]); setCount(0); }}>
          <Eraser size={16} aria-hidden="true" />{label.clear}
        </button>
      </div>
      <div className="objection-pen__sheet">
        {!count && !live && <span aria-hidden="true"><Signature size={30} />{label.hint}</span>}
        <svg viewBox={`0 0 ${width} ${height}`} fill={color} aria-label={label.hint} role="img"
          onPointerDown={start} onPointerMove={sample} onPointerUp={finish}
          onPointerCancel={finish} onLostPointerCapture={finish}>
          <g ref={ink}>{paths.map((path, i) => <path key={i} d={path} />)}</g>
          {live && <path d={live} />}
        </svg>
      </div>
      <div className="objection-pen__tools">
        <div>
          {colors.map((value, i) => (
            <button type="button" key={value} title={label.color[i]} aria-label={label.color[i]}
              aria-pressed={color === value} onClick={() => setColor(value)}>
              <span style={{ backgroundColor: value }}>{color === value && <Check size={14} strokeWidth={3} />}</span>
            </button>
          ))}
        </div>
        <div className="objection-pen__sizes" role="group" aria-label={label.thickness}>
          {widths.map((value, i) => (
            <button type="button" key={value} title={label.thickness + ' ' + (i + 1)}
              aria-label={label.thickness + ' ' + (i + 1)} aria-pressed={size === value} onClick={() => setSize(value)}>
              <i style={{ height: value }} />
            </button>
          ))}
        </div>
        <div>
          <button type="button" title={label.undo} aria-label={label.undo} disabled={!count} onClick={() => setCount(count - 1)}>
            <Undo2 size={18} />
          </button>
          <button type="button" title={label.redo} aria-label={label.redo} disabled={count >= strokes.length} onClick={() => setCount(count + 1)}>
            <Redo2 size={18} />
          </button>
        </div>
      </div>
    </div>
  );
}
