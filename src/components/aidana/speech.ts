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
export type Pose = { open: number; round: number; wide: number };
const rest = { open: .12, round: 0, wide: 0 };

function viseme(letter: string): Pose {
  if (/[мбпmbp]/.test(letter)) return { open: 0, round: .12, wide: 0 };
  if (/[аәяa]/.test(letter)) return { open: .97, round: .05, wide: .4 };
  if (/[оөёo]/.test(letter)) return { open: .74, round: .9, wide: 0 };
  if (/[уұүюuw]/.test(letter)) return { open: .43, round: 1, wide: 0 };
  if (/[еэиіыейeiy]/.test(letter)) return { open: .44, round: 0, wide: .86 };
  if (/[фвfv]/.test(letter)) return { open: .13, round: 0, wide: .32 };
  if (/[жшчщсзцsz]/.test(letter)) return { open: .25, round: .29, wide: .18 };
  if (/\p{L}|\d/u.test(letter)) return { open: .39, round: .07, wide: .18 };
  return rest;
}

// Re-anchor to native word boundaries when provided. In between, estimate timing
// from the sounds. Speech synthesis does not expose a PCM stream or phoneme times.
export function mouthAt(cue: Cue | null, now: number): Pose {
  if (!cue) return rest;
  const text = cue.text.toLowerCase();
  let elapsed = Math.max(0, now - cue.start);
  for (let i = cue.offset; i < text.length; i++) {
    const duration = /[.!?…]/.test(text[i]) ? 235 : /[,—:]/.test(text[i]) ? 130 :
      /[аәоөёүұуяиюіыэеaeiou]/.test(text[i]) ? 94 : /\s/.test(text[i]) ? 47 : 64;
    if (elapsed < duration) {
      const a = viseme(text[i]);
      const b = viseme(text[i + 1] || ' ');
      const blend = (1 - Math.cos(Math.PI * elapsed / duration)) / 2;
      return {
        open: a.open + (b.open - a.open) * blend,
        wide: a.wide + (b.wide - a.wide) * blend,
        round: a.round + (b.round - a.round) * blend,
      };
    }
    elapsed -= duration;
  }
  return rest;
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
