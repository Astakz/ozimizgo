import { supabase } from '@/integrations/supabase/client';

export type Field = { label: string; value: string };
type Status = 'offline' | 'invalid' | 'denied' | 'busy' | 'challenge' | 'unavailable';
export type Lookup =
  | { status: 'records'; records: Field[][]; notes: string[]; partial: boolean }
  | { status: 'empty' }
  | { status: Status };

export function normalizeIin(input: string) {
  const digits = input.replace(/[\s-]/g, '');
  return /^\d{12}$/.test(digits) ? digits : null;
}

function isRecord(record: unknown): record is Field[] {
  return (
    Array.isArray(record) &&
    record.length > 0 &&
    record.every((f) => typeof f?.label === 'string' && typeof f.value === 'string') &&
    record.some((f) => f.value.trim())
  );
}

export function readLookup(payload: unknown): Lookup {
  if (typeof payload !== 'object' || payload === null || !('status' in payload))
    return { status: 'unavailable' };
  switch (payload.status) {
    case 'invalid':
    case 'busy':
    case 'unavailable':
    case 'offline':
    case 'denied':
    case 'challenge':
      return { status: payload.status };
    case 'empty':
      return 'records' in payload ? { status: 'unavailable' } : { status: 'empty' };
    case 'records':
      if (
        'records' in payload &&
        Array.isArray(payload.records) &&
        payload.records.length &&
        payload.records.every(isRecord) &&
        'notes' in payload &&
        Array.isArray(payload.notes) &&
        payload.notes.every((n) => typeof n === 'string') &&
        'partial' in payload &&
        typeof payload.partial === 'boolean'
      ) {
        return {
          status: 'records',
          records: payload.records,
          notes: payload.notes,
          partial: payload.partial,
        };
      }
  }
  return { status: 'unavailable' };
}

export async function searchRegister(iin: string, language: string, signal: AbortSignal): Promise<Lookup> {
  const invoke = (body: Record<string, string>) =>
    supabase.functions.invoke('debtor-search', { body, signal });
  try {
    // Do not send an identifier when the private worker is not configured.
    const probe = await invoke({ action: 'ready' });
    if (probe.error) {
      return { status: [401, 403].includes(probe.error.context?.status) ? 'denied' : 'offline' };
    }
    if (signal.aborted) return { status: 'unavailable' };
    if (probe.data?.status !== 'ready')
      return readLookup(['offline', 'busy'].includes(probe.data?.status) ? probe.data : null);
    const { data, error } = await invoke({ iin, language: language.startsWith('kk') ? 'kk' : 'ru' });
    if (error) return { status: [401, 403].includes(error.context?.status) ? 'denied' : 'unavailable' };
    return readLookup(data);
  } catch {
    return { status: 'unavailable' };
  }
}
