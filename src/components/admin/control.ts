import { checkAIRequest, type AIUse } from './quotaCheck';
import { useTranslation } from 'react-i18next';
import { supabase } from '@/integrations/supabase/client';

export const zone = 'Asia/Almaty';
export const keys = ['daily', 'monthly', 'total', 'tokens', 'analysis', 'generation'] as const;
export type Dimension = (typeof keys)[number];
export type Limits = Record<Dimension, number | null>;
export type Counters = Record<Dimension, number>;
export type Usage = {
  limits: Limits;
  used: Counters;
  next_day: string;
  next_month: string;
  unlimited_until?: string;
};
export type Account = Usage & {
  id: string;
  name: string;
  email: string;
  created_at: string;
  last_seen?: string;
  admin: boolean;
  blocked: boolean;
  reason?: string;
  note?: string;
  blocked_at?: string;
  blocked_until?: string;
  reached?: Dimension;
  changed?: string;
  reset_at?: string;
  unknown_tokens: number;
};
export type Action = {
  id: number;
  at: string;
  actor?: string;
  action: string;
  details: Partial<Limits> & { reason?: string; note?: string; until?: string };
};
export type RequestLog = {
  id: string;
  at: string;
  model?: string;
  kind: string;
  status: string;
  tokens?: number;
  cause?: string;
};
export type Profile = { user: Account; week: number[]; requests: RequestLog[]; history: Action[] };
export type Directory = {
  all: number;
  count: number;
  today: number;
  blocked: number;
  exhausted: number;
  week: number[];
  items: Account[];
};
export type Service = {
  paused: boolean;
  start?: string;
  until?: string;
  reason?: string;
  history: Action[];
  now: string;
};
export type Access = Partial<Usage> & {
  services?: import('./services').Rules;
  ops?: boolean;
  serviceQuotas?: boolean;
  state: 'blocked' | 'maintenance' | 'ok';
  reason?: string;
  note?: string;
  start?: string;
  until?: string;
  now: string;
};

export function useCopy() {
  const lang = useTranslation().i18n.language;
  return (kk: string, ru: string, en: string) =>
    lang.startsWith('kk') ? kk : lang.startsWith('en') ? en : ru;
}
export function useNames(): Record<Dimension, string> {
  const t = useCopy();
  return {
    daily: t('Күндік сұраныс', 'Запросы за день', 'Daily requests'),
    monthly: t('Айлық сұраныс', 'Запросы за месяц', 'Monthly requests'),
    total: t('Барлық сұраныс', 'Всего запросов', 'Total requests'),
    tokens: t('Токендер', 'Токены', 'Tokens'),
    analysis: t('Құжат талдауы', 'Анализ документов', 'Document analysis'),
    generation: t('Арыз және өтініш', 'Генерация заявлений', 'Generated applications'),
  };
}
export function formatDate(iso?: string | null, short = false) {
  return iso
    ? new Intl.DateTimeFormat('ru-RU', {
        timeZone: zone,
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        ...(short ? {} : { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
      }).format(new Date(iso))
    : '—';
}
export function inputTime(epoch: number) {
  const local = new Intl.DateTimeFormat('sv-SE', {
    timeZone: zone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  });
  return local.format(new Date(epoch)).replace(' ', 'T');
}
export function fromAlmaty(local: string) {
  if (!/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(local)) return null;
  const guess = Date.parse(local + ':00Z');
  if (!Number.isFinite(guess)) return null;
  const instant = guess + (guess - Date.parse(inputTime(guess) + ':00Z'));
  return inputTime(instant) === local ? new Date(instant).toISOString() : null;
}
export const num = (n: number) => n.toLocaleString('ru-RU');
export const percent = (used: number, limit: number | null) =>
  limit === null ? 0 : limit === 0 ? 100 : Math.min(100, Math.floor((used * 100) / limit));
export const reached = (a: Partial<Usage>, key: Dimension) =>
  a.limits?.[key] != null && a.used[key] >= a.limits[key];

// The generated Supabase definitions are kept untouched. Only this adapter calls the new RPCs.
type RPC = (
  name: 'oz_access' | 'oz_admin' | 'oz_ops' | 'oz_navigation' | 'oz_use_service',
  args: Record<string, unknown>,
) => PromiseLike<{
  data: unknown;
  error: { code: string; message: string } | null;
}>;
const rpc = supabase.rpc.bind(supabase) as unknown as RPC;
export async function consume(feature: Exclude<import('./services').ServiceKey, 'ai' | 'signing'>) {
  const { data, error } = await rpc('oz_use_service', { p_feature: feature });
  if (error) throw Error('usage');
  if (data !== 'ok') throw Error(data === 'exhausted' ? 'exhausted' : data === 'access' ? 'access' : 'usage');
}
export function reportNavigation(ms: number) {
  return Promise.resolve(rpc('oz_navigation', { p_ms: ms }));
}
export function operations<T>(action: string, id?: string, data: object = {}) {
  return admin<T>(action, id, data, 'oz_ops');
}
export async function admin<T>(
  action: string,
  id?: string,
  data: object = {},
  endpoint: 'oz_admin' | 'oz_ops' = 'oz_admin',
) {
  const result = await rpc(endpoint, { p_action: action, p_user: id ?? null, p_data: data });
  if (result.error)
    throw new Error(result.error.code === 'PGRST202' ? 'pending-migration' : result.error.message);
  return result.data as T;
}
export async function getAccess(uid?: string) {
  const result = await rpc('oz_access', {});
  if (!result.error && result.data) return result.data as Access;
  // Keep existing installations usable during the short frontend/migration rollout gap.
  if (result.error?.code === 'PGRST202') {
    const prior: Access = { state: 'ok', now: new Date().toISOString() };
    if (uid) {
      const { data: p, error } = await supabase
        .from('profiles')
        .select('blocked_at,blocked_until,blocked_reason')
        .eq('user_id', uid)
        .maybeSingle();
      if (error) throw error;
      if (p?.blocked_until && Date.parse(p.blocked_until) > Date.now())
        return {
          ...prior,
          state: 'blocked' as const,
          until: p.blocked_until,
          reason: p.blocked_reason,
          start: p.blocked_at,
        };
    }
    return prior;
  }
  throw new Error('Access unavailable');
}

// Read current server policy at the point of use. An admin may have changed
// the quota since this tab's last periodic access refresh.
export async function verifyAIUse(use: AIUse) {
  const current = await getAccess().catch(() => {
    throw Error('usage');
  });
  try {
    checkAIRequest(current, use);
  } catch (error) {
    window.dispatchEvent(new Event('oz-access'));
    throw error;
  }
}
