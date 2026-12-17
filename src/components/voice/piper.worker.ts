// This worker only fetches public voice assets. Text and generated audio stay on the device.
import phonemize from '@diffusionstudio/piper-wasm/build/piper_phonemize.js';
import dataUrl from '@diffusionstudio/piper-wasm/build/piper_phonemize.data?url';
import wasmUrl from '@diffusionstudio/piper-wasm/build/piper_phonemize.wasm?url';
import { env, InferenceSession, Tensor } from 'onnxruntime-web/wasm';
import runtime from '../../../node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.mjs?url';
import binary from '../../../node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.wasm?url';

const packs = {
  kk: {
    path: 'kk/kk_KZ/issai/high/kk_KZ-issai-high',
    hash: '4dee767c893e8535da821447d12cb030e3569e11254c14030a1da5d8b2222c16',
  },
  ru: {
    path: 'ru/ru_RU/dmitri/medium/ru_RU-dmitri-medium',
    hash: 'f073356ebc4bd0f80c5af58df2953a5988bd5bdab1eb38635ce960b071fbefcb',
  },
};
type Locale = keyof typeof packs;

async function load(lang: Locale, id: number) {
  const { path, hash } = packs[lang];
  const url = 'https://huggingface.co/diffusionstudio/piper-voices/resolve/main/' + path + '.onnx';
  const cache = await self.caches?.open('ozimizgo-piper-v1').catch(() => undefined);
  const key = url + '?sha256=' + hash;
  const stored = await cache?.match(key).catch(() => undefined);
  const result = stored || await fetch(url, { credentials: 'omit', referrerPolicy: 'no-referrer' });
  if (!result.ok || !result.body) throw Error();
  const reader = result.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  let mb = 0;
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > 130_000_000) throw Error();
    chunks.push(value);
    if (size >= (mb + 1) * 1_000_000) {
      mb++;
      self.postMessage({ mb, id });
    }
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length; }
  chunks.length = 0;
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  if (Array.from(digest, n => n.toString(16).padStart(2, '0')).join('') !== hash) {
    await cache?.delete(key);
    throw Error();
  }
  if (!stored) await cache?.put(key, new Response(bytes)).catch(() => {});
  env.wasm.numThreads = 1;
  env.wasm.wasmPaths = { mjs: new URL(runtime, self.location.href).href, wasm: new URL(binary, self.location.href).href };
  return InferenceSession.create(bytes, { executionProviders: ['wasm'] });
}

let session: InferenceSession;
let language: Locale;
let ids: number[];
let engine: { callMain: (args: string[]) => void };

async function render(text: string, id: number) {
  ids = [];
  engine.callMain(['-l', language, '--input', JSON.stringify([{ text }]), '--espeak_data', '/espeak-ng-data']);
  if (!ids.length) throw Error();
  const inputs: Record<string, Tensor> = {
    input: new Tensor('int64', BigInt64Array.from(ids, n => BigInt(n)), [1, ids.length]),
    input_lengths: new Tensor('int64', BigInt64Array.of(BigInt(ids.length)), [1]),
    scales: new Tensor('float32', [0.667, 0.91, 0.8], [3]),
  };
  if (language === 'kk') inputs.sid = new Tensor('int64', BigInt64Array.of(0n), [1]);
  const { output } = await session.run(inputs);
  const samples = output.data as Float32Array;
  if (!samples.length) throw Error();
  self.postMessage({ samples, id }, { transfer: [samples.buffer] });
}

self.onmessage = async ({ data }) => {
  try {
    if (data.lang) {
      language = data.lang;
      [session, engine] = await Promise.all([load(language, data.id), phonemize({
        noInitialRun: true,
        noExitRuntime: true,
        locateFile: (name: string) => name.endsWith('.data') ? dataUrl : wasmUrl,
        print: (line: string) => { ids = JSON.parse(line).phoneme_ids; },
      })]);
      self.postMessage({ ready: true, id: data.id });
    } else await render(data.text, data.id);
  } catch { self.postMessage({ failed: true, id: data.id }); }
};
