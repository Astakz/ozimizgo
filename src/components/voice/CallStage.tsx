import { useEffect, useState } from 'react';
import {
  AudioLines, Maximize2, Mic, MicOff, Minimize2, PhoneOff, Play, Square,
  Pause, Waves, Volume2, VolumeX, X,
} from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { copy, type Turn } from '../legal/conversation';
import { hasBasis, provisional } from '../legal/review';
import type { Language } from '../../../supabase/functions/legal-case/schema';
import { useVoice } from './useVoice';
import { VoiceLogo } from './VoiceLogo';
import { voicePhase } from './speech';
import './call.css';

type Props = {
  language: Language;
  greeting: string;
  busy: string;
  disabled: boolean;
  last?: Turn;
  count: number;
  onFinal: (text: string, automatic: boolean) => boolean;
  end: () => void;
};

function spokenSummary(turn?: Turn) {
  const r = turn?.result?.report;
  if (!r) return '';
  const lang = turn.input.language;
  const verified = hasBasis(r, r.strategy.basis) && r.laws.every(l => l.status === 'found');
  const warning = copy(lang)(
    'Құқықтық негіз толық расталмады.',
    'Правовое основание подтверждено не полностью.',
    'The legal basis has not been fully verified.',
  );
  // Match the text chat's safeguards. Do not read the document, its evidence or draft aloud.
  return [verified ? '' : warning, provisional(r.overview, verified, lang), r.question].join(' ').trim();
}

function Clock() {
  const [start] = useState(Date.now);
  const [secs, setSecs] = useState(0);
  useEffect(() => {
    const interval = window.setInterval(() => setSecs(Math.floor((Date.now()-start)/1000)), 1000);
    return () => clearInterval(interval);
  }, [start]);
  return <time>{[Math.floor(secs/60), secs%60].map(v => String(v).padStart(2, '0')).join(':')}</time>;
}

export default function CallStage({ language, busy, disabled, last, count, onFinal, end, greeting }: Props) {
  const say = copy(language);
  const [showSetup, setShowSetup] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [paused, setPaused] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches);
  useEffect(() => {
    const preference = matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setPaused(preference.matches);
    preference.addEventListener('change', update);
    return () => preference.removeEventListener('change', update);
  }, []);
  const voice = useVoice({
    lang: language, busy: !!busy, disabled, onFinal, responseId: count, greeting,
    response: spokenSummary(last), responseLanguage: last?.input.language || language,
  });
  const { listening, spoken, handsFree, muted } = voice;
  const micOn = handsFree || listening;
  const messages = {
    mic: say('Бұл браузерде микрофон қолжетімсіз. Сұрақты жазыңыз.', 'Голосовой ввод недоступен. Напишите вопрос.', 'Voice input unavailable. Type your question.'),
    permission: say('Браузерде микрофонға рұқсат беріңіз.', 'Разрешите доступ к микрофону в браузере.', 'Allow microphone access in your browser.'),
    network: say('Сөйлеуді тану сервисіне қосылу мүмкін болмады.', 'Нет связи с сервисом распознавания речи.', 'Cannot connect to the speech service.'),
    silence: say('Дауыс естілмеді. Микрофонды қайта қосыңыз.', 'Вас не слышно. Включите микрофон ещё раз.', 'No speech detected. Try the mic again.'),
    voice: say('Дыбыстау қолжетімсіз. Құрылғыда осы тілдің дауысы барын тексеріңіз.', 'Озвучивание недоступно. Проверьте, установлен ли голос для этого языка.', 'Audio unavailable. Check for an installed voice in this language.'),
    language: say('Браузер бұл тілді танымайды.', 'Браузер не распознаёт этот язык.', 'This language is unavailable for dictation.'),
    '': '',
  };
  const soundLabel = muted ? say('Дыбысты қосу', 'Включить звук', 'Unmute') : say('Дыбысты өшіру', 'Выключить звук', 'Mute');
  const micLabel = micOn ? say('Микрофонды өшіру', 'Выключить микрофон', 'Turn off mic') : say('Сөйлеу', 'Говорить', 'Speak');
  const motionLabel = paused ? say('Анимацияны қосу', 'Включить анимацию', 'Enable animation')
    : say('Анимацияны кідірту', 'Приостановить анимацию', 'Pause animation');
  const hangLabel = say('Дауыстық кеңесті аяқтау', 'Завершить голосовую консультацию', 'End voice call');
  const sizeLabel = expanded ? say('Кішірейту', 'Свернуть', 'Minimize') : say('Үлкейту', 'Развернуть', 'Expand');
  const replay = spoken ? say('Тоқтату', 'Остановить', 'Stop') : say('Тыңдау', 'Слушать', 'Listen');
  const phase = voicePhase(!!busy, !!spoken, listening);
  const callTitle = say('Дауыстық кеңес', 'Голосовая консультация', 'Voice consultation');
  const indicator = listening ? say('Микрофон қосулы', 'Микрофон включён', 'Mic on')
    : say('Микрофон өшірулі', 'Микрофон выключен', 'Mic off');
  const status = {
    idle: disabled ? callTitle : say('Сұрағыңызды қойыңыз', 'Задайте вопрос', 'Ask a question'),
    listening: say('Тыңдап тұрмын', 'Слушаю', 'Listening'),
    thinking: say('Ойланып жатырмын', 'Обдумываю ответ', 'Thinking'),
    speaking: say('Жауап беріп жатырмын', 'Отвечаю', 'Speaking'),
  }[phase];
  const caption = voice.partial || spoken || (busy && busy !== status ? busy : '') ||
    (phase === 'idle' && !disabled ? say('Сөйлесу үшін микрофонды басыңыз',
      'Нажмите на микрофон, чтобы начать разговор', 'Tap the microphone to start talking') : '');
  useEffect(() => {
    if (!expanded) return;
    const close = (event: KeyboardEvent) => { if (event.key === 'Escape') setExpanded(false); };
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, [expanded]);
  return (
    <section className={'av-stage' + (expanded ? ' av-full' : '')} aria-label={callTitle}
      data-phase={phase} data-paused={paused}>
      <div className='av-top'>
        <div className='av-state'><i className={listening ? 'on' : ''} /><Clock /><span>{indicator}</span></div>
        <button aria-label={motionLabel} title={motionLabel} onClick={() => setPaused(!paused)}>
          {paused ? <Waves /> : <Pause />}
        </button>
        <button aria-label={sizeLabel} title={sizeLabel} onClick={() => setExpanded(!expanded)}>
          {expanded ? <Minimize2 /> : <Maximize2 />}
        </button>
      </div>
      <VoiceLogo phase={phase} paused={paused} cue={voice.cue} partial={voice.partial} />
      {voice.issue && <div role='alert' className='av-warning'>
        <span>{messages[voice.issue]}</span>
        <button onClick={voice.clearIssue} aria-label={say('Жабу', 'Закрыть', 'Close')}><X /></button>
      </div>}
      <div className='av-bottom'>
        <div className='av-status' role='status'>
          <span className='av-wave' aria-hidden='true'><i /><i /><i /><i /><i /></span>
          {status}
        </div>
        <p className={voice.partial ? 'av-dictating' : ''}>{caption}</p>
        <div className='av-controls'>
          <button onClick={voice.toggleSound} aria-label={soundLabel} title={soundLabel} aria-pressed={!muted}>
            {muted ? <VolumeX /> : <Volume2 />}
          </button>
          <button className='av-mic' disabled={!micOn && (!!busy || disabled)}
            title={micLabel} aria-label={micLabel} aria-pressed={micOn}
            onClick={() => {
              if (micOn) voice.pause();
              else { voice.stop(); setShowSetup(true); }
            }}>
            {micOn ? <MicOff /> : <Mic />}
          </button>
          <button disabled={!!busy} onClick={() => spoken ? voice.stop() : voice.replay()} title={replay} aria-label={replay}>
            {spoken ? <Square fill='currentColor' /> : <Play fill='currentColor' />}
          </button>
          <button className='av-end' onClick={() => { voice.stop(); end(); }} title={hangLabel} aria-label={hangLabel}>
            <PhoneOff />
          </button>
        </div>
      </div>
      <Dialog open={showSetup} onOpenChange={setShowSetup}>
        <DialogContent className='w-[94vw] rounded-2xl max-h-[90dvh] overflow-y-auto'>
          <DialogTitle className='pr-5'>{callTitle}</DialogTitle>
          <DialogDescription className='leading-6'>{say(
            'Браузер дауысты тану және жауапты оқу үшін сыртқы сервисті қолдануы мүмкін. Жеке деректеріңізді айтпаңыз. Әр жіберілген сұрақ AI лимитіне кіреді.',
            'Браузер может передавать звук и текст сервисам распознавания и озвучивания. Не называйте личные данные. Каждый отправленный вопрос расходует лимит ИИ.',
            'Your browser may send audio and text to speech services. Avoid personal details. Each sent question counts toward your AI limit.',
          )}</DialogDescription>
          <button className='av-choice' onClick={() => { setShowSetup(false); voice.start(false); }}>
            <Mic /><span><b>{say('Алдымен мәтінді тексеру', 'Сначала проверить текст', 'Review before sending')}</b>
            {say('Айтқаныңыз чатқа жазылады. Жіберу үшін көрсеткіні басыңыз.', 'Слова появятся в поле ввода. Чтобы отправить, нажмите стрелку.', 'Dictate a message, then press the arrow to send.')}</span>
          </button>
          <button className='av-choice' onClick={() => { setShowSetup(false); voice.start(true); }}>
            <AudioLines /><span><b>{say('Автоматты диалог', 'Автоматический диалог', 'Hands-free conversation')}</b>
            {say('Сөйлем аяқталғанда сұрақ жіберіледі. Микрофон жауап кезінде де қосулы. Құлаққап қолданыңыз.',
              'Вопросы отправляются после паузы. Микрофон включён и во время ответа. Используйте наушники.',
              'A pause sends your question. The mic stays on during replies. Use headphones.')}</span>
          </button>
        </DialogContent>
      </Dialog>
    </section>
  );
}
