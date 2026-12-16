-- Additive migration; existing accounts and documents remain intact.
alter table public.profiles add column if not exists public_id uuid not null default gen_random_uuid();
create unique index if not exists profiles_public_id_unique on public.profiles(public_id);
alter table public.profiles add column if not exists last_active_at timestamptz;
alter table public.profiles add column if not exists blocked_comment text;
alter table public.profiles add column if not exists blocked_indefinitely boolean not null default false;
alter table public.profiles add column if not exists ai_monthly_limit bigint check (ai_monthly_limit >= 0);
alter table public.profiles add column if not exists ai_total_limit bigint check (ai_total_limit >= 0);
alter table public.profiles add column if not exists ai_token_limit bigint check (ai_token_limit >= 0);
alter table public.profiles add column if not exists ai_document_limit bigint check (ai_document_limit >= 0);
alter table public.profiles add column if not exists ai_generation_limit bigint check (ai_generation_limit >= 0);

create table if not exists public.admin_control_audit (
 id uuid primary key default gen_random_uuid(),
 actor_id uuid not null,
 target_user_id uuid,
 action text not null,
 details jsonb not null default '{}'::jsonb,
 created_at timestamptz not null default now()
);
alter table public.admin_control_audit enable row level security;
revoke all on public.admin_control_audit from anon, authenticated;
grant select on public.admin_control_audit to authenticated;
create policy admin_control_audit_read on public.admin_control_audit for select to authenticated
 using (exists (select 1 from public.user_roles where user_id = auth.uid() and role = 'admin'));

create table if not exists public.site_maintenance (
 id boolean primary key default true check (id),
 enabled boolean not null default false,
 reason text not null default '',
 starts_at timestamptz,
 ends_at timestamptz,
 updated_at timestamptz not null default now(),
 updated_by uuid
);
insert into public.site_maintenance(id) values(true) on conflict do nothing;
alter table public.site_maintenance enable row level security;
revoke all on public.site_maintenance from anon, authenticated;
grant select on public.site_maintenance to anon, authenticated;
create policy site_maintenance_read on public.site_maintenance for select using (true);

create table if not exists public.ai_usage_events (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null,
 feature text not null,
 model text,
 status text not null check (status in ('pending','success','failed')),
 input_tokens bigint check (input_tokens >= 0),
 output_tokens bigint check (output_tokens >= 0),
 created_at timestamptz not null default now()
);
create index if not exists ai_usage_events_user_time on public.ai_usage_events(user_id, created_at desc);
alter table public.ai_usage_events enable row level security;
revoke all on public.ai_usage_events from anon, authenticated;
grant select on public.ai_usage_events to authenticated;
create policy ai_usage_events_read on public.ai_usage_events for select to authenticated
 using (user_id = auth.uid() or exists (select 1 from public.user_roles where user_id = auth.uid() and role = 'admin'));
-- These tables are foundations only; server enforcement and UI must be wired before deployment.
