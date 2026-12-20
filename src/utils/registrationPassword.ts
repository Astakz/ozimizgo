// Only the letter count is a requirement. The meter is a local estimate.
export const minimumLetters = 6;

export function registrationPassword(value: string) {
  // Never change the password that will be sent to the existing signup flow.
  const sample = value.normalize('NFC');
  const letters = sample.match(/\p{L}/gu) ?? [];
  const count = letters.length;
  const valid = count >= minimumLetters;
  if (!valid) return { valid, count, level: value ? 1 : 0, predictable: false };

  // Discount common words, repeated fragments and simple numeric suffixes.
  const stem = letters.join('').toLowerCase();
  const predictable = new Set(stem).size < 4
    || /^(?:passwo?rd|qwerty(?:uiop)?|пароль|құпиясөз|ozimizgo|admin(?:istrator)?|letmein|welcome)$/u.test(stem)
    || ['abcdefghijklmnopqrstuvwxyz', 'qwertyuiop', 'asdfghjkl', 'йцукенгшщзхъ', 'фывапролджэ'].some(row => row.includes(stem))
    || /^(.{1,12})\1+$/u.test(stem);
  const compact = sample.trim().replace(/(.)\1{2,}/gu, '$1$1').replace(/\s+/gu, ' ');
  const size = Array.from(compact).length;
  if (predictable || size < 8) return { valid, count, level: 1, predictable };

  const variety = Number(/\p{Lu}/u.test(sample) && /\p{Ll}/u.test(sample))
    + Number(/\p{N}/u.test(sample)) + Number(/[\p{P}\p{S}]/u.test(sample));
  const distinct = new Set(sample.toLowerCase().trim()).size;
  let level = 2;
  if (distinct >= 8 && (size >= 15 || (size >= 12 && variety >= 1))) level = 3;
  if (distinct >= 11 && (size >= 20 || (size >= 16 && variety >= 2))) level = 4;
  return { valid, count, level, predictable };
}
