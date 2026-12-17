import { rate, type Cue } from './speech';

// Created by the download button only. One active model per call, one phrase of lookahead.
export function createPack(lang: 'kk' | 'ru', progress: (mb: number) => void) {
  const context = new AudioContext();
  const worker = new Worker(new URL('./piper.worker.ts', import.meta.url), { type: 'module' });
  let timer = 0;
  let rejectPending: ((error: Error) => void) | undefined;
  let serial = 0;
  let closed = false;
  function request(message: { text: string } | { lang: string }) {
    const id = ++serial;
    return new Promise<Float32Array>((resolve, reject) => {
      function finish(error?: Error, samples?: Float32Array) {
        clearTimeout(timer);
        rejectPending = undefined;
        if (error) reject(error);
        else resolve(samples);
      }
      rejectPending = finish;
      const fail = () => finish(new Error('pack'));
      worker.onerror = fail;
      worker.onmessage = ({ data }) => {
        if (data.id !== id) return;
        if (data.mb) { progress(data.mb); return; }
        if (data.failed) fail();
        else finish(undefined, data.samples);
      };
      timer = window.setTimeout(fail, 'lang' in message ? 180000 : 45000);
      worker.postMessage({ ...message, id });
    });
  }
  const ready = Promise.all([context.resume(), request({ lang })]);
  function close() {
    if (closed) return;
    closed = true;
    rejectPending?.(new Error('closed'));
    worker.terminate();
    void context.close().catch(() => {});
  }
  async function play(parts: string[], signal: AbortSignal, mark: (cue: Cue) => void) {
    if (context.state !== 'running') throw Error('blocked');
    let source: AudioBufferSourceNode | undefined;
    const abort = () => {
      source?.stop();
      rejectPending?.(new Error('aborted'));
    };
    signal.addEventListener('abort', abort, { once: true });
    try {
      let ended: Promise<void> = Promise.resolve();
      for (const text of parts) {
        if (signal.aborted) return;
        const samples = await request({ text });
        await ended;
        if (signal.aborted) return;
        const buffer = context.createBuffer(1, samples.length, 22050);
        buffer.getChannelData(0).set(samples);
        source = context.createBufferSource();
        source.buffer = buffer;
        source.connect(context.destination);
        ended = new Promise(resolve => { source.onended = () => resolve(); });
        source.start();
        mark({ text, offset: 0, start: performance.now(), speed: rate });
      }
      await ended;
    } catch (error) {
      source?.stop();
      throw error;
    } finally {
      signal.removeEventListener('abort', abort);
    }
  }
  return { lang, ready, close, play, resume: () => context.resume() };
}
