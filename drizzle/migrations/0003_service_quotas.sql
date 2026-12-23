-- Extend the existing rules in place, keeping the old "off" and timed pause states.
alter table oz_ctl.service_rules
  drop constraint service_rules_feature_check,
  drop constraint service_rules_mode_check,
  drop constraint service_rules_check,
  add constraint service_rules_feature_check check (feature in
    ('objection','documents','signing','ai','debtors','alimony','credit','bankruptcy')),
  add constraint service_rules_mode_check check (mode in ('paused','off','hidden')),
  add constraint service_rules_check check (
    (mode in ('off','hidden') and until_at is null) or
    (mode='paused' and until_at is not null and isfinite(until_at)));
--> statement-breakpoint
-- AI continues to use oz_ctl.accounts + oz_ai. The other seven counters have no default cap.
create table if not exists oz_ctl.service_daily (
  uid uuid references auth.users(id) on delete cascade,
  feature text check (feature in ('objection','documents','signing','debtors','alimony','credit','bankruptcy')),
  cap bigint check (cap between 0 and 999999999999),
  day_start timestamptz,
  spent bigint not null default 0 check (spent>=0),
  primary key (uid,feature)
);
--> statement-breakpoint
alter table oz_ctl.service_daily enable row level security;
--> statement-breakpoint
revoke all on oz_ctl.service_daily from public,authenticated,anon;
--> statement-breakpoint
create or replace function oz_ctl.quota_snapshot(who uuid) returns jsonb
language sql stable security definer set search_path='' as $$
 select jsonb_build_object('id',s.id,'ai',s.limits,'until',s.unlimited_until,
   'caps',coalesce(d.caps,'{}') || jsonb_build_object('ai',s.limits->'daily'),
   'used',coalesce(d.used,'{}') || jsonb_build_object('ai',s.used->'daily'),
   'next',s.next_day,'rules',oz_ctl.rules(who),'global',oz_ctl.rules(null))
 from oz_ctl.stats s cross join lateral (
  select jsonb_object_agg(feature,cap) filter(where cap is not null) as caps,
    jsonb_object_agg(feature,case when day_start=oz_ctl.day_start() then spent else 0 end) as used
  from oz_ctl.service_daily where uid=who
 ) d where s.id=who
$$;
--> statement-breakpoint
-- The comparison, writes, and audit share one transaction. Stale dialogs cannot undo newer settings.
create or replace function oz_ctl.set_quotas(who uuid, payload jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare snapshot jsonb; changes jsonb:=payload->'changes'; k text; v jsonb;
begin
 if not oz_ctl.staff(auth.uid()) or who is null or oz_ctl.staff(who)
 then raise exception 'Invalid target' using errcode='42501'; end if;
 if jsonb_typeof(changes) is distinct from 'object' or changes='{}' then raise exception 'Empty changes'; end if;
 insert into oz_ctl.accounts(uid) values(who) on conflict do nothing;
 perform 1 from oz_ctl.accounts where uid=who for update;
 snapshot:=oz_ctl.quota_snapshot(who);
 if snapshot is null or payload->'before' is distinct from
    jsonb_build_object('caps',snapshot->'caps','ai',snapshot->'ai','until',snapshot->'until')
 then raise exception 'quota_conflict'; end if;
 for k,v in select key,value from jsonb_each(changes) order by key loop
   if k='ai' then
     -- Reuse all six original AI dimensions and their existing validation + audit.
     perform public.oz_admin('limits',who,v);
     -- Keep previously deployed handlers on the same daily setting during rollout.
     if (v->>'daily')::bigint>2147483647 then raise exception 'Daily AI value too large'; end if;
     update public.profiles set ai_daily_limit=coalesce((v->>'daily')::integer,ai_daily_limit),
       ai_unlimited_access=(v->>'daily') is null, ai_unlimited_expires_at=null, ai_updated_at=now(),
       ai_updated_by=auth.uid() where user_id=who;
   else
     if k not in ('objection','documents','signing','debtors','alimony','credit','bankruptcy')
       or not (v='null'::jsonb or (jsonb_typeof(v)='number' and v::text ~ '^[0-9]{1,12}$'))
       then raise exception 'Invalid daily cap'; end if;
     insert into oz_ctl.service_daily(uid,feature,cap) values(who,k,(changes->>k)::bigint)
       on conflict(uid,feature) do update set cap=excluded.cap;
   end if;
 end loop;
 if changes-'ai'<>'{}'::jsonb then
   insert into oz_ctl.audit(actor,target,action,details)
     values(auth.uid(),who,'service_quotas',changes-'ai');
 end if;
 return oz_ctl.quota_snapshot(who);
end $$;
--> statement-breakpoint
revoke all on function oz_ctl.quota_snapshot(uuid),oz_ctl.set_quotas(uuid,jsonb) from public,anon,authenticated;
--> statement-breakpoint
-- Serialize usage and admin changes on the same account lock. Never read the user's clock.
create or replace function oz_ctl.use_service(who uuid, k text) returns text
language plpgsql security definer set search_path='' as $$
declare d oz_ctl.service_daily; n bigint;
begin
 if who is null or not oz_ctl.allowed(who) then return 'access'; end if;
 if oz_ctl.staff(who) then return 'ok'; end if;
 insert into oz_ctl.accounts(uid) values(who) on conflict do nothing;
 perform 1 from oz_ctl.accounts where uid=who for update;
 if not oz_ctl.allowed(who) or not oz_ctl.enabled(who,k) then return 'access'; end if;
 select * into d from oz_ctl.service_daily where uid=who and feature=k for update;
 if d.cap is null then return 'ok'; end if;
 n:=case when d.day_start=oz_ctl.day_start() then d.spent else 0 end;
 if n>=d.cap then return 'exhausted'; end if;
 update oz_ctl.service_daily set spent=n+1,day_start=oz_ctl.day_start() where uid=who and feature=k;
 return 'ok';
end $$;
--> statement-breakpoint
revoke all on function oz_ctl.use_service(uuid,text) from public,anon,authenticated;
--> statement-breakpoint
create or replace function public.oz_use_service(p_feature text) returns text
language plpgsql security definer set search_path='' as $$
begin
 if p_feature is null or p_feature not in ('objection','documents','debtors','alimony','credit','bankruptcy')
   then raise exception 'Invalid local action'; end if;
 return oz_ctl.use_service(auth.uid(),p_feature);
end $$;
--> statement-breakpoint
revoke all on function public.oz_use_service(text) from public,anon;
--> statement-breakpoint
grant execute on function public.oz_use_service(text) to authenticated;
--> statement-breakpoint
-- An INSERT that rolls back does not spend a link. Opening a signed file or a guest link is free.
create or replace function oz_ctl.count_signature_link() returns trigger language plpgsql security definer set search_path='' as $$
declare result text;
begin
 if auth.uid() is distinct from new.owner_id then raise exception 'Invalid owner' using errcode='42501'; end if;
 result:=oz_ctl.use_service(new.owner_id,'signing');
 if result<>'ok' then raise exception 'service_%',result; end if;
 return new;
end $$;
--> statement-breakpoint
revoke all on function oz_ctl.count_signature_link() from public,anon,authenticated;
--> statement-breakpoint
create or replace trigger oz_signature_link after insert on public.signature_requests
 for each row execute function oz_ctl.count_signature_link();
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
 if p_action in ('quotas','save_quotas') then
   if p_user is null or oz_ctl.staff(p_user) then raise exception 'Invalid target'; end if;
   if p_action='save_quotas' then return oz_ctl.set_quotas(p_user,p_data); end if;
   return oz_ctl.quota_snapshot(p_user);
 elsif p_action='monitor' then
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
   if k is null or k not in ('objection','documents','signing','ai','debtors','alimony','credit','bankruptcy')
      or m is null or m not in ('on','paused','off','hidden') or char_length(comment_text)>240
      then raise exception 'Invalid service rule'; end if;
   -- Scope and the state seen when opening the dialog are checked under a write lock.
   -- Older panels omit both fields and still use the same target and staff checks.
   if p_data ? 'scope' and (p_data->>'scope') is distinct from
      (case when p_user is null then 'site' else 'account' end)
      then raise exception 'scope_mismatch'; end if;
   lock table oz_ctl.service_rules in share row exclusive mode;
   if p_data ? 'expected' and p_data->'expected' is distinct from
      coalesce(oz_ctl.rules(p_user)->k, 'null'::jsonb)
      then raise exception 'rule_conflict'; end if;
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
create or replace function public.oz_access() returns jsonb language plpgsql security definer set search_path='' as $$
declare who uuid:=auth.uid(); result jsonb:=jsonb_build_object('now',now(),'ops',true,'serviceQuotas',true); s record;
begin
 if oz_ctl.paused() and not oz_ctl.staff(who) then
   return result || (select jsonb_build_object('state','maintenance','reason',reason,'until',ends,'start',started) from oz_ctl.service);
 end if;
 if not oz_ctl.staff(who) then
   result:=result || jsonb_build_object('services',oz_ctl.rules(who) || oz_ctl.rules(null) ||
     coalesce((select jsonb_object_agg(key,value) from jsonb_each(oz_ctl.rules(who))
               where value->>'mode'='hidden'),'{}'::jsonb));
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
