-- The public read contains visual settings only. No user or document data.
create table if not exists oz_ctl.appearance (
  singleton boolean primary key default true check (singleton),
  revision integer not null default 0,
  settings jsonb not null default '{"design":"original","season":"none","effect":"none","density":2,"holiday":false,"music":false,"sounds":false}',
  changed_at timestamptz,
  changed_by uuid
);
--> statement-breakpoint
comment on table oz_ctl.appearance is 'OzimizGO / drizzle migration 0004_site_appearance';
--> statement-breakpoint
alter table oz_ctl.appearance enable row level security;
--> statement-breakpoint
revoke all on oz_ctl.appearance from public, anon, authenticated;
--> statement-breakpoint
insert into oz_ctl.appearance default values on conflict (singleton) do nothing;
--> statement-breakpoint
create or replace function public.oz_appearance() returns jsonb language sql stable security definer
set search_path='' as $$
  select jsonb_build_object('revision',revision,'settings',settings)
  from oz_ctl.appearance where singleton
$$;
--> statement-breakpoint
revoke all on function public.oz_appearance() from public;
--> statement-breakpoint
grant execute on function public.oz_appearance() to anon, authenticated;
--> statement-breakpoint
create or replace function public.oz_apply_appearance(p_revision integer, p_settings jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  actor uuid := auth.uid();
  fields constant text[] := array['design','season','effect','density','holiday','music','sounds'];
  result jsonb;
begin
  if actor is null or oz_ctl.staff(actor) is not true then
    raise exception 'Admin only' using errcode='42501';
  end if;
  if jsonb_typeof(p_settings) is distinct from 'object' then
    raise exception 'Expected appearance settings' using errcode='22023';
  end if;
  if not (p_settings ?& fields) or (p_settings - fields) <> '{}'::jsonb
    or coalesce(p_settings->>'design','') not in ('original','liquid','crystal','classic')
    or coalesce(p_settings->>'season','') not in ('none','winter','summer','autumn')
    or coalesce(p_settings->>'effect','') not in ('none','snow','lights','leaves')
    or p_settings->'density' not in ('1'::jsonb,'2'::jsonb,'3'::jsonb)
    or jsonb_typeof(p_settings->'holiday') <> 'boolean'
    or jsonb_typeof(p_settings->'music') <> 'boolean'
    or jsonb_typeof(p_settings->'sounds') <> 'boolean'
    or (p_settings->>'season'<>'winter' and p_settings->'holiday'='true'::jsonb)
    or (p_settings->>'season'='none' and p_settings->'music'='true'::jsonb)
  then raise exception 'Invalid appearance settings' using errcode='22023'; end if;

  update oz_ctl.appearance set settings=p_settings, revision=revision+1,
    changed_by=actor, changed_at=now()
    where singleton and revision=p_revision
    returning jsonb_build_object('revision',revision,'settings',settings) into result;
  if not found then
    raise exception 'Appearance changed' using errcode='40001';
  end if;
  return result;
end $$;
--> statement-breakpoint
revoke all on function public.oz_apply_appearance(integer,jsonb) from public, anon;
--> statement-breakpoint
grant execute on function public.oz_apply_appearance(integer,jsonb) to authenticated;
--> statement-breakpoint
notify pgrst, 'reload schema';
