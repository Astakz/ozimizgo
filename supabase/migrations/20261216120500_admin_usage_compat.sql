-- Old and new function deployments may overlap. Mirror only metadata for
-- completed consultations. The new handlers reuse the reservation UUID.
begin;
set local lock_timeout = '4s';
create function oz_ctl.consultation_kind(question text, answer text, has_document boolean)
returns text language sql immutable set search_path='' as $$
 select case when question like '[GENERATE] %' or (question like '[LEGAL] %' and answer='draft') then 'generation'
             when question like '[LEGAL] %' or has_document then 'analysis'
             when question like '[CHAT] %' then 'chat' else 'legacy' end
$$;

create function oz_ctl.record_consultation() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if exists(select 1 from oz_ctl.requests where id=new.id) then return new; end if;
 insert into oz_ctl.requests(id,uid,at,kind,status)
 select new.id,new.user_id,now(),
   oz_ctl.consultation_kind(new.question,new.answer,new.document_excerpt is not null),'success'
 where exists(select 1 from auth.users where id=new.user_id and deleted_at is null)
 on conflict(id) do nothing;
 return new;
end $$;
revoke all on function oz_ctl.consultation_kind(text,text,boolean) from public,anon,authenticated;
revoke all on function oz_ctl.record_consultation() from public,anon,authenticated;
create trigger oz_consultation_metadata after insert on public.ai_consultations
for each row execute function oz_ctl.record_consultation();

-- The first import kept original timestamps but generated fresh IDs.
insert into oz_ctl.requests(id,uid,at,kind,status)
select c.id,c.user_id,c.created_at,
 oz_ctl.consultation_kind(c.question,c.answer,c.document_excerpt is not null),'success'
from public.ai_consultations c join auth.users u on u.id=c.user_id and u.deleted_at is null
where not exists(select 1 from oz_ctl.requests r where r.uid=c.user_id and r.at=c.created_at and r.status='success')
on conflict(id) do nothing;
commit;
