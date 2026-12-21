import { passwordRejection, registrationPassword } from '../utils/registrationPassword';
import { recoveryDestination, type RecoveryLink } from './entry';

export const resendDelay = 60_000;
export const formLifetime = 15 * 60_000;
const normalize = (email: string) => email.trim().toLowerCase();
type Failure = { code?: string; status?: number };
type Account = { id: string; email?: string };
type Result = { data: { user: Account | null }; error: Failure | null };
type Auth = {
  setSession: (params: { access_token: string; refresh_token: string }) => Promise<Result>;
  verifyOtp: (params: { token_hash: string; type: 'recovery' }) => Promise<Result>;
  getUser: () => Promise<Result>;
  updateUser: (params: { password: string }) => Promise<Result>;
  signOut: (options: { scope: 'local' }) => Promise<unknown>;
};
export type MailResult = 'requested' | 'limited' | 'stale' | 'failed';

export async function sendRecovery(
  selected: Account,
  readProfile: (id: string) => Promise<Account>,
  deliver: (email: string, options: { redirectTo: string }) => Promise<{ error: Failure | null }>,
): Promise<MailResult> {
  try {
    // Refresh through the admin-only RPC before sending to the displayed address.
    const current = await readProfile(selected.id);
    if (
      !current?.email ||
      current.id !== selected.id ||
      normalize(current.email) !== normalize(selected.email ?? '')
    )
      return 'stale';
    const { error } = await deliver(current.email.trim(), { redirectTo: recoveryDestination });
    if (!error) return 'requested';
    return error.status === 429 || error.code === 'over_email_send_rate_limit' ? 'limited' : 'failed';
  } catch {
    return 'failed';
  }
}

export function checkFields(email: string, password: string, confirmation: string) {
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return 'email';
  if (!registrationPassword(password).valid) return 'minimum';
  if (!confirmation || confirmation !== password) return 'mismatch';
  return null;
}

function failure(error: Failure | null) {
  if (error?.status === 429) return 'limited' as const;
  if (error?.status === 0 || (error?.status ?? 0) >= 500) return 'network' as const;
  return 'expired' as const;
}

// The recovery client has memory-only storage, with no application-session fallback.
export function recoveryFlow(auth: Auth, link: RecoveryLink, now: () => number = Date.now) {
  const deadline = now() + formLifetime;
  let accountId: string | undefined;
  let saving = false;
  let closed = false;
  let verified = false;
  async function close() {
    closed = true;
    accountId = undefined;
    if (!verified) return;
    verified = false;
    try {
      await auth.signOut({ scope: 'local' });
    } catch {
      /* never retain a recovery session on disk */
    }
  }
  async function open() {
    if (link.kind === 'invalid' || closed || now() >= deadline) return 'expired' as const;
    try {
      const { data, error } =
        link.kind === 'hash'
          ? await auth.verifyOtp({ type: 'recovery', token_hash: link.token_hash })
          : await auth.setSession({ access_token: link.access_token, refresh_token: link.refresh_token });
      if (error || !data.user?.email) return failure(error);
      link = { kind: 'invalid' };
      verified = true;
      if (closed || now() >= deadline) {
        await close();
        return 'expired' as const;
      }
      accountId = data.user.id;
      return 'ready' as const;
    } catch {
      return 'network' as const;
    }
  }
  async function save(email: string, password: string, confirmation: string) {
    if (saving) return 'busy' as const;
    if (!accountId || closed || now() >= deadline) return 'expired' as const;
    const error = checkFields(email, password, confirmation);
    if (error) return error;
    saving = true;
    try {
      const result = await auth.getUser();
      if (result.error) return failure(result.error);
      const user = result.data.user;
      if (!user?.email || user.id !== accountId || closed || now() >= deadline) return 'expired' as const;
      if (normalize(user.email) !== normalize(email)) return 'wrong' as const;
      const updated = await auth.updateUser({ password });
      if (updated.error) {
        if (updated.error.code === 'same_password') return 'same' as const;
        if (passwordRejection(updated.error)) return 'weak' as const;
        if (updated.error.status === 422) return 'rejected' as const;
        return failure(updated.error);
      }
      if (updated.data.user?.id !== accountId) return 'expired' as const;
      void close();
      return 'saved' as const;
    } catch {
      return 'network' as const;
    } finally {
      saving = false;
    }
  }
  return { open, save, close, deadline };
}
