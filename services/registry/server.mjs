import { createServer } from 'node:http';
import { timingSafeEqual } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright-core';
import { searchPortal } from './portal.mjs';

export function makeService({ key, launch, lookup = searchPortal }) {
  if (!key || key.trim().length < 32) throw Error('Configure REGISTRY_WORKER_KEY');
  const credential = Buffer.from('Bearer ' + key);
  const users = new Map();
  let running = false;
  const server = createServer(async (req, res) => {
    function send(body, code = 200) {
      if (res.destroyed || res.writableEnded) return;
      const json = JSON.stringify(body);
      res.writeHead(code, {
        'Content-Type': 'application/json',
        'Cache-Control': 'private, no-store',
        'X-Content-Type-Options': 'nosniff',
      });
      res.end(Buffer.byteLength(json) <= 512000 ? json : '{"status":"unavailable"}');
    }
    if (req.method === 'GET' && req.url === '/health') return send({ ok: true });
    const auth = Buffer.from(req.headers.authorization || '');
    if (
      req.method !== 'POST' ||
      req.url !== '/lookup' ||
      auth.length !== credential.length ||
      !timingSafeEqual(auth, credential)
    )
      return send({ status: 'denied' }, 403);
    if (req.headers['content-type'] !== 'application/json') return send({ status: 'invalid' }, 400);
    let input;
    try {
      let bytes = '';
      for await (const chunk of req) {
        bytes += chunk;
        if (bytes.length > 512) return send({ status: 'invalid' }, 413);
      }
      input = JSON.parse(bytes);
    } catch {
      return send({ status: 'invalid' }, 400);
    }
    if (!input || typeof input.actor !== 'string' || !/^[a-f0-9]{64}$/.test(input.actor))
      return send({ status: 'invalid' }, 400);
    const now = Date.now();
    for (const [k, window] of users) if (window.until <= now) users.delete(k);
    const usage = users.get(input.actor) || { count: 0, until: now + 60000 };
    // No background queue of identifiers. A busy instance returns immediately.
    if (running || usage.count >= 3) return send({ status: 'busy' });
    if (input.action === 'ready') return send({ status: 'ready' });
    if (
      typeof input.iin !== 'string' ||
      !/^\d{12}$/.test(input.iin) ||
      !['ru', 'kk'].includes(input.language)
    )
      return send({ status: 'invalid' }, 400);
    running = true;
    users.set(input.actor, { count: usage.count + 1, until: usage.until });
    const controller = new AbortController();
    const cancel = () => controller.abort();
    res.once('close', cancel);
    const timeout = setTimeout(cancel, 46000);
    let browser;
    try {
      browser = await launch();
      controller.signal.throwIfAborted();
      const result = await lookup(browser, { iin: input.iin, language: input.language }, controller.signal);
      controller.signal.throwIfAborted();
      send(result);
    } catch {
      // Browser exceptions can include input values. Never return or log them.
      send({ status: 'unavailable' });
    } finally {
      clearTimeout(timeout);
      res.removeListener('close', cancel);
      await browser?.close().catch(() => {});
      running = false;
    }
  });
  server.requestTimeout = 10000;
  return server;
}

// This mode has no lookup endpoint. Run the check once per instance,
// never on health requests, and report only a fixed status code.
export function checkService(launch) {
  let status = 'starting';
  const server = createServer((req, res) => {
    const ok = req.method === 'GET' && req.url === '/health';
    res.writeHead(ok ? 200 : 404, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify(ok ? { mode: 'check', status } : { status: 'disabled' }));
  });
  server.once('listening', async () => {
    let browser;
    try {
      browser = await launch();
      const result = await searchPortal(browser, { language: 'kk' }, AbortSignal.timeout(35000));
      status = result.status;
    } catch (error) {
      // Never log any browser messages or response content.
      status = browser
        ? 'form_unavailable'
        : /sandbox|namespace|operation not permitted/i.test(error.message)
          ? 'sandbox_unavailable'
          : 'browser_unavailable';
    } finally {
      await browser?.close().catch(() => {});
      console.info('Registry deployment check:', status);
    }
  });
  return server;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const launch = () =>
    chromium.launch({
      chromiumSandbox: true,
      headless: true,
      timeout: 12000,
      env: { HOME: process.env.HOME, PATH: process.env.PATH, LANG: process.env.LANG },
    });
  const service =
    process.env.REGISTRY_MODE === 'check'
      ? checkService(launch)
      : makeService({ key: process.env.REGISTRY_WORKER_KEY, launch });
  service.listen(Number(process.env.PORT || 8080), '0.0.0.0');
}
