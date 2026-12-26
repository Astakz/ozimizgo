import { parseIdentifier } from '../src/components/debtors/identifier.ts';
import { validSearch } from '../supabase/functions/debtor-registry/contract.ts';
const sample = '000000000001';
Deno.test('incremental edits preserve leading zeroes and allow backspace to empty', () => {
  for (let length = 0; length <= 12; length++) {
    const original = sample.slice(0, length);
    if (parseIdentifier(original) !== original) throw Error('lost digits');
    const complete = validSearch({ action: 'search', kind: 'person', id: original, confirmed: true });
    if (complete !== (length === 12)) throw Error('unexpected search readiness');
  }
});
Deno.test('pasting formatted IIN and BIN supports phone keyboards and separators', () => {
  for (
    const value of [
      '0000 0000 0001',
      '0000-0000-0001',
      '0000\u00a00000\u20110001',
      '００００ ００００ ０００１',
      '٠٠٠٠٠٠٠٠٠٠٠١',
      '۰۰۰۰۰۰۰۰۰۰۰۱',
    ]
  ) {
    if (parseIdentifier(value) !== sample) throw Error('paste failed');
  }
});
Deno.test('typos and long pastes do not become a different number or reset the field', () => {
  for (const value of [sample + '2', '2' + sample, 'a' + sample, '12abc', '123.456']) {
    if (parseIdentifier(value) !== null) throw Error('invalid input was changed');
  }
});
