import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  AudioLines, Headphones, Maximize2, Mic, MicOff, Minimize2, PhoneOff, Play, Square,
  Video, VideoOff, Volume2, VolumeX, X,
} from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { copy, type Turn } from '../legal/conversation';
import { hasBasis, provisional } from '../legal/review';
import type { Language } from '../../../supabase/functions/legal-case/schema';
import { useVoice } from './useVoice';
import { animateFace } from './face';
import portrait from './aidana.webp';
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

function Face({ voice }: { voice: ReturnType<typeof useVoice> }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const state = useRef(voice);
  useLayoutEffect(() => { state.current = voice; });
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const surface = canvas.current!;
    const photo = new Image();
    let stop: (() => void) | undefined;
    const start = () => {
      if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      const container = surface.parentElement!;
      const width = Math.max(container.clientWidth, container.clientHeight * 1.5);
      const size = Math.round(Math.min(1200, Math.max(660, width * devicePixelRatio)) / 3);
      surface.width = size * 3;
      surface.height = size * 2;
      stop = animateFace(surface, photo, () => ({
        cue: state.current.cue.current,
        listening: state.current.listening,
      }));
      setReady(!!stop);
    };
    const lost = (event: Event) => {
      event.preventDefault();
      stop?.();
      setReady(false);
    };
    photo.onload = start;
    photo.src = portrait;
    surface.addEventListener('webglcontextlost', lost);
    surface.addEventListener('webglcontextrestored', start);
    return () => {
      photo.onload = null;
      stop?.();
      surface.removeEventListener('webglcontextlost', lost);
      surface.removeEventListener('webglcontextrestored', start);
    };
  }, []);
  return (
    <div className='av-face' aria-hidden='true'>
      {!ready && <img src={portrait} alt='' />}
      <canvas width='1200' height='800' ref={canvas} hidden={!ready} />
    </div>
  );
}

export default function CallStage({ language, busy, disabled, last, count, onFinal, end, greeting }: Props) {
  const say = copy(language);
  const [showSetup, setShowSetup] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [showFace, setShowFace] = useState(true);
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
  const videoLabel = showFace ? say('Аватарды жасыру', 'Скрыть аватар', 'Hide avatar') : say('Аватарды көрсету', 'Показать аватар', 'Show avatar');
  const hangLabel = say('Дауыстық кеңесті аяқтау', 'Завершить голосовую консультацию', 'End voice call');
  const sizeLabel = expanded ? say('Кішірейту', 'Свернуть', 'Minimize') : say('Үлкейту', 'Развернуть', 'Expand');
  const replay = spoken ? say('Тоқтату', 'Остановить', 'Stop') : say('Тыңдау', 'Слушать', 'Listen');
  const status = listening ? say('Тыңдап тұрмын', 'Слушаю', 'Listening') :
    handsFree ? say('Диалог', 'Диалог', 'Conversation') : say('Микрофон өшірулі', 'Микрофон выключен', 'Mic off');
  useEffect(() => {
    if (!expanded) return;
    const close = (event: KeyboardEvent) => { if (event.key === 'Escape') setExpanded(false); };
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, [expanded]);
  return (
    <section className={'av-stage' + (expanded ? ' av-full' : '')} aria-label={say('Айдана', 'Айдана', 'Aidana')}>
      {showFace ? <Face voice={voice} /> : <div className='av-audio'><Headphones size={56} /></div>}
      <div className='av-top'>
        <div className='av-state'><i className={micOn ? 'on' : ''} /><Clock /><span>{status}</span></div>
        <button aria-label={sizeLabel} title={sizeLabel} onClick={() => setExpanded(!expanded)}>
          {expanded ? <Minimize2 /> : <Maximize2 />}
        </button>
      </div>
      {voice.issue && <div role='alert' className='av-warning'>
        <span>{messages[voice.issue]}</span>
        <button onClick={voice.clearIssue} aria-label={say('Жабу', 'Закрыть', 'Close')}><X /></button>
      </div>}
      <div className='av-bottom'>
        <div className='av-name'>
          <b>{language === 'en' ? 'Aidana' : 'Айдана'}</b>
          <span>{say('AI-адвокат', 'AI-адвокат', 'AI lawyer')}</span>
          {!busy && <button onClick={() => spoken ? voice.stop() : voice.replay()} title={replay} aria-label={replay}>
            {spoken ? <Square fill='currentColor' /> : <Play fill='currentColor' />}{replay}
          </button>}
        </div>
        <p className={voice.partial ? 'av-dictating' : ''}>{voice.partial || spoken || busy || (listening ? status : last?.result?.report?.question ||
          (last ? say('Сұрағыңызды қойыңыз', 'Задайте ваш вопрос', 'Ask your question') : greeting))}</p>
        <div className={'av-wave' + (spoken || voice.partial ? ' moving' : '')} aria-hidden='true'>
          {Array.from({ length: 55 }, (_, i) =>
            <i key={i} style={{ height: (4 + Math.sin(i*Math.PI/54) * (9 + 22*Math.sin(i*7.47)**2)) + 'px',
              animationDelay: -i*.18+'s', animationDuration: (.35 + (i%6)*.075)+'s' }} />)}
        </div>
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
          <button onClick={() => setShowFace(!showFace)} aria-label={videoLabel} title={videoLabel} aria-pressed={showFace}>
            {showFace ? <Video /> : <VideoOff />}
          </button>
          <button className='av-end' onClick={() => { voice.stop(); end(); }} title={hangLabel} aria-label={hangLabel}>
            <PhoneOff />
          </button>
        </div>
      </div>
      <Dialog open={showSetup} onOpenChange={setShowSetup}>
        <DialogContent className='w-[94vw] rounded-2xl max-h-[90dvh] overflow-y-auto'>
          <DialogTitle className='pr-5'>{say('Айданамен сөйлесу', 'Разговор с Айданой', 'Talk to Aidana')}</DialogTitle>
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
