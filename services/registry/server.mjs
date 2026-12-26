// Node 24, no dependencies. No request logging or body persistence.
import { createServer } from 'node:http';
import { registryHandler } from '../../supabase/functions/debtor-registry/handler.ts';
import { requestStats } from '../../supabase/functions/debtor-registry/tekser.ts';

const origins = new Set([
  'https://ozimizgo.lovable.app',
  'https://id-preview--aedc5aa0-1819-4dfd-b1a3-6bd39a2fd438.lovable.app',
]);
const projectUrl = 'https://wlxwsmlrfikvebfwrcsg.supabase.co';
let statsStatus = 'unavailable';
const counts = await requestStats().then(data => {
  statsStatus = 'ready';
  return data;
}).catch(error => {
  statsStatus = error.name === 'TimeoutError' ? 'timeout' : error.status ? 'http-' + error.status : 'unavailable';
  return undefined;
});
const handler = registryHandler({ projectUrl, initialCounts: counts });

const server = createServer(
  { maxHeaderSize: 16384, requestTimeout: 15000, headersTimeout: 10000 },
  async (req, res) => {
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Vary', 'Origin');
    const answer = (code, value) => {
      res.statusCode = code;
      res.end(JSON.stringify(value));
    };
    if (req.url === '/health' && (req.method === 'GET' || req.method === 'HEAD')) {
      return answer(200, { ok: true, version: 'sr14-2', statsStatus, statisticsAtStartup: counts?.asOf ?? null });
    }
    if (req.url !== '/api/debtor-registry') return answer(404, { error: 'route' });
    const origin = req.headers.origin;
    if (origin && !origins.has(origin)) return answer(403, { error: 'origin' });
    if (origin) res.setHeader('Access-Control-Allow-Origin', origin);
    if (!['OPTIONS', 'POST'].includes(req.method)) return answer(405, { error: 'method' });
    if (Number(req.headers['content-length']) > 512) return answer(413, { error: 'size' });
    const controller = new AbortController();
    res.on('close', () => controller.abort());
    try {
      const headers = new Headers();
      for (const name of ['authorization', 'content-type', 'apikey']) {
        const value = req.headers[name];
        if (value) headers.set(name, value);
      }
      const chunks = [];
      let size = 0;
      if (req.method === 'POST') {
        for await (const part of req) {
          size += part.length;
          if (size > 512) return answer(413, { error: 'size' });
          chunks.push(part);
        }
      }
      const input = new Request('https://ozimizgo.lovable.app/api/debtor-registry', {
        method: req.method,
        headers,
        signal: controller.signal,
        body: chunks.length ? Buffer.concat(chunks) : undefined,
      });
      const result = await handler(input);
      for (const [name, value] of result.headers) {
        if (name !== 'access-control-allow-origin') res.setHeader(name, value);
      }
      res.statusCode = result.status;
      res.end(new Uint8Array(await result.arrayBuffer()));
    } catch {
      if (!res.headersSent) answer(503, { error: 'unavailable' });
      else res.end();
    }
  },
);
server.listen(Number(process.env.PORT || 8080), '0.0.0.0');
