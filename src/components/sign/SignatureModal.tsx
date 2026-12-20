import { type PointerEvent as Pointer, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Check, Loader2, PenLine, Redo2, RotateCcw, Type, Undo2, Upload } from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Slider } from '@/components/ui/slider';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  drawnSignature,
  pngSignature,
  type Point,
  type SignatureResult,
  strokeToPathString,
} from '@/utils/signatureDraw';
import { signLabels } from './labels';
import { nameImage, uploadImage } from './images';

interface Props {
  open: boolean;
  onClose: () => void;
  onSave: (result: SignatureResult | string) => void;
  format?: 'svg' | 'png';
  legacy?: boolean;
  publicSigning?: boolean;
}

type Stroke = { points: Point[]; stylus: boolean };
const colors = ['#184db7', '#111827', '#112f55'];

export function SignatureModal(props: Props) {
  // A new pad per session. Do not retain the previous user's ink after closing.
  return (
    <Dialog
      open={props.open}
      onOpenChange={(open) => {
        if (!open) props.onClose();
      }}
    >
      {props.open && <Composer {...props} />}
    </Dialog>
  );
}

function Composer({ onSave, onClose, format, legacy }: Props) {
  const { i18n } = useTranslation();
  const t = signLabels(i18n.language);
  const [tab, setTab] = useState('draw');
  const [size, setSize] = useState(3.2), [color, setColor] = useState(colors[0]);
  const [strokes, setStrokes] = useState<Stroke[]>([]), [count, setCount] = useState(0);
  const [live, setLive] = useState('');
  const [padWidth] = useState(() => Math.min(608, Math.max(260, window.innerWidth - 54)));
  const active = useRef<{ id: number; stroke: Stroke } | null>(null);
  const frame = useRef(0);
  const [typed, setTyped] = useState('');
  const [file, setFile] = useState<File>();
  const [image, setImage] = useState<SignatureResult>();
  const [transparent, setTransparent] = useState(true);
  const [busy, setBusy] = useState(false), [error, setError] = useState(false);
  const typedImage = useMemo(() => typed.trim() ? nameImage(typed.trim(), color) : undefined, [typed, color]);
  const paths = useMemo(
    () =>
      strokes.slice(0, count).map((s) =>
        strokeToPathString(s.points, { size, color, simulatePressure: !s.stylus })
      ),
    [strokes, count, size, color],
  );
  useEffect(() => () => cancelAnimationFrame(frame.current), []);
  useEffect(() => {
    if (!file) return;
    let current = true;
    setImage(undefined);
    setError(false);
    uploadImage(file, transparent).then((next) => {
      if (current) setImage(next);
    }).catch(() => {
      if (current) setError(true);
    });
    return () => {
      current = false;
    };
  }, [file, transparent]);

  function sample(e: Pointer<SVGSVGElement>) {
    const a = active.current;
    const matrix = e.currentTarget.getScreenCTM()?.inverse();
    if (!matrix || a?.id !== e.pointerId) return;
    const events = e.nativeEvent.getCoalescedEvents?.() ?? [];
    for (const ev of [...events, e.nativeEvent]) {
      const p = new DOMPoint(ev.clientX, ev.clientY).matrixTransform(matrix);
      const x = Math.max(0, Math.min(padWidth, p.x)), y = Math.max(0, Math.min(218, p.y));
      const last = a.stroke.points.at(-1);
      if (!last || Math.hypot(last[0] - x, last[1] - y) > .35) {
        a.stroke.points.push([x, y, ev.pressure || last?.[2] || .5]);
      }
    }
    if (!frame.current) {
      frame.current = requestAnimationFrame(() => {
        frame.current = 0;
        if (active.current === a) {
          setLive(strokeToPathString(a.stroke.points, { size, color, simulatePressure: !a.stroke.stylus }));
        }
      });
    }
  }
  function start(e: Pointer<SVGSVGElement>) {
    if (active.current || e.button !== 0 || !e.isPrimary) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    active.current = { id: e.pointerId, stroke: { points: [], stylus: e.pointerType === 'pen' } };
    sample(e);
  }
  function finish(e: Pointer<SVGSVGElement>) {
    const current = active.current;
    if (!current || current.id !== e.pointerId) return;
    if (e.type === 'pointerup') sample(e);
    cancelAnimationFrame(frame.current);
    frame.current = 0;
    active.current = null;
    setLive('');
    if (current.stroke.points.length && e.type !== 'pointercancel') {
      setStrokes([...strokes.slice(0, count), current.stroke]);
      setCount(count + 1);
    }
  }
  const ready = tab === 'draw' ? count > 0 : tab === 'type' ? !!typedImage : !!image;
  async function save() {
    if (!ready || busy || active.current) return;
    setBusy(true);
    try {
      const result = tab === 'draw' ? drawnSignature(paths, color) : tab === 'type' ? typedImage! : image!;
      const value = format === 'png' ? await pngSignature(result) : result;
      onSave(legacy ? value.dataUrl : value);
    } catch {
      setError(true);
      setBusy(false);
    }
  }
  return (
    <DialogContent
      aria-describedby={undefined}
      className='w-[calc(100%-20px)] max-w-2xl max-h-[95dvh] overflow-y-auto overflow-x-hidden rounded-2xl sm:rounded-3xl p-0 gap-0'
    >
      <DialogHeader className='px-4 pt-5 sm:px-6 text-left'>
        <DialogTitle className='flex items-center gap-3 text-xl font-semibold'>
          <PenLine className='text-primary' size={22} />
          {t.title}
        </DialogTitle>
      </DialogHeader>
      <div className='px-3 sm:px-6 min-w-0 pt-4 space-y-4'>
        <Tabs
          value={tab}
          onValueChange={(v) => {
            setTab(v);
            setError(false);
          }}
        >
          <TabsList className='grid grid-cols-3 w-full h-11 rounded-xl'>
            {([['draw', PenLine], ['type', Type], ['upload', Upload]] as const).map(([key, Icon]) => (
              <TabsTrigger key={key} value={key} className='rounded-lg h-9 px-0 text-xs sm:text-sm gap-2'>
                <Icon className='hidden sm:block' size={16} />
                {t[key]}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
        {tab !== 'upload' && (
          <div className='flex items-center gap-4 sm:gap-6'>
            <div className='flex gap-2'>
              {colors.map((c, i) => (
                <button
                  key={c}
                  aria-label={t.color[i]}
                  title={t.color[i]}
                  aria-pressed={c === color}
                  onClick={() => setColor(c)}
                  style={{ background: c }}
                  className='size-7 sm:size-8 rounded-full flex items-center justify-center text-white border border-slate-400/30 aria-pressed:ring-2 ring-primary ring-offset-2 ring-offset-background'
                >
                  {c === color && <Check size={16} />}
                </button>
              ))}
            </div>
            {tab === 'draw' && (
              <>
                <span className='hidden sm:inline text-sm text-muted-foreground'>{t.thickness}</span>
                <Slider
                  aria-label={t.thickness}
                  min={1}
                  max={8}
                  step={.2}
                  value={[size]}
                  onValueChange={(v) => setSize(v[0])}
                  className='flex-1 py-3'
                />
                <span className='rounded-full w-8' style={{ background: color, height: size }} />
              </>
            )}
          </div>
        )}
        {tab === 'draw' && (
          <>
            <div className='rounded-2xl border border-slate-200 bg-white relative overflow-hidden text-slate-400'>
              <div className='absolute left-[6%] right-[6%] bottom-[18%] border-b border-dashed border-slate-300 pointer-events-none' />
              {!count && !live && (
                <span className='absolute inset-0 flex items-center justify-center pointer-events-none text-sm'>
                  {t.hint}
                </span>
              )}
              <svg
                viewBox={'0 0 ' + padWidth + ' 218'}
                aria-label={t.line}
                fill={color}
                className='relative block w-full cursor-crosshair touch-none select-none'
                onPointerDown={start}
                onPointerMove={sample}
                onPointerUp={finish}
                onLostPointerCapture={finish}
                onPointerCancel={finish}
              >
                {paths.map((d, i) => <path key={i} d={d} />)}
                {live && <path d={live} />}
              </svg>
            </div>
            <div className='flex gap-2 items-center'>
              <Button
                variant='outline'
                size='icon'
                aria-label={t.undo}
                title={t.undo}
                disabled={!count}
                onClick={() => setCount(count - 1)}
              >
                <Undo2 />
              </Button>
              <Button
                variant='outline'
                size='icon'
                aria-label={t.redo}
                title={t.redo}
                disabled={count >= strokes.length}
                onClick={() => setCount(count + 1)}
              >
                <Redo2 />
              </Button>
              <Button
                variant='ghost'
                className='ml-auto text-muted-foreground'
                disabled={!count}
                onClick={() => setCount(0)}
              >
                <RotateCcw />
                {t.clear}
              </Button>
            </div>
          </>
        )}
        {tab === 'type' && (
          <>
            <Input
              autoFocus
              maxLength={110}
              placeholder={t.name}
              aria-label={t.name}
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              className='h-12 text-base'
            />
            <div className='bg-white rounded-2xl border p-4 flex items-center justify-center h-44'>
              {typedImage
                ? <img src={typedImage.dataUrl} alt={t.example} className='max-h-full' />
                : <span className='text-slate-400'>{t.example}</span>}
            </div>
          </>
        )}
        {tab === 'upload' && (
          <>
            <label className='h-48 flex flex-col items-center justify-center border-2 border-dashed rounded-2xl bg-white gap-2 p-4 cursor-pointer text-slate-600 text-sm relative'>
              {image
                ? <img alt={t.example} className='max-w-full max-h-28' src={image.dataUrl} />
                : <Upload />}
              {t.file}
              <input
                type='file'
                accept='image/jpeg,image/png'
                className='absolute inset-0 opacity-0 cursor-pointer w-full'
                onChange={(e) => {
                  if (e.target.files?.[0]) setFile(e.target.files[0]);
                  e.target.value = '';
                }}
              />
            </label>
            <label className='flex items-center gap-2 text-sm'>
              <input
                type='checkbox'
                checked={transparent}
                onChange={(e) => setTransparent(e.target.checked)}
              />
              {t.white}
            </label>
          </>
        )}
        {error && <p role='alert' className='text-destructive text-sm'>{t.error}</p>}
      </div>
      <div className='sticky bottom-0 bg-background flex justify-end gap-2 px-3 sm:px-6 py-4 mt-4 border-t'>
        <Button variant='ghost' className='px-2' onClick={onClose}>{t.cancel}</Button>
        <Button onClick={save} disabled={busy || !ready} className='rounded-xl px-3'>
          {busy ? <Loader2 className='animate-spin' /> : <Check />}
          {t.apply}
        </Button>
      </div>
    </DialogContent>
  );
}
