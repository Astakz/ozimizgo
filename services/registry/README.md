# OzimizGO registry search

The authenticated `/debtors` page submits a single search to the existing project's
`debtor-search` function. This function checks the existing account and maintenance
rules, then calls a private browser worker. The worker uses the public search form at
[the Ministry of Justice](https://aisoip.adilet.gov.kz/debtors) and reads visible results.
The visitor stays on OzimizGO. There is no Ministry API key, database migration,
scheduled job or database connection in the worker.

## Testing the host without an identifier

Start the container with only `REGISTRY_MODE=check` on a staging host. No secret,
account or identifier is required. The service has no search endpoint in this mode.
Once at startup, the sandboxed browser tries to open the blank Ministry form and
closes before typing or submitting. A GET to `/health` shows the check outcome.
A 200 response means the HTTP process runs. Only `form_ready` confirms the
form was actually displayed. It does not validate a positive search or authorize
production traffic. Keep the live application disconnected during this check.

## Before enabling the page

1. Confirm the hosting location, processing of user identifiers and use of the public
   form with the project owner. Use an approved isolated HTTPS host with Docker,
   non-root Chromium sandbox support and an outbound network policy limited to the
   Ministry site and its required services. Block access to private networks and cloud
   metadata. Use a temporary writable profile area. Keep the Chromium sandbox enabled.
2. Build from the repository root with
   `docker build -t ozimizgo-registry services/registry`. Expose port 8080 behind
   HTTPS with a request timeout over 55 seconds. Restrict ingress to the application
   gateway where possible. The worker requires a fresh high-entropy
   `REGISTRY_WORKER_KEY` such as 32 random bytes encoded as hex in the host secret manager.
   The health check is `GET /health`. This only checks the HTTP process.
3. Put the same secret and `REGISTRY_WORKER_ORIGIN` (an HTTPS origin without a path)
   in the **existing** Lovable Cloud project's server secrets. Never use Vite variables
   for these values. Deploy `supabase/functions/debtor-search` with the existing
   shared access helper and session validation. No changes to authentication, storage,
   database tables or other functions are needed. Disable request/response body
   logging, session replay, browser tracing and caching along this path.
4. Test in staging before merging the page. A signed-in readiness probe carries no IIN.
   The worker gets an HMAC of the current account ID for limiting requests. Only after
   readiness does the page send the IIN in a POST body. Compare a permitted test case
   against the public form, including additional fields and page counts. Use redacted
   fixtures for regression tests. Keep the current live page until this check passes.

## Testing and operating limits

Run `npm ci --ignore-scripts && npm test` in this directory with Node 22 or later.
These tests run on synthetic HTML, a simulated browser and a loopback worker. They
do not access the registry. A real positive response and sandboxed Chromium still
need verification on the approved host.

Each lookup uses a new private browser context with downloads disabled. The worker
accepts one search at a time and three searches per minute per account per instance.
Keep one instance or enforce a shared limit upstream. There is no queue. The worker
stops on verification challenges. It reads up to 10 pages and 20 inline disclosure
controls per page, with a 46-second overall limit. It never follows payment or file
links. Known incomplete results display a warning. Unknown layouts and network
failures must be reviewed separately from an explicit no-match response. If the
portal changes, disable the integration by removing the worker origin until retested.
