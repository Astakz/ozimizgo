import assert from 'node:assert/strict';
import { test } from 'node:test';
import { tableOffset, wordFonts, wordLineHeight } from './wordLayout';

test('Word table offsets use twentieths of a point and follow the source, not a fixed position', () => {
  assert.equal(tableOffset('4786', 'dxa', '', false), 239.3);
  assert.equal(tableOffset('1440', 'dxa', 'left', false), 72);
  assert.equal(tableOffset('-120', 'dxa', 'start', false), -6);
  assert.equal(tableOffset('0', 'dxa', '', false), 0);
  assert.equal(tableOffset('', '', '', false), undefined);
});

test('Word owns positioned, centred and right-aligned tables', () => {
  assert.equal(tableOffset('500', 'dxa', 'left', true), undefined);
  for (const align of ['right', 'end', 'center']) {
    assert.equal(tableOffset('500', 'dxa', align, false), undefined);
  }
  assert.equal(tableOffset('2500', 'pct', '', false), undefined);
  assert.equal(tableOffset('auto', 'dxa', '', false), undefined);
});

test('natural Word lines, exact point heights and minimum heights use different units', () => {
  assert.equal(wordLineHeight('240', 'auto'), 'normal');
  assert.equal(wordLineHeight('480', 'auto'), '2.3');
  assert.equal(wordLineHeight('240', 'exact'), '12pt');
  assert.equal(wordLineHeight('360', 'atLeast'), 'max(1.15em, 18pt)');
  assert.equal(wordLineHeight('', 'auto'), undefined);
});

test('font fallbacks keep the original first and preserve the family', () => {
  assert.match(wordFonts('Tahoma, SimSun'), /^Tahoma, SimSun, .*sans-serif$/);
  assert.match(wordFonts('"Times New Roman"'), /^"Times New Roman", .* serif$/);
  assert.equal(wordFonts('EmbeddedFont'), 'EmbeddedFont');
});
