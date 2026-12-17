import type { Language } from '../../../supabase/functions/legal-case/schema';

export const locales = { kk: 'kk-KZ', ru: 'ru-RU', en: 'en-US' };

// Stay in the language selected for this turn, even if the OS default is different.
export function pickVoice(voices: SpeechSynthesisVoice[], lang: Language) {
  const candidates = voices.filter(v => v.lang.toLowerCase().split(/[-_]/)[0] === lang);
  const score = (v: SpeechSynthesisVoice) =>
    Number(/aigul|айг[үу]ль?|svetlana|светлана|milena|милена|irina|ирина|katya|katja|екатерина|samantha|zira|aria\b|jenny|female/i.test(v.name)) * 10 +
    Number(/neural|natural|premium/i.test(v.name)) * 4 + Number(v.localService) * 2 + Number(v.default);
  return candidates.sort((a, b) => score(b) - score(a))[0];
}

// Some engines stop in the middle of long utterances. Keep sentences together where possible.
export function segments(text: string) {
  const words = text.replace(/https?:\/\/\S+/gi, '').replace(/[*_#`]+/g, '').trim().split(/\s+/);
  const parts: string[] = [];
  let part = '';
  for (const word of words) {
    if (part && (part.length + word.length > 155 || /[.?!…]$/.test(part))) {
      parts.push(part);
      part = '';
    }
    part = part ? part + ' ' + word : word;
    while (part.length > 160) {
      parts.push(part.slice(0, 160));
      part = part.slice(160);
    }
  }
  if (part) parts.push(part);
  return parts;
}

export type Cue = { text: string; start: number; offset: number };

export type VoicePhase = 'idle' | 'listening' | 'thinking' | 'speaking';

export function voicePhase(busy: boolean, speaking: boolean, listening: boolean): VoicePhase {
  // The microphone can still be listening for an interruption during playback.
  if (busy) return 'thinking';
  if (speaking) return 'speaking';
  return listening ? 'listening' : 'idle';
}

// Native synthesis reports word boundaries, not a PCM stream. Anchor each pulse
// to those events, estimating syllables between them or on engines without boundaries.
export function speechPulse(cue: Cue | null, now: number) {
  if (!cue || now < cue.start) return 0;
  let elapsed = now - cue.start;
  for (let i = cue.offset; i < cue.text.length; i++) {
    const letter = cue.text[i];
    const vowel = /[аәоөёүұуяиюіыэеaeiou]/i.test(letter);
    const pause = /[.,!?…—:\s]/.test(letter);
    const duration = /[.!?…]/.test(letter) ? 235 : /[,—:]/.test(letter) ? 135
      : vowel ? 104 : pause ? 50 : 65;
    if (elapsed < duration) {
      if (pause) return 0;
      const strength = vowel ? 1 : i === cue.offset ? .8 : .46;
      return strength * (.6 + .4 * Math.sin(Math.PI * elapsed / duration));
    }
    elapsed -= duration;
  }
  return 0;
}

export function echoOfVoice(heard: string, prompt: string) {
  const normalize = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  const words = normalize(prompt);
  const phrase = normalize(heard);
  if (!phrase || words.includes(phrase)) return true;
  const tokens = phrase.split(' ');
  const spoken = new Set(words.split(' '));
  return tokens.filter(t => spoken.has(t)).length / tokens.length >= .7;
}
