// Keep leading zeroes. Ignore common formatting from mobile keyboards and copied numbers.
export function parseIdentifier(raw: string): string | null {
  const digits = raw.replace(/[\s\u200b\u200e\u200f\u2010-\u2015\u2212-]/gu, '')
    .replace(/[０-９]/gu, (c) => String(c.charCodeAt(0) - 0xff10))
    .replace(/[٠-٩۰-۹]/gu, (c) => String(c.charCodeAt(0) & 15));
  return /^\d{0,12}$/.test(digits) ? digits : null;
}
