import assert from 'node:assert/strict';
import { test } from 'node:test';
import { passwordRejection, registrationPassword, suggestRegistrationPassword } from '../src/utils/registrationPassword';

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

test('a word followed by a year and punctuation is flagged locally but the server has final say', () => {
  for (const input of ['Sample1998!', 'Мысалдар2012@', 'Образец1987']) {
    const result = registrationPassword(input);
    assert.equal(result.valid, true);
    assert.equal(result.predictable, true);
    assert.equal(result.level, 1);
  }
});

test('classifies modern and legacy auth errors without treating unrelated failures as a password error', () => {
  assert.equal(passwordRejection({ code: 'weak_password', reasons: ['pwned'] }), 'unsafe');
  assert.equal(passwordRejection(new Error('Password is known to be weak and easy to guess, please choose a different one.')), 'unsafe');
  assert.equal(passwordRejection({ name: 'AuthWeakPasswordError', reasons: ['characters'] }), 'characters');
  assert.equal(passwordRejection({ code: 'weak_password', reasons: ['length'] }), 'length');
  assert.equal(passwordRejection({ code: 'weak_password' }), 'weak');
  assert.equal(passwordRejection({ code: 'user_already_exists' }), null);
  assert.equal(passwordRejection(new Error('Network error')), null);
  assert.equal(passwordRejection(null), null);
});

test('optional suggestions satisfy the form and include all character groups', () => {
  const suggestions = new Set(Array.from({ length: 50 }, suggestRegistrationPassword));
  assert.equal(suggestions.size, 50);
  for (const value of suggestions) {
    assert.equal(value.length, 20);
    assert.equal(registrationPassword(value).level, 4);
    assert.ok(/[a-z]/.test(value) && /[A-Z]/.test(value) && /[0-9]/.test(value) && /[!@]/.test(value));
  }
});
