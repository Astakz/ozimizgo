import { identify, canOperate } from '../_shared/access.ts';

const headers = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version',
  'Cache-Control': 'private, no-store',
};
const reply = (status: string, code = 200) => Response.json({ status }, { headers, status: code });

// The isolated worker receives no OzimizGO session, email or raw account ID.
async function rateKey(uid: string, key: string) {
  const bytes = new TextEncoder();
  const secret = await crypto.subtle.importKey(
    'raw',
    bytes.encode(key),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const signature = await crypto.subtle.sign('HMAC', secret, bytes.encode(uid));
  return [...new Uint8Array(signature)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers });
  if (req.method !== 'POST') return reply('denied', 405);
  try {
    const uid = await identify(req);
    if (!uid || !(await canOperate(uid))) return reply('denied', 403);
    const key = Deno.env.get('REGISTRY_WORKER_KEY');
    const base = Deno.env.get('REGISTRY_WORKER_ORIGIN');
    if (!key || key.trim().length < 32 || !base) return reply('offline');
    const origin = new URL(base);
    if (origin.protocol !== 'https:' || origin.origin !== base.replace(/\/$/, '')) return reply('offline');
    if (
      !req.headers.get('content-type')?.includes('application/json') ||
      Number(req.headers.get('content-length')) > 256
    )
      return reply('invalid', 400);
    const body = await req.json();
    const probe = body?.action === 'ready';
    if (!probe && (typeof body?.iin !== 'string' || !/^\d{12}$/.test(body.iin))) return reply('invalid');
    const actor = await rateKey(uid, key);
    const response = await fetch(new URL('/lookup', origin), {
      method: 'POST',
      redirect: 'error',
      cache: 'no-store',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + key },
      body: JSON.stringify(
        probe
          ? { action: 'ready', actor }
          : {
              iin: body.iin,
              language: body.language === 'kk' ? 'kk' : 'ru',
              actor,
            },
      ),
      signal: AbortSignal.any([req.signal, AbortSignal.timeout(probe ? 6000 : 55000)]),
    });
    if (!response.ok) return reply('unavailable');
    const data = await response.json();
    if (probe)
      return reply(data?.status === 'ready' ? 'ready' : data?.status === 'busy' ? 'busy' : 'unavailable');
    if (!(await canOperate(uid))) return reply('denied', 403);
    if (!['records', 'empty', 'invalid', 'busy', 'challenge', 'unavailable'].includes(data?.status))
      return reply('unavailable');
    return Response.json(
      data.status === 'records'
        ? { status: data.status, records: data.records, notes: data.notes, partial: data.partial === true }
        : { status: data.status },
      { headers },
    );
  } catch {
    return reply('unavailable');
  }
});
