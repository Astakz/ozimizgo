// An invite link is an ordinary single-use invite with a reserved, high-entropy
// value. The fragment is never sent on the initial HTTP request or in Referer.
const linkPattern = /^OG1-[A-F0-9]{32}$/;
export const isLinkInvite = (code: string) => linkPattern.test(code);

export function generateInvite(link: boolean) {
  const bytes = crypto.getRandomValues(new Uint8Array(link ? 16 : 8));
  if (link) return 'OG1-' + Array.from(bytes, n => n.toString(16).padStart(2, '0')).join('').toUpperCase();
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  return Array.from(bytes, n => alphabet[n % alphabet.length]).join('');
}

export function registrationLink(code: string) {
  if (!isLinkInvite(code)) throw Error('Invalid invite link');
  // The admin can also be running inside the Lovable editor or a preview.
  return 'https://ozimizgo.lovable.app/register#invite=' + code;
}

export function parseInvitation(hash: string): string | null {
  const values = new URLSearchParams(hash.slice(1)).getAll('invite');
  if (!values.length) return null;
  return values.length === 1 && isLinkInvite(values[0]) ? values[0] : '';
}

// The existing RPC updates only unused rows. On the newer server the
// signup trigger has already claimed the row, even if confirmation is pending.
// Retry only the acknowledgement, never account creation.
export async function confirmRedemption(claim: () => Promise<void>, isAvailable: () => Promise<boolean>) {
  for (let attempt = 0; attempt < 3; attempt++) {
    if (attempt) await new Promise(resolve => setTimeout(resolve, 250 * attempt));
    try {
      await claim();
    } catch {
      // The write may have succeeded even if the response was lost.
    }
    try {
      if (await isAvailable() === false) return true;
    } catch {
      // A network failure is not proof that the invitation was consumed.
    }
  }
  return false;
}
