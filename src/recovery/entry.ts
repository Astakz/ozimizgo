// This module runs before the normal auth client is imported. A recovery session
// must never replace an existing account or enter the site's persistent storage.
export const recoveryPath = '/reset-password';
export const recoveryDestination = 'https://ozimizgo.lovable.app' + recoveryPath;
export type RecoveryLink =
  | { kind: 'session'; access_token: string; refresh_token: string }
  | { kind: 'hash'; token_hash: string }
  | { kind: 'invalid' };

export function parseRecovery(url: URL): RecoveryLink | null {
  const hash = new URLSearchParams(url.hash.slice(1));
  const query = url.searchParams;
  const direct = url.pathname.replace(/\/$/, '') === recoveryPath;
  const proof = hash.get('type') === 'recovery' ? hash : query.get('type') === 'recovery' ? query : null;
  const error = [hash, query].some((v) => v.has('error') || v.has('error_code'));
  // If Auth falls back to the site root, still present the right page.
  if (
    !direct &&
    !proof &&
    !(
      url.pathname === '/' &&
      (hash.get('error_code') === 'otp_expired' || query.get('error_code') === 'otp_expired')
    )
  )
    return null;
  if (!proof || error || proof.getAll('type').length !== 1) return { kind: 'invalid' };
  if (
    proof === hash &&
    hash.get('access_token') &&
    hash.get('refresh_token') &&
    hash.getAll('access_token').length === 1 &&
    hash.getAll('refresh_token').length === 1
  ) {
    return {
      kind: 'session',
      access_token: hash.get('access_token')!,
      refresh_token: hash.get('refresh_token')!,
    };
  }
  if (proof.get('token_hash') && proof.getAll('token_hash').length === 1)
    return { kind: 'hash', token_hash: proof.get('token_hash')! };
  return { kind: 'invalid' };
}

function capture() {
  if (typeof window === 'undefined') return null;
  const link = parseRecovery(new URL(window.location.href));
  if (link) window.history.replaceState(null, '', recoveryPath);
  return link;
}
let pending = capture();
export function takeRecoveryLink(): RecoveryLink {
  const link = pending;
  pending = null;
  return link ?? { kind: 'invalid' };
}
