import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.0';
import { archive } from './archive.ts';
import { inputSchema } from './schema.ts';
import { type Model, runCase } from './workflow.ts';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-runtime, x-supabase-client-runtime-version, x-supabase-client-platform-version',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Cache-Control': 'no-store',
};
const error = (code: string, status: number) => Response.json({ error: code }, { headers: cors, status });

const model: Model = async (system, data, signal) => {
  const key = Deno.env.get('LOVABLE_API_KEY');
  if (!key) throw Error('unconfigured');
  const response = await fetch('https://ai.gateway.lovable.dev/v1/chat/completions', {
    method: 'POST',
    signal,
    headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: Deno.env.get('LEGAL_AI_MODEL') || 'google/gemini-3-flash-preview',
      temperature: 0.1,
      response_format: { type: 'json_object' },
      messages: [{ role: 'system', content: system }, { role: 'user', content: JSON.stringify(data) }],
    }),
  });
  if (!response.ok) {
    throw Error(response.status === 402 ? 'credits' : response.status === 429 ? 'rate' : 'gateway');
  }
  const choice = (await response.json()).choices?.[0];
  if (choice?.finish_reason === 'length') throw Error('truncated');
  if (!choice?.message?.content || choice.finish_reason !== 'stop') throw Error('gateway');
  return JSON.parse(choice.message.content.replace(/^```(?:json)?\s*|\s*```$/gi, ''));
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: cors });
  if (req.method !== 'POST') return error('method', 405);
  const token = req.headers.get('Authorization')?.match(/^Bearer (\S+)$/i)?.[1];
  if (!token) return error('auth', 401);
  if (Number(req.headers.get('content-length')) > 2400000) return error('size', 413);
  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: { user }, error: authError } = await db.auth.getUser(token);
  if (authError || !user) return error('auth', 401);
  const body = await req.json().catch(() => null);
  if (body?.archive) {
    try {
      // A dedicated stable seed is preferred. Existing installations can also
      // decrypt archives created before a separate key was configured.
      const seeds = [
        Deno.env.get('LEGAL_CASE_KEY'),
        Deno.env.get('LEGAL_CASE_PREVIOUS_KEY'),
        Deno.env.get('SUPABASE_SERVICE_ROLE_KEY'),
      ].filter((s): s is string => !!s);
      const bucket = db.storage.from('documents');
      const data = await archive(body, user.id, seeds, {
        put: async (path, encrypted) => {
          const { error: failure } = await bucket.upload(
            path,
            new Blob([encrypted], { type: 'application/json' }),
            { contentType: 'application/json', upsert: false },
          );
          if (failure) throw failure;
        },
        read: async (path) => {
          const { data, error: failure } = await bucket.download(path);
          if (failure || !data || data.size > 4200000) throw Error('storage');
          return data.text();
        },
      });
      return Response.json(data, { headers: cors });
    } catch {
      return error('storage', 400);
    }
  }
  const payload = inputSchema.safeParse(body);
  if (!payload.success) return error('invalid', 400);
  const input = payload.data;
  const since = new Date();
  since.setUTCHours(0, 0, 0, 0);
  const [profile, usage] = await Promise.all([
    db.from('profiles').select('ai_daily_limit,ai_unlimited_access,ai_unlimited_expires_at').eq(
      'user_id',
      user.id,
    ).maybeSingle(),
    db.from('ai_consultations').select('id', { count: 'exact', head: true }).eq('user_id', user.id).gte(
      'created_at',
      since.toISOString(),
    ),
  ]);
  if (profile.error || usage.error || usage.count === null) return error('access', 503);
  const p = profile.data;
  const unlimited = p?.ai_unlimited_access &&
    (!p.ai_unlimited_expires_at || Date.parse(p.ai_unlimited_expires_at) > Date.now());
  const used = usage.count;
  if (!unlimited && used >= (p?.ai_daily_limit ?? 5)) return error('limit', 429);

  const stop = new AbortController();
  const signal = AbortSignal.any([stop.signal, req.signal, AbortSignal.timeout(135000)]);
  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const emit = (data: unknown) => {
        if (!stop.signal.aborted) controller.enqueue(encoder.encode(JSON.stringify(data) + '\n'));
      };
      const heartbeat = setInterval(() => emit({ pending: true }), 12000);
      try {
        const result = await runCase(
          input,
          model,
          (stage, part, count) => emit({ stage, part, count }),
          signal,
        );
        signal.throwIfAborted();
        // Keep usage accounting. Do not copy source files, user answers or drafts to shared consultation history.
        const { error: failed } = await db.from('ai_consultations').insert({
          user_id: user.id,
          question: '[LEGAL] ' + input.mode,
          answer: input.action,
          language: input.language,
        });
        if (failed) throw Error('access');
        emit({ result, used: used + 1 });
      } catch (err) {
        const code = err instanceof Error ? err.message : '';
        emit({
          error: signal.aborted ? 'timeout' : [
              'credits',
              'rate',
              'gateway',
              'truncated',
              'format',
              'citation',
              'evidence',
              'unconfigured',
              'access',
            ].includes(code)
            ? code
            : 'failed',
        });
      } finally {
        clearInterval(heartbeat);
        if (!stop.signal.aborted) controller.close();
      }
    },
    cancel() {
      stop.abort();
    },
  });
  return new Response(stream, { headers: { ...cors, 'Content-Type': 'application/x-ndjson; charset=utf-8' } });
});
