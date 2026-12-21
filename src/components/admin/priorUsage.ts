import { admin } from './control';
import { supabase } from '@/integrations/supabase/client';
import type { Tables } from '@/integrations/supabase/types';

type PriorLimit = Partial<
  Pick<Tables<'profiles'>, 'ai_daily_limit' | 'ai_unlimited_access' | 'ai_unlimited_expires_at'>
>;

// The pre-migration AI handlers count from UTC midnight. Show the actual boundary
// in Asia/Almaty until the upgraded handlers and oz_access take over.
export function priorDay(now = new Date()) {
  const start = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  return { since: new Date(start).toISOString(), next: new Date(start + 86400000).toISOString() };
}

export function priorLimit(profile: PriorLimit | null, now = Date.now()) {
  const until = profile?.ai_unlimited_expires_at;
  const unlimited = profile?.ai_unlimited_access && (!until || Date.parse(until) > now);
  return { daily: unlimited ? null : (profile?.ai_daily_limit ?? 5), until: unlimited ? until : null };
}

export async function countPriorRequests(uid: string, since: string) {
  const { count, error } = await supabase
    .from('ai_consultations')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', uid)
    .gte('created_at', since);
  if (error || count == null) throw error ?? Error('No usage count');
  return count;
}

export async function priorUsage(uid: string) {
  const day = priorDay();
  const [profile, count] = await Promise.all([
    supabase
      .from('profiles')
      .select('ai_daily_limit,ai_unlimited_access,ai_unlimited_expires_at,ai_updated_at')
      .eq('user_id', uid)
      .maybeSingle(),
    countPriorRequests(uid, day.since),
  ]);
  if (profile.error) throw profile.error;
  return { ...priorLimit(profile.data), count, next: day.next, profile: profile.data };
}

type PriorProfile = NonNullable<Awaited<ReturnType<typeof priorUsage>>['profile']>;

export async function savePriorLimit(
  uid: string,
  baseline: PriorProfile,
  daily: number,
  unlimited: boolean,
  until: string | null,
) {
  if (
    !Number.isInteger(daily) ||
    daily < 0 ||
    daily > 2147483647 ||
    (until && (!unlimited || !(Date.parse(until) > Date.now())))
  )
    throw Error('Invalid limit');

  // Keep the original authenticated profiles update, guarded by the existing admin policy.
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) throw Error('Signed out');
  const actor = data.user.id;
  const role = await supabase.rpc('has_role', { _role: 'admin', _user_id: actor });
  if (role.error || role.data !== true) throw Error('Admin only');

  // A migration may have landed while the dialog was open. Never write stale limits.
  const stillPending = await admin('site').then(
    () => false,
    (err) => err.message === 'pending-migration',
  );
  if (!stillPending) throw Error('Refresh admin controls');
  await updateDaily(uid, baseline, daily, unlimited, until, actor);
}

async function updateDaily(
  uid: string,
  baseline: PriorProfile,
  daily: number,
  unlimited: boolean,
  until: string | null,
  actor: string,
) {
  let change = supabase
    .from('profiles')
    .update({
      ai_daily_limit: daily,
      ai_unlimited_access: unlimited,
      ai_unlimited_expires_at: until,
      ai_updated_at: new Date().toISOString(),
      ai_updated_by: actor,
    })
    .eq('user_id', uid)
    .eq('ai_daily_limit', baseline.ai_daily_limit)
    .eq('ai_unlimited_access', baseline.ai_unlimited_access);
  change = baseline.ai_updated_at
    ? change.eq('ai_updated_at', baseline.ai_updated_at)
    : change.is('ai_updated_at', null);
  change = baseline.ai_unlimited_expires_at
    ? change.eq('ai_unlimited_expires_at', baseline.ai_unlimited_expires_at)
    : change.is('ai_unlimited_expires_at', null);
  const saved = await change
    .select('user_id,ai_daily_limit,ai_unlimited_access,ai_unlimited_expires_at')
    .single();
  if (
    saved.error ||
    saved.data?.user_id !== uid ||
    saved.data.ai_daily_limit !== daily ||
    saved.data.ai_unlimited_access !== unlimited ||
    (until
      ? Date.parse(saved.data.ai_unlimited_expires_at ?? '') !== Date.parse(until)
      : saved.data.ai_unlimited_expires_at !== null)
  )
    throw Error('Limit not saved');
}

// Older deployed AI handlers still read profiles. Mirror only the daily
// setting after oz_admin has confirmed this exact user's saved limits.
export async function syncDaily(uid: string, daily: number | null) {
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();
  if (error || !user) throw Error('Signed out');
  const { data: baseline, error: readError } = await supabase
    .from('profiles')
    .select('ai_daily_limit,ai_unlimited_access,ai_unlimited_expires_at,ai_updated_at')
    .eq('user_id', uid)
    .single();
  if (readError || !baseline) throw Error('No profile');
  if (priorLimit(baseline).daily === daily && !baseline.ai_unlimited_expires_at) return;
  // Recheck the admin role and current limit before the conditional profile update.
  const current = await admin<{ user: { id: string; limits: { daily: number | null } } }>('profile', uid);
  if (current.user.id !== uid || current.user.limits.daily !== daily) throw Error('Changed limit');
  await updateDaily(uid, baseline, daily ?? baseline.ai_daily_limit, daily === null, null, user.id);
}
