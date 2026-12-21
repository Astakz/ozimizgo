import { z } from 'zod';
import { verifyAIUse } from '@/components/admin/control';
import { initialDraft } from './review';
import { supabase } from '@/integrations/supabase/client';
import {
  archiveSchema,
  type Input,
  type Result,
  resultSchema,
  type Stage,
  stages,
} from '../../../supabase/functions/legal-case/schema';

const event = z.object({
  stage: z.enum(stages).optional(),
  part: z.number().optional(),
  count: z.number().optional(),
  error: z.string().optional(),
  used: z.number().optional(),
  result: resultSchema.optional(),
});
export async function ask(
  input: Input,
  signal: AbortSignal,
  onStep: (s: Stage, part?: number, count?: number) => void,
) {
  await verifyAIUse(input.action === 'draft' ? 'generation' : input.files.length ? 'analysis' : 'chat');
  signal.throwIfAborted();
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) throw Error('auth');
  const response = await fetch(import.meta.env.VITE_SUPABASE_URL + '/functions/v1/legal-case', {
    method: 'POST',
    signal,
    body: JSON.stringify(input),
    headers: {
      authorization: 'Bearer ' + session.access_token,
      apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
      'Content-Type': 'application/json',
    },
  });
  if (!response.ok || !response.body) {
    const err = await response.json().catch(() => null);
    throw Error(response.status === 401 ? 'auth' : err?.error ?? 'gateway');
  }
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop()!;
      for (const line of lines.filter(Boolean)) {
        const item = event.parse(JSON.parse(line));
        if (item.error) throw Error(item.error);
        if (item.stage) onStep(item.stage, item.part, item.count);
        if (item.result && typeof item.used === 'number') {
          if (item.result.report?.draft) item.result.report.draft.attachments = '___';
          return { result: item.result, used: item.used };
        }
      }
    }
  } finally {
    reader.releaseLock();
  }
  throw Error('truncated');
}
export type SavedCase = z.infer<typeof archiveSchema>;
const bucket = () => supabase.storage.from('documents');
const folder = (uid: string) => uid + '/legal';
export async function save(data: SavedCase) {
  const source = archiveSchema.parse(data);
  const { data: result, error } = await supabase.functions.invoke('legal-case', {
    body: { archive: 'save', data: source },
  });
  if (error || !result?.name) throw Error('storage');
}
export async function list(uid: string, offset: number) {
  const { data, error } = await bucket().list(folder(uid), {
    limit: 30,
    offset,
    sortBy: { column: 'created_at', order: 'desc' },
  });
  if (error) throw Error('storage');
  return data.filter((x) => /^[a-z]+_[0-9a-f-]+\.json$/.test(x.name));
}
export async function restore(uid: string, name: string) {
  if (!/^[a-z]+_[0-9a-f-]+\.json$/.test(name)) throw Error('storage');
  const { data, error } = await supabase.functions.invoke('legal-case', { body: { archive: 'open', name } });
  if (error) throw Error('storage');
  const content = archiveSchema.parse(data);
  if (content.owner !== uid) throw Error('storage');
  return content;
}

export function toDocument(input: Input, result: Result, label: string) {
  if (result.report?.draft) return initialDraft(result.report.draft);
  if (result.translation) {
    return {
      title: label + ' · ' + input.files[0].name,
      recipient: '',
      parties: '',
      caseNumber: '',
      circumstances: result.translation,
      grounds: '',
      requests: '',
      attachments: '',
      date: '',
      signature: '',
      translation: true,
    };
  }
}
