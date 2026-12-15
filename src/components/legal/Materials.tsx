import { useRef, useState } from 'react';
import { FileText, UploadCloud, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { accepted } from './reader';
import type { Input, SourceFile } from '../../../supabase/functions/legal-case/schema';
import type { T } from './labels';

function FilePanel(
  { file, t, remove, change }: { file: SourceFile; t: T; remove: () => void; change: (f: SourceFile) => void },
) {
  const [index, setIndex] = useState(0);
  const page = file.pages[index] ?? file.pages[0];
  const label = (p: typeof page) =>
    t(/\.docx$/i.test(file.name) ? 'part' : 'page') + ' ' + p.part +
    (p.method === 'ocr' ? ' · OCR' : p.method === 'corrected' ? ' · ' + t('changed') : '');
  return (
    <div className='rounded-xl border p-3'>
      <div className='flex items-center gap-2 text-sm'>
        <FileText className='size-5 shrink-0 text-primary' />
        <b className='min-w-0 flex-1 truncate' title={file.name}>{file.name}</b>
        <span className='text-muted-foreground'>{file.pages.length}</span>
        <Button
          size='icon'
          className='size-8'
          variant='ghost'
          onClick={remove}
          aria-label={t('remove') + ' ' + file.name}
        >
          <X className='size-4' />
        </Button>
      </div>
      <details className='text-sm'>
        <summary className='cursor-pointer py-1 text-primary'>{t('text')}</summary>
        <select
          className='mt-2 max-w-full rounded-md border bg-background px-2 py-1'
          aria-label={t('page')}
          value={index}
          onChange={(e) => setIndex(Number(e.target.value))}
        >
          {file.pages.map((p, i) => <option key={i} value={i}>{label(p)}</option>)}
        </select>
        <Textarea
          rows={9}
          className='mt-2 leading-6'
          aria-label={label(page)}
          value={page.text}
          onChange={(e) =>
            change({
              ...file,
              pages: file.pages.map((p, i) =>
                i === index ? { ...p, text: e.target.value, method: 'corrected' } : p
              ),
            })}
        />
      </details>
    </div>
  );
}
export function Materials({ input, t, reviewed, onCheck, upload, update }: {
  input: Input;
  t: T;
  reviewed: boolean;
  onCheck: (v: boolean) => void;
  upload: (files: File[]) => void;
  update: (files: SourceFile[]) => void;
}) {
  const control = useRef<HTMLInputElement>(null);
  const [drag, setDrag] = useState(false);
  const { files, mode } = input;
  const hasOCR = files.some((f) => f.pages.some((p) => p.method === 'ocr' || p.method === 'corrected'));
  return (
    <div className='space-y-3'>
      {files.map((f, i) => (
        <FilePanel
          key={i + f.name}
          file={f}
          t={t}
          change={(next) => update(files.map((x, j) => i === j ? next : x))}
          remove={() => update(files.filter((_, j) => j !== i))}
        />
      ))}
      {files.length < (mode === 'translate' ? 1 : mode === 'compare' ? 2 : 8) && (
        <>
          <input
            type='file'
            className='hidden'
            ref={control}
            multiple={mode !== 'translate'}
            accept={accepted}
            onChange={(e) => {
              const files = Array.from(e.target.files ?? []);
              e.target.value = '';
              if (files.length) upload(files);
            }}
          />
          <button
            type='button'
            className={'flex w-full flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed px-3 text-center transition-colors hover:border-primary hover:bg-primary/10 focus-visible:outline-primary ' +
              (files.length ? 'py-4 ' : 'py-8 ') +
              (drag ? 'border-primary bg-primary/10' : 'border-primary/35 bg-primary/[.04]')}
            onClick={() => control.current?.click()}
            onDragOver={(e) => {
              e.preventDefault();
              setDrag(true);
            }}
            onDragLeave={() => setDrag(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDrag(false);
              if (e.dataTransfer.files.length) upload(Array.from(e.dataTransfer.files));
            }}
          >
            {!files.length && (
              <span className='mb-1 rounded-2xl bg-primary/10 p-3 text-primary'>
                <UploadCloud size={30} />
              </span>
            )}
            <span className='font-semibold text-primary'>{t(files.length ? 'more' : 'upload')}</span>
            {mode === 'compare' && <span className='text-sm'>{t('two')}</span>}
            <span className='text-xs leading-5 text-muted-foreground'>
              PDF · DOCX · JPG · PNG · WEBP · {t('limits')}
            </span>
          </button>
        </>
      )}
      {hasOCR && (
        <div className='rounded-xl bg-amber-500/10 p-3 text-sm leading-6'>
          <p>{t('checkOCR')}</p>
          <label className='mt-2 flex items-start gap-2 font-medium'>
            <input
              className='mt-1 size-4'
              type='checkbox'
              checked={reviewed}
              onChange={(e) => onCheck(e.target.checked)}
            />
            {t('reviewed')}
          </label>
        </div>
      )}
    </div>
  );
}
