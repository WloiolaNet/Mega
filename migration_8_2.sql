-- 8.2: central privada. Sem envio externo, sem backfill e sem alterar registros financeiros.
begin;
alter table public.lab800_notices drop constraint if exists lab800_notices_kind_check;
alter table public.lab800_notices add constraint lab800_notices_kind_check check(kind in (
'pool_published','allocation_changed','receipt_submitted','payment_reviewed','member_joined',
'payment_confirmed','payment_rejected','payment_reminder','result_published','result_updated',
'pool_closed','pool_archived','pool_restored','pool_reopened'));
alter table public.lab800_notices add column if not exists reminder_day date;
create unique index if not exists lab82_one_reminder_day on public.lab800_notices(group_id,pool_id,user_id,reminder_day) where kind='payment_reminder';
create index if not exists lab82_inbox_user on public.lab800_notices(user_id,created_at desc,id);
create index if not exists lab82_tracking_group on public.lab800_notices(group_id,created_at desc,id);

-- Existing RLS affects the invoker inbox and excludes suspended/revoked users and finance notices after loss of permission.
create or replace function public.lab82_inbox(p_group uuid default null,p_state text default 'all',p_category text default 'all',p_offset integer default 0)
returns jsonb language sql stable security invoker set search_path='' as $$
 with accessible as (
 select n.id,n.group_id,g.name group_name,n.pool_id,p.name pool_name,n.kind,n.created_at,n.seen_at,
 case when n.kind in ('allocation_changed','receipt_submitted','payment_reviewed','payment_confirmed','payment_rejected','payment_reminder') then 'finance'
 when n.kind in ('result_published','result_updated') then 'results' when n.kind='member_joined' then 'access' else 'pools' end category
 from public.lab800_notices n join public.lab7_groups g on g.id=n.group_id
 left join public.lab7_pools p on p.id=n.pool_id and p.group_id=n.group_id
 where n.user_id=auth.uid()
 ), scoped as (select * from accessible where p_group is null or group_id=p_group),
 filtered as (select * from scoped where (p_category='all' or category=p_category) and
 (p_state='all' or (p_state='unread' and seen_at is null) or (p_state='read' and seen_at is not null))),
 paged as (select * from filtered order by created_at desc,id limit 25 offset greatest(0,least(coalesce(p_offset,0),100000)))
 select jsonb_build_object('total',(select count(*) from scoped),'unread',(select count(*) from scoped where seen_at is null),
 'all_unread',(select count(*) from accessible where seen_at is null),'filtered',(select count(*) from filtered),
 'items',coalesce((select jsonb_agg(to_jsonb(paged) order by created_at desc,id) from paged),'[]'::jsonb),
 'groups',coalesce((select jsonb_agg(jsonb_build_object('id',g.id,'name',g.name,'audit',public.lab7_can(g.id,'audit'),'finance',public.lab7_can(g.id,'finance'),'reminders',public.lab7_can(g.id,'finance') and to_jsonb(g)->>'archived_at' is null) order by g.name,g.id)
 from public.lab7_groups g where public.lab7_is_member(g.id) and not coalesce((to_jsonb(g)->>'lifecycle_deleting')::boolean,false)),'[]'::jsonb))
$$;

create or replace function public.lab82_mark_all(p_group uuid default null) returns integer
 language plpgsql security definer set search_path='' as $$
 declare changed integer;
 begin
 update public.lab800_notices n set seen_at=now()
 where n.user_id=auth.uid() and n.seen_at is null and (p_group is null or n.group_id=p_group)
 and public.lab7_is_member(n.group_id) and (n.audience='own' or public.lab7_can(n.group_id,'finance'))
 and exists(select 1 from public.lab7_groups g where g.id=n.group_id and not coalesce((to_jsonb(g)->>'lifecycle_deleting')::boolean,false));
 get diagnostics changed=row_count;return changed;
 end $$;

-- Explicitly scoped tracking: audit only general group events, finance only finance events.
create or replace function public.lab82_tracking(p_group uuid,p_offset integer default 0) returns jsonb
 language plpgsql stable security definer set search_path='' as $$
 declare a boolean; f boolean; answer jsonb;
 begin
 a:=public.lab7_can(p_group,'audit');f:=public.lab7_can(p_group,'finance');
 if not (a or f) or not exists(select 1 from public.lab7_groups g where g.id=p_group and not coalesce((to_jsonb(g)->>'lifecycle_deleting')::boolean,false)) then raise exception 'Consulta não autorizada.' using errcode='42501'; end if;
 with scoped as (
 select n.id,n.kind,n.created_at,n.seen_at,m.nickname,p.name pool_name
 from public.lab800_notices n join public.lab7_members m on m.group_id=n.group_id and m.user_id=n.user_id
 left join public.lab7_pools p on p.id=n.pool_id and p.group_id=n.group_id
 where n.group_id=p_group and m.active and not exists(select 1 from public.lab770_suspensions s where s.user_id=m.user_id)
 and ((a and n.kind in ('pool_published','result_published','result_updated','pool_closed','pool_archived','pool_restored','pool_reopened'))
 or (f and n.kind in ('allocation_changed','receipt_submitted','payment_reviewed','payment_confirmed','payment_rejected','payment_reminder')))
 and (n.audience='own' or (f and (m.user_id=(select owner_id from public.lab7_groups where id=p_group) or (m.access_role='administrator' and 'finance'=any(m.permissions)))))
 ), paged as (select * from scoped order by created_at desc,id limit 25 offset greatest(0,least(coalesce(p_offset,0),100000)))
 select jsonb_build_object('total',(select count(*) from scoped),'unread',(select count(*) from scoped where seen_at is null),'items',coalesce((select jsonb_agg(to_jsonb(paged) order by created_at desc,id) from paged),'[]'::jsonb)) into answer;
 return answer;
 end $$;

-- List only active allocations with outstanding confirmed balance and no pending receipt.
create or replace function public.lab82_reminder_candidates(p_group uuid,p_pool uuid default null) returns jsonb
 language plpgsql stable security definer set search_path='' as $$
 declare answer jsonb;
 begin
 if not public.lab7_can(p_group,'finance') or not exists(select 1 from public.lab7_groups g where g.id=p_group and to_jsonb(g)->>'archived_at' is null and not coalesce((to_jsonb(g)->>'lifecycle_deleting')::boolean,false)) then raise exception 'Consulta não autorizada.' using errcode='42501'; end if;
 select coalesce(jsonb_agg(to_jsonb(q) order by q.pool_name,q.nickname,q.user_id),'[]'::jsonb) into answer from (
 select a.pool_id,p.name pool_name,a.user_id,m.nickname,
 a.due_cents-coalesce((select sum(t.amount_cents) from public.lab7_payments t where t.pool_id=a.pool_id and t.user_id=a.user_id and t.status='confirmed'),0) balance,
 exists(select 1 from public.lab800_notices n where n.group_id=p_group and n.pool_id=a.pool_id and n.user_id=a.user_id and n.kind='payment_reminder' and n.reminder_day=(now() at time zone 'America/Sao_Paulo')::date) reminded
 from public.lab7_allocations a join public.lab7_pools p on p.id=a.pool_id and p.group_id=a.group_id
 join public.lab7_members m on m.group_id=a.group_id and m.user_id=a.user_id
 where a.group_id=p_group and (p_pool is null or p.id=p_pool) and p.deleting_at is null and p.lab81_closed_at is null and m.active
 and not exists(select 1 from public.lab770_suspensions s where s.user_id=m.user_id)
 and a.due_cents>coalesce((select sum(t.amount_cents) from public.lab7_payments t where t.pool_id=a.pool_id and t.user_id=a.user_id and t.status='confirmed'),0)
 and not exists(select 1 from public.lab7_payments t where t.pool_id=a.pool_id and t.user_id=a.user_id and t.status in ('uploading','submitted'))
 order by p.name,m.nickname,a.user_id limit 200
 ) q;
 return answer;
 end $$;
create or replace function public.lab82_remind(p_group uuid,p_pool uuid,p_user uuid) returns boolean
 language plpgsql security definer set search_path='' as $$
 declare changed integer;
 begin
 if not public.lab7_can(p_group,'finance') then raise exception 'Operação não autorizada.' using errcode='42501'; end if;
 perform 1 from public.lab7_groups where id=p_group for update;
 perform 1 from public.lab7_pools where id=p_pool and group_id=p_group for update;
 -- Recheck at action time, independent of the client.
 if not exists(select 1 from jsonb_array_elements(public.lab82_reminder_candidates(p_group,p_pool)) x where (x->>'user_id')::uuid=p_user and not (x->>'reminded')::boolean) then return false; end if;
 insert into public.lab800_notices(group_id,pool_id,user_id,kind,reminder_day)
 values(p_group,p_pool,p_user,'payment_reminder',(now() at time zone 'America/Sao_Paulo')::date) on conflict do nothing;
 get diagnostics changed=row_count;return changed=1;
 end $$;

-- Keep existing event semantics but identify payment acceptance/rejection distinctly.
create or replace function public.lab800_emit() returns trigger
 language plpgsql security definer set search_path='' as $$
begin
 if tg_table_name='lab7_pools' then
  insert into public.lab800_notices(group_id,pool_id,user_id,kind)
  select new.group_id,new.id,m.user_id,'pool_published' from public.lab7_members m
  where m.group_id=new.group_id and m.active and not exists(select 1 from public.lab770_suspensions s where s.user_id=m.user_id);
 elsif tg_table_name='lab7_allocations' then
  if tg_op='UPDATE' and new.shares=old.shares and new.due_cents=old.due_cents then return new; end if;
  insert into public.lab800_notices(group_id,pool_id,user_id,kind)
  select new.group_id,new.pool_id,m.user_id,'allocation_changed' from public.lab7_members m
  where m.group_id=new.group_id and m.user_id=new.user_id and m.active and not exists(select 1 from public.lab770_suspensions s where s.user_id=m.user_id);
 elsif tg_table_name='lab7_payments' then
  if tg_op='UPDATE' and new.status=old.status then return new; end if;
  if new.status='submitted' then
   insert into public.lab800_notices(group_id,pool_id,user_id,kind,audience)
   select new.group_id,new.pool_id,m.user_id,'receipt_submitted','finance' from public.lab7_members m join public.lab7_groups g on g.id=m.group_id
   where m.group_id=new.group_id and m.active and (g.owner_id=m.user_id or (m.access_role='administrator' and 'finance'=any(m.permissions)))
   and not exists(select 1 from public.lab770_suspensions s where s.user_id=m.user_id);
  elsif new.status in ('confirmed','rejected') then
   insert into public.lab800_notices(group_id,pool_id,user_id,kind)
   select new.group_id,new.pool_id,m.user_id,case when new.status='confirmed' then 'payment_confirmed' else 'payment_rejected' end from public.lab7_members m
   where m.group_id=new.group_id and m.user_id=new.user_id and m.active and not exists(select 1 from public.lab770_suspensions s where s.user_id=m.user_id);
  end if;
 elsif tg_table_name='lab7_members' then
  if not new.active then return new;end if;
  if tg_op='UPDATE' and old.active then return new;end if;
  if not exists(select 1 from public.lab770_suspensions s where s.user_id=new.user_id) then
   insert into public.lab800_notices(group_id,user_id,kind) values(new.group_id,new.user_id,'member_joined');
  end if;
 end if;
 return new;
end $$;
drop trigger if exists lab800_receipt_notice on public.lab7_payments;
create trigger lab800_receipt_notice after insert or update of status on public.lab7_payments for each row execute function public.lab800_emit();

create or replace function public.lab82_lifecycle_notice() returns trigger
 language plpgsql security definer set search_path='' as $$
 declare k text;
 begin
 k:=case when old.lab81_archived_at is null and new.lab81_archived_at is not null then 'pool_archived'
 when old.lab81_archived_at is not null and new.lab81_archived_at is null then 'pool_restored'
 when old.lab81_closed_at is null and new.lab81_closed_at is not null then 'pool_closed'
 when old.lab81_closed_at is not null and new.lab81_closed_at is null then 'pool_reopened' else null end;
 if k is not null then
 insert into public.lab800_notices(group_id,pool_id,user_id,kind) select new.group_id,new.id,m.user_id,k
 from public.lab7_members m where m.group_id=new.group_id and m.active and not exists(select 1 from public.lab770_suspensions s where s.user_id=m.user_id);
 end if;return new;
 end $$;
drop trigger if exists lab82_lifecycle_notice on public.lab7_pools;
create trigger lab82_lifecycle_notice after update of lab81_closed_at,lab81_archived_at on public.lab7_pools for each row execute function public.lab82_lifecycle_notice();

create or replace function public.lab82_result_notice() returns trigger
 language plpgsql security definer set search_path='' as $$
 declare oldyear integer;
 begin
 if tg_op='UPDATE' then
  if new.revision=old.revision then return new; end if;oldyear:=old.virada_year;
 end if;
 insert into public.lab800_notices(group_id,pool_id,user_id,kind)
 select p.group_id,p.id,m.user_id,case when tg_op='INSERT' then 'result_published' else 'result_updated' end
 from public.lab7_pools p join public.lab7_groups g on g.id=p.group_id join public.lab7_members m on m.group_id=p.group_id
 where ((p.kind='all' and p.target=new.contest) or (p.kind='virada' and (p.target=new.virada_year or p.target=oldyear)))
 and p.deleting_at is null and not coalesce((to_jsonb(g)->>'lifecycle_deleting')::boolean,false) and m.active
 and not exists(select 1 from public.lab770_suspensions s where s.user_id=m.user_id);
 return new;
 end $$;
do $$begin
 if to_regclass('public.lab75_results') is not null then
 execute 'drop trigger if exists lab82_result_notice on public.lab75_results';
 execute 'create trigger lab82_result_notice after insert or update of revision on public.lab75_results for each row execute function public.lab82_result_notice()';
 end if;
end$$;
revoke all on function public.lab82_inbox(uuid,text,text,integer),public.lab82_mark_all(uuid),public.lab82_tracking(uuid,integer),public.lab82_reminder_candidates(uuid,uuid),public.lab82_remind(uuid,uuid,uuid),public.lab82_lifecycle_notice(),public.lab82_result_notice(),public.lab800_emit() from public,anon,authenticated;
grant execute on function public.lab82_inbox(uuid,text,text,integer),public.lab82_mark_all(uuid),public.lab82_tracking(uuid,integer),public.lab82_reminder_candidates(uuid,uuid),public.lab82_remind(uuid,uuid,uuid) to authenticated;
commit;
