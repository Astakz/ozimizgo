// Isolated PostgreSQL test. Requires no credentials and never opens a network connection.
// npm install --prefix /tmp/oz-pg --ignore-scripts @electric-sql/pglite@0.6.3
// NODE_PATH=/tmp/oz-pg/node_modules node tests/admin-controls.mjs
import { createRequire } from 'node:module';
const { PGlite } = createRequire(import.meta.url)('@electric-sql/pglite');
import assert from 'node:assert/strict';
import fs from 'node:fs';
const db = new PGlite();
const admin = '00000000-0000-4000-b000-000000000001',
  member = admin.slice(0, -1) + '2';
const sql = async (q, args = []) => (await db.query(q, args)).rows[0]?.value;
const change = (id) => db.query("select set_config('test.uid',$1,false)", [id]);
const rpc = (action, data = {}, id = member) =>
  sql('select public.oz_admin($1,$2,$3) as value', [action, id, JSON.stringify(data)]);
const ai = (action, id = null, tokens = null, kind = 'analysis') =>
  sql("select public.oz_ai($1,$2,$3,$4,'fixture',$5) as value", [action, member, id, kind, tokens]);
const access = () => sql('select public.oz_access() as value');
try {
  await db.exec(`create schema auth; create schema storage;create role anon; create role authenticated;create role service_role;
create function auth.uid() returns uuid language sql as $$select nullif(current_setting('test.uid',true),'')::uuid$$;
create table auth.users(id uuid primary key,email text,raw_user_meta_data jsonb,created_at timestamptz default now(),last_sign_in_at timestamptz,deleted_at timestamptz);
create table public.profiles(user_id uuid primary key,name text, full_name text,email text, ai_daily_limit integer,ai_unlimited_access boolean, ai_unlimited_expires_at timestamptz,ai_updated_at timestamptz,blocked_at timestamptz,blocked_until timestamptz,blocked_reason text);
create table public.user_roles(user_id uuid,role text);
create table public.ai_consultations(id uuid primary key default gen_random_uuid(),user_id uuid, question text,answer text,document_excerpt text,created_at timestamptz default now());
create table storage.objects(id text);create table public.documents(id int);alter table public.documents enable row level security;
grant all on public.documents to authenticated; create policy existing on public.documents for all to authenticated using(true) with check(true);
alter table public.profiles add column nickname text;
create table public.invite_codes(code text, is_used bool, disabled bool,expires_at timestamptz,used_by uuid,used_at timestamptz);
create table public.signature_requests(id uuid,owner_id uuid,title text,page_count int,file_size bigint,status text,expires_at timestamptz,fields jsonb,original_file_path text,created_at timestamptz,token text);
insert into public.invite_codes(code,is_used,disabled) values('fixture',false,false);
insert into auth.users(id,email) values('${admin}','admin@demo.test'),('${member}','member@demo.test');
insert into public.user_roles values ('${admin}','admin'); insert into public.documents values(1);`);
  const legacyConsultation = "insert into public.ai_consultations(user_id,question,answer) values($1,'[LEGAL] test','draft')";
  await db.query(legacyConsultation, [admin]);
  await db.exec(fs.readFileSync('supabase/migrations/20261216071500_admin_controls.sql', 'utf8'));
  await db.query(legacyConsultation, [admin]);
  await db.exec(fs.readFileSync('supabase/migrations/20261216120500_admin_usage_compat.sql', 'utf8'));
  await db.query(legacyConsultation, [admin]);
  await change(admin);
  assert.equal((await rpc('profile', {}, admin)).user.used.generation, 3);
  await change(member);
  await db.exec('set role authenticated');
  await assert.rejects(rpc('list'));
  await assert.rejects(ai('start'));
  assert.equal((await access()).limits.daily, 5);
  await change(admin);
  assert.equal((await rpc('list')).all, 2);
  assert.equal((await rpc('list', { search: 'MeMBer@demo.test' })).count, 1);
  assert.equal((await rpc('list', { search: 'not present' })).count, 0);
  assert.equal((await rpc('list', { search: member })).count, 1);
  await assert.rejects(rpc('block', { reason: 'test' }, admin));
  await rpc('block', { reason: 'spam', note: 'note', days: 1 });
  await change(member);
  assert.equal((await access()).state, 'blocked');
  assert.equal(await sql('select count(*)::int value from public.documents'), 0);
  await change(admin);
  assert.ok((await rpc('profile')).user.blocked_until);
  await rpc('block', { reason: 'other', days: null, until: null });
  const permanent = await rpc('profile');
  assert.equal(permanent.user.blocked, true);
  assert.equal(permanent.user.blocked_until, null);
  assert.equal(permanent.history[0].details.until, null);
  await change(member);
  assert.equal((await access()).state, 'blocked');
  assert.equal((await access()).until, null);
  assert.equal(await sql('select count(*)::int value from public.documents'), 0);
  await assert.rejects(rpc('unblock'));
  await change(admin);
  await rpc('unblock');
  await change(member);
  assert.equal((await access()).state, 'ok');
  await change(admin);
  await rpc('pause', { reason: 'upgrade' });
  assert.equal((await access()).state, 'ok');
  assert.equal((await rpc('site')).paused, true);
  await change(member);
  assert.equal((await access()).state, 'maintenance');
  assert.equal(await sql("select public.validate_invite_code('fixture') value"), false);
  await db.exec('set role anon');
  await change('');
  assert.equal((await access()).state, 'maintenance');
  await assert.rejects(rpc('list'));
  await change(member);
  await db.exec('reset role');
  assert.equal((await ai('start')).error, 'access');
  await change(admin);
  await rpc('resume');
  const lim = { daily: 1, monthly: 3, total: null, tokens: 500, analysis: 1, generation: 0 };
  await rpc('limits', lim);
  await assert.rejects(rpc('limits', { ...lim, monthly: -1 }));
  assert.equal((await ai('start', null, null, 'generation')).error, 'generation');
  const first = await ai('start');
  assert.equal(first.error, null);
  assert.equal((await ai('start')).error, 'busy');
  assert.equal((await ai('charge', first.id, 120)).remaining, 380);
  await ai('charge', first.id, 60);
  await ai('success', first.id);
  await db.query("insert into public.ai_consultations(id,user_id,question) values ($1,$2,'[LEGAL] test')", [first.id, member]);
  assert.equal((await ai('start')).error, 'daily');
  const account = (await rpc('profile')).user;
  assert.equal((await rpc('profile')).week.length, 7);
  assert.equal(account.used.tokens, 180);
  assert.equal(account.used.analysis, 1);
  assert.equal((await rpc('list', { filter: 'exhausted' })).count, 1);
  await rpc('reset');
  await rpc('limits', { ...lim, tokens: 1 });
  const second = await ai('start');
  assert.equal((await ai('charge', second.id, 10)).error, 'tokens');
  await rpc('limits', { ...lim, tokens: null });
  await rpc('block', { reason: 'test', days: 3 });
  await db.exec(
    "update oz_ctl.accounts set blocked_until=now()-interval '1 second' where blocked_at is not null;update oz_ctl.service set started=now()-interval '1 hour',ends=now()-interval '1 second'",
  );
  await change(member);
  assert.equal((await access()).state, 'ok');
  await db.exec('set role authenticated');
  assert.equal(await sql('select count(*)::int value from public.documents'), 1);
  await change(admin);
  await rpc('reset');
  await rpc('limits', { ...lim, daily: 1, monthly: 1, analysis: null, generation: null });
  await db.exec('reset role');
  const test = await ai('start');
  assert.equal(test.error, null);
  await ai('success', test.id);
  await db.exec(
    "update oz_ctl.accounts set reset_at=null;update oz_ctl.requests set at=oz_ctl.day_start()-interval '1 second' where status='success'",
  );
  assert.equal((await rpc('profile')).user.used.daily, 0);
  assert.equal(
    await sql("select (oz_ctl.day_start() at time zone 'Asia/Almaty')::time::text value"),
    '00:00:00',
  );
  await db.exec(
    "update oz_ctl.requests set at=oz_ctl.month_start()-interval '1 second' where status='success'",
  );
  assert.equal((await rpc('profile')).user.used.monthly, 0);
  assert((await rpc('profile')).user.used.total > 0);
  await rpc('reset');
  await rpc('limits', { ...lim, daily: null, monthly: 0 });
  assert.equal((await ai('start')).error, 'monthly');
  await rpc('limits', { ...lim, daily: null, monthly: null, total: 0 });
  assert.equal((await ai('start')).error, 'total');
  await rpc('limits', { ...lim, daily: null, monthly: null, analysis: 0 });
  assert.equal((await ai('start', null, null, 'ocr')).error, 'analysis');
  await rpc('limits', {
    daily: null,
    monthly: null,
    total: null,
    analysis: null,
    generation: null,
    tokens: null,
  });
  const unlimited = await ai('start');
  assert.equal(unlimited.error, null);
  await ai('charge', unlimited.id, 1200000);
  await rpc('block', { reason: 'safety', days: 7 });
  assert.equal((await ai('success', unlimited.id)).error, 'access');
  await rpc('unblock');
  assert.equal((await rpc('profile')).user.used.total, 0);
  assert.equal((await rpc('profile')).user.used.tokens, 1200000);
  assert((await rpc('profile')).history.length > 5);
  await assert.rejects(rpc('block', { reason: 'expired', until: '2020-01-01T00:00:00Z' }));
  await rpc('block', { reason: 'expires', until: new Date(Date.now() + 250).toISOString() });
  await new Promise((resolve) => setTimeout(resolve, 320));
  assert((await rpc('profile')).history.some((a) => a.action === 'expired'));
  assert.equal((await rpc('profile')).user.blocked, false);
  await rpc('pause', { reason: 'short break', until: new Date(Date.now() + 250).toISOString() }, null);
  await new Promise((resolve) => setTimeout(resolve, 320));
  assert.equal((await rpc('site')).paused, false);
  assert((await rpc('site')).history.some((a) => a.action === 'restarted'));
  console.log(
    'OK roles, no-profile registration, UUID, bans, RLS, indefinite, maintenance, access, quota validation, reservation, usage, monthly, reset, expiry',
  );
} catch (e) {
  console.error(e.message, e.position, e.where, e.detail, e.stack);
  process.exitCode = 1;
}
await db.close();
