import type { Language } from '../../../supabase/functions/legal-case/schema';

export const locales = { kk: 'kk-KZ', ru: 'ru-RU', en: 'en-US' };

// Never let the OS fall back to an unrelated language or an online service.
export function localVoices(voices: SpeechSynthesisVoice[], lang: Language) {
  const score = (v: SpeechSynthesisVoice) =>
    Number(/neural|natural|premium|естествен|жанды/i.test(v.name)) * 12 +
    Number(/enhanced|улучшенн|high quality/i.test(v.name)) * 6 +
    Number(v.lang.replace('_', '-').toLowerCase() === locales[lang].toLowerCase()) * 2 +
    Number(!!v.default);
  return voices.filter(v => v.localService === true && v.lang.toLowerCase().split(/[-_]/)[0] === lang)
    .sort((a, b) => score(b) - score(a));
}

export const rate = 1.1;

// Some engines stop in the middle of long utterances. Keep sentences together where possible.
export function segments(text: string, neural = false) {
  const words = text.replace(/https?:\/\/\S+/gi, '').replace(/[*_#`]+/g, '').trim().split(/\s+/);
  const parts: string[] = [];
  let part = '';
  for (const word of words) {
    // Start a neural reply with a short phrase while rendering the next one.
    const first = neural && !parts.length;
    const boundary = first ? part.length >= 15 && /[.?!…,]$/.test(part) : part.length > 92 && /[.?!…]$/.test(part);
    if (part && (part.length + word.length > (first ? 65 : 155) || boundary)) {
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

export type Cue = { text: string; start: number; offset: number; speed?: number };

export type VoicePhase = 'idle' | 'listening' | 'thinking' | 'speaking';

export function voicePhase(busy: boolean, speaking: boolean, listening: boolean): VoicePhase {
  if (busy) return 'thinking';
  if (speaking) return 'speaking';
  return listening ? 'listening' : 'idle';
}

// Native synthesis reports word boundaries, not a PCM stream. Anchor each pulse
// to those events, estimating syllables between them or on engines without boundaries.
export function speechPulse(cue: Cue | null, now: number) {
  if (!cue || now < cue.start) return 0;
  let elapsed = (now - cue.start) * (cue.speed ?? 1);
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
