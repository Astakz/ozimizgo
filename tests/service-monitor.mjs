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
create table public.profiles(user_id uuid primary key,name text, full_name text,email text, ai_daily_limit integer,ai_unlimited_access boolean, ai_unlimited_expires_at timestamptz,ai_updated_at timestamptz,ai_updated_by uuid,blocked_at timestamptz,blocked_until timestamptz,blocked_reason text);
create table public.user_roles(user_id uuid,role text);
create table public.ai_consultations(id uuid primary key default gen_random_uuid(),user_id uuid, question text,answer text,document_excerpt text,created_at timestamptz default now());
create table auth.sessions(user_id uuid,created_at timestamptz);
insert into auth.sessions values('${member}',now()-interval '90 days'),('${member}',now()-interval '2 days');
create table storage.objects(id text, name text,bucket_id text);
alter table storage.objects enable row level security;
create policy owner_demo on storage.objects for all to authenticated using(true) with check(true);
grant usage on schema storage to authenticated; grant all on storage.objects to authenticated;
create table public.signature_audit(id uuid);create table public.documents(id int);alter table public.documents enable row level security;
grant all on public.documents to authenticated; create policy existing on public.documents for all to authenticated using(true) with check(true);
alter table public.profiles add column nickname text;
create table public.invite_codes(code text, is_used bool, disabled bool,expires_at timestamptz,used_by uuid,used_at timestamptz);
create table public.signature_requests(id uuid,owner_id uuid,title text,page_count int,file_size bigint,status text,expires_at timestamptz,fields jsonb,original_file_path text,created_at timestamptz,token text);
insert into public.invite_codes(code,is_used,disabled) values('fixture',false,false);
insert into auth.users(id,email) values('${admin}','admin@demo.test'),('${member}','member@demo.test');
update auth.users set last_sign_in_at=now()-interval '2 days' where id='${member}';
insert into public.user_roles values ('${admin}','admin'); insert into public.documents values(1);`);
  const legacyConsultation =
    "insert into public.ai_consultations(user_id,question,answer) values($1,'[LEGAL] test','draft')";
  await db.query(legacyConsultation, [admin]);
  await db.exec(fs.readFileSync('supabase/migrations/20261216071500_admin_controls.sql', 'utf8'));
  await db.query(legacyConsultation, [admin]);
  await db.exec(fs.readFileSync('supabase/migrations/20261216120500_admin_usage_compat.sql', 'utf8'));
  await db.query(legacyConsultation, [admin]);
  await db.exec(fs.readFileSync('drizzle/migrations/0002_service_monitor.sql', 'utf8'));
  await db.exec(fs.readFileSync('drizzle/migrations/0003_service_quotas.sql', 'utf8'));
  await db.exec(fs.readFileSync('drizzle/migrations/0004_site_appearance.sql', 'utf8'));
  const look = () => sql('select public.oz_appearance() as value');
  const applyLook = (v, settings) =>
    sql('select public.oz_apply_appearance($1,$2) as value', [v, JSON.stringify(settings)]);
  const initial = {
    design: 'original',
    season: 'none',
    effect: 'none',
    density: 2,
    holiday: false,
    music: false,
    sounds: false,
  };
  const snow = { ...initial, effect: 'snow' };
  await db.exec('set role anon');
  assert.deepEqual(await look(), { revision: 0, settings: initial });
  await assert.rejects(applyLook(0, snow), { code: '42501' });
  await db.exec('reset role');
  await change(member);
  await db.exec('set role authenticated');
  await assert.rejects(applyLook(0, snow), { code: '42501' });
  await assert.rejects(db.exec('update oz_ctl.appearance set revision=5'), { code: '42501' });
  await change(admin);
  for (const invalid of [
    null,
    {},
    { ...snow, design: 'other' },
    { ...snow, season: null },
    { ...snow, music: true },
    { ...snow, css: 'unsafe' },
    { ...snow, density: 0 },
    { ...snow, sounds: 'true' },
    { ...snow, effect: 'fog' },
    { ...snow, holiday: true },
  ])
    await assert.rejects(applyLook(0, invalid), { code: '22023' });
  assert.deepEqual(await applyLook(0, snow), { revision: 1, settings: snow });
  await assert.rejects(applyLook(0, initial), { code: '40001' });
  await change(member);
  assert.deepEqual(await look(), { revision: 1, settings: snow });
  await change(admin);
  const festive = { ...snow, design: 'liquid', season: 'winter', holiday: true, music: true };
  assert.deepEqual(await applyLook(1, festive), { revision: 2, settings: festive });
  // A later migration replay must not reset the administrator's selection.
  await db.exec('reset role');
  await db.exec(fs.readFileSync('drizzle/migrations/0004_site_appearance.sql', 'utf8'));
  await db.exec('set role anon');
  assert.deepEqual(await look(), { revision: 2, settings: festive });
  await db.exec('reset role');
  assert.deepEqual(await applyLook(2, initial), { revision: 3, settings: initial });
  await db.exec(fs.readFileSync('drizzle/migrations/0005_atlas_appearance.sql', 'utf8'));
  assert.deepEqual(await look(), { revision: 3, settings: initial });
  const atlas = { ...festive, design: 'atlas' };
  await change(member);
  await db.exec('set role authenticated');
  await assert.rejects(applyLook(3, atlas), { code: '42501' });
  await change(admin);
  assert.deepEqual(await applyLook(3, atlas), { revision: 4, settings: atlas });
  await assert.rejects(applyLook(3, initial), { code: '40001' });
  assert.deepEqual(await applyLook(4, festive), { revision: 5, settings: festive });
  assert.deepEqual(await applyLook(5, initial), { revision: 6, settings: initial });
  await db.exec('reset role');
  console.log('Appearance: defaults, permissions, validation, revisions, public reads and reset passed');
  const ops = (action, uid = null, data = {}) =>
    sql('select public.oz_ops($1,$2,$3) as value', [action, uid, JSON.stringify(data)]);
  const changeService = (feature, mode, uid = null, until = null) =>
    ops('set', uid, { feature, mode, until, reason: 'Maintenance' });
  const deadline = new Date(Date.now() + 3600000).toISOString();
  await change(member);
  await db.exec('set role authenticated');
  await assert.rejects(ops('monitor'));
  await assert.rejects(changeService('ai', 'off'));
  await assert.rejects(db.exec('select * from oz_ctl.login_times'));
  await assert.rejects(sql('select public.oz_signing_access($1) as value', [member]));
  assert.equal((await access()).ops, true);
  await access();
  await db.exec('select public.oz_navigation(1520)');
  await change(admin);
  const first = await ops('monitor', null, { ids: [member, admin] });
  assert.equal(first.online, 1);
  assert.ok(first.capacity > 0);
  assert.deepEqual(first.speed, { ms: 1520, samples: 1 });
  assert.ok(first.accounts[member].online && !first.accounts[admin].online);
  assert.ok(Date.parse(first.accounts[member].last_login) < Date.parse(first.accounts[member].last_seen));
  assert.equal((await ops('logins', member)).times.length, 2);
  await assert.rejects(changeService('unknown', 'off'));
  await assert.rejects(changeService('ai', 'paused', null, '2020-01-01'));
  await assert.rejects(changeService('documents', 'paused', member, null));
  await assert.rejects(changeService('documents', 'off', admin));
  for (const key of [
    'ai',
    'documents',
    'signing',
    'debtors',
    'bankruptcy',
    'objection',
    'alimony',
    'credit',
  ]) {
    await changeService(key, 'off', member);
    await changeService(key, 'paused', null, deadline);
    assert.equal((await access()).services, undefined);
    await change('');
    await db.exec('set role anon');
    assert.equal((await access()).services[key].mode, 'paused');
    await assert.rejects(ops('rules'));
    await db.exec('set role authenticated');
    await change(member);
    assert.equal((await access()).services[key].mode, 'paused');
    assert.equal(await sql('select public.oz_feature($1) as value', [key]), false);
    await change(admin);
    await changeService(key, 'on');
    await change(member);
    assert.equal((await access()).services[key].mode, 'off');
    await change(admin);
    await changeService(key, 'on', member);
    assert.deepEqual((await ops('rules', member)).rules, {});
  }
  await db.exec(
    "reset role; insert into public.profiles(user_id,ai_daily_limit) values('" +
      member +
      "',5); set role authenticated",
  );
  assert.equal((await access()).serviceQuotas, true);
  const get = () => ops('quotas', member);
  const save = ({ caps, ai, until }, changes) =>
    ops('save_quotas', member, { before: { caps, ai, until }, changes });
  const take = (key) => sql('select public.oz_use_service($1) as value', [key]);
  const before = await get();
  await assert.rejects(ops('quotas', admin));
  for (const bad of [-1, 1.2, '0', {}, true, 1000000000000])
    await assert.rejects(save(before, { alimony: bad }));
  await assert.rejects(save(before, { credit: 5, unknown: 0 }));
  assert.deepEqual((await get()).caps, before.caps);
  const local = ['documents', 'debtors', 'alimony', 'credit', 'bankruptcy', 'objection'];
  const firstCaps = await save(before, {
    ...Object.fromEntries(local.map((x) => [x, 1])),
    signing: 1,
    ai: { ...before.ai, daily: 0 },
  });
  assert.equal(Object.keys(firstCaps.caps).length, 8);
  await db.exec('reset role');
  assert.equal(await sql('select ai_daily_limit as value from profiles'), 0);
  await db.exec('set role authenticated');
  await assert.rejects(save(before, { credit: 3 }), /quota_conflict/);
  await change(member);
  await assert.rejects(get());
  await assert.rejects(save(firstCaps, { credit: 5 }));
  await assert.rejects(sql('select * from oz_ctl.service_daily'));
  for (const key of ['signing', 'ai', 'unknown']) await assert.rejects(take(key));
  for (const key of local) {
    assert.equal(await take(key), 'ok');
    assert.equal(await take(key), 'exhausted');
  }
  await db.exec('set role service_role');
  assert.equal((await ai('start')).error, 'daily');
  await db.exec(
    'reset role; grant insert on public.signature_requests to authenticated; set role authenticated',
  );
  const link = () => db.query('insert into public.signature_requests(owner_id) values($1)', [member]);
  await db.exec('begin');
  await link();
  await db.exec('rollback');
  await link();
  await assert.rejects(link(), /service_exhausted/);
  await change(admin);
  const counted = await get();
  for (const k of [...local, 'signing']) assert.equal(counted.used[k], 1);
  const relaxed = await save(counted, { alimony: null, credit: 0, ai: { ...before.ai, daily: null } });
  await db.exec('reset role');
  assert.equal(await sql('select ai_unlimited_access as value from profiles'), true);
  await db.exec('set role authenticated');
  assert.equal(relaxed.caps.alimony, undefined);
  assert.equal(relaxed.caps.ai, null);
  await change(member);
  assert.equal(await take('alimony'), 'ok');
  assert.equal(await take('credit'), 'exhausted');
  await change(admin);
  await changeService('alimony', 'hidden', member);
  await changeService('alimony', 'paused', null, deadline);
  await change(member);
  assert.equal((await access()).services.alimony.mode, 'hidden');
  assert.equal(await take('alimony'), 'access');
  await change(admin);
  await changeService('alimony', 'on', member);
  await changeService('alimony', 'on');
  await save(relaxed, { credit: 1, alimony: 1 });
  await change(member);
  assert.equal(await take('alimony'), 'exhausted');
  await db.exec(
    "reset role;update oz_ctl.service_daily set day_start=oz_ctl.day_start()-interval '24 hours';set role authenticated",
  );
  assert.equal(await take('alimony'), 'ok');
  assert.equal(await take('alimony'), 'exhausted');
  await change('');
  await db.exec('set role anon');
  await assert.rejects(take('credit'));
  await db.exec('set role authenticated');
  await change(admin);
  console.log(
    'OK 8 daily quotas, permissions, no charge on rollback, midnight, pause, clear, conflicts and no cross-service reset',
  );
  await changeService('objection', 'off', member);
  await changeService('ai', 'paused', null, deadline);
  await changeService('signing', 'off', member);
  await changeService('documents', 'off', member);
  await change(member);
  await assert.rejects(db.exec('insert into public.documents values(2)'));
  assert.equal(await sql('select count(*)::int as value from public.documents'), 1);
  await assert.rejects(
    db.exec("insert into storage.objects(name,bucket_id) values ('u/editor/draft','documents')"),
  );
  await assert.rejects(
    db.exec("insert into storage.objects(name,bucket_id) values ('u/sign/doc.pdf','documents')"),
  );
  await db.exec("insert into storage.objects(name,bucket_id) values ('u/editor/pic','avatars')");
  await db.exec('set role service_role');
  assert.equal(await sql('select public.oz_signing_access($1) as value', [member]), false);
  assert.equal((await ai('start', null, null, 'ocr')).error, 'access');
  assert.equal((await ai('start')).error, 'access');
  await db.exec(
    "reset role; update oz_ctl.service_rules set until_at=now()-interval '1 minute' where mode='paused'",
  );
  assert.equal((await access()).services.ai, undefined);
  assert.equal((await ai('start')).error, null);
  await db.exec(
    "update oz_ctl.accounts set last_seen=now()-interval '92 seconds'; insert into auth.sessions values ('" +
      member +
      "',now());",
  );
  await change(admin);
  assert.equal((await ops('monitor')).online, 0);
  await change(member);
  await access();
  await access();
  await change(admin);
  assert.equal((await ops('logins', member)).times.length, 3);
  // A wrong target, a stale tab and a failed cap change cannot affect other users.
  const other = member.slice(0, -1) + '3';
  await db.query("insert into auth.users(id,email) values($1,'other@demo.test')", [other]);
  await db.exec('set role authenticated');
  const edit = { scope: 'account', feature: 'credit', mode: 'hidden', expected: null };
  await assert.rejects(ops('set', null, edit), /scope_mismatch/);
  await assert.rejects(ops('set', other, { ...edit, scope: 'site' }), /scope_mismatch/);
  const apply = await ops('set', other, edit);
  assert.equal(apply.rules.credit.mode, 'hidden');
  await assert.rejects(ops('set', other, { ...edit, mode: 'on' }), /rule_conflict/);
  await change(other);
  assert.equal(await take('credit'), 'access');
  assert.equal(await take('documents'), 'ok');
  await change(member);
  assert.equal(await take('documents'), 'access');
  assert.equal((await access()).services.credit, undefined);
  await change(admin);
  const saved = await get();
  await assert.rejects(save(saved, { alimony: 3, credit: -1 }), /Invalid daily cap/);
  assert.deepEqual((await get()).caps, saved.caps);
  await db.exec('reset role');
  await db.exec(fs.readFileSync('drizzle/migrations/0002_service_monitor.sql', 'utf8'));
  await db.exec(fs.readFileSync('drizzle/migrations/0003_service_quotas.sql', 'utf8'));
  await db.exec('set role authenticated');
  assert.deepEqual((await get()).caps, saved.caps);
  assert.equal((await ops('rules', other)).rules.credit.mode, 'hidden');
  await ops('set', other, { ...edit, mode: 'on', expected: apply.rules.credit });
  await change(other);
  assert.equal(await take('credit'), 'ok');
  await change(admin);
  await db.exec('reset role');
  console.log(
    'OK account isolation, no accidental site change, re-enable, stale editor, rollback and replay',
  );
  await rpc('pause', { reason: 'updating' });
  await change(member);
  assert.equal((await access()).state, 'maintenance');
  await change(admin);
  await rpc('resume');
  assert.equal(await sql('select count(*)::int as value from oz_ctl.service_events'), 42);
  console.log(
    'OK permissions, distinct active accounts, login history, timing, DB pressure, 8 services, guest, expiry, audit, RLS, AI and signing',
  );
} finally {
  await db.close();
}
