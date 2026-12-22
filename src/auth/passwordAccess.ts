import { createClient, type SupabaseClient } from '@supabase/supabase-js';

type Destination = Pick<SupabaseClient['auth'], 'setSession'>;
type Credentials = { email: string; password: string };
type Config = { url: string; key: string; destination: Destination };
type Result = 'ok' | 'permanent' | 'temporary' | 'maintenance' | 'invalid' | 'limited' | 'unavailable';

let sequence = 0;

// The main auth client persists a session and notifies every tab on password
// success. Keep this attempt isolated until the server authorizes the account.
export async function loginWithAccess(
  config: Config,
  credentials: Credentials,
  signal: AbortSignal,
): Promise<Result> {
  const attempt = createClient(config.url, config.key, {
    auth: {
      storageKey: 'oz-password-check-' + ++sequence,
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
  let authenticated = false;
  let transferred = false;
  try {
    const { data, error } = await attempt.auth.signInWithPassword(credentials);
    if (error) {
      if (error.status === 429) return 'limited';
      return error.status === 400 || error.status === 401 || error.status === 403 ? 'invalid' : 'unavailable';
    }
    if (!data.session) return 'unavailable';
    authenticated = true;
    if (signal.aborted) return 'unavailable';

    // oz_access uses auth.uid() from this attempt. Never look up bans by email.
    const { data: access, error: accessError } = await attempt.rpc('oz_access').abortSignal(signal);
    if (accessError || !access || signal.aborted) return 'unavailable';
    if (access.state === 'blocked' && access.until == null) return 'permanent';
    if (access.state === 'maintenance') return 'maintenance';

    // An anonymous snapshot also says "ok", but does not contain account limits.
    const active = access.state === 'ok' && access.limits && access.used;
    const temporary = access.state === 'blocked' && typeof access.until === 'string'
      && Date.parse(access.until) > Date.parse(access.now);
    if (!active && !temporary) return 'unavailable';

    // A timed restriction still uses the authenticated countdown in AccessGate.
    const { access_token, refresh_token } = data.session;
    const accepted = await config.destination.setSession({ access_token, refresh_token });
    if (accepted.error || !accepted.data.session) return 'unavailable';
    transferred = true;
    return temporary ? 'temporary' : 'ok';
  } catch {
    return 'unavailable';
  } finally {
    // Revoke only the isolated session. The message need not wait for a
    // second round trip, and cleanup cannot sign out a subsequent attempt.
    const cleanup = authenticated && !transferred
      ? attempt.auth.signOut({ scope: 'local' })
      : Promise.resolve();
    void cleanup.finally(() => attempt.auth.stopAutoRefresh()).catch(() => undefined);
  }
}
