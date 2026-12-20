import assert from 'node:assert/strict';
import { test } from 'node:test';
import { confirmRedemption, generateInvite, isLinkInvite, parseInvitation, registrationLink } from '../src/utils/registrationInvite';

test('invite URLs open the published registration form without sending the token in the request', () => {
  const token = generateInvite(true);
  const url = new URL(registrationLink(token));
  assert.equal(url.origin + url.pathname, 'https://ozimizgo.lovable.app/register');
  assert.equal(url.search, '');
  assert.equal(parseInvitation(url.hash), token);
  assert.equal(new Set(Array.from({length: 100}, () => generateInvite(true))).size, 100);
});

test('a manual code is distinct from a link and broken or ambiguous links cannot be accepted', () => {
  const code = generateInvite(false);
  assert.match(code, /^[A-Z2-9]{8}$/);
  assert.equal(isLinkInvite(code), false);
  assert.throws(() => registrationLink(code));
  assert.equal(parseInvitation(''), null);
  assert.equal(parseInvitation('#invite='), '');
  assert.equal(parseInvitation('#invite=%2F%2Fevil.example'), '');
  assert.equal(parseInvitation('#invite=' + generateInvite(true) + '&invite=other'), '');
});

test('both links and codes are redeemed on the existing server and acknowledged on the updated server', async () => {
  for (const link of [true, false]) {
    const code = generateInvite(link);
    const available = new Set([code]);
    assert.equal(await confirmRedemption(async () => { available.delete(code); }, async () => available.has(code)), true);
    assert.equal(available.has(code), false);
    assert.equal(await confirmRedemption(async () => { throw Error('No session yet'); }, async () => available.has(code)), true);
  }
});

test('a lost response is retried without repeating signup and an unverified redemption is reported', async () => {
  let claims = 0;
  const claimed = await confirmRedemption(async () => {
    if (++claims === 1) throw Error('Network error');
  }, async () => claims < 2);
  assert.equal(claimed, true);
  assert.equal(claims, 2);
  assert.equal(await confirmRedemption(async () => {}, async () => { throw Error('Offline'); }), false);
});
