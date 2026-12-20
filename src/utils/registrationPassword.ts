// The meter is an estimate. The authentication server makes the final decision.
export const minimumLetters = 6;

export type PasswordRejection = 'unsafe' | 'length' | 'characters' | 'weak';

export function passwordRejection(error: unknown): PasswordRejection | null {
  if (!error || typeof error !== 'object') return null;
  const { code, name, reasons, message } = error as {
    code?: string; name?: string; reasons?: unknown; message?: string;
  };
  // Older auth responses can omit the error code and structured reasons.
  const description = typeof message === 'string' ? message : '';
  if (Array.isArray(reasons) && reasons.includes('pwned')) return 'unsafe';
  if (/password is known to be weak|password.{0,40}(?:easy to guess|has been leaked|compromised)/i.test(description)) return 'unsafe';
  if (code !== 'weak_password' && name !== 'AuthWeakPasswordError' && !/weak password/i.test(description)) return null;
  if (Array.isArray(reasons) && reasons.includes('length')) return 'length';
  if (Array.isArray(reasons) && reasons.includes('characters')) return 'characters';
  return 'weak';
}

export function suggestRegistrationPassword() {
  // 64 characters, so each random byte maps evenly to a character.
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789!@';
  const bytes = new Uint8Array(20);
  for (;;) {
    crypto.getRandomValues(bytes);
    const candidate = Array.from(bytes, byte => alphabet[byte % alphabet.length]).join('');
    if (/[A-Z]/.test(candidate) && /[a-z]/.test(candidate) && /\d/.test(candidate)
      && /[!@]/.test(candidate) && registrationPassword(candidate).level === 4) return candidate;
  }
}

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
    || /^\p{L}{1,14}(?:19|20)\d{2}[\p{P}\p{S}]*$/u.test(sample.trim())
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
