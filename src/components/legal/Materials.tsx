import { useState } from 'react';
import { FileText, X } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';
import type { Language, SourceFile } from '../../../supabase/functions/legal-case/schema';
import { locale } from './labels';
import { copy } from './conversation';

export function Attachment({ file, language, remove, change }: {
  file: SourceFile;
  language: Language;
  remove?: () => void;
  change?: (file: SourceFile) => void;
}) {
  const { t } = locale(language);
  const say = copy(language);
  const [index, setIndex] = useState(0);
  const [open, setOpen] = useState(false);
  const page = file.pages[index] ?? file.pages[0];
  const unit = t(/\.(docx|xlsx|txt|csv)$/i.test(file.name) ? 'part' : 'page');
  const label = (p: typeof page) =>
    unit + ' ' + p.part +
    (p.method === 'ocr' ? ' · OCR' : p.method === 'corrected' ? ' · ' + t('changed') : '');
  return (
    <div className='lc-attachment'>
      <button
        type='button'
        onClick={() => setOpen(true)}
        aria-label={t('text') + ' · ' + file.name}
        title={file.name}
      >
        <FileText size={20} />
        <span>
          <b>{file.name}</b>
          <small>{t('text')} · {file.pages.length}</small>
        </span>
      </button>
      {remove && (
        <button type='button' aria-label={t('remove') + ' ' + file.name} onClick={remove}>
          <X size={15} />
        </button>
      )}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className='w-[94vw] max-w-2xl rounded-2xl'>
          <DialogTitle className='truncate pr-6'>{file.name}</DialogTitle>
          <DialogDescription>
            {t('text')}
            {change
              ? ' · ' +
                say(
                  'Мәтінді жібермес бұрын түзете аласыз.',
                  'Можно исправить текст перед отправкой.',
                  'You can edit the text before sending.',
                )
              : ''}
          </DialogDescription>
          <select
            className='rounded-lg bg-background border py-2 px-3'
            aria-label={unit}
            value={index}
            onChange={(e) => setIndex(Number(e.target.value))}
          >
            {file.pages.map((p, i) => <option key={i} value={i}>{label(p)}</option>)}
          </select>
          <Textarea
            className='h-[43dvh] resize-none text-base leading-7'
            value={page.text}
            aria-label={label(page)}
            readOnly={!change}
            onChange={(e) =>
              change?.({
                ...file,
                pages: file.pages.map((p, i) =>
                  i === index ? { ...p, text: e.target.value, method: 'corrected' } : p
                ),
              })}
          />
          <Button className='justify-self-end' onClick={() => setOpen(false)}>
            {say('Дайын', 'Готово', 'Done')}
          </Button>
        </DialogContent>
      </Dialog>
    </div>
  );
}
