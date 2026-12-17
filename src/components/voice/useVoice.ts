import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { Language } from '../../../supabase/functions/legal-case/schema';
import { type Cue, locales, segments } from './speech';
import { speakNative } from './native';
import { createPack } from './pack';

type Recognition = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  processLocally?: boolean;
  onstart: () => void;
  onresult: (e: { results: SpeechRecognitionResultList }) => void;
  onend: () => void;
  onerror: (e: { error: string }) => void;
  start: () => void;
  abort: () => void;
};
type Engine = {
  new (): Recognition;
  available?: (options: { langs: string[]; processLocally: boolean }) => Promise<string>;
};
type Browser = Window & { SpeechRecognition?: Engine; webkitSpeechRecognition?: Engine };
type Issue = 'mic' | 'permission' | 'network' | 'silence' | 'voice' | 'blocked' | 'language' | 'pack' | '';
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
  const [preparing, setPreparing] = useState(false);
  const [download, setDownload] = useState<number | null>(null);
  const [installed, setInstalled] = useState(false);
  const pack = useRef<ReturnType<typeof createPack>>();
  const cue = useRef<Cue | null>(null);
  const mic = useRef<Recognition>();
  const reading = useRef<AbortController>();
  const automatic = useRef(false);
  const awaitingAnswer = useRef(false);
  const mute = useRef(false);
  const previous = useRef(responseId);
  const restart = useRef<number>();
  const localDictation = useRef(false);

  const silence = useCallback(() => {
    reading.current?.abort();
    reading.current = undefined;
    cue.current = null;
    setSpoken('');
    setPreparing(false);
  }, []);

  const disconnect = useCallback(() => {
    clearTimeout(restart.current);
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

  const removePack = useCallback(() => {
    pack.current?.close();
    pack.current = undefined;
    setInstalled(false);
    setDownload(null);
  }, []);

  function resume(retrying = false) {
    clearTimeout(restart.current);
    if (!automatic.current || props.current.disabled) return;
    restart.current = window.setTimeout(() => {
      if (automatic.current && !reading.current && !document.hidden) listen(retrying);
    }, 180);
  }

  function listen(retrying = false) {
    if (props.current.disabled || props.current.busy || document.hidden || mic.current || reading.current) return;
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
      if (localDictation.current && 'processLocally' in engine) engine.processLocally = true;
      engine.interimResults = true;
      engine.continuous = false;
      let interim = '';
      engine.onstart = () => {
        if (engine === mic.current) setListening(true);
      };
      engine.onresult = ({ results }) => {
        if (engine !== mic.current || document.hidden) return;
        interim = Array.from(results, r => r[0]?.transcript || '').join(' ').trim();
        setPartial(interim);
        if (!interim || !results[results.length - 1]?.isFinal) return;
        disconnect();
        if (props.current.disabled || props.current.busy) return pause();
        awaitingAnswer.current = props.current.onFinal(interim, automatic.current);
        if (!awaitingAnswer.current) pause();
      };
      const quiet = () => {
        if (engine !== mic.current) return;
        disconnect();
        if (!interim && automatic.current && !retrying) return resume(true);
        pause();
        // Preserve unfinished recognition as a draft without spending a request.
        if (interim && !props.current.busy && !props.current.disabled) props.current.onFinal(interim, false);
        else setIssue('silence');
      };
      engine.onerror = ({ error }) => {
        if (engine !== mic.current) return;
        if (error === 'no-speech') return quiet();
        pause();
        setIssue(error === 'not-allowed' || error === 'service-not-allowed' ? 'permission'
          : error === 'network' ? 'network' : error === 'language-not-supported' ? 'language' : 'mic');
      };
      engine.onend = quiet;
      engine.start();
    } catch {
      pause();
      setIssue('mic');
    }
  }

  function play(text: string, language: Language) {
    disconnect();
    silence();
    const parts = segments(text, pack.current?.lang === language);
    if (!parts.length || mute.current || document.hidden) return resume();
    reading.current = new AbortController();
    const { signal } = reading.current;
    setIssue('');
    setPreparing(true);
    const mark = (value: Cue) => {
      if (signal.aborted) return;
      cue.current = value;
      setSpoken(value.text);
      setPreparing(false);
    };
    const done = () => {
      if (signal.aborted) return;
      silence();
      resume();
    };
    const fail = (problem: Issue) => {
      if (signal.aborted) return;
      silence();
      pause();
      if (problem === 'pack') removePack();
      setIssue(problem);
    };
    const voice = pack.current;
    if (voice?.lang === language) {
      void voice.play(parts, signal, mark).then(done, e => fail(e.message === 'blocked' ? 'blocked' : 'pack'));
    } else {
      speakNative(language, parts, signal, mark, done, blocked => fail(blocked ? 'blocked' : 'voice'));
    }
  }

  function replay() {
    pause();
    mute.current = false;
    setMuted(false);
    const { response, responseLanguage, greeting, lang } = props.current;
    const read = () => play(responseLanguage === lang && response ? response : greeting, lang);
    const voice = pack.current;
    if (!voice) return read();
    void voice.resume().then(() => {
      if (pack.current === voice && !props.current.busy && !mic.current) read();
    }, () => setIssue('blocked'));
  }

  async function install() {
    if (lang === 'en') return;
    pause();
    silence();
    removePack();
    setIssue('');
    setDownload(0);
    let voice: typeof pack.current;
    try {
      voice = pack.current = createPack(lang, setDownload);
      await voice.ready;
      if (pack.current !== voice) return;
      setDownload(null);
      setInstalled(true);
      if (!props.current.busy && !document.hidden) replay();
    } catch {
      if (pack.current !== voice) return;
      removePack();
      setIssue('pack');
    }
  }

  const player = useRef(play);
  useLayoutEffect(() => { player.current = play; });
  useEffect(() => {
    let active = true;
    const browser = window as Browser;
    const Recognizer = browser.SpeechRecognition || browser.webkitSpeechRecognition;
    localDictation.current = false;
    Recognizer?.available?.({ langs: [locales[lang]], processLocally: true }).then(value => {
      if (active) localDictation.current = value === 'available';
    }).catch(() => {});
    // Only a greeting on a fresh call, never auto-read a previous conversation.
    if (!props.current.busy && !props.current.disabled && (!props.current.responseId || props.current.responseLanguage !== lang)) {
      player.current(props.current.greeting, lang);
    }
    function leave() {
      pause();
      silence();
    }
    const visibility = () => { if (document.hidden) leave(); };
    document.addEventListener('visibilitychange', visibility);
    window.addEventListener('pagehide', leave);
    return () => {
      active = false;
      document.removeEventListener('visibilitychange', visibility);
      window.removeEventListener('pagehide', leave);
      leave();
      removePack();
    };
  }, [lang, pause, silence, removePack]);

  useEffect(() => {
    if (disabled || (busy && !awaitingAnswer.current)) pause();
    if (busy) {
      disconnect();
      silence();
      if (pack.current && download !== null) removePack();
    }
  }, [busy, disabled, disconnect, pause, silence, removePack, download]);

  useEffect(() => {
    if (busy) return;
    const newer = responseId > previous.current;
    previous.current = responseId;
    if (awaitingAnswer.current && !newer) pause();
    awaitingAnswer.current = false;
    if (newer) player.current(props.current.response, props.current.responseLanguage);
  }, [responseId, busy, pause]);

  return {
    cue, spoken, partial, listening, issue, muted, handsFree, preparing,
    download, installed, install, removePack, replay,
    clearIssue: () => setIssue(''),
    start(auto: boolean) {
      silence();
      automatic.current = auto;
      setHandsFree(auto);
      if (pack.current) void pack.current.resume().catch(() => setIssue('blocked'));
      listen();
    },
    pause,
    stop() { pause(); silence(); },
    toggleSound() {
      mute.current = !mute.current;
      setMuted(mute.current);
      if (mute.current) {
        silence();
        resume();
      } else if (!mic.current && !busy) replay();
    },
  };
}
