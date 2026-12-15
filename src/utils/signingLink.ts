// The editor's origin can require a Lovable login. Only share the published
// origin, optionally supplied at build time when creating links in preview.
export function signingUrl(token: string, origin = window.location.origin, published = import.meta.env?.VITE_PUBLIC_SITE_URL): string {
  const candidate = published?.trim() || origin;
  const message = 'Откройте опубликованный сайт для создания ссылки. В предпросмотре укажите адрес сайта в VITE_PUBLIC_SITE_URL.';
  let url: URL;
  try {
    url = new URL(candidate);
  } catch {
    throw new Error(message);
  }
  const host = url.hostname;
  const preview = /(^|\.)(lovable\.dev|lovableproject(-dev)?\.com|gpt-eng\.com|gptengineer\.run)$/.test(host)
    || (host.endsWith('.lovable.app') && /^(?:(?:id-preview(?:-[a-z0-9]+)?|preview|live|project)--|[a-f0-9]{8}-[a-f0-9-]{27}[.-])/.test(host));
  if (!token || url.protocol !== 'https:' || url.username || url.password || url.pathname !== '/' ||
      url.search || url.hash || !host.includes('.') || /(^|\.)(localhost|local)$|^\d+\.\d+\.\d+\.\d+$/.test(host) || preview) {
    throw new Error(message);
  }
  return new URL('/sign/' + encodeURIComponent(token), url.origin).href;
}

export async function copySigningLink(url: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(url);
    return true;
  } catch {
    // The full URL stays selectable even in browsers that deny clipboard access.
    return false;
  }
}
