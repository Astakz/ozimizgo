import { z } from 'zod';
import { archiveSchema, modes } from './schema.ts';

const fileName = z.string().regex(/^[a-z]+_[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}\.json$/)
  .refine((name) => modes.some((m) => name.startsWith(m + '_')));
const request = z.discriminatedUnion('archive', [
  z.object({ archive: z.literal('save'), data: archiveSchema }),
  z.object({ archive: z.literal('open'), name: fileName }),
]);
const sealed = z.object({
  version: z.literal(1),
  iv: z.array(z.number().int().min(0).max(255)).length(12),
  ciphertext: z.string().max(4_000_000),
});
const encode = (value: string) => new TextEncoder().encode(value);
async function key(seed: string, owner: string) {
  if (seed.length < 32) throw Error('key');
  const root = await crypto.subtle.importKey('raw', encode(seed), 'HKDF', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'HKDF', hash: 'SHA-256', salt: encode('OzimizGO/legal-case/1'), info: encode(owner) },
    root,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

interface ArchiveBucket {
  put: (path: string, encrypted: string) => Promise<void>;
  read: (path: string) => Promise<string>;
}

// Never allow a caller to choose another owner's prefix or provide a decryption key.
// GCM authenticates the complete object path, including the server-created file ID.
export async function archive(raw: unknown, owner: string, seeds: string[], bucket: ArchiveBucket) {
  const payload = request.parse(raw);
  if (payload.archive === 'save') {
    if (payload.data.owner !== owner) throw Error('owner');
    const name = payload.data.input.mode + '_' + crypto.randomUUID() + '.json';
    const path = owner + '/legal/' + name;
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const cipher = await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv, additionalData: encode(path) },
      await key(seeds[0], owner),
      encode(JSON.stringify(payload.data)),
    );
    const bytes = new Uint8Array(cipher);
    let binary = '';
    for (let start = 0; start < bytes.length; start += 8192) {
      binary += String.fromCharCode(...bytes.subarray(start, start + 8192));
    }
    await bucket.put(path, JSON.stringify({ version: 1, iv: Array.from(iv), ciphertext: btoa(binary) }));
    return { name };
  }
  const path = owner + '/legal/' + payload.name;
  const entry = sealed.parse(JSON.parse(await bucket.read(path)));
  const encrypted = Uint8Array.from(atob(entry.ciphertext), (c) => c.charCodeAt(0));
  for (const seed of seeds) {
    try {
      const data = await crypto.subtle.decrypt(
        { name: 'AES-GCM', iv: new Uint8Array(entry.iv), additionalData: encode(path) },
        await key(seed, owner),
        encrypted,
      );
      const saved = archiveSchema.parse(JSON.parse(new TextDecoder().decode(data)));
      if (saved.owner === owner) return saved;
    } catch { /* A previous server key can be retained during rotation. */ }
  }
  throw Error('storage');
}
