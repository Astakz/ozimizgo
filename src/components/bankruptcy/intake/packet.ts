// The invitation contains only a temporary public key and expiry. The private
// key stays non-exportable in the initiating tab. Never use the public key as
// the channel name: the broker only needs its hash.
const group = { name: 'ECDH', namedCurve: 'P-256' };
export const lifetime = 30 * 60 * 1000;
export const fileLimit = 6;
const byteLimit = 8 * 1024 * 1024;
export const chunkSize = 128 * 1024;
export const maxChunks = Math.ceil((byteLimit + 8192) / chunkSize);
export const accept = '.pdf,.jpg,.jpeg,.png';
const encoder = new TextEncoder();
const decoder = new TextDecoder('utf-8', { fatal: true });
const format = (name: string) =>
  /\.pdf$/i.test(name)
    ? 'application/pdf'
    : /\.png$/i.test(name)
    ? 'image/png'
    : /\.jpe?g$/i.test(name)
    ? 'image/jpeg'
    : '';
export async function validate(files: File[]) {
  if (!files.length || files.length > fileLimit || files.reduce((s, f) => s + f.size, 0) > byteLimit) {
    throw Error('size');
  }
  for (const f of files) {
    const type = format(f.name);
    if (!type || !f.size || f.name.length > 160 || /[/\\\p{Cc}\p{Cf}]/u.test(f.name)) throw Error('type');
    const header = new Uint8Array(await f.slice(0, 8).arrayBuffer());
    const signature = type === 'application/pdf'
      ? [37, 80, 68, 70, 45]
      : type === 'image/png'
      ? [137, 80, 78, 71, 13, 10, 26, 10]
      : [255, 216, 255];
    if (!signature.every((b, i) => header[i] === b)) throw Error('type');
  }
}
export async function pack(files: File[], consent: boolean) {
  if (!consent) throw Error('consent');
  await validate(files);
  const info = encoder.encode(JSON.stringify({ v: 1, consent, files: files.map((f) => [f.name, f.size]) }));
  if (info.length > 8188) throw Error('size');
  const size = new DataView(new ArrayBuffer(4));
  size.setUint32(0, info.length);
  return new Blob([size, info, ...files]).arrayBuffer();
}
export async function unpack(raw: ArrayBuffer) {
  if (raw.byteLength < 5 || raw.byteLength > byteLimit + 8192) throw Error('size');
  const n = new DataView(raw).getUint32(0);
  if (n > 8188) throw Error('size');
  const header = JSON.parse(decoder.decode(raw.slice(4, 4 + n)));
  if (
    header?.v !== 1 || header.consent !== true || !Array.isArray(header.files) ||
    header.files.length > fileLimit
  ) throw Error('packet');
  let offset = 4 + n;
  const files: File[] = [];
  for (const [name, len] of header.files) {
    if (typeof name !== 'string' || !Number.isSafeInteger(len) || len < 1 || offset + len > raw.byteLength) {
      throw Error('packet');
    }
    files.push(new File([raw.slice(offset, offset + len)], name, { type: format(name) }));
    offset += len;
  }
  if (offset !== raw.byteLength) throw Error('packet');
  await validate(files);
  return files;
}

function encode(data: ArrayBuffer) {
  const bytes = new Uint8Array(data);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 8192) binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function decode(s: string) {
  return Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0)).buffer;
}
export async function keypair() {
  const pair = await crypto.subtle.generateKey(group, false, ['deriveBits']);
  const id = encode(await crypto.subtle.exportKey('raw', pair.publicKey));
  return { id, secret: pair.privateKey };
}
export const validId = (id: unknown): id is string =>
  typeof id === 'string' && /^B[\w-]{86}$/.test(id) && encode(decode(id)) === id;
export function invitation(hash: string, now = Date.now()) {
  const m = /^#bk1\.(ru|kk|en)\.(\d{13})\.([\w-]{87})$/.exec(hash);
  if (!m || !validId(m[3]) || +m[2] <= now || +m[2] > now + lifetime + 60000) return null;
  return { expires: +m[2], id: m[3], lang: m[1] as 'kk' | 'ru' | 'en' };
}
export const topic = async (id: string) => 'bk-' + encode(await crypto.subtle.digest('SHA-256', decode(id)));

export async function exchange(secret: CryptoKey, peer: string, recipient: string) {
  if (!validId(peer)) throw Error('peer');
  const publicKey = await crypto.subtle.importKey('raw', decode(peer), group, false, []);
  const bits = await crypto.subtle.deriveBits({ name: 'ECDH', public: publicKey }, secret, 256);
  const base = await crypto.subtle.importKey('raw', bits, 'HKDF', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'HKDF', hash: 'SHA-256', salt: decode(recipient), info: encoder.encode('ozimizgo-intake-v1') },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}
export async function seal(key: CryptoKey, context: string, raw: ArrayBuffer) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encrypted = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv, additionalData: encoder.encode(context) },
    key,
    raw,
  );
  return encode(iv.buffer) + encode(encrypted);
}
export async function openPacket(key: CryptoKey, context: string, data: string) {
  if (typeof data !== 'string' || data.length < 38 || data.length > 175000) throw Error('size');
  return crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: decode(data.slice(0, 16)), additionalData: encoder.encode(context) },
    key,
    decode(data.slice(16)),
  );
}
