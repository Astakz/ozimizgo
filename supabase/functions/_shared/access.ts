import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.0';

const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false, autoRefreshToken: false },
});

export async function canOperate(user: string | null) {
  const { data, error } = await db.rpc('oz_service_access', { p_user: user });
  return !error && data === true;
}

export async function identify(req: Request) {
  const token = req.headers.get('Authorization')?.match(/^Bearer (\S+)$/i)?.[1];
  if (!token) return null;
  const result = await db.auth.getUser(token);
  return result.error ? null : result.data.user?.id;
}

export class QuotaError extends Error {
  constructor(readonly reason: string) {
    super(['access', 'busy', 'usage'].includes(reason) ? reason : 'limit');
  }
  response(headers: Record<string, string>) {
    return Response.json(
      { error: this.message, dimension: this.reason },
      {
        status:
          this.message === 'limit'
            ? 429
            : this.message === 'busy'
              ? 409
              : this.message === 'access'
                ? 403
                : 503,
        headers,
      },
    );
  }
}

type Kind = 'chat' | 'analysis' | 'generation' | 'ocr';
type Reservation = {
  id: string;
  today: number;
  daily: number | null;
  unlimited_until: string | null;
  remaining: number | null;
  error?: string;
};

// One reservation per user operation. Several upstream calls can contribute to its token total.
export class Meter {
  private id?: string;
  private remaining: number | null = null;
  private stop = new AbortController();
  private timer?: ReturnType<typeof setInterval>;
  constructor(private uid: string) {}

  private async call(action: string, args: Record<string, unknown> = {}): Promise<Reservation> {
    const { data, error } = await db.rpc('oz_ai', {
      p_user: this.uid,
      p_id: this.id,
      p_action: action,
      ...args,
    });
    if (error || !data) throw new QuotaError('usage');
    const state = data as Reservation;
    if (state.error) throw new QuotaError(state.error);
    this.remaining = state.remaining;
    return state;
  }

  async start(kind: Kind, model: string) {
    const state = await this.call('start', { p_kind: kind, p_model: model });
    this.id = state.id;
    this.timer = setInterval(async () => {
      if (!(await canOperate(this.uid).catch(() => false))) this.stop.abort();
    }, 8000);
    return state;
  }

  signal(signal: AbortSignal) {
    return AbortSignal.any([signal, this.stop.signal, AbortSignal.timeout(140000)]);
  }

  async budget() {
    await this.call('check');
    return this.remaining == null ? {} : { max_tokens: Math.min(this.remaining, 32768) };
  }

  async charge(usage?: { total_tokens?: number; prompt_tokens?: number; completion_tokens?: number }) {
    const n = usage?.total_tokens ?? (usage?.prompt_tokens ?? NaN) + (usage?.completion_tokens ?? NaN);
    await this.call('charge', { p_tokens: Number.isSafeInteger(n) && n >= 0 ? n : null });
  }

  async success() {
    const state = await this.call('success');
    this.id = undefined;
    clearInterval(this.timer);
    return state;
  }

  async fail() {
    clearInterval(this.timer);
    if (!this.id) return;
    await this.call('failed', { p_cause: this.stop.signal.aborted ? 'access' : 'provider' }).catch(() => {});
    this.id = undefined;
  }
}
