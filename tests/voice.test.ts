import { strict as assert } from 'node:assert';
import test from 'node:test';
import { speakNative } from '../src/components/voice/native.ts';
import { locales, speechPulse, voicePhase, localVoices, segments } from '../src/components/voice/speech.ts';

test('voice selection respects the active language even with a different device default', () => {
  const voices = [
    { name: 'Default', lang: 'ru-RU', default: true, localService: true },
    { name: 'Kazakh', lang: 'kk_KZ', default: false, localService: true },
    { name: 'Aigul Neural', lang: 'kk-KZ', default: false, localService: false },
  ] as SpeechSynthesisVoice[];
  assert.equal(locales.kk, 'kk-KZ');
  assert.equal(locales.ru, 'ru-RU');
  assert.deepEqual(localVoices(voices, 'kk'), [voices[1]]);
  assert.deepEqual(localVoices(voices, 'ru'), [voices[0]]);
  assert.deepEqual(localVoices(voices, 'en'), []);
  assert.deepEqual(localVoices([voices[2]], 'kk'), []);
  const neural = { ...voices[0], name: 'Natural', default: false };
  assert.deepEqual(localVoices([...voices, neural], 'ru'), [neural, voices[0]]);
});

test('short speech chunks keep the text in order and skip raw URLs', () => {
  const answer = 'Сәлеметсіз бе! Құжатты бірге қарап шығайық. '.repeat(10).trim();
  const spoken = segments('**' + answer + '** https://example.com/long');
  assert.equal(spoken.join(' '), answer);
  assert.ok(spoken[0].includes('Сәлеметсіз бе! Құжатты бірге қарап шығайық.'));
  assert.ok(spoken.every(p => p.length <= 160));
  assert.deepEqual(segments(''), []);
  assert.ok(segments('a'.repeat(501)).every(p => p.length <= 160));
});

test('playback takes priority over an open mic and yields to a new request', () => {
  assert.equal(voicePhase(false, false, false), 'idle');
  assert.equal(voicePhase(false, false, true), 'listening');
  assert.equal(voicePhase(false, true, true), 'speaking');
  assert.equal(voicePhase(false, true, false), 'speaking');
  assert.equal(voicePhase(true, true, true), 'thinking');
});

test('word boundaries re-anchor the wave and silence clears it', () => {
  const cue = { text: 'Иә, отвечает.', offset: 0, start: 100 };
  assert.equal(speechPulse(null, 150), 0);
  assert.equal(speechPulse(cue, 88), 0);
  assert.ok(speechPulse(cue, 152) > .9);
  assert.equal(speechPulse(cue, 310), 0);
  assert.ok(speechPulse({ ...cue, offset: 4, start: 258 }, 310) > .9);
  assert.equal(speechPulse(cue, 3000), 0);
});

test('neural audio starts with the first short phrase and retains the full answer', () => {
  const first = 'У меня есть вопрос.';
  const answer = first + ' ' + 'Расскажите подробнее. '.repeat(15).trim();
  const parts = segments(answer, true);
  assert.equal(parts[0], first);
  assert.equal(parts.join(' '), answer);
});

test('wait for local voices, retry a failed voice, and drop callbacks after hangup', () => {
  const registry = new EventTarget();
  const voices = [{ lang: 'kk-KZ', name: 'Remote', localService: false }];
  const attempts: SpeechSynthesisUtterance[] = [];
  const synth = Object.assign(registry, {
    getVoices: () => voices,
    speak: (utterance: SpeechSynthesisUtterance) => attempts.push(utterance),
    cancel: () => {},
  });
  const controller = new AbortController();
  const original = Object.getOwnPropertyDescriptor(globalThis, 'window');
  class Utterance {
    text: string;
    constructor(text: string) { this.text = text; }
  }
  Object.defineProperty(globalThis, 'window', { configurable: true,
    value: { setTimeout, speechSynthesis: synth, SpeechSynthesisUtterance: Utterance } });
  try {
    const played: string[] = [];
    speakNative('kk', ['Бір', 'Екі', 'Үш'], controller.signal, cue => played.push(cue.text),
      () => assert.fail('early end'), () => assert.fail('did not retry'));
    assert.equal(attempts.length, 0);
    voices.push({ lang: 'kk-KZ', name: 'Premium', localService: true },
      { lang: 'kk_KZ', name: 'Local', localService: true });
    registry.dispatchEvent(new Event('voiceschanged'));
    assert.equal(attempts[0].voice, voices[1]);
    attempts[0].onerror({ error: 'voice-unavailable' } as SpeechSynthesisErrorEvent);
    assert.equal(attempts[1].voice, voices[2]);
    attempts[1].onstart({} as SpeechSynthesisEvent);
    attempts[1].onend({} as SpeechSynthesisEvent);
    assert.equal(attempts[2].text, 'Екі');
    controller.abort();
    attempts[2].onstart({} as SpeechSynthesisEvent);
    attempts[2].onend({} as SpeechSynthesisEvent);
    assert.deepEqual(played, ['Бір']);
    assert.equal(attempts.length, 3);
  } finally {
    controller.abort();
    if (original) Object.defineProperty(globalThis, 'window', original);
    else Reflect.deleteProperty(globalThis, 'window');
  }
});
