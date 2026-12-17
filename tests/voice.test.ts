import { strict as assert } from 'node:assert';
import test from 'node:test';
import { echoOfVoice, locales, speechPulse, voicePhase, pickVoice, segments } from '../src/components/voice/speech.ts';

test('voice selection respects the active language even with a different device default', () => {
  const voices = [
    { name: 'Default', lang: 'ru-RU', default: true, localService: true },
    { name: 'Kazakh', lang: 'kk_KZ', default: false, localService: true },
    { name: 'Aigul Neural', lang: 'kk-KZ', default: false, localService: false },
  ] as SpeechSynthesisVoice[];
  assert.equal(locales.kk, 'kk-KZ');
  assert.equal(locales.ru, 'ru-RU');
  assert.equal(pickVoice(voices, 'kk'), voices[2]);
  assert.equal(pickVoice(voices, 'ru'), voices[0]);
  assert.equal(pickVoice(voices, 'en'), undefined);
});

test('short speech chunks keep the text in order and skip raw URLs', () => {
  const answer = 'Сәлеметсіз бе! Құжатты бірге қарап шығайық. '.repeat(10).trim();
  const spoken = segments('**' + answer + '** https://example.com/long');
  assert.equal(spoken.join(' '), answer);
  assert.equal(spoken[0], 'Сәлеметсіз бе!');
  assert.ok(spoken.every(p => p.length <= 160));
  assert.deepEqual(segments(''), []);
  assert.ok(segments('a'.repeat(501)).every(p => p.length <= 160));
});

test('rejects playback echo and accepts a new interruption in Kazakh and Russian', () => {
  assert.ok(echoOfVoice('  БІРГЕ қарап   шығайық', 'Құжатты бірге қарап шығайық.'));
  assert.ok(echoOfVoice('проверьте срок', 'Пожалуйста, проверьте срок.'));
  assert.ok(!echoOfVoice('Сұрағым бар, тоқтаңыз', 'Құжатты бірге қарап шығайық.'));
  assert.ok(!echoOfVoice('Секунду, я хочу уточнить', 'Проверьте срок.'));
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
