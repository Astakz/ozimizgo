import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { Language } from '../../../supabase/functions/legal-case/schema';
import { type Cue, echoOfVoice, locales, pickVoice, segments } from './speech';

type Recognition = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onstart: () => void;
  onresult: (e: { results: SpeechRecognitionResultList }) => void;
  onend: () => void;
  onerror: (e: { error: string }) => void;
  start: () => void;
  abort: () => void;
};
type Engine = new () => Recognition;
type Browser = Window & { SpeechRecognition?: Engine; webkitSpeechRecognition?: Engine };
type Issue = 'mic' | 'permission' | 'network' | 'silence' | 'voice' | 'language' | '';
type Options = {
  lang: Language;
  busy: boolean;
  disabled: boolean;
  response: string;
  responseLanguage: Language;
  responseId: number;
  greeting: string;
  onFinal: (text: string, automatic: boolean) => boolean;
};

export function useVoice(options: Options) {
  const { lang, busy, disabled, responseId } = options;
  const props = useRef(options);
  useLayoutEffect(() => { props.current = options; });
  const [listening, setListening] = useState(false);
  const [partial, setPartial] = useState('');
  const [spoken, setSpoken] = useState('');
  const [muted, setMuted] = useState(false);
  const [handsFree, setHandsFree] = useState(false);
  const [issue, setIssue] = useState<Issue>('');
  const cue = useRef<Cue | null>(null);
  const mic = useRef<Recognition>();
  const reading = useRef<SpeechSynthesisUtterance>();
  const automatic = useRef(false);
  const awaitingAnswer = useRef(false);
  const mute = useRef(false);
  const previous = useRef(responseId);
  const timers = useRef({ restart: 0, timeout: 0, echoUntil: 0, echo: '' });

  function silence() {
    clearTimeout(timers.current.timeout);
    const running = reading.current;
    reading.current = undefined;
    cue.current = null;
    if (running) {
      timers.current.echoUntil = performance.now() + 900;
      window.speechSynthesis?.cancel();
    }
    setSpoken('');
  }

  const disconnect = useCallback(() => {
    clearTimeout(timers.current.restart);
    const old = mic.current;
    mic.current = undefined;
    old?.abort();
    setListening(false);
    setPartial('');
  }, []);

  const pause = useCallback(() => {
    automatic.current = false;
    awaitingAnswer.current = false;
    setHandsFree(false);
    disconnect();
  }, [disconnect]);

  function resume(delay = 320) {
    clearTimeout(timers.current.restart);
    if (!automatic.current) return;
    timers.current.restart = window.setTimeout(() => {
      if (automatic.current && !mic.current && !document.hidden) listen();
    }, delay);
  }

  function listen() {
    if (props.current.disabled || props.current.busy || document.hidden || mic.current) return;
    const browser = window as Browser;
    const Recognizer = browser.SpeechRecognition || browser.webkitSpeechRecognition;
    if (!Recognizer || !window.isSecureContext) {
      pause();
      setIssue('mic');
      return;
    }
    setIssue('');
    try {
      const engine = new Recognizer();
      mic.current = engine;
      engine.lang = locales[props.current.lang];
      engine.interimResults = true;
      engine.continuous = false;
      engine.onstart = () => {
        if (engine === mic.current) setListening(true);
      };
      engine.onresult = ({ results }) => {
        if (engine !== mic.current || document.hidden) return;
        const text = Array.from(results, r => r[0]?.transcript || '').join(' ').trim();
        const final = results[results.length - 1]?.isFinal;
        if (!text) return;
        // During hands-free playback, reject the loudspeaker's own words.
        // A genuine interruption immediately cancels the remaining utterances.
        if (reading.current || performance.now() < timers.current.echoUntil) {
          if (echoOfVoice(text, timers.current.echo)) return;
          if (!final && text.length < 4) return;
          silence();
        }
        setPartial(text);
        if (!final) return;
        disconnect();
        if (props.current.disabled || props.current.busy) return pause();
        awaitingAnswer.current = props.current.onFinal(text, automatic.current);
        if (!awaitingAnswer.current) pause();
      };
      engine.onerror = ({ error }) => {
        if (engine !== mic.current) return;
        if (error === 'no-speech' && reading.current) return;
        pause();
        setIssue(error === 'not-allowed' || error === 'service-not-allowed' ? 'permission'
          : error === 'network' ? 'network' : error === 'no-speech' ? 'silence'
          : error === 'language-not-supported' ? 'language' : 'mic');
      };
      engine.onend = () => {
        if (engine !== mic.current) return;
        mic.current = undefined;
        setListening(false);
        setPartial('');
        if (reading.current) {
          // Single-utterance engines can end on an echo before the user interrupts.
          resume(600);
        } else {
          pause();
          setIssue('silence');
        }
      };
      engine.start();
    } catch {
      pause();
      setIssue('mic');
    }
  }

  function play(text: string, language: Language) {
    silence();
    const synth = window.speechSynthesis;
    if (!text || mute.current || document.hidden) return resume();
    const voice = synth && pickVoice(synth.getVoices(), language);
    const fail = () => {
      silence();
      pause();
      setIssue('voice');
    };
    if (!synth || !window.SpeechSynthesisUtterance || (!voice && synth.getVoices().length)) return fail();
    const phrases = segments(text);
    if (!phrases.length) return resume();
    let index = 0;
    const next = () => {
      if (index >= phrases.length) {
        reading.current = undefined;
        timers.current.echoUntil = performance.now() + 900;
        cue.current = null;
        setSpoken('');
        // Start a fresh recognition turn, dropping interim loudspeaker audio.
        disconnect();
        resume();
        return;
      }
      const part = phrases[index++];
      const speech = new SpeechSynthesisUtterance(part);
      speech.lang = locales[language];
      if (voice) speech.voice = voice;
      speech.rate = .98;
      reading.current = speech;
      speech.onstart = () => {
        if (reading.current !== speech) return;
        timers.current.echo = phrases.slice(Math.max(0, index - 2), index).join(' ');
        setSpoken(part);
        cue.current = { text: part, start: performance.now(), offset: 0 };
        if (index === 1) resume(500);
      };
      speech.onboundary = e => {
        if (reading.current === speech && e.charIndex >= 0 && e.charIndex < part.length) {
          cue.current = { text: part, start: performance.now(), offset: e.charIndex };
        }
      };
      speech.onend = () => {
        if (reading.current !== speech) return;
        clearTimeout(timers.current.timeout);
        next();
      };
      speech.onerror = () => { if (reading.current === speech) fail(); };
      timers.current.timeout = window.setTimeout(fail, 10000 + part.length * 165);
      try {
        synth.speak(speech);
      } catch { fail(); }
    };
    setIssue('');
    next();
  }

  useEffect(() => {
    // Voices load asynchronously on some devices. Warm the list before the first reply.
    window.speechSynthesis?.getVoices();
    function leave() {
      pause();
      silence();
    }
    const visibility = () => { if (document.hidden) leave(); };
    document.addEventListener('visibilitychange', visibility);
    window.addEventListener('pagehide', leave);
    return () => {
      document.removeEventListener('visibilitychange', visibility);
      window.removeEventListener('pagehide', leave);
      leave();
    };
  }, [lang, pause]);

  useEffect(() => {
    if (disabled || (busy && !awaitingAnswer.current)) pause();
    if (busy) {
      disconnect();
      silence();
    }
  }, [busy, disabled, disconnect, pause]);

  // Only play new responses. Opening a saved conversation must never read it aloud.
  const player = useRef(play);
  useLayoutEffect(() => { player.current = play; });
  useEffect(() => {
    if (busy) return;
    const newer = responseId > previous.current;
    previous.current = responseId;
    if (awaitingAnswer.current && !newer) pause();
    awaitingAnswer.current = false;
    if (newer) player.current(props.current.response, props.current.responseLanguage);
  }, [responseId, busy, pause]);

  return {
    cue, spoken, partial, listening, issue, muted, handsFree,
    clearIssue: () => setIssue(''),
    start(auto: boolean) {
      silence();
      automatic.current = auto;
      setHandsFree(auto);
      listen();
    },
    pause,
    stop() { pause(); silence(); },
    replay() {
      pause();
      mute.current = false;
      setMuted(false);
      play(options.response || options.greeting, options.response ? options.responseLanguage : lang);
    },
    toggleSound() {
      mute.current = !mute.current;
      setMuted(mute.current);
      if (mute.current) {
        silence();
        resume();
      } else if (!mic.current && !busy) play(options.response || options.greeting, options.response ? options.responseLanguage : lang);
    },
  };
}
