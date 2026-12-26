import { requestLookup, requestStats, ServiceError, type Stats } from './tekser.ts';
import { validSearch } from './contract.ts';

type Settings = { projectUrl: string; anonKey?: string; initialCounts?: Stats };
const headers = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Cache-Control': 'private, no-store',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
};
function send(data: unknown, status = 200) {
  return Response.json(data, { status, headers });
}
function limit() {
  return Response.json({ error: 'rate' }, { status: 429, headers: { ...headers, 'Retry-After': '60' } });
}
async function readJSON(response: Request | Response, max: number) {
  if (!/^application\/json(?:\s*;|$)/i.test(response.headers.get('content-type') || '')) throw Error('type');
  const reader = response.body?.getReader();
  if (!reader) throw Error('empty');
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let total = 0, text = '';
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return JSON.parse(text + decoder.decode());
      total += value.length;
      if (total > max) throw Error('size');
      text += decoder.decode(value, { stream: true });
    }
  } finally {
    await reader.cancel().catch(() => {});
  }
}

// Per-instance burst protection supplements the account's shared daily quota.
// Keys are verified account UUIDs, never IINs, BINs, bearer tokens or search results.
function throttle() {
  const windows = new Map<string, number[]>();
  let sweep = 0;
  return (key: string, max: number) => {
    const now = Date.now(), start = now - 60_000;
    if (now >= sweep) {
      for (const [id, times] of windows) if (times[times.length - 1] <= start) windows.delete(id);
      sweep = now + 60_000;
    }
    if (!windows.has(key) && windows.size >= 10000) return false;
    const recent = (windows.get(key) || []).filter((t) => t > start);
    if (recent.length >= max) return false;
    windows.set(key, [...recent, now]);
    return true;
  };
}

export function registryHandler(settings: Settings, transport: typeof fetch = fetch) {
  let counts: Stats | undefined = settings.initialCounts, refreshing: Promise<Stats> | undefined;
  let retryAt = 0, pausedUntil = 0;
  const allow = throttle();
  return async (req: Request): Promise<Response> => {
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers });
    if (req.method !== 'POST') return send({ error: 'method' }, 405);
    if (new URL(req.url).search) return send({ error: 'invalid' }, 400);
    const auth = req.headers.get('authorization');
    if (!auth || !/^Bearer [^\s]{1,8192}$/i.test(auth)) return send({ error: 'access' }, 401);
    const input = await readJSON(req, 512).catch(() => null);
    const stats = input?.action === 'statistics';
    const statusOnly = stats || input?.action === 'availability';
    if (
      statusOnly
        ? Object.keys(input).length !== 1
        : !validSearch(input) || ('source' in input && input.source !== 'sr14') ||
          Object.keys(input).some((k) => !['action', 'id', 'confirmed', 'kind', 'source'].includes(k))
    ) {
      return send({ error: 'invalid' }, 400);
    }
    if (!allow('all', 600)) return limit();
    const own = (path: string, body?: object) =>
      transport(settings.projectUrl + path, {
        method: body ? 'POST' : 'GET',
        headers: {
          authorization: auth,
          apikey: settings.anonKey ?? req.headers.get('apikey') ?? '',
          'Content-Type': 'application/json',
        },
        ...(body ? { body: JSON.stringify(body) } : {}),
        signal: AbortSignal.any([req.signal, AbortSignal.timeout(5000)]),
        redirect: 'error',
        cache: 'no-store',
      });
    try {
      const user = await own('/auth/v1/user');
      if (user.status === 401 || user.status === 403) return send({ error: 'access' }, 403);
      if (!user.ok) throw Error('auth');
      const uid = (await readJSON(user, 65536))?.id;
      if (typeof uid !== 'string' || !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(uid)) {
        throw Error('auth');
      }
      if (!allow((statusOnly ? 'stats:' : 'check:') + uid, statusOnly ? 12 : 5)) return limit();
      if (!statusOnly && Date.now() < pausedUntil) return send({ error: 'provider' }, 503);
      // Existing OzimizGO access rules. The RPC receives only the service name.
      const access = statusOnly
        ? await own('/rest/v1/rpc/oz_feature', { feature_key: 'debtors' })
        : await own('/rest/v1/rpc/oz_use_service', { p_feature: 'debtors' });
      if ([401, 403].includes(access.status)) return send({ error: 'access' }, 403);
      if (!access.ok) throw Error('rpc');
      const grant = await readJSON(access, 128);
      if (grant === 'exhausted') return send({ error: 'exhausted' }, 429);
      if (grant === 'access' || grant === false) return send({ error: 'access' }, 403);
      if (grant !== (statusOnly ? true : 'ok')) throw Error('rpc');
    } catch {
      return send({ error: 'unavailable' }, 503);
    }
    if (statusOnly) {
      if (!stats) return send({ ready: true, sr14: true });
      if (counts && Date.now() - Date.parse(counts.asOf) < 60_000) return send({ ...counts, source: 'live' });
      if (Date.now() >= retryAt) {
        try {
          refreshing ??= requestStats(transport).finally(() => {
            refreshing = undefined;
          });
          counts = await refreshing;
          return send({ ...counts, source: 'live' });
        } catch {
          retryAt = Date.now() + 60_000;
        }
      }
      return counts ? send({ ...counts, source: 'snapshot' }) : send({ error: 'statistics' }, 502);
    }
    try {
      req.signal.throwIfAborted();
      return send(await requestLookup(input.id, transport, req.signal));
    } catch (e) {
      if (e instanceof ServiceError && [401, 403, 429].includes(e.status)) pausedUntil = Date.now() + 60_000;
      return e instanceof Error && e.name === 'TimeoutError'
        ? send({ error: 'timeout' }, 504)
        : send({ error: 'provider' }, 502);
    }
  };
}
