import { strict as assert } from 'node:assert';
import test from 'node:test';
import { echoOfVoice, locales, mouthAt, pickVoice, segments } from '../src/components/aidana/speech.ts';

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

test('word boundary aligns the jaw to Kazakh and Russian speech, then relaxes', () => {
  const pose = (offset: number) => mouthAt({ text: 'бәуөипя', offset, start: 480 }, 480);
  assert.equal(pose(0).open, 0);
  assert.ok(pose(1).open > .85);
  assert.ok(pose(2).round > .9);
  assert.ok(pose(3).round > .8);
  assert.ok(pose(4).wide > .7);
  assert.equal(pose(5).open, 0);
  assert.ok(pose(6).open > .85);
  assert.deepEqual(mouthAt({text: 'тест', offset: 0, start: 0}, 1000), mouthAt(null, 0));
});
