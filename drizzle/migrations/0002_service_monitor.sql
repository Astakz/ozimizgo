-- Extend the existing private admin schema. No sessions, credentials or document contents are copied.
create table if not exists oz_ctl.service_rules (
  target uuid references auth.users(id) on delete cascade,
  feature text not null check (feature in ('objection','documents','signing','ai','debtors','bankruptcy')),
  mode text not null check (mode in ('paused','off')),
  until_at timestamptz,
  reason text check (char_length(reason)<=240),
  unique nulls not distinct (target,feature),
  check ((mode='off' and until_at is null) or
         (mode='paused' and until_at is not null and isfinite(until_at)))
);
--> statement-breakpoint
create table if not exists oz_ctl.service_events (
  id bigint generated always as identity primary key,
  actor uuid not null, target uuid, at timestamptz not null default now(),
  feature text not null, mode text not null, until_at timestamptz, reason text
);
--> statement-breakpoint
create table if not exists oz_ctl.login_times (
  uid uuid references auth.users(id) on delete cascade,
  at timestamptz not null, primary key(uid,at)
);
--> statement-breakpoint
create table if not exists oz_ctl.navigation_times (
  uid uuid primary key references auth.users(id) on delete cascade,
  at timestamptz not null default now(), ms integer not null check (ms between 1 and 180000)
);
--> statement-breakpoint
alter table oz_ctl.service_rules enable row level security;
--> statement-breakpoint
alter table oz_ctl.service_events enable row level security;
--> statement-breakpoint
alter table oz_ctl.login_times enable row level security;
--> statement-breakpoint
alter table oz_ctl.navigation_times enable row level security;
--> statement-breakpoint
revoke all on oz_ctl.service_rules,oz_ctl.service_events,oz_ctl.login_times,oz_ctl.navigation_times
  from public,anon,authenticated;
--> statement-breakpoint
create index if not exists oz_recent_heartbeat on oz_ctl.accounts(last_seen) where last_seen is not null;
--> statement-breakpoint
-- Do not import sign-in history in bulk when enabling service controls.
-- The existing access snapshot records sign-in times for the current account only.
create or replace function oz_ctl.rules(who uuid) returns jsonb
language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_object_agg(feature,jsonb_build_object(
   'mode',mode,'until',until_at,'reason',reason)), '{}'::jsonb)
 from oz_ctl.service_rules
 where target is not distinct from who and (until_at is null or until_at>now())
$$;
--> statement-breakpoint
create or replace function oz_ctl.enabled(who uuid, feature_key text) returns boolean
language sql stable security definer set search_path='' as $$
 select oz_ctl.staff(who) or not exists(
   select from oz_ctl.service_rules r where r.feature=feature_key and (r.target is null or r.target=who)
     and (r.until_at is null or r.until_at>now()))
$$;
--> statement-breakpoint
revoke all on function oz_ctl.rules(uuid),oz_ctl.enabled(uuid,text) from public,anon,authenticated;
--> statement-breakpoint
create or replace function public.oz_feature(feature_key text) returns boolean
language sql stable security definer set search_path='' as $$
 select oz_ctl.allowed(auth.uid()) and oz_ctl.enabled(auth.uid(),feature_key)
$$;
--> statement-breakpoint
revoke all on function public.oz_feature(text) from public;
--> statement-breakpoint
grant execute on function public.oz_feature(text) to authenticated,anon;
--> statement-breakpoint
create or replace function public.oz_signing_access(p_owner uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select p_owner is not null and oz_ctl.allowed(null) and oz_ctl.allowed(p_owner)
   and oz_ctl.enabled(null,'signing') and oz_ctl.enabled(p_owner,'signing')
$$;
--> statement-breakpoint
revoke all on function public.oz_signing_access(uuid) from public,anon,authenticated;
--> statement-breakpoint
grant execute on function public.oz_signing_access(uuid) to service_role;
--> statement-breakpoint
-- Restrictive policies intersect the current owner checks, never grant access.
do $gate$
begin
 if not exists (select from pg_catalog.pg_policy where polname='oz_signing_gate'
   and polrelid='public.signature_requests'::regclass) then
   create policy oz_signing_gate on public.signature_requests as restrictive for all to authenticated,anon
 using ((select public.oz_feature('signing'))) with check ((select public.oz_feature('signing')));
 end if;
end $gate$;
--> statement-breakpoint
do $gate$
begin
 if not exists (select from pg_catalog.pg_policy where polname='oz_signing_audit_gate'
   and polrelid='public.signature_audit'::regclass) then
   create policy oz_signing_audit_gate on public.signature_audit as restrictive for all to authenticated,anon
 using ((select public.oz_feature('signing'))) with check ((select public.oz_feature('signing')));
 end if;
end $gate$;
--> statement-breakpoint
do $gate$
begin
 if not exists (select from pg_catalog.pg_policy where polname='oz_lawyer_gate'
   and polrelid='public.ai_consultations'::regclass) then
   create policy oz_lawyer_gate on public.ai_consultations as restrictive for all to authenticated,anon
 using ((select public.oz_feature('ai'))) with check ((select public.oz_feature('ai')));
 end if;
end $gate$;
--> statement-breakpoint
do $gate$
begin
 if not exists (select from pg_catalog.pg_policy where polname='oz_objection_gate'
   and polrelid='public.documents'::regclass) then
   create policy oz_objection_gate on public.documents as restrictive for insert to authenticated
 with check ((select public.oz_feature('objection')));
 end if;
end $gate$;
--> statement-breakpoint
do $gate$
begin
 if not exists (select from pg_catalog.pg_policy where polname='oz_files_gate'
   and polrelid='storage.objects'::regclass) then
   create policy oz_files_gate on storage.objects as restrictive for all to authenticated
 using (bucket_id<>'documents' or case split_part(name,'/',2)
     when 'editor' then (select public.oz_feature('documents'))
     when 'sign' then (select public.oz_feature('signing'))
     else true end)
 with check (bucket_id<>'documents' or case split_part(name,'/',2)
     when 'editor' then (select public.oz_feature('documents'))
     when 'sign' then (select public.oz_feature('signing'))
     else split_part(name,'/',3)<>'' or (select public.oz_feature('objection')) end);
 end if;
end $gate$;
--> statement-breakpoint
-- One sample per signed-in account, rate limited. No URLs, identifiers from the browser or user agent.
create or replace function public.oz_navigation(p_ms integer) returns void
language plpgsql security definer set search_path='' as $$
declare who uuid:=auth.uid();
begin
 if who is null or not oz_ctl.allowed(who) or p_ms is null or p_ms not between 1 and 180000 then return; end if;
 insert into oz_ctl.navigation_times(uid,ms) values (who,p_ms)
 on conflict(uid) do update set at=now(),ms=excluded.ms
 where oz_ctl.navigation_times.at < now()-interval '15 seconds';
end $$;
--> statement-breakpoint
revoke all on function public.oz_navigation(integer) from public,anon;
--> statement-breakpoint
grant execute on function public.oz_navigation(integer) to authenticated;
--> statement-breakpoint
create or replace function public.oz_ops(p_action text, p_user uuid default null, p_data jsonb default '{}')
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 actor uuid:=auth.uid(); k text:=p_data->>'feature'; m text:=p_data->>'mode';
 comment_text text:=nullif(btrim(p_data->>'reason'),''); deadline timestamptz;
 cutoff timestamptz:=now()-interval '90 seconds'; answer jsonb; delta integer;
begin
 if not oz_ctl.staff(actor) then raise exception 'Admin only' using errcode='42501'; end if;
 if p_user is not null and not exists (select from auth.users where id=p_user and deleted_at is null)
    then raise exception 'Unknown account'; end if;
 if p_action='monitor' then
   select jsonb_build_object(
     'now',now(),'online',(select count(*) from oz_ctl.accounts a join auth.users u on u.id=a.uid
       where u.deleted_at is null and a.last_seen>cutoff and oz_ctl.allowed(a.uid)),
     'accounts',(select coalesce(jsonb_object_agg(u.id,jsonb_build_object(
       'last_login',u.last_sign_in_at,'last_seen',a.last_seen,
       'online',coalesce(a.last_seen>cutoff and oz_ctl.allowed(u.id),false))),'{}')
       from auth.users u left join oz_ctl.accounts a on a.uid=u.id where u.deleted_at is null
       and u.id in (select value::uuid from jsonb_array_elements_text(p_data->'ids') limit 20)),
     'transactions',(select xact_commit+xact_rollback from pg_catalog.pg_stat_database where datname=current_database()),
     'capacity',current_setting('max_connections')::int,
     'connections',count(*) filter (where backend_type='client backend'),
     'active',count(*) filter (where datname=current_database() and state='active' and pid<>pg_backend_pid()),
     'waiting',count(*) filter (where datname=current_database() and wait_event_type='Lock'),
     'pending',(select count(*) from oz_ctl.requests where status='pending' and at>now()-interval '5 minutes'),
     'speed',(select jsonb_build_object('samples',count(*),'ms',round(percentile_cont(0.5) within group(order by ms)))
              from oz_ctl.navigation_times where at>now()-interval '15 minutes'))
   into answer from pg_catalog.pg_stat_activity;
   return answer;
 elsif p_action='logins' and p_user is not null then
   delta:=greatest(0,coalesce((p_data->>'page')::int,0))*10;
   return (select jsonb_build_object('last_login',u.last_sign_in_at,'last_seen',a.last_seen,
     'online',coalesce(a.last_seen>cutoff and oz_ctl.allowed(u.id),false),
     'times',array(select l.at from oz_ctl.login_times l where l.uid=p_user order by l.at desc limit 11 offset delta))
     from auth.users u left join oz_ctl.accounts a on u.id=a.uid where u.id=p_user);
 elsif p_action='set' then
   if p_user is not null and oz_ctl.staff(p_user) then raise exception 'Staff exempt'; end if;
   if k is null or k not in ('objection','documents','signing','ai','debtors','bankruptcy')
      or m is null or m not in ('on','paused','off') or char_length(comment_text)>240
      then raise exception 'Invalid service rule'; end if;
   if m='paused' then
     deadline:=(p_data->>'until')::timestamptz;
     if deadline is null or not isfinite(deadline) or deadline<=now() then raise exception 'Invalid end time'; end if;
   end if;
   if m='on' then
     delete from oz_ctl.service_rules where feature=k and target is not distinct from p_user;
     comment_text:=null;
   else
     insert into oz_ctl.service_rules(target,feature,mode,until_at,reason)
       values(p_user,k,m,deadline,comment_text)
     on conflict (target,feature) do update set mode=m,until_at=deadline,reason=comment_text;
   end if;
   insert into oz_ctl.service_events(actor,target,feature,mode,until_at,reason)
     values(actor,p_user,k,m,deadline,comment_text);
 elsif p_action is distinct from 'rules' then raise exception 'Unknown operation';
 end if;
 return jsonb_build_object('now',now(),'rules',oz_ctl.rules(p_user),
   'global',case when p_user is not null then oz_ctl.rules(null) else '{}'::jsonb end);
end $$;
--> statement-breakpoint
revoke all on function public.oz_ops(text,uuid,jsonb) from public,anon;
--> statement-breakpoint
grant execute on function public.oz_ops(text,uuid,jsonb) to authenticated;
--> statement-breakpoint
create or replace function public.get_signature_request_by_token(_token text)
returns table(id uuid,title text,page_count int,file_size bigint,status text,expires_at timestamptz,
 fields jsonb,original_file_path text,created_at timestamptz,owner_name text)
language sql stable security definer set search_path='' as $$
 select r.id,r.title,r.page_count,r.file_size,r.status,r.expires_at,r.fields,r.original_file_path,
   r.created_at,coalesce(p.full_name,p.nickname,'Пользователь')
 from public.signature_requests r left join public.profiles p on p.user_id=r.owner_id
 where r.token=_token and (r.expires_at is null or r.expires_at>now())
   and public.oz_feature('signing') and public.oz_signing_access(r.owner_id)
$$;
--> statement-breakpoint
create or replace function public.oz_ai(p_action text,p_user uuid,p_id uuid default null,p_kind text default null,
 p_model text default null,p_tokens bigint default null,p_cause text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare s record; q oz_ctl.requests; why text; remains bigint;
begin
 insert into oz_ctl.accounts(uid) values(p_user) on conflict do nothing;
 perform 1 from oz_ctl.accounts where uid=p_user for update;
 update oz_ctl.requests set status='timeout' where uid=p_user and status='pending' and at<=now()-interval '5 minutes';
 if p_action='start' then
   if p_kind is null or p_kind not in ('analysis','generation','chat','ocr') or p_model is null then raise exception 'Invalid request'; end if;
 else
   select * into q from oz_ctl.requests where id=p_id and uid=p_user and status='pending' for update;
   if not found then return '{"error":"access"}'; end if;
   p_kind:=q.kind;
   if p_action='failed' then
     update oz_ctl.requests set status='failed',cause=left(p_cause,48) where id=p_id;
     return '{"ok":true}';
   elsif p_action='charge' then
     if p_tokens<0 then raise exception 'Invalid tokens'; end if;
     if p_tokens is not null then
       update oz_ctl.requests set tokens=coalesce(tokens,0)+p_tokens where id=p_id;
     end if;
   elsif p_action not in ('check','success') then raise exception 'Unknown operation'; end if;
 end if;
 select * into s from oz_ctl.stats where id=p_user;
 if not found then return '{"error":"access"}'; end if;
 remains:=(s.limits->>'tokens')::bigint-s.spent;
 if not oz_ctl.allowed(p_user) or not oz_ctl.enabled(p_user,
    case when p_kind='ocr' then 'objection' else 'ai' end) then why:='access';
 elsif p_action='start' and s.pending>0 then why:='busy';
 elsif p_action='charge' and p_tokens is null and remains is not null then why:='usage';
 else
   why:=oz_ctl.reached(s.limits,s.used,p_kind);
   if why='tokens' and remains=0 and p_action in ('charge','success') then
     why:=oz_ctl.reached(s.limits-'tokens',s.used,p_kind);
   end if;
 end if;
 if p_action='start' then
   insert into oz_ctl.requests(uid,kind,model,status,cause) values(p_user,p_kind,left(p_model,150),
     case when why is null then 'pending' else 'denied' end,why) returning id into p_id;
 elsif why is not null then
   update oz_ctl.requests set status='denied',cause=why where id=p_id;
 elsif p_action='success' then
   update oz_ctl.requests set status='success' where id=p_id;
 end if;
 return jsonb_build_object('id',p_id,'error',why,'remaining',remains,'today',(s.used->>'daily')::bigint,
   'daily',s.limits->'daily','unlimited_until',s.unlimited_until);
end $$;
--> statement-breakpoint
create or replace function public.oz_access() returns jsonb language plpgsql security definer set search_path='' as $$
declare who uuid:=auth.uid(); result jsonb:=jsonb_build_object('now',now(),'ops',true); s record;
begin
 if oz_ctl.paused() and not oz_ctl.staff(who) then
   return result || (select jsonb_build_object('state','maintenance','reason',reason,'until',ends,'start',started) from oz_ctl.service);
 end if;
 if not oz_ctl.staff(who) then
   result:=result || jsonb_build_object('services',oz_ctl.rules(who) || oz_ctl.rules(null));
 end if;
 if who is null then return result || '{"state":"ok"}'::jsonb; end if;
 -- Remember actual sign-ins, never count token refreshes or multiple tabs as logins.
 insert into oz_ctl.login_times(uid,at)
   select who,sess.created_at from auth.sessions sess
   where sess.user_id=who and sess.created_at is not null
     and sess.created_at>coalesce((select max(l.at) from oz_ctl.login_times l where l.uid=who),'-infinity'::timestamptz)
   on conflict do nothing;
 if public.is_user_blocked(who) then
   return result || (select jsonb_build_object('state','blocked','reason',reason,'note',note,'start',blocked_at,'until',blocked_until)
      from oz_ctl.accounts where uid=who);
 end if;
 insert into oz_ctl.accounts(uid,last_seen) values(who,now())
 on conflict(uid) do update set last_seen=now()
 where oz_ctl.accounts.last_seen is null or oz_ctl.accounts.last_seen<now()-interval '1 minute';
 select * into s from oz_ctl.stats where id=who;
 if not found then raise exception 'No account'; end if;
 return result || jsonb_build_object('state','ok','limits',s.limits,'used',s.used,'next_day',s.next_day,
   'next_month',s.next_month,'unlimited_until',s.unlimited_until,'admin',s.admin);
end $$;
--> statement-breakpoint
notify pgrst, 'reload schema';
