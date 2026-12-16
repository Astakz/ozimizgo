import { useState } from 'react';
import { FilePenLine } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import type { Input, Language, LegalDocument, Report } from '../../../supabase/functions/legal-case/schema';
import { copy } from './conversation';
import { excerpts, outline } from './outline';

export function OutlineDialog(
  { input, report, language, accept }: {
    input: Input;
    report: Report;
    language: Language;
    accept: (d: LegalDocument) => void;
  },
) {
  const say = copy(language);
  const [recipient, setRecipient] = useState('');
  const [position, setPosition] = useState('');
  const [requests, setRequests] = useState('');
  const quotes = excerpts(input, report);
  if (!quotes.length) return null;
  return (
    <Dialog>
      <DialogTrigger asChild>
        <button type='button'>
          <FilePenLine size={16} />
          {say('Талдаудан жоба құру', 'Собрать проект из разбора', 'Draft from analysis')}
        </button>
      </DialogTrigger>
      <DialogContent className='w-[94vw] max-h-[90dvh] overflow-auto rounded-2xl'>
        <DialogTitle className='pr-6'>{report.strategy.document}</DialogTitle>
        <DialogDescription>
          {say(
            'AI ұсынған соңғы жоба тексеруден өтпеді. Бұл нұсқаны өз жауабыңыздан және алдыңғы талдаудағы құжат үзінділерінен құрасыз. Жүктемес бұрын мәтінді тексеріп, толықтырыңыз.',
            'Последний проект AI не прошёл проверку. Эта версия собирается из ваших слов и цитат из документов по предыдущему разбору. Проверьте и дополните текст перед скачиванием.',
            'The latest AI draft failed validation. This version uses your own words and document excerpts from the prior analysis. Review and complete it before downloading.',
          )}
        </DialogDescription>
        <details className='text-sm'>
          <summary className='cursor-pointer'>
            {say('Құжат үзінділері', 'Цитаты из документов', 'Document excerpts')} · {quotes.length}
          </summary>
          {quotes.map((q) => <p key={q} className='pt-2 [overflow-wrap:anywhere]'>{q}</p>)}
        </details>
        <form
          className='grid gap-3 text-sm'
          onSubmit={(e) => {
            e.preventDefault();
            const d = outline(input, report, { recipient, position, requests });
            if (d) accept(d);
          }}
        >
          <label>
            {say('Кімге жолдайсыз?', 'Кому направляете ответ?', 'Who is the recipient?')}
            <Textarea
              className='mt-1 min-h-12'
              value={recipient}
              onChange={(e) => setRecipient(e.target.value)}
              required
              maxLength={1500}
            />
          </label>
          <label>
            {say('Сіздің ұстанымыңыз және уәжіңіз', 'Ваша позиция и доводы', 'Your position and reasons')}
            <Textarea
              className='mt-1'
              value={position}
              onChange={(e) => setPosition(e.target.value)}
              required
              maxLength={10000}
            />
          </label>
          <label>
            {say('Нақты не сұрайсыз?', 'О чём вы просите?', 'What do you request?')}
            <Textarea
              className='mt-1'
              value={requests}
              onChange={(e) => setRequests(e.target.value)}
              required
              maxLength={5000}
            />
          </label>
          <Button disabled={!recipient.trim() || !position.trim() || !requests.trim()}>
            {say('Жобаны ашу', 'Открыть проект', 'Open draft')}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
