import { supabase } from '@/integrations/supabase/client';
import {
  chunkSize,
  exchange,
  keypair,
  maxChunks,
  openPacket,
  pack,
  seal,
  topic,
  unpack,
  validId,
} from './packet';

type Frame = { from: string; index: number; count: number; body: string; ack?: boolean };
type Session = { id: string; expires: number };
type Progress = (percent: number) => void;
function valid(f: Frame) {
  return f && validId(f.from) && typeof f.body === 'string' && f.body.length <= 175000 &&
    Number.isInteger(f.count) && f.count >= 1 && f.count <= maxChunks &&
    Number.isInteger(f.index) && f.index >= 0 && f.index < f.count;
}

async function connect(
  session: Session,
  signal: AbortSignal,
  receive: (f: Frame) => void,
  status?: (ready: boolean) => void,
) {
  const name = await topic(session.id);
  signal.throwIfAborted();
  const channel = supabase.channel(name);
  let online = false;
  await new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => reject(Error('timeout')), 12000);
    signal.addEventListener('abort', () => {
      clearTimeout(timer);
      void supabase.removeChannel(channel);
      reject(Error('cancel'));
    }, { once: true });
    channel.on('broadcast', { event: 'packet' }, ({ payload }) => {
      if (!signal.aborted && Date.now() < session.expires && valid(payload)) receive(payload);
    }).subscribe((state) => {
      online = state === 'SUBSCRIBED';
      if (!signal.aborted) status?.(online);
      if (online) {
        clearTimeout(timer);
        resolve();
      }
    });
  });
  return (f: Frame) => {
    if (online && !signal.aborted && Date.now() < session.expires) {
      void channel.send({ type: 'broadcast', event: 'packet', payload: f }).catch(() => {/* peer retries */});
    }
  };
}
type Incoming = {
  from: string;
  key: CryptoKey;
  count: number;
  parts: ArrayBuffer[];
  last: number;
  ack?: Frame;
};

// Never parse or OCR a received document automatically. The reviewer first
// sees a list of files and explicitly chooses when to start recognition.
export async function listen(
  session: Session & { secret: CryptoKey },
  signal: AbortSignal,
  status: (ok: boolean) => void,
  progress: Progress,
  deliver: (files: File[]) => void,
) {
  let active: Incoming | undefined, processing = false, finished = false;
  const send = await connect(session, signal, (f) => {
    if (processing || f.ack) return;
    processing = true;
    void handle(f).catch(() => {/* ignore malformed or unauthenticated packets */}).finally(() => {
      processing = false;
    });
  }, status);
  async function handle(f: Frame) {
    if (active && !finished && Date.now() - active.last > 18000) active = undefined;
    if (!active) {
      if (f.index !== 0 || finished) return;
      const key = await exchange(session.secret, f.from, session.id);
      const part = await openPacket(key, 'data/0/' + f.count, f.body);
      active = { from: f.from, key, count: f.count, parts: [], last: Date.now() };
      await append(active, f, part);
      return;
    }
    if (active.from !== f.from || active.count !== f.count) return;
    if (f.index === active.parts.length - 1 && active.ack) {
      send(active.ack);
      return;
    }
    if (finished || f.index !== active.parts.length) return;
    await append(active, f, await openPacket(active.key, 'data/' + f.index + '/' + f.count, f.body));
  }
  async function append(peer: Incoming, f: Frame, part: ArrayBuffer) {
    if (
      part.byteLength > chunkSize || !part.byteLength ||
      (f.index + 1 < f.count && part.byteLength !== chunkSize)
    ) throw Error('size');
    const done = f.index + 1 === f.count;
    const files = done ? await unpack(await new Blob([...peer.parts, part]).arrayBuffer()) : null;
    const body = await seal(peer.key, 'ack/' + f.index + '/' + f.count, new ArrayBuffer(0));
    if (signal.aborted || Date.now() >= session.expires) return;
    peer.parts.push(part);
    peer.last = Date.now();
    peer.ack = { ...f, ack: true, body };
    progress(Math.floor(100 * (f.index + 1) / f.count));
    if (files) {
      finished = true;
      // Leave a short window for a lost final acknowledgement without
      // retaining the cleartext parts or accepting a second set of files.
      peer.parts.fill(new ArrayBuffer(0));
      deliver(files);
    }
    send(peer.ack);
  }
}

export async function transmit(
  session: Session,
  files: File[],
  consent: boolean,
  signal: AbortSignal,
  progress: Progress,
) {
  const bytes = await pack(files, consent);
  const sender = await keypair();
  const key = await exchange(sender.secret, session.id, session.id);
  const count = Math.ceil(bytes.byteLength / chunkSize);
  let expected = -1;
  let acknowledge: () => void;
  const send = await connect(session, signal, (f) => {
    if (
      f.ack !== true || f.from !== sender.id || f.count !== count || f.index !== expected ||
      f.body.length > 64
    ) return;
    void openPacket(key, 'ack/' + f.index + '/' + count, f.body).then(() => {
      if (f.index === expected) acknowledge();
    }).catch(() => {});
  });
  for (let index = 0; index < count; index++) {
    signal.throwIfAborted();
    if (Date.now() >= session.expires) throw Error('expired');
    const body = await seal(
      key,
      'data/' + index + '/' + count,
      bytes.slice(index * chunkSize, (index + 1) * chunkSize),
    );
    await new Promise<void>((resolve, reject) => {
      let tries = 0;
      const timer = setInterval(retry, 2500);
      function finish(reason?: string) {
        expected = -1;
        clearInterval(timer);
        signal.removeEventListener('abort', cancel);
        if (reason) reject(Error(reason));
        else resolve();
      }
      function cancel() {
        finish('cancel');
      }
      function retry() {
        if (signal.aborted || Date.now() >= session.expires || ++tries > 5) return finish('offline');
        send({ index, count, body, from: sender.id });
      }
      expected = index;
      acknowledge = () => finish();
      signal.addEventListener('abort', cancel, { once: true });
      retry();
    });
    progress(Math.floor(100 * (index + 1) / count));
  }
}
