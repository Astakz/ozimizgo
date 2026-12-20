import assert from 'node:assert/strict';
import { test } from 'node:test';
import { registrationPassword } from '../src/utils/registrationPassword';

test('six letters suffice in either case, including Kazakh and Russian', () => {
  for (const input of ['summer', 'Summer', 'SUMMER', 'Әріпте', 'жұлдыз', 'Радуга', 'Алақан57@', '9абв@ГДЕ']) {
    const result = registrationPassword(input);
    assert.equal(result.valid, true);
    assert.equal(result.count, 6);
  }
});

test('numbers, punctuation, whitespace and emojis cannot stand in for letters', () => {
  assert.equal(registrationPassword('').level, 0);
  for (const input of ['abcde', '123456789@', 'әлем!2@', '  a b c d e    ', '😀😀😀😀😀😀', 'a\u0301bcde123@']) {
    assert.equal(registrationPassword(input).valid, false);
  }
});

test('the estimate is advisory and does not reward predictable patterns', () => {
  for (const input of ['Пароль012345@', 'Password12345!', 'ABCDabcdabcd123@', 'abcdeFGHIJKL23@', 'Qwerty123456@', 'aaaaaa']) {
    const result = registrationPassword(input);
    assert.equal(result.valid, true);
    assert.equal(result.level, 1);
  }
});

test('strength improves with length and variety, and long passphrases also qualify', () => {
  assert.equal(registrationPassword('жұлдыз').level, 1);
  assert.equal(registrationPassword('Жұлдыз76@').level, 2);
  assert.equal(registrationPassword('ЖұлдызСәуле67@').level, 3);
  assert.equal(registrationPassword('ЖұлдызСәулеТеңіз67@').level, 4);
  assert.equal(registrationPassword('кітап табиғат дәстүр әлем').level, 4);
});
