import { useEffect, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Check, Clock3, Copy, KeyRound, Link2, Loader2, Pencil, Plus, Power, RefreshCw, Share2, Trash2, X } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { toast } from '@/hooks/use-toast';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { generateInvite, isLinkInvite, registrationLink } from '@/utils/registrationInvite';
import { useCopy, zone } from './control';
import './InvitationPanel.css';

export interface InviteCode {
  id: string; code: string; is_used: boolean; disabled: boolean;
  created_at: string; used_at: string | null; expires_at: string | null;
}
type Props = { invitations: InviteCode[]; loading: boolean; refresh: () => Promise<void> };
const durations = [60, 300, 600, 3600, 86400, 604800, 2592000, 0, -1];

function available(row: InviteCode, time: number) {
  return !row.disabled && !row.is_used && (!row.expires_at || Date.parse(row.expires_at) > time);
}

function Lifetime({ value, set }: { value: string; set: (value: string) => void }) {
  const w = useCopy();
  const labels = [
    w('1 минут', '1 минута', '1 minute'), w('5 минут', '5 минут', '5 minutes'), w('10 минут', '10 минут', '10 minutes'),
    w('1 сағат', '1 час', '1 hour'), w('24 сағат', '24 часа', '24 hours'), w('7 күн', '7 дней', '7 days'),
    w('30 күн', '30 дней', '30 days'), w('Мерзімсіз', 'Без срока', 'No expiration'), w('Өз мерзімім', 'Свой срок', 'Custom'),
  ];
  return (
    <div className="inv-duration">
      <label>{w('Жарамдылық мерзімі', 'Срок действия', 'Expires in')}
        <select value={value} onChange={e => set(e.target.value)}>
          {durations.map((n, i) => <option key={n} value={n}>{labels[i]}</option>)}
        </select>
      </label>
      {value === '-1' && <label>{w('Секунд', 'Секунды', 'Seconds')}
        <input required type="number" min="1" step="1" name="seconds" placeholder="3600" />
      </label>}
    </div>
  );
}

function expiry(form: HTMLFormElement, preset: string) {
  const n = preset === '-1' ? Number(new FormData(form).get('seconds')) : Number(preset);
  if (!Number.isSafeInteger(n) || n < 0 || (!n && preset !== '0')) throw Error();
  return n ? new Date(Date.now() + n * 1000).toISOString() : null;
}

function remaining(expires: string, time: number) {
  const seconds = Math.max(0, Math.ceil((Date.parse(expires) - time) / 1000));
  return [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60].map(n => String(n).padStart(2, '0')).join(':');
}

export function InvitationPanel({ invitations, loading, refresh }: Props) {
  const w = useCopy();
  const { t, i18n } = useTranslation();
  const [link, setLink] = useState(true);
  const [manual, setManual] = useState('');
  const [duration, setDuration] = useState('86400');
  const [editDuration, setEditDuration] = useState('86400');
  const [editing, setEditing] = useState<InviteCode | null>(null);
  const [selected, setSelected] = useState('');
  const [copied, setCopied] = useState('');
  const [fallback, setFallback] = useState('');
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(Date.now);
  const active = invitations.find(row => row.code === selected && available(row, now));
  const date = new Intl.DateTimeFormat(i18n.language, { dateStyle: 'short', timeStyle: 'short', timeZone: zone });
  const linkTitle = w('Бір реттік сілтеме', 'Одноразовая ссылка', 'One-time link');
  const editTitle = w('Мерзімді өзгерту', 'Изменить срок', 'Edit expiry');
  const shareTitle = w('Бөлісу', 'Поделиться', 'Share');
  const copyTitle = w('Көшіру', 'Копировать', 'Copy');
  const showValue = (code: string) => isLinkInvite(code) ? registrationLink(code) : code;

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  useEffect(() => {
    if (!copied) return;
    const id = window.setTimeout(() => setCopied(''), 2200);
    return () => clearTimeout(id);
  }, [copied]);

  function failure() {
    toast({ title: t('common.error'), description: t('common.tryLater'), variant: 'destructive' });
  }

  async function create(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const code = link ? generateInvite(true) : manual.trim().toUpperCase();
    if (!code || (!link && isLinkInvite(code))) {
      toast({ title: t('admin.enterCode'), variant: 'destructive' });
      return;
    }
    setBusy(true);
    try {
      const expires_at = expiry(e.currentTarget, duration);
      const { error } = await supabase.from('invite_codes').insert({ code, expires_at, disabled: false });
      if (error?.code === '23505') {
        toast({ title: t('admin.codeExists'), variant: 'destructive' });
        return;
      }
      if (error) throw error;
      setSelected(code);
      if (!link) setManual('');
      await refresh();
    } catch { failure(); }
    finally { setBusy(false); }
  }

  async function change(row: InviteCode, patch: { disabled?: boolean; expires_at?: string | null } | null) {
    if (busy) return;
    if (!patch && !window.confirm(w('Шақыруды жою керек пе?', 'Удалить приглашение?', 'Delete this invitation?'))) return;
    setBusy(true);
    try {
      const table = supabase.from('invite_codes');
      const { error } = patch ? await table.update(patch).eq('id', row.id).eq('is_used', false) :
        await table.delete().eq('id', row.id);
      if (error) throw error;
      setEditing(null);
      await refresh();
    } catch { failure(); }
    finally { setBusy(false); }
  }

  async function send(row: InviteCode, share = false) {
    if (!available(row, Date.now())) return;
    const value = showValue(row.code);
    if (share && navigator.share) {
      try {
        await navigator.share({ title: 'OzimizGO', url: value });
        return;
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') return;
      }
    }
    try {
      await navigator.clipboard.writeText(value);
      setCopied(row.code);
    } catch {
      setFallback(row.code);
    }
  }

  return (
    <div className="oz-invitations">
      <section className="inv-create">
        <div>
          <h2>{w('Жаңа шақыру', 'Новое приглашение', 'New invitation')}</h2>
          <p>{w('Бір шақырумен бір адам ғана тіркеле алады.', 'По одному приглашению может зарегистрироваться только один человек.', 'One invitation lets one person register.')}</p>
        </div>
        <div className="inv-mode">
          <button aria-pressed={link} disabled={busy} onClick={() => { setLink(true); setSelected(''); }}><Link2 />{w('Сілтеме', 'Ссылка', 'Link')}</button>
          <button aria-pressed={!link} disabled={busy} onClick={() => { setLink(false); setSelected(''); }}><KeyRound />{t('register.inviteCode')}</button>
        </div>
        <form onSubmit={create}>
          {!link && <div className="inv-code">
            <input aria-label={t('register.inviteCode')} required value={manual} onChange={e => setManual(e.target.value.toUpperCase())} placeholder={t('admin.codePlaceholder')} autoComplete="off" disabled={busy} />
            <button type="button" disabled={busy} onClick={() => setManual(generateInvite(false))}><RefreshCw />{t('admin.generate')}</button>
          </div>}
          <div className="inv-line">
            <Lifetime value={duration} set={setDuration} />
            <button type="submit" disabled={busy} className="inv-primary">
              {busy ? <Loader2 className="animate-spin" /> : <Plus />}
              {link ? w('Сілтеме жасау', 'Создать ссылку', 'Create link') : w('Код жасау', 'Создать код', 'Create code')}
            </button>
          </div>
        </form>
        {active && (
          <div className="inv-result" role="status">
            <strong><Check />{isLinkInvite(active.code) ? w('Сілтеме дайын', 'Ссылка готова', 'Link ready') : t('admin.codeCreated')}</strong>
            <div className="inv-line">
              <input aria-label={isLinkInvite(active.code) ? linkTitle : t('register.inviteCode')} readOnly value={showValue(active.code)} onFocus={e => e.target.select()} onClick={e => e.currentTarget.select()} />
              <button onClick={() => send(active)}>{copied === active.code ? <><Check />{t('admin.copied')}</> : <><Copy />{copyTitle}</>}</button>
              {isLinkInvite(active.code) && typeof navigator.share === 'function' && <button className="inv-primary" onClick={() => send(active, true)}><Share2 />{shareTitle}</button>}
            </div>
            {isLinkInvite(active.code) && <p>{w('Сілтемені ашқанда тіркелу беті шығады. Тіркелген соң сілтеме жарамсыз болады.', 'Ссылка сразу откроет регистрацию и перестанет работать после создания аккаунта.', 'The link opens registration directly and expires once the account is created.')}</p>}
          </div>
        )}
      </section>
      <section className="inv-list">
        <header>
          <h2>{w('Шақырулар', 'Приглашения', 'Invitations')}</h2>
          <button aria-label={w('Жаңарту', 'Обновить', 'Refresh')} disabled={loading} onClick={() => refresh()}><RefreshCw className={loading ? 'animate-spin' : ''} /></button>
        </header>
        {!invitations.length && <p>{loading ? t('common.loading') : w('Әзірге шақыру жоқ', 'Приглашений пока нет', 'No invitations yet')}</p>}
        {invitations.map(row => {
          const isLink = isLinkInvite(row.code);
          const valid = available(row, now);
          const toggle = row.disabled ? w('Қосу', 'Включить', 'Enable') : w('Өшіру', 'Отключить', 'Disable');
          const status = row.is_used ? w('Қолданылды', 'Использовано', 'Used') : row.disabled ? w('Өшірілген', 'Отключено', 'Disabled') :
            valid ? w('Белсенді', 'Активно', 'Active') : w('Мерзімі өтті', 'Срок истёк', 'Expired');
          return (
            <article key={row.id}>
              <div className="inv-info">
                <strong>{isLink ? <><Link2 />{linkTitle} · {row.id.slice(0, 6)}</> : <><KeyRound /><code>{row.code}</code></>}</strong>
                <p>{date.format(new Date(row.created_at))}{row.used_at && ' → ' + date.format(new Date(row.used_at))}</p>
              </div>
              <div className="inv-state"><span data-active={valid}>{status}</span>
                {valid && <small>{row.expires_at ? remaining(row.expires_at, now) : '∞'}</small>}
              </div>
              <div className="inv-actions">
                {valid && <button onClick={() => send(row)} title={copyTitle} aria-label={copyTitle}>{copied === row.code ? <Check /> : <Copy />}</button>}
                {valid && isLink && typeof navigator.share === 'function' && <button onClick={() => send(row, true)} title={shareTitle} aria-label={shareTitle}><Share2 /></button>}
                {!row.is_used && <>
                  <button disabled={busy} title={w('+1 сағат', '+1 час', '+1 hour')} aria-label={w('+1 сағат', '+1 час', '+1 hour')} onClick={() => change(row, { expires_at: new Date(Math.max(Date.now(), Date.parse(row.expires_at || '') || 0) + 3600000).toISOString() })}><Clock3 /></button>
                  <button disabled={busy} title={editTitle} aria-label={editTitle} onClick={() => { setEditDuration('86400'); setEditing(row); }}><Pencil /></button>
                  <button disabled={busy} title={toggle} aria-label={toggle} onClick={() => change(row, { disabled: !row.disabled })}><Power /></button>
                </>}
                <button disabled={busy} className="inv-delete" title={w('Жою', 'Удалить', 'Delete')} aria-label={w('Жою', 'Удалить', 'Delete')} onClick={() => change(row, null)}><Trash2 /></button>
              </div>
            </article>
          );
        })}
      </section>
      <Dialog open={!!fallback && invitations.some(row => row.code === fallback && available(row, now))} onOpenChange={open => !open && setFallback('')}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>{w('Мәтінді белгілеп көшіріңіз', 'Выделите и скопируйте текст', 'Select the text to copy it')}</DialogTitle></DialogHeader>
          <input className="w-full min-w-0 rounded-xl p-3 border bg-background" readOnly aria-label={copyTitle}
            onFocus={e => e.target.select()} onClick={e => e.currentTarget.select()} value={showValue(fallback)} />
        </DialogContent>
      </Dialog>
      <Dialog open={!!editing} onOpenChange={open => !open && setEditing(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>{editTitle}</DialogTitle></DialogHeader>
          <form className="oz-invitations" onSubmit={e => {
            e.preventDefault();
            try { if (editing) void change(editing, { expires_at: expiry(e.currentTarget, editDuration) }); }
            catch { failure(); }
          }}>
            <Lifetime value={editDuration} set={setEditDuration} />
            <div className="inv-line">
              <button type="button" onClick={() => setEditing(null)}><X />{w('Бас тарту', 'Отмена', 'Cancel')}</button>
              <button disabled={busy} type="submit" className="inv-primary"><Check />{w('Сақтау', 'Сохранить', 'Save')}</button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
