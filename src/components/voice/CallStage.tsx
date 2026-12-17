import { useEffect, useState } from 'react';
import {
  AudioLines, Download, SlidersHorizontal, Maximize2, Mic, MicOff, Minimize2, PhoneOff, Play, Square,
  Volume2, VolumeX, X,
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
  onLanguage: (language: Language) => void;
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

export default function CallStage({ language, onLanguage, busy, disabled, last, count, onFinal, end, greeting }: Props) {
  const say = copy(language);
  const [showSetup, setShowSetup] = useState(false);
  const [showVoices, setShowVoices] = useState(false);
  const [automatic, setAutomatic] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [reduced, setReduced] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches);
  useEffect(() => {
    const preference = matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setReduced(preference.matches);
    preference.addEventListener('change', update);
    return () => preference.removeEventListener('change', update);
  }, []);
  const voice = useVoice({
    lang: language, busy: !!busy, disabled, onFinal, responseId: count, greeting,
    response: spokenSummary(last), responseLanguage: last?.input.language || language,
  });
  const { listening, spoken, handsFree, muted } = voice;
  const micOn = handsFree || listening;
  const playing = !!spoken || voice.preparing;
  const loading = voice.download !== null;
  const openVoices = () => { voice.stop(); setShowVoices(true); };
  const choose = say('Дауысты таңдау', 'Выбрать голос', 'Choose a voice');
  const cancel = say('Бас тарту', 'Отмена', 'Cancel');
  const messages = {
    mic: say('Дауыспен енгізу қолжетімсіз. Сайтты Chrome браузерінде бөлек ашып көріңіз.', 'Голосовой ввод недоступен. Попробуйте открыть сайт в отдельной вкладке Chrome.', 'Voice input unavailable. Try opening the site in a separate Chrome tab.'),
    permission: say('Микрофонға рұқсат беріңіз. Қажет болса, сайтты бөлек ашыңыз.', 'Разрешите доступ к микрофону. При необходимости откройте сайт в отдельной вкладке.', 'Allow microphone access. Try a separate tab if needed.'),
    network: say('Дауысты тану үшін интернет байланысын тексеріңіз.', 'Проверьте подключение к интернету для распознавания речи.', 'Check your connection for voice recognition.'),
    silence: say('Дауыс естілмеді. Микрофонды қайта қосыңыз.', 'Вас не слышно. Включите микрофон ещё раз.', 'No speech detected. Try the mic again.'),
    voice: say('Қазақша дауыс табылмады.', 'Русский голос недоступен.', 'Install an English voice on your device and press Play.'),
    blocked: say('Дыбысты қосу үшін ▶ басыңыз.', 'Нажмите ▶, чтобы включить звук.', 'Press ▶ to enable audio.'),
    pack: say('Дауыс пакеті ашылмады. Байланысты тексеріп, қайта жүктеңіз.', 'Не удалось запустить голос. Проверьте соединение и повторите загрузку.', 'Could not load the voice. Please retry.'),
    language: say('Браузер бұл тілді танымайды. Пернетақтадағы микрофонды қолданыңыз.', 'Язык не поддерживается браузером. Попробуйте микрофон на клавиатуре.', 'Try the microphone on your keyboard.'),
    '': '',
  };
  const soundLabel = muted ? say('Дыбысты қосу', 'Включить звук', 'Unmute') : say('Дыбысты өшіру', 'Выключить звук', 'Mute');
  const micLabel = micOn ? say('Микрофонды өшіру', 'Выключить микрофон', 'Turn off mic') : say('Сөйлеу', 'Говорить', 'Speak');
  const hangLabel = say('Дауыстық кеңесті аяқтау', 'Завершить голосовую консультацию', 'End voice call');
  const sizeLabel = expanded ? say('Кішірейту', 'Свернуть', 'Minimize') : say('Үлкейту', 'Развернуть', 'Expand');
  const replay = playing ? say('Тоқтату', 'Остановить', 'Stop') : say('Тыңдау', 'Слушать', 'Listen');
  const phase = voicePhase(!!busy, !!spoken, listening);
  const callTitle = say('Дауыстық кеңес', 'Голосовая консультация', 'Voice consultation');
  const indicator = listening ? say('Микрофон қосулы', 'Микрофон включён', 'Mic on')
    : say('Микрофон өшірулі', 'Микрофон выключен', 'Mic off');
  const status = {
    idle: loading ? say('Дауыс жүктелуде', 'Загружаю голос', 'Loading voice')
      : voice.preparing ? say('Дауыс дайындалуда', 'Готовлю озвучку', 'Preparing audio')
      : disabled ? callTitle : say('Сұрағыңызды қойыңыз', 'Задайте вопрос', 'Ask a question'),
    listening: say('Тыңдап тұрмын', 'Слушаю', 'Listening'),
    thinking: say('Ойланып жатырмын', 'Обдумываю ответ', 'Thinking'),
    speaking: say('Жауап беріп жатырмын', 'Отвечаю', 'Speaking'),
  }[phase];
  const caption = voice.preparing || loading ? '' : voice.partial || spoken || (busy && busy !== status ? busy : '') ||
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
      data-phase={phase} data-paused={reduced}>
      <div className='av-top'>
        <div className='av-state'><i className={listening ? 'on' : ''} /><Clock /><span>{indicator}</span></div>
        <div className='av-languages' role='group' aria-label={say('Сөйлесу тілі', 'Язык разговора', 'Voice language')}>
          {(['kk', 'ru'] as const).map(code => (
            <button key={code} lang={code} aria-pressed={language === code}
              aria-label={code === 'kk' ? 'Қазақша' : 'Русский'} disabled={!!busy}
              onClick={() => {
                if (language === code) return;
                voice.stop();
                voice.clearIssue();
                onLanguage(code);
              }}>{code === 'kk' ? 'ҚАЗ' : 'РУС'}</button>
          ))}
        </div>
        {language !== 'en' && <button aria-label={choose} title={choose} disabled={!!busy || loading}
          onClick={openVoices}><SlidersHorizontal /></button>}
        <button aria-label={sizeLabel} title={sizeLabel} onClick={() => setExpanded(!expanded)}>
          {expanded ? <Minimize2 /> : <Maximize2 />}
        </button>
      </div>
      <VoiceLogo phase={phase} paused={reduced} cue={voice.cue} partial={voice.partial} />
      {loading && <div role='status' className='av-warning'>
        <span>{say('Дауыс пакеті', 'Пакет голоса', 'Voice pack')} · {voice.download} / {language === 'kk' ? 128 : 64} {say('МБ','МБ','MB')}</span>
        <button onClick={voice.removePack} aria-label={cancel}><X /></button>
      </div>}
      {voice.issue && <div role='alert' className='av-warning'>
        <span>{messages[voice.issue]}{' '}
          {language !== 'en' && ['voice', 'pack'].includes(voice.issue) &&
            <button className='av-link' onClick={openVoices}>{choose}</button>}
        </span>
        <button onClick={voice.clearIssue} aria-label={say('Жабу', 'Закрыть', 'Close')}><X /></button>
      </div>}
      <div className='av-bottom'>
        <div className='av-status' role='status'>
          <span className='av-wave' aria-hidden='true'><i /><i /><i /><i /><i /></span>
          {status}
        </div>
        <p className={voice.partial ? 'av-dictating' : ''}>{caption}</p>
        <div className='av-controls'>
          <button disabled={loading} onClick={voice.toggleSound} aria-label={soundLabel} title={soundLabel} aria-pressed={!muted}>
            {muted ? <VolumeX /> : <Volume2 />}
          </button>
          <button className='av-mic' disabled={!micOn && (loading || !!busy || disabled)}
            title={micLabel} aria-label={micLabel} aria-pressed={micOn}
            onClick={() => {
              if (micOn) { voice.pause(); setAutomatic(false); }
              else if (automatic) voice.start(true);
              else { voice.stop(); setShowSetup(true); }
            }}>
            {micOn ? <MicOff /> : <Mic />}
          </button>
          <button disabled={!!busy || loading} onClick={() => playing ? voice.stop() : voice.replay()} title={replay} aria-label={replay}>
            {playing ? <Square fill='currentColor' /> : <Play fill='currentColor' />}
          </button>
          <button className='av-end' onClick={() => { voice.stop(); end(); }} title={hangLabel} aria-label={hangLabel}>
            <PhoneOff />
          </button>
        </div>
      </div>
      <Dialog open={showVoices} onOpenChange={setShowVoices}>
        <DialogContent className='w-[94vw] rounded-2xl max-h-[90dvh] overflow-y-auto'>
          <DialogTitle className='pr-5'>{choose}</DialogTitle>
          <DialogDescription className='leading-6'>{say(
            'Екі нұсқа да жауапты құрылғыда оқиды. Дыбыстауға AI кредиті жұмсалмайды.',
            'Оба голоса работают на устройстве. Озвучивание не расходует кредиты ИИ.',
            'Both options read aloud on this device without AI credits.',
          )}</DialogDescription>
          <button className='av-choice' onClick={() => {
            setShowVoices(false);
            if (voice.installed) voice.replay();
            else void voice.install();
          }}>
            {voice.installed ? <Play /> : <Download />}<span>
              <b>{voice.installed ? say('Дауысты тыңдау', 'Прослушать голос', 'Play voice')
                : say('Қазақша дауыс жүктеу', 'Загрузить русский голос', 'Download voice')}</b>
              {language === 'kk' ? 'Piper · ISSAI · ≈ 158 МБ' : 'Piper · Дмитрий · ≈ 94 МБ'}
            </span>
          </button>
          <button className='av-choice' onClick={() => {
            setShowVoices(false);
            voice.removePack();
            voice.replay();
          }}>
            <Volume2 /><span><b>{say('Құрылғыдағы дауыс', 'Системный голос', 'System voice')}</b>
              {say('Орнатылған дауысты тыңдау', 'Проверить установленный голос', 'Test an installed voice')}</span>
          </button>
          <p className='text-xs text-muted-foreground leading-5'>
            {say('Пакет Hugging Face сайтынан жүктеледі. Браузер оны бос орын болса сақтайды.',
              'Пакет загружается с Hugging Face. Браузер сохранит его, если достаточно места.',
              'The pack downloads from Hugging Face. Your browser can cache it when space permits.')}
            {language === 'kk' && <> <a className='underline' target='_blank' rel='noreferrer' href='https://github.com/IS2AI/Kazakh_TTS'>ISSAI KazakhTTS</a>
              {' · '}<a className='underline' target='_blank' rel='noreferrer' href='https://creativecommons.org/licenses/by/4.0/'>CC BY 4.0</a></>}
          </p>
        </DialogContent>
      </Dialog>
      <Dialog open={showSetup} onOpenChange={setShowSetup}>
        <DialogContent className='w-[94vw] rounded-2xl max-h-[90dvh] overflow-y-auto'>
          <DialogTitle className='pr-5'>{callTitle}</DialogTitle>
          <DialogDescription className='leading-6'>{say(
            'Жауап құрылғыда оқылады. Сөзіңізді тану үшін браузер аудионы сыртқы сервиске жіберуі мүмкін. Жеке деректерді айтпаңыз. Әр жіберілген сұрақ AI лимитіне кіреді.',
            'Ответ озвучивается на устройстве. Для распознавания речи браузер может отправлять аудио внешнему сервису. Не называйте личные данные. Каждый вопрос расходует лимит ИИ.',
            'Replies are read on this device. Your browser may send audio to a speech recognition service. Avoid personal details. Each sent question counts toward your AI limit.',
          )}</DialogDescription>
          <button className='av-choice' onClick={() => { setShowSetup(false); setAutomatic(true); voice.start(true); }}>
            <AudioLines /><span><b>{say('Дауыспен сөйлесу', 'Говорить с AI', 'Hands-free conversation')}</b>
            {say('Сөзіңізді аяқтағанда сұрақ жіберіледі. Жауаптан кейін микрофон қайта қосылады.',
              'Когда вы закончите говорить, вопрос отправится. После ответа микрофон включится снова.',
              'Finish speaking to send. The mic comes back on after each reply.')}</span>
          </button>
          <button className='av-choice' onClick={() => { setShowSetup(false); voice.start(false); }}>
            <Mic /><span><b>{say('Алдымен мәтінді тексеру', 'Сначала проверить текст', 'Review before sending')}</b>
            {say('Айтқаныңыз чатқа жазылады. Жіберу үшін көрсеткіні басыңыз.', 'Слова появятся в поле ввода. Чтобы отправить, нажмите стрелку.', 'Dictate a message, then press the arrow to send.')}</span>
          </button>
        </DialogContent>
      </Dialog>
    </section>
  );
}
