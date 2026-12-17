export type ReportDesign = 'classic' | 'modern';
export type ReportOptions = { design: ReportDesign; showFullIin: boolean };

export const validIinLength = (value: string) => !value || /^(?:[0-9]{4}|[0-9]{12})$/.test(value);

// Format before drawing. A masked PDF must never contain text hidden behind a shape.
export function reportIin(value: string, showFull = false) {
  if (!value) return '';
  if (!validIinLength(value)) throw new Error('Expected 4 or 12 digits');
  if (showFull && value.length === 12) return value.match(/.{4}/g)!.join(' ');
  return '•••• •••• ' + value.slice(-4);
}
