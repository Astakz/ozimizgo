import { z } from 'zod';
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

async function request(body: Availability | Search, signal: AbortSignal) {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session) throw Error('access');
  const controller = new AbortController();
  const cancel = () => controller.abort();
  const timer = window.setTimeout(cancel, body.action === 'availability' ? 6000 : 21000);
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
  const data = await request({ action: 'availability' }, signal);
  return z.object({ ready: z.boolean() }).parse(data).ready;
}
export async function lookup(body: Search, signal: AbortSignal): Promise<Report> {
  const data = await request(body, signal);
  const parsed = result.parse(data);
  return parsed as Report;
}
