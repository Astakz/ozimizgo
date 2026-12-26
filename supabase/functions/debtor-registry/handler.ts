import { requestLookup, requestStats, type Stats } from './tekser.ts';
import { validSearch } from './contract.ts';
import { endpoint, envelope, parseReply } from './soap.ts';

type Settings = { projectUrl: string; anonKey: string; registryKey?: string; sr14?: boolean };
const headers = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Cache-Control': 'private, no-store',
  'X-Content-Type-Options': 'nosniff',
};

function send(data: unknown, status = 200) {
  return Response.json(data, { status, headers });
}

async function boundedText(response: Response | Request, limit: number) {
  const reader = response.body?.getReader();
  if (!reader) throw Error('empty');
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let total = 0,
    text = '';
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) return text + decoder.decode();
      total += value.length;
      if (total > limit) throw Error('size');
      text += decoder.decode(value, { stream: true });
    }
  } finally {
    await reader.cancel().catch(() => {});
  }
}

export function registryHandler(settings: Settings, transport: typeof fetch = fetch) {
  // Cache only country-level counts. Every request still checks the caller's access.
  let counts: Stats | undefined;
  return async (req: Request) => {
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers });
    if (req.method !== 'POST') return send({ error: 'method' }, 405);
    const auth = req.headers.get('authorization');
    if (!auth || !/^Bearer [^\s]+$/i.test(auth)) return send({ error: 'access' }, 401);
    const input = await boundedText(req, 512)
      .then(JSON.parse)
      .catch(() => null);
    const statistics = input?.action === 'statistics';
    const statusOnly = input?.action === 'availability' || statistics;
    const useSR14 = input?.source === 'sr14';
    if (input?.source != null && !useSR14) return send({ error: 'invalid' }, 400);
    if (useSR14 && !settings.sr14) return send({ error: 'unconfigured' }, 503);
    if (!validSearch(input) && !statusOnly) return send({ error: 'invalid' }, 400);
    const key = settings.registryKey?.trim();
    if (!key && !statusOnly && !useSR14) return send({ error: 'unconfigured' }, 503);

    // Run under the caller's JWT. oz_use_service atomically checks the ban, service rules and daily limit.
    // Only the feature name goes to the quota ledger. No identifier or response is written to the database.
    try {
      const rpc = statusOnly ? 'oz_feature' : 'oz_use_service';
      const access = await transport(settings.projectUrl + '/rest/v1/rpc/' + rpc, {
        method: 'POST',
        headers: { authorization: auth, apikey: settings.anonKey, 'Content-Type': 'application/json' },
        body: JSON.stringify(statusOnly ? { feature_key: 'debtors' } : { p_feature: 'debtors' }),
        signal: AbortSignal.any([req.signal, AbortSignal.timeout(5000)]),
        redirect: 'error',
      });
      if (access.status === 401 || access.status === 403) return send({ error: 'access' }, 403);
      if (!access.ok) throw Error('rpc');
      const grant = await access.json();
      if (grant === 'exhausted') return send({ error: 'exhausted' }, 429);
      if (grant === 'access' || grant === false) return send({ error: 'access' }, 403);
      if (statusOnly && grant === true) {
        if (!statistics) return send({ ready: Boolean(key), sr14: !!settings.sr14 });
        if (counts && Date.now() - Date.parse(counts.asOf) < 60_000) {
          return send({ ...counts, source: 'live' });
        }
        try {
          counts = await requestStats(transport, req.signal);
          return send({ ...counts, source: 'live' });
        } catch {
          return counts ? send({ ...counts, source: 'snapshot' }) : send({ error: 'statistics' }, 502);
        }
      }
      if (statusOnly || grant !== 'ok') throw Error('rpc');
    } catch {
      return send({ error: 'unavailable' }, 503);
    }
    if (!validSearch(input)) return send({ error: 'invalid' }, 400);
    // Send one confirmed lookup to one provider. Never forward the user's JWT or retry with the other provider.
    if (useSR14) {
      try {
        return send(await requestLookup(input.id, transport, req.signal));
      } catch (error) {
        return error instanceof Error && error.name === 'TimeoutError'
          ? send({ error: 'timeout' }, 504)
          : send({ error: 'provider' }, 502);
      }
    }
    if (!key) return send({ error: 'unconfigured' }, 503);
    const correlation = crypto.randomUUID();
    const deadline = AbortSignal.timeout(12000);
    try {
      const response = await transport(endpoint, {
        method: 'POST',
        redirect: 'error',
        cache: 'no-store',
        headers: { 'Content-Type': 'text/xml; charset=utf-8', SOAPAction: '""' },
        body: envelope(input.id, key, correlation, new Date()),
        signal: AbortSignal.any([req.signal, deadline]),
      });
      if (!response.ok) throw Error('provider');
      return send(parseReply(await boundedText(response, 2 * 1024 * 1024), input, correlation));
    } catch {
      // Never reflect raw faults, keys or an identifier in the response or application logs.
      return deadline.aborted ? send({ error: 'timeout' }, 504) : send({ error: 'provider' }, 502);
    }
  };
}
