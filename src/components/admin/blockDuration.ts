// oz_admin interprets two nulls as a block with no expiry. Never send them
// for an invalid custom date, a stale form or an unknown preset.
export const blockDays = [1, 3, 7, 14, 30] as const;

export function blockDuration(choice: string, until: string | null, now = Date.now()) {
  if (choice === 'forever') return { days: null, until: null };
  if (choice === 'custom') {
    return until && Date.parse(until) > now ? { days: null, until } : null;
  }
  const days = blockDays.find((n) => String(n) === choice);
  return days ? { days, until: null } : null;
}
