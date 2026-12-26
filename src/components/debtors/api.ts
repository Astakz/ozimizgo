import { z } from 'zod';
import { supabase } from '@/integrations/supabase/client';
import type { Search } from '../../../supabase/functions/debtor-registry/contract';
import type { Lookup, Stats } from '../../../supabase/functions/debtor-registry/tekser';

const endpoint = 'https://ozimizgo-registry-check.onrender.com/api/debtor-registry';
const text = z.string().max(1200);
const label = z.object({ ru: text, kk: text });
const count = z.number().int().safe().nonnegative();
const money = z.string().regex(/^\d{1,18}(?:\.\d{1,2})?$/);
const entry = z.object({
  number: z.string().min(1).max(130),
  date: text,
  amount: money.or(z.literal('')),
  category: label,
  agency: label,
  contact: label,
  officer: text,
  banStart: text,
  banEnd: text,
});
const checked = z.object({
  state: z.enum(['records', 'empty']),
  asOf: z.string().datetime(),
  requestNumber: z.string().max(128).nullable(),
  total: count,
  restrictions: count,
  rows: z.array(entry).max(1000),
}).refine((v) =>
  v.state === 'empty'
    ? !v.rows.length && v.total === 0 && v.restrictions === 0
    : v.rows.length > 0 && v.rows.length <= v.total &&
      new Set(v.rows.map((r) => r.number)).size === v.rows.length
);
const summary = z.object({
  active: count,
  closed: count,
  amount: money,
  travel: count,
  privateAgents: count,
  publicAgents: count,
  vehicles: count.nullable(),
  realEstate: count.nullable(),
  accounts: count.nullable(),
  registration: count.nullable(),
  notarial: count.nullable(),
  source: z.enum(['live', 'snapshot']),
  asOf: z.string().datetime(),
});

async function request(body: (Search & { source: 'sr14' }) | { action: 'statistics' }, signal: AbortSignal) {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) throw Error('access');
  signal.throwIfAborted();
  const controller = new AbortController();
  const cancel = () => controller.abort();
  const timer = window.setTimeout(cancel, body.action === 'statistics' ? 85000 : 95000);
  signal.addEventListener('abort', cancel, { once: true });
  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      cache: 'no-store',
      credentials: 'omit',
      redirect: 'error',
      referrerPolicy: 'no-referrer',
      headers: {
        'Content-Type': 'application/json',
        apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
        authorization: 'Bearer ' + session.access_token,
      },
      signal: controller.signal,
      body: JSON.stringify(body),
    });
    if (response.status === 401 || response.status === 403) throw Error('access');
    if (response.status === 429) {
      const reason = await response.json().catch(() => null);
      throw Error(reason?.error === 'exhausted' ? 'exhausted' : 'rate');
    }
    if (
      response.status !== 200 || !/^application\/json\b/i.test(response.headers.get('content-type') || '')
    ) {
      throw Error('unavailable');
    }
    return await response.json();
  } finally {
    clearTimeout(timer);
    signal.removeEventListener('abort', cancel);
  }
}
export async function check(body: Search, signal: AbortSignal): Promise<Lookup> {
  return checked.parse(await request({ ...body, source: 'sr14' }, signal)) as Lookup;
}
// Store exclusively the allowlisted country totals, never a request, response row or identifier.
const cacheKey = 'ozimizgo-national-counts-v2';
export function lastStats(initial: Stats): Stats {
  try {
    const cached = summary.parse(JSON.parse(localStorage.getItem(cacheKey) || 'null'));
    const stamp = Date.parse(cached.asOf);
    if (stamp > Date.parse(initial.asOf) && stamp <= Date.now() + 60000) return cached as Stats;
  } catch { /* offline or storage unavailable */ }
  return initial;
}
export async function statistics(signal: AbortSignal): Promise<Stats & { source: 'live' | 'snapshot' }> {
  const fresh = summary.parse(await request({ action: 'statistics' }, signal)) as Stats & {
    source: 'live' | 'snapshot';
  };
  if (fresh.source === 'live' && lastStats(fresh) === fresh) {
    try {
      localStorage.setItem(cacheKey, JSON.stringify(fresh));
    } catch { /* private mode */ }
  }
  return fresh;
}
