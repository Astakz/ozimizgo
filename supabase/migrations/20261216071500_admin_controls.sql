-- All administration and accounting writes go through checked RPCs.
begin;
set local lock_timeout = '4s';
create schema oz_ctl;
revoke all on schema oz_ctl from public, anon, authenticated;
create table oz_ctl.accounts (
  uid uuid primary key references auth.users(id) on delete cascade,
  last_seen timestamptz,
  daily bigint default 5, monthly bigint, total bigint, tokens bigint, analysis bigint, generation bigint,
  unlimited_until timestamptz, changed timestamptz, reset_at timestamptz,
  blocked_at timestamptz, blocked_until timestamptz, reason text, note text
);
-- Auth already assigns each registration a unique immutable UUID, including users without a profile.
insert into oz_ctl.accounts(uid,daily,unlimited_until,changed,blocked_at,blocked_until,reason)
select u.id,
  case when p.ai_unlimited_access and p.ai_unlimited_expires_at is null then null else coalesce(p.ai_daily_limit,5) end,
  case when p.ai_unlimited_access then p.ai_unlimited_expires_at end, p.ai_updated_at,
  case when p.blocked_until is not null then coalesce(p.blocked_at,now()) end, p.blocked_until, p.blocked_reason
from auth.users u left join public.profiles p on p.user_id=u.id;

create table oz_ctl.service (
  singleton boolean primary key default true check(singleton),
  started timestamptz, ends timestamptz, reason text
);
insert into oz_ctl.service default values;
create table oz_ctl.audit (
  id bigint generated always as identity primary key, actor uuid, target uuid,
  action text not null, details jsonb not null, at timestamptz not null default now()
);
create index on oz_ctl.audit(target,at desc);
create table oz_ctl.requests (
  id uuid primary key default gen_random_uuid(),
  uid uuid not null references auth.users(id) on delete cascade, at timestamptz not null default now(),
  model text, kind text not null check(kind in ('chat','analysis','generation','ocr','legacy')),
  status text not null check(status in ('pending','success','failed','denied','timeout')),
  tokens bigint check(tokens>=0), cause text
);
create index on oz_ctl.requests(uid,at desc);
create index on oz_ctl.requests(at) where status='success';
alter table oz_ctl.accounts enable row level security;
alter table oz_ctl.service enable row level security;
alter table oz_ctl.audit enable row level security;
alter table oz_ctl.requests enable row level security;
revoke all on all tables in schema oz_ctl from public, anon, authenticated;
-- Import only known metadata. Never infer past tokens, copy prompts or expose files.
insert into oz_ctl.requests(uid,at,kind,status)
select c.user_id,c.created_at,
  case when c.question like '[GENERATE] %' or (c.question like '[LEGAL] %' and c.answer='draft') then 'generation'
       when c.question like '[LEGAL] %' or c.document_excerpt is not null then 'analysis'
       when c.question like '[CHAT] %' then 'chat' else 'legacy' end,'success'
from public.ai_consultations c join auth.users u on u.id=c.user_id;

create function oz_ctl.staff(who uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.user_roles where user_id=who and role='admin')
$$;

create or replace function public.is_user_blocked(_user_id uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select not oz_ctl.staff(_user_id) and exists(
   select 1 from oz_ctl.accounts where uid=_user_id and blocked_at is not null and (blocked_until is null or blocked_until>now()))
$$;
create function oz_ctl.paused() returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from oz_ctl.service where started is not null and (ends is null or ends>now()))
$$;
create function oz_ctl.allowed(who uuid) returns boolean language sql stable security definer set search_path='' as $$
 select oz_ctl.staff(who) or (not oz_ctl.paused() and not public.is_user_blocked(who))
$$;
create function public.oz_allowed() returns boolean language sql stable security definer set search_path='' as $$
 select oz_ctl.allowed(auth.uid())
$$;
grant execute on function public.oz_allowed() to anon, authenticated;
create function public.oz_service_access(p_user uuid) returns boolean language sql stable security definer set search_path='' as $$
 select oz_ctl.allowed(p_user)
$$;
revoke all on function public.oz_service_access(uuid) from public,anon,authenticated;
grant execute on function public.oz_service_access(uuid) to service_role;
-- A restrictive policy intersects the existing ownership rules, never expands them.
do $$
declare rel text;
begin
 foreach rel in array array['public.profiles','public.documents','public.ai_consultations','public.invite_codes',
   'public.cases','public.case_responses','public.lawyer_action_logs','public.lawyer_case_permissions',
   'public.messages','public.notifications','public.reviews','public.signature_requests','public.signature_audit','storage.objects']
 loop
   if to_regclass(rel) is not null then
     execute format('create policy oz_account_access on %s as restrictive for all to anon, authenticated using ((select public.oz_allowed())) with check ((select public.oz_allowed()))',rel);
   end if;
 end loop;
end $$;
-- Invite RPCs are security definers and do not inherit the table policy above.
create or replace function public.validate_invite_code(invite_code_value text) returns boolean
language sql stable security definer set search_path='' as $$
 select public.oz_allowed() and exists(select 1 from public.invite_codes
   where code=invite_code_value and not is_used and not disabled and (expires_at is null or expires_at>now()))
$$;
create or replace function public.use_invite_code(invite_code_value text, used_by_user_id uuid) returns void
language plpgsql security definer set search_path='' as $$
begin
 if not public.oz_allowed() then raise exception 'Service unavailable' using errcode='42501'; end if;
 update public.invite_codes set is_used=true,used_by=used_by_user_id,used_at=now()
 where code=invite_code_value and not is_used;
end $$;
revoke execute on function public.use_invite_code(text,uuid) from public,anon;
grant execute on function public.use_invite_code(text,uuid) to authenticated;
grant execute on function public.validate_invite_code(text) to anon,authenticated;

-- Role checks and auth sessions stay accessible during a pause. Keep the public signature lookup subject to the same gate.
create or replace function public.get_signature_request_by_token(_token text)
returns table(id uuid,title text,page_count int,file_size bigint,status text,expires_at timestamptz,
 fields jsonb,original_file_path text,created_at timestamptz,owner_name text)
language sql stable security definer set search_path='' as $$
 select r.id,r.title,r.page_count,r.file_size,r.status,r.expires_at,r.fields,r.original_file_path,
   r.created_at,coalesce(p.full_name,p.nickname,'Пользователь')
 from public.signature_requests r left join public.profiles p on p.user_id=r.owner_id
 where r.token=_token and (r.expires_at is null or r.expires_at>now())
   and public.oz_allowed() and oz_ctl.allowed(r.owner_id)
$$;

create function oz_ctl.day_start() returns timestamptz stable language sql set search_path='' as $$
 select date_trunc('day',now(),'Asia/Almaty')
$$;
create function oz_ctl.month_start() returns timestamptz stable language sql set search_path='' as $$
 select date_trunc('month',now(),'Asia/Almaty')
$$;
create view oz_ctl.stats as
select u.id, coalesce(nullif(btrim(p.full_name),''),nullif(p.name,''),nullif(u.raw_user_meta_data->>'name',''),u.email,'—') as name,
 coalesce(u.email,p.email,'') as email, u.created_at, greatest(u.last_sign_in_at,a.last_seen) as last_seen,
 oz_ctl.staff(u.id) as admin, public.is_user_blocked(u.id) as blocked,
 a.blocked_at, a.blocked_until,a.reason,a.note,a.changed,a.reset_at,
 case when a.unlimited_until>now() then a.unlimited_until end as unlimited_until,
 jsonb_build_object('daily',case when a.uid is null then 5 when a.unlimited_until>now() then null else a.daily end,
   'monthly',a.monthly,'total',a.total,'tokens',a.tokens,'analysis',a.analysis,'generation',a.generation) as limits,
 jsonb_build_object('daily',r.today,'monthly',r.this_month,'total',r.total,'tokens',r.tokens,
   'analysis',r.analysis,'generation',r.generation) as used,
 r.pending, r.unknown_tokens, r.total as requests, r.tokens as spent,
 oz_ctl.day_start()+interval '24 hours' as next_day,
 ((oz_ctl.month_start() at time zone 'Asia/Almaty') + interval '1 month') at time zone 'Asia/Almaty' as next_month
from auth.users u left join public.profiles p on p.user_id=u.id left join oz_ctl.accounts a on a.uid=u.id
cross join lateral (
 select count(*) filter(where status='success') as total,
   count(*) filter(where status='success' and at>=oz_ctl.day_start()) as today,
   count(*) filter(where status='success' and at>=oz_ctl.month_start()) as this_month,
   count(*) filter(where status='success' and kind in ('analysis','ocr')) as analysis,
   count(*) filter(where status='success' and kind='generation') as generation,
   count(*) filter(where status='success' and tokens is null) as unknown_tokens,
   count(*) filter(where status='pending' and at>now()-interval '5 minutes') as pending,
   coalesce(sum(tokens),0) as tokens
 from oz_ctl.requests q where q.uid=u.id and (a.reset_at is null or q.at>=a.reset_at)
) r where u.deleted_at is null;

create function oz_ctl.reached(limits jsonb, used jsonb, kind text default 'all')
returns text immutable language sql set search_path='' as $$
 select key from unnest(array['daily','monthly','total','tokens','analysis','generation']) with ordinality as dims(key,priority)
 where (key not in ('analysis','generation') or kind='all' or key=kind or (key='analysis' and kind='ocr'))
 and (limits->>key)::bigint <= (used->>key)::bigint order by priority limit 1
$$;

-- This is the sole client-visible access snapshot. It cannot be queried for another account.
create function public.oz_access() returns jsonb language plpgsql security definer set search_path='' as $$
declare who uuid:=auth.uid(); result jsonb:=jsonb_build_object('now',now()); s record;
begin
 if oz_ctl.paused() and not oz_ctl.staff(who) then
   return result || (select jsonb_build_object('state','maintenance','reason',reason,'until',ends,'start',started) from oz_ctl.service);
 end if;
 if who is null then return result || '{"state":"ok"}'::jsonb; end if;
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
revoke all on function public.oz_access() from public;
grant execute on function public.oz_access() to authenticated, anon;

-- Expiry is computed on every access, including when no background scheduler is installed.
-- The derived history retains elapsed deadlines even after a subsequent manual action.
create view oz_ctl.history as
with events as (
 select *, lead(at) over(partition by target,case when action in ('block','unblock') then 'block'
             when action in ('pause','resume') then 'pause' else action end order by at,id) as following
 from oz_ctl.audit
)
select id,actor,target,action,details,at from events
union all
select -id,null,target,case when action='block' then 'expired' else 'restarted' end,'{}'::jsonb,
 (details->>'until')::timestamptz from events where action in ('block','pause')
 and (details->>'until')::timestamptz <= least(now(),following);

create function public.oz_admin(p_action text, p_user uuid default null, p_data jsonb default '{}')
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 actor uuid:=auth.uid(); answer jsonb; until_at timestamptz; reason text; note text;
 k text; v jsonb; details jsonb:='{}'; s record; filter text:=coalesce(p_data->>'filter','all');
 ordering text:=coalesce(p_data->>'sort','new'); search text:=lower(left(trim(coalesce(p_data->>'search','')),180));
 skip integer:=greatest(0,coalesce((p_data->>'page')::integer,0))*20;
begin
 if not oz_ctl.staff(actor) then raise exception 'Admin only' using errcode='42501'; end if;
 if p_action='list' then
   with directory as materialized (
     select *, oz_ctl.reached(limits,used) as reached from oz_ctl.stats
   ), matching as (
     select * from directory where
       (search='' or strpos(lower(name||' '||email||' '||id::text),search)>0)
       and (filter='all' or (filter='blocked' and blocked) or (filter='active' and not blocked)
          or (filter='exhausted' and reached is not null) or (filter='admins' and admin))
   ), page as (
     select * from matching order by
       case when ordering='requests' then requests end desc,
       case when ordering='tokens' then spent end desc,
       case when ordering='exhausted' then reached is not null end desc,
       case when ordering='activity' then last_seen end desc nulls last,
       created_at desc,id limit 20 offset skip
   )
   select jsonb_build_object('items',coalesce((select jsonb_agg(page) from page),'[]'), 'count',(select count(*) from matching),
     'all',count(*),'blocked',count(*) filter(where blocked),'exhausted',count(*) filter(where reached is not null),
     'today',coalesce(sum((used->>'daily')::bigint),0),
     'week',(select jsonb_agg(n order by day) from (
       select day,count(q.id) n from generate_series(0,6) day left join oz_ctl.requests q
       on q.at>=oz_ctl.day_start() - (6-day)*interval '24 hours' and q.at<oz_ctl.day_start() - (5-day)*interval '24 hours'
       and q.status='success' group by day) series))
     into answer from directory;
   return answer;
 elsif p_action='profile' then
   select * into s from oz_ctl.stats where id=p_user;
   if not found then raise exception 'Unknown account'; end if;
   return jsonb_build_object('user',to_jsonb(s),
     'week',(select jsonb_agg(n order by day) from (
       select day,count(q.id) n from generate_series(0,6) day left join oz_ctl.requests q
       on q.uid=p_user and q.at>=oz_ctl.day_start() - (6-day)*interval '24 hours'
       and q.at<oz_ctl.day_start() - (5-day)*interval '24 hours' and q.status='success'
       group by day) series),
     'requests',coalesce((select jsonb_agg(log) from (
       select id,at,model,kind,tokens,cause,
          case when status='pending' and at<=now()-interval '5 minutes' then 'timeout' else status end status
       from oz_ctl.requests where uid=p_user order by at desc,id limit 21 offset skip) log),'[]'),
     'history',coalesce((select jsonb_agg(log) from (select * from oz_ctl.history where target=p_user order by at desc,id desc
        limit 21 offset greatest(0,coalesce((p_data->>'historyPage')::integer,0))*20) log),'[]'));
 elsif p_action='site' then
   return (select jsonb_build_object('paused',oz_ctl.paused(),'reason',oz_ctl.service.reason,'until',ends,'start',started,'now',now(),
     'history',coalesce((select jsonb_agg(log) from (select * from oz_ctl.history where target is null order by at desc,id desc limit 21 offset skip) log),'[]'))
     from oz_ctl.service);
 end if;
 if p_action not in ('limits','reset','block','unblock','pause','resume') or p_action is null then raise exception 'Unknown action'; end if;
 if p_action in ('pause','resume') then
   p_user:=null;
   perform 1 from oz_ctl.service for update;
 else
   if p_user is null or not exists(select 1 from auth.users where id=p_user and deleted_at is null) then raise exception 'Unknown account'; end if;
   if p_action='block' and (actor=p_user or oz_ctl.staff(p_user)) then raise exception 'Protected account'; end if;
   insert into oz_ctl.accounts(uid) values(p_user) on conflict do nothing;
   perform 1 from oz_ctl.accounts where uid=p_user for update;
 end if;
 if p_action in ('block','pause') then
   reason:=btrim(p_data->>'reason'); note:=nullif(btrim(p_data->>'note'),'');
   if coalesce(length(reason),0) not between 1 and 500 or length(note)>1000 then raise exception 'Invalid reason'; end if;
   until_at:=(p_data->>'until')::timestamptz;
   if p_action='block' and p_data->>'days' is not null then
     if (p_data->>'days')::integer not in (1,3,7,14,30) then raise exception 'Invalid duration'; end if;
     until_at:=now()+(p_data->>'days')::integer*interval '24 hours';
   end if;
   if until_at is not null and (until_at<=now() or not isfinite(until_at)) then raise exception 'Invalid time'; end if;
   details:=jsonb_build_object('reason',reason,'note',note,'until',until_at);
 end if;
 case p_action
 when 'limits' then
   foreach k in array array['daily','monthly','total','tokens','analysis','generation'] loop
     v:=p_data->k;
     if v is null or not (v='null'::jsonb or (jsonb_typeof(v)='number' and v::text ~ '^[0-9]{1,12}$')) then
       raise exception 'Expected nonnegative integer or null'; end if;
     details:=details||jsonb_build_object(k,v);
   end loop;
   update oz_ctl.accounts set daily=(details->>'daily')::bigint, monthly=(details->>'monthly')::bigint,
    total=(details->>'total')::bigint, tokens=(details->>'tokens')::bigint, analysis=(details->>'analysis')::bigint,
    generation=(details->>'generation')::bigint, unlimited_until=null, changed=now() where uid=p_user;
 when 'reset' then
   if exists(select 1 from oz_ctl.requests where uid=p_user and status='pending' and at>now()-interval '5 minutes') then raise exception 'Request pending'; end if;
   update oz_ctl.accounts set reset_at=now(),changed=now() where uid=p_user;
 when 'block' then
   update oz_ctl.accounts set blocked_at=now(),blocked_until=until_at,reason=details->>'reason',note=details->>'note' where uid=p_user;
 when 'unblock' then
   update oz_ctl.accounts set blocked_at=null,blocked_until=null,reason=null,note=null where uid=p_user;
 when 'pause' then
   update oz_ctl.service set started=now(),ends=until_at,reason=details->>'reason' where singleton;
 when 'resume' then
   update oz_ctl.service set started=null,ends=null,reason=null where singleton;
 end case;
 insert into oz_ctl.audit(actor,target,action,details) values(actor,p_user,p_action,details);
 return '{"ok":true}';
end $$;
revoke all on function public.oz_admin(text,uuid,jsonb) from public,anon;
grant execute on function public.oz_admin(text,uuid,jsonb) to authenticated;

-- Reserve a logical request before contacting a model. Token usage can span multiple upstream calls.
create function public.oz_ai(p_action text,p_user uuid,p_id uuid default null,p_kind text default null,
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
 if not oz_ctl.allowed(p_user) then why:='access';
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
revoke all on function public.oz_ai(text,uuid,uuid,text,text,bigint,text) from public,anon,authenticated;
grant execute on function public.oz_ai(text,uuid,uuid,text,text,bigint,text) to service_role;
revoke all on all functions in schema oz_ctl from public, anon, authenticated;
-- Fail atomically if a non-unique profile join would duplicate an account.
do $$
begin
 if (select count(*) from oz_ctl.stats) <> (select count(*) from auth.users where deleted_at is null)
    or oz_ctl.paused() then raise exception 'Unexpected initial account or service state'; end if;
end $$;
notify pgrst, 'reload schema';
commit;
