import type { Access, Dimension, Limits } from './control';

const dimensions: Dimension[] = ['daily', 'monthly', 'total', 'tokens', 'analysis', 'generation'];
export type AIUse = 'chat' | 'analysis' | 'generation' | 'ocr';

// This check is for immediate UI feedback. The server still makes its own
// reservation and enforces limits, including across concurrent devices.
export function checkAIRequest(access: Access, use: AIUse) {
  if (access.state !== 'ok' || access.services?.[use === 'ocr' ? 'objection' : 'ai']) throw Error('access');
  const { limits, used } = access;
  if (!limits || !used) throw Error('usage');
  for (const name of dimensions) {
    if (name === 'analysis' && use !== 'analysis' && use !== 'ocr') continue;
    if (name === 'generation' && use !== 'generation') continue;
    const cap = limits[name];
    if (cap === null) continue;
    if (!Number.isSafeInteger(cap) || !Number.isSafeInteger(used[name])) throw Error('usage');
    if (used[name] >= cap) throw Error('limit');
  }
}

type CurrentLimits = { id: string; limits: Limits; unlimited_until?: string | null };
type Writers = {
  initial?: CurrentLimits;
  read: () => Promise<CurrentLimits>;
  write: () => Promise<{ ok?: boolean }>;
  syncDaily?: (daily: number | null) => Promise<void>;
};

export async function storeLimits(id: string, values: Limits, { initial, read, write, syncDaily }: Writers) {
  if (
    !dimensions.every(
      (k) =>
        values[k] === null ||
        (Number.isSafeInteger(values[k]) && values[k] >= 0 && values[k] <= 999999999999),
    )
  )
    throw Error('invalid-limit');
  if (syncDaily && values.daily !== null && values.daily > 2147483647) throw Error('daily-range');
  const matches = (profile: CurrentLimits) =>
    profile?.id === id &&
    !profile.unlimited_until &&
    dimensions.every((k) => values[k] === profile.limits?.[k]);
  const before = await read();
  if (before.id !== id) throw Error('unverified');
  // A retry after the legacy write failed must not add another limits event.
  if (!matches(before)) {
    if (
      initial &&
      (initial.id !== id ||
        initial.unlimited_until !== before.unlimited_until ||
        !dimensions.every((k) => initial.limits[k] === before.limits[k]))
    )
      throw Error('changed');
    if ((await write())?.ok !== true || !matches(await read())) throw Error('unverified');
  }
  if (syncDaily) {
    try {
      await syncDaily(values.daily);
    } catch {
      throw Error('daily-unsynced');
    }
    if (!matches(await read())) throw Error('unverified');
  }
}
