import type { Language } from '../../../supabase/functions/legal-case/schema';
import { localVoices, locales, rate, type Cue } from './speech.ts';

// Some devices populate the voice registry only after getVoices() is first called.
// Recheck on both the event and a deadline (several browsers omit the event).
export function speakNative(
  language: Language, parts: string[], signal: AbortSignal,
  cue: (value: Cue) => void, done: () => void, failed: (blocked: boolean) => void,
) {
  const synth = window.speechSynthesis;
  if (!synth || !window.SpeechSynthesisUtterance) return failed(false);
  let current: SpeechSynthesisUtterance | undefined;
  let timer: number;
  let part = 0;
  let choice = 0;
  let voices: SpeechSynthesisVoice[] = [];
  const cleanup = () => {
    clearTimeout(timer);
    synth.removeEventListener('voiceschanged', load);
    signal.removeEventListener('abort', cleanup);
    if (current) {
      current = undefined;
      synth.cancel();
    }
  };
  function next() {
    if (signal.aborted) return;
    if (part === parts.length) { cleanup(); return done(); }
    const voice = voices[choice];
    if (!voice) { cleanup(); return failed(false); }
    const text = parts[part];
    const utterance = new window.SpeechSynthesisUtterance(text);
    current = utterance;
    utterance.lang = voice.lang.replace('_', '-') || locales[language];
    utterance.voice = voice;
    utterance.rate = rate;
    let started = false;
    function retry(blocked = false) {
      if (current !== utterance) return;
      current = undefined;
      clearTimeout(timer);
      synth.cancel();
      if (blocked || started) { cleanup(); return failed(blocked); }
      choice++;
      next();
    }
    const mark = (offset: number) => {
      if (current !== utterance) return;
      if (!started) {
        started = true;
        clearTimeout(timer);
        timer = window.setTimeout(retry, 6000 + text.length * 165);
      }
      cue({ text, start: performance.now(), offset, speed: rate });
    };
    utterance.onstart = () => mark(0);
    utterance.onboundary = e => { if (e.charIndex >= 0 && e.charIndex < text.length) mark(e.charIndex); };
    utterance.onend = () => {
      if (current !== utterance) return;
      clearTimeout(timer);
      current = undefined;
      part++;
      next();
    };
    utterance.onerror = e => retry(e.error === 'not-allowed');
    timer = window.setTimeout(retry, 3000);
    try {
      if (synth.paused) synth.resume();
      synth.speak(utterance);
    } catch { retry(); }
  }
  function load() {
    if (signal.aborted || current) return;
    voices = localVoices(synth.getVoices(), language);
    if (voices.length) {
      clearTimeout(timer);
      synth.removeEventListener('voiceschanged', load);
      next();
    }
  }
  signal.addEventListener('abort', cleanup, { once: true });
  synth.addEventListener('voiceschanged', load);
  timer = window.setTimeout(() => {
    load();
    if (!voices.length) { cleanup(); failed(false); }
  }, 1800);
  load();
}
