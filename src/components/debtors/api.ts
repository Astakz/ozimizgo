import { z } from 'zod';
import { consume } from '@/components/admin/control';
import { requestLookup } from '../../../supabase/functions/debtor-registry/tekser';
import { validSearch } from '../../../supabase/functions/debtor-registry/contract';
import { supabase } from '@/integrations/supabase/client';
import type { Availability, Report, Search } from '../../../supabase/functions/debtor-registry/contract';

const row = z.object({
  number: z.string().min(1),
  started: z.string(),
  ended: z.string(),
  amount: z.string(),
  officer: z.string(),
  authorityRu: z.string(),
  authorityKk: z.string(),
  categoryRu: z.string(),
  categoryKk: z.string(),
  departmentRu: z.string(),
  departmentKk: z.string(),
  address: z.string(),
  documentDate: z.string(),
});
const result = z
  .object({ checkedAt: z.string().datetime(), result: z.enum(['found', 'no_match']), rows: z.array(row) })
  .refine((r) => (r.result === 'found') === r.rows.length > 0);

async function request(
  body: Availability | (Search & { source?: 'sr14' }) | { action: 'statistics' },
  signal: AbortSignal,
) {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session) throw Error('access');
  const controller = new AbortController();
  const cancel = () => controller.abort();
  const timer = window.setTimeout(
    cancel,
    body.action === 'availability' ? 7500 : body.action === 'statistics' ? 18000 : 31000,
  );
  signal.addEventListener('abort', cancel, { once: true });
  try {
    signal.throwIfAborted();
    const response = await fetch(import.meta.env.VITE_SUPABASE_URL + '/functions/v1/debtor-registry', {
      method: 'POST',
      cache: 'no-store',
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
    if (response.status === 429) throw Error('exhausted');
    if (response.status === 404) throw Error('missing');
    if (response.status === 504) throw Error('timeout');
    if (!response.ok) throw Error('unavailable');
    return await response.json();
  } catch (e) {
    if (controller.signal.aborted) throw Error('timeout');
    throw e;
  } finally {
    window.clearTimeout(timer);
    signal.removeEventListener('abort', cancel);
  }
}
export async function available(signal: AbortSignal) {
  try {
    const data = await request({ action: 'availability' }, signal);
    const mode = z.object({ ready: z.boolean(), sr14: z.boolean().optional() }).parse(data);
    return mode.sr14 ? 'sr14' : mode.ready ? 'legacy' : 'browser';
  } catch (e) {
    if (e instanceof Error && e.message === 'missing') return 'browser';
    throw e;
  }
}
export async function lookup(body: Search, signal: AbortSignal): Promise<Report> {
  const data = await request(body, signal);
  const parsed = result.parse(data);
  return parsed as Report;
}

import type { Lookup, Stats } from '../../../supabase/functions/debtor-registry/tekser';
const label = z.object({ ru: z.string(), kk: z.string() });
const count = z.number().int().nonnegative();
const entry = z.object({
  number: z.string(),
  date: z.string(),
  amount: z.string(),
  category: label,
  agency: label,
  contact: label,
  officer: z.string(),
  banStart: z.string(),
  banEnd: z.string(),
});
const checked = z.object({
  state: z.enum(['records', 'empty']),
  asOf: z.string().datetime(),
  total: count,
  restrictions: count.nullable(),
  rows: z.array(entry).max(1000),
}).refine((v) =>
  v.state === 'empty'
    ? !v.rows.length && v.total === 0 && !v.restrictions
    : v.rows.length > 0 && v.rows.length <= v.total
);
export async function check(body: Search, signal: AbortSignal): Promise<Lookup> {
  return checked.parse(await request({ ...body, source: 'sr14' }, signal)) as Lookup;
}
const summary = z.object({
  active: count,
  closed: count,
  travel: count,
  privateAgents: count,
  publicAgents: count,
  vehicles: count.nullable(),
  realEstate: count.nullable(),
  source: z.enum(['live', 'snapshot']),
  asOf: z.string().datetime(),
});
export async function statistics(signal: AbortSignal): Promise<Stats & { source: 'live' | 'snapshot' }> {
  return summary.parse(await request({ action: 'statistics' }, signal)) as Stats & {
    source: 'live' | 'snapshot';
  };
}

// Used only when the hosted function is missing/unconfigured, after explicit confirmation.
// The same server-side account and quota check as the official portal is mandatory.
// No OzimizGO credentials, referrer, redirects or identifier in the URL.
export async function browserLookup(body: Search, signal: AbortSignal): Promise<Lookup> {
  if (!validSearch(body)) throw Error('invalid');
  signal.throwIfAborted();
  await consume('debtors');
  signal.throwIfAborted();
  return requestLookup(body.id, (url, opts) =>
    fetch(url, {
      ...opts,
      mode: 'cors',
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      redirect: 'error',
    }), signal);
}
