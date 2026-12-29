-- 8.0.0: avisos privados dentro da plataforma. Sem retroalimentação nem alteração de registros existentes.
begin;
create table if not exists public.lab800_notices(
 id uuid primary key default gen_random_uuid(),
 group_id uuid not null,
 pool_id uuid,
 user_id uuid not null,
 kind text not null check(kind in ('pool_published','allocation_changed','receipt_submitted','payment_reviewed','member_joined')),
 audience text not null default 'own' check(audience in ('own','finance')),
 created_at timestamptz not null default now(),
 seen_at timestamptz,
 foreign key(group_id,user_id) references public.lab7_members(group_id,user_id) on delete cascade,
 foreign key(group_id,pool_id) references public.lab7_pools(group_id,id) on delete cascade
);
create index if not exists lab800_notice_recipient on public.lab800_notices(user_id,group_id,created_at desc);
alter table public.lab800_notices enable row level security;
revoke all on public.lab800_notices from public,anon,authenticated;
grant select on public.lab800_notices to authenticated;
drop policy if exists lab800_own_read on public.lab800_notices;
create policy lab800_own_read on public.lab800_notices for select to authenticated using(
 user_id=(select auth.uid()) and public.lab7_is_member(group_id)
 and (audience='own' or public.lab7_can(group_id,'finance'))
 and exists(select 1 from public.lab7_groups g where g.id=group_id and not coalesce((to_jsonb(g)->>'lifecycle_deleting')::boolean,false))
);
create or replace function public.lab800_inbox(p_group uuid) returns jsonb
 language sql stable security invoker set search_path='' as $$
 select coalesce(jsonb_agg(to_jsonb(q) order by q.created_at desc,q.id),'[]'::jsonb)
 from (select id,pool_id,kind,created_at,seen_at from public.lab800_notices
       where group_id=p_group order by created_at desc,id limit 100) q
$$;
create or replace function public.lab800_seen(p_id uuid) returns boolean
 language plpgsql security definer set search_path='' as $$
begin
 update public.lab800_notices n set seen_at=coalesce(n.seen_at,now())
 where n.id=p_id and n.user_id=auth.uid() and public.lab7_is_member(n.group_id)
 and (n.audience='own' or public.lab7_can(n.group_id,'finance'))
 and exists(select 1 from public.lab7_groups g where g.id=n.group_id and not coalesce((to_jsonb(g)->>'lifecycle_deleting')::boolean,false));
 return found;
end $$;
create or replace function public.lab800_emit() returns trigger
 language plpgsql security definer set search_path='' as $$
begin
 if tg_table_name='lab7_pools' then
  insert into public.lab800_notices(group_id,pool_id,user_id,kind)
  select new.group_id,new.id,m.user_id,'pool_published' from public.lab7_members m
  where m.group_id=new.group_id and m.active
   and not exists(select 1 from public.lab770_suspensions s where s.user_id=m.user_id);
 elsif tg_table_name='lab7_allocations' then
  if tg_op='UPDATE' and new.shares=old.shares and new.due_cents=old.due_cents then return new; end if;
  insert into public.lab800_notices(group_id,pool_id,user_id,kind)
  select new.group_id,new.pool_id,new.user_id,'allocation_changed' from public.lab7_members m
  where m.group_id=new.group_id and m.user_id=new.user_id and m.active
   and not exists(select 1 from public.lab770_suspensions s where s.user_id=m.user_id);
 elsif tg_table_name='lab7_payments' then
  if new.status=old.status then return new; end if;
  if new.status='submitted' then
   insert into public.lab800_notices(group_id,pool_id,user_id,kind,audience)
   select new.group_id,new.pool_id,m.user_id,'receipt_submitted','finance' from public.lab7_members m
   join public.lab7_groups g on g.id=m.group_id
   where m.group_id=new.group_id and m.active
    and (g.owner_id=m.user_id or (m.access_role='administrator' and 'finance'=any(m.permissions)))
    and not exists(select 1 from public.lab770_suspensions s where s.user_id=m.user_id);
  elsif new.status in ('confirmed','rejected') then
   insert into public.lab800_notices(group_id,pool_id,user_id,kind)
   select new.group_id,new.pool_id,new.user_id,'payment_reviewed' from public.lab7_members m
   where m.group_id=new.group_id and m.user_id=new.user_id and m.active
    and not exists(select 1 from public.lab770_suspensions s where s.user_id=m.user_id);
  end if;
 elsif tg_table_name='lab7_members' then
  if not new.active then return new; end if;
  if tg_op='UPDATE' and old.active then return new; end if;
  insert into public.lab800_notices(group_id,user_id,kind) values(new.group_id,new.user_id,'member_joined');
 end if;
 return new;
end $$;
revoke all on function public.lab800_emit() from public,anon,authenticated;
revoke all on function public.lab800_inbox(uuid),public.lab800_seen(uuid) from public,anon,authenticated;
grant execute on function public.lab800_inbox(uuid),public.lab800_seen(uuid) to authenticated;
drop trigger if exists lab800_pool_notice on public.lab7_pools;
create trigger lab800_pool_notice after insert on public.lab7_pools for each row execute function public.lab800_emit();
drop trigger if exists lab800_allocation_notice on public.lab7_allocations;
create trigger lab800_allocation_notice after insert or update of shares,due_cents on public.lab7_allocations for each row execute function public.lab800_emit();
drop trigger if exists lab800_receipt_notice on public.lab7_payments;
create trigger lab800_receipt_notice after update of status on public.lab7_payments for each row execute function public.lab800_emit();
drop trigger if exists lab800_member_notice on public.lab7_members;
create trigger lab800_member_notice after insert or update of active on public.lab7_members for each row execute function public.lab800_emit();
commit;
