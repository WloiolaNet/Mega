-- Portal da Transparência: agregados do grupo, custos referenciais e despesas declaradas.
-- Nenhum pagamento, arquivo ou bolão existente é modificado pela migração.
begin;
alter table public.lab7_pools add column if not exists reference_price_cents bigint check(reference_price_cents between 1 and 100000);
create table if not exists public.lab76_expenses (
 id uuid primary key default gen_random_uuid(),
 group_id uuid not null references public.lab7_groups(id),
 pool_id uuid not null,
 category text not null check(category in ('aposta','taxa','outro')),
 description text not null check(length(btrim(description)) between 1 and 160),
 expense_date date not null,
 amount_cents bigint not null check(amount_cents between 1 and 1000000000000),
 created_by uuid references auth.users(id) on delete set null,
 created_at timestamptz not null default now(),
 voided_at timestamptz,
 voided_by uuid references auth.users(id) on delete set null,
 void_reason text check(length(void_reason)<=300),
 proof_path text unique,
 proof_mime text check(proof_mime in ('application/pdf','image/jpeg','image/png')),
 proof_state text not null default 'none' check(proof_state in ('none','uploading','stored','cancelled')),
 proof_size bigint check(proof_size between 1 and 5242880),
 foreign key(group_id,pool_id) references public.lab7_pools(group_id,id) on delete cascade,
 check((proof_state='none' and proof_path is null and proof_mime is null) or (proof_state<>'none' and proof_path is not null and proof_mime is not null))
);
create index if not exists lab76_expenses_pool on public.lab76_expenses(pool_id,created_at desc);
alter table public.lab76_expenses enable row level security;
revoke all on public.lab76_expenses from public,anon,authenticated;
-- Only authorized RPCs expose sanitized expenses to members or private metadata to finance.
drop trigger if exists lab76_expense_active_guard on public.lab76_expenses;
create trigger lab76_expense_active_guard before insert or update on public.lab76_expenses for each row execute function public.lab7_guard_pool_active();

create or replace function public.lab76_combinations(n integer) returns bigint
language sql immutable strict set search_path='' as $$
 select case when n between 6 and 20 then n::bigint*(n-1)*(n-2)*(n-3)*(n-4)*(n-5)/720 else 0 end
$$;
revoke all on function public.lab76_combinations(integer) from public,anon,authenticated;

-- Only an authorized member obtains aggregates; each expense is visible with public description
-- and proof status, never path/actor/void reason. Individual dues only to self or finance.
create or replace function public.lab76_transparency(p_group uuid,p_pool uuid default null) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare finance boolean; out_data jsonb; selection jsonb; pool_data jsonb;
begin
 if auth.uid() is null or not public.lab7_is_member(p_group) then raise exception 'Grupo indisponível ou acesso negado.'; end if;
 finance:=public.lab7_can(p_group,'finance');
 if p_pool is not null and not exists(select 1 from public.lab7_pools p where p.id=p_pool and p.group_id=p_group and p.deleting_at is null) then raise exception 'Bolão indisponível.'; end if;
 with base as (
  select p.id,p.name,p.kind,p.target,p.reference_price_cents,jsonb_array_length(p.games) as games,
  (select coalesce(sum(public.lab76_combinations(jsonb_array_length(g.value))),0)::bigint from jsonb_array_elements(p.games) g) as combinations
  from public.lab7_pools p where p.group_id=p_group and p.deleting_at is null
 ), alloc as (
  select a.pool_id,a.user_id,a.shares,a.due_cents,
  coalesce((select sum(x.amount_cents) from public.lab7_payments x where x.pool_id=a.pool_id and x.user_id=a.user_id and x.status='confirmed'),0)::bigint as confirmed,
  coalesce((select sum(x.amount_cents) from public.lab7_payments x where x.pool_id=a.pool_id and x.user_id=a.user_id and x.status='submitted'),0)::bigint as submitted
  from public.lab7_allocations a join base b on b.id=a.pool_id
 ), per_pool as (
  select b.*,
   b.combinations*b.reference_price_cents as estimated_cost,
   coalesce((select sum(a.shares) from alloc a where a.pool_id=b.id),0)::bigint as shares,
   coalesce((select sum(a.due_cents) from alloc a where a.pool_id=b.id),0)::bigint as due,
   coalesce((select sum(a.confirmed) from alloc a where a.pool_id=b.id),0)::bigint as confirmed,
   coalesce((select sum(a.submitted) from alloc a where a.pool_id=b.id),0)::bigint as submitted,
   (select count(*) from alloc a where a.pool_id=b.id) as allocated_members,
   (select count(*) from alloc a where a.pool_id=b.id and a.confirmed>=a.due_cents) as paid_members,
   coalesce((select sum(e.amount_cents) from public.lab76_expenses e where e.pool_id=b.id and e.voided_at is null),0)::bigint as expenses,
   (select count(*) from public.lab76_expenses e where e.pool_id=b.id and e.voided_at is null) as expense_count,
   (select count(*) from public.lab76_expenses e where e.pool_id=b.id and e.voided_at is null and e.proof_state='stored') as expense_proof_count
  from base b
 )
 select jsonb_build_object('can_finance',finance,'group',jsonb_build_object(
  'pools',count(*),'games',coalesce(sum(games),0),'combinations',coalesce(sum(combinations),0),
  'due',coalesce(sum(due),0),'confirmed',coalesce(sum(confirmed),0),'submitted',coalesce(sum(submitted),0),'expenses',coalesce(sum(expenses),0),
  'known_estimated_cost',coalesce(sum(estimated_cost),0),'missing_price',count(*) filter(where reference_price_cents is null),
  'active_members',(select count(*) from public.lab7_members m where m.group_id=p_group and m.active)),
  'pools',coalesce(jsonb_agg(to_jsonb(per_pool) order by name,id),'[]'::jsonb))
 into out_data from per_pool;
 if p_pool is not null then
  select jsonb_build_object('my',coalesce((select jsonb_build_object('shares',a.shares,'due',a.due_cents,'confirmed',coalesce(sum(x.amount_cents) filter(where x.status='confirmed'),0),'submitted',coalesce(sum(x.amount_cents) filter(where x.status='submitted'),0)) from public.lab7_allocations a left join public.lab7_payments x on x.pool_id=a.pool_id and x.user_id=a.user_id where a.pool_id=p_pool and a.user_id=auth.uid() group by a.shares,a.due_cents),'null'::jsonb),
  'expense_list',coalesce((select jsonb_agg(to_jsonb(e) order by e.expense_date desc,e.created_at desc) from (
   select id,category,description,expense_date,amount_cents,proof_state,created_at from public.lab76_expenses where pool_id=p_pool and voided_at is null order by expense_date desc,created_at desc limit 500) e),'[]'::jsonb),
  'participants',case when finance then coalesce((select jsonb_agg(to_jsonb(a) order by a.nickname,a.user_id) from (
   select m.user_id,m.nickname,m.active,a.shares,a.due_cents as due,
   coalesce(sum(x.amount_cents) filter(where x.status='confirmed'),0) as confirmed,
   coalesce(sum(x.amount_cents) filter(where x.status='submitted'),0) as submitted
   from public.lab7_allocations a join public.lab7_members m on m.group_id=a.group_id and m.user_id=a.user_id
   left join public.lab7_payments x on x.pool_id=a.pool_id and x.user_id=a.user_id
   where a.pool_id=p_pool group by m.user_id,m.nickname,m.active,a.shares,a.due_cents) a),'[]'::jsonb) else '[]'::jsonb end)
  into selection;
 else selection:=jsonb_build_object('my',null,'expense_list','[]'::jsonb,'participants','[]'::jsonb);
 end if;
 return out_data||selection;
end $$;

create or replace function public.lab76_set_price(p_pool uuid,p_cents bigint) returns void language plpgsql security definer set search_path='' as $$
declare b public.lab7_pools%rowtype;
begin
 select * into b from public.lab7_pools where id=p_pool for update;
 if not found or b.deleting_at is not null or not public.lab7_is_member(b.group_id) or not public.lab7_can(b.group_id,'finance') then raise exception 'Operação não autorizada.'; end if;
 if p_cents is null or p_cents<1 or p_cents>100000 then raise exception 'Preço de referência inválido.'; end if;
 update public.lab7_pools set reference_price_cents=p_cents where id=b.id;
 insert into public.lab7_events(group_id,actor_id,action,subject_id) values(b.group_id,auth.uid(),'preco_referencia_alterado',b.id);
end $$;
create or replace function public.lab76_create_expense(p_pool uuid,p_category text,p_description text,p_date date,p_amount bigint,p_mime text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare b public.lab7_pools%rowtype; eid uuid:=gen_random_uuid(); path text;
begin
 select * into b from public.lab7_pools where id=p_pool for key share;
 if not found or b.deleting_at is not null or not public.lab7_is_member(b.group_id) or not public.lab7_can(b.group_id,'finance') then raise exception 'Operação não autorizada.'; end if;
 if p_category is null or p_category not in ('aposta','taxa','outro') or p_description is null or length(btrim(p_description)) not between 1 and 160 or p_date is null or p_date<date '1996-03-11' or p_date>(now() at time zone 'America/Sao_Paulo')::date or p_amount is null or p_amount not between 1 and 1000000000000 then raise exception 'Preencha a despesa, data e valor válidos.'; end if;
 if p_mime is not null and p_mime not in ('application/pdf','image/jpeg','image/png') then raise exception 'Formato inválido.'; end if;
 if p_mime is not null then path:=b.group_id::text||'/'||b.id::text||'/expenses/'||eid::text; end if;
 insert into public.lab76_expenses(id,group_id,pool_id,category,description,expense_date,amount_cents,created_by,proof_path,proof_mime,proof_state)
 values(eid,b.group_id,b.id,p_category,btrim(p_description),p_date,p_amount,auth.uid(),path,p_mime,case when p_mime is null then 'none' else 'uploading' end);
 insert into public.lab7_events(group_id,actor_id,action,subject_id) values(b.group_id,auth.uid(),'despesa_registrada',eid);
 return jsonb_build_object('id',eid,'path',path);
end $$;
create or replace function public.lab76_expenses_private(p_pool uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare b public.lab7_pools%rowtype;
begin
 select * into b from public.lab7_pools where id=p_pool;
 if not found or b.deleting_at is not null or not public.lab7_is_member(b.group_id) or not public.lab7_can(b.group_id,'finance') then raise exception 'Operação não autorizada.'; end if;
 return coalesce((select jsonb_agg(to_jsonb(x) order by created_at desc) from (select id,category,description,expense_date,amount_cents,voided_at,void_reason,proof_path,proof_mime,proof_state,proof_size,created_at from public.lab76_expenses where pool_id=p_pool order by (proof_state='uploading') desc,created_at desc limit 500) x),'[]'::jsonb);
end $$;
create or replace function public.lab76_prepare_expense_proof(p_expense uuid,p_mime text) returns text language plpgsql security definer set search_path='' as $$
declare e public.lab76_expenses%rowtype; path text;
begin
 select * into e from public.lab76_expenses where id=p_expense for update;
 if not found or e.voided_at is not null or e.proof_state<>'none' or not public.lab7_is_member(e.group_id) or not public.lab7_can(e.group_id,'finance') then raise exception 'Comprovante indisponível ou operação não autorizada.'; end if;
 if p_mime is null or p_mime not in ('application/pdf','image/jpeg','image/png') then raise exception 'Formato inválido.'; end if;
 path:=e.group_id::text||'/'||e.pool_id::text||'/expenses/'||e.id::text;
 update public.lab76_expenses set proof_path=path,proof_mime=p_mime,proof_state='uploading' where id=e.id;
 return path;
end $$;
create or replace function public.lab76_can_upload(p_path text) returns boolean language plpgsql volatile security definer set search_path='' as $$
declare e public.lab76_expenses%rowtype; d timestamptz;
begin
 select * into e from public.lab76_expenses where proof_path=p_path;
 if not found or auth.uid() is null or e.voided_at is not null or e.proof_state<>'uploading' or not public.lab7_is_member(e.group_id) or not public.lab7_can(e.group_id,'finance') then return false; end if;
 select deleting_at into d from public.lab7_pools where id=e.pool_id and group_id=e.group_id for key share;
 return found and d is null;
end $$;
create or replace function public.lab76_can_download(p_path text) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.lab76_expenses e join public.lab7_pools p on p.id=e.pool_id and p.group_id=e.group_id where e.proof_path=p_path and e.proof_state='stored' and p.deleting_at is null and public.lab7_is_member(e.group_id) and public.lab7_can(e.group_id,'finance'))
$$;
create or replace function public.lab76_finalize_expense_proof(p_expense uuid) returns void language plpgsql security definer set search_path='' as $$
declare e public.lab76_expenses%rowtype; sz bigint;
begin
 select * into e from public.lab76_expenses where id=p_expense for update;
 if not found or not public.lab76_can_upload(e.proof_path) then raise exception 'Envio indisponível ou não autorizado.'; end if;
 select case when o.metadata->>'size' ~ '^[0-9]+$' then (o.metadata->>'size')::bigint end into sz
 from storage.objects o where o.bucket_id='lab7-pix-private' and o.name=e.proof_path and o.metadata->>'mimetype'=e.proof_mime and case when o.metadata->>'size' ~ '^[0-9]+$' then (o.metadata->>'size')::numeric between 1 and 5242880 else false end;
 if not found or sz is null then raise exception 'Comprovante não localizado ou inválido.'; end if;
 update public.lab76_expenses set proof_state='stored',proof_size=sz where id=e.id;
 insert into public.lab7_events(group_id,actor_id,action,subject_id) values(e.group_id,auth.uid(),'comprovante_despesa_anexado',e.id);
end $$;
create or replace function public.lab76_cancel_expense_proof(p_expense uuid) returns void language plpgsql security definer set search_path='' as $$
declare e public.lab76_expenses%rowtype;
begin
 select * into e from public.lab76_expenses where id=p_expense for update;
 if not found or e.proof_state<>'uploading' or e.voided_at is not null or not public.lab7_is_member(e.group_id) or not public.lab7_can(e.group_id,'finance') then raise exception 'Envio indisponível ou não autorizado.'; end if;
 -- The private file, if any, remains locked and is removed only through a confirmed pool deletion.
 update public.lab76_expenses set proof_state='cancelled' where id=e.id;
 insert into public.lab7_events(group_id,actor_id,action,subject_id) values(e.group_id,auth.uid(),'envio_despesa_cancelado',e.id);
end $$;
create or replace function public.lab76_void_expense(p_expense uuid,p_reason text) returns void language plpgsql security definer set search_path='' as $$
declare e public.lab76_expenses%rowtype;
begin
 select * into e from public.lab76_expenses where id=p_expense for update;
 if not found or e.voided_at is not null or not public.lab7_is_member(e.group_id) or not public.lab7_can(e.group_id,'finance') then raise exception 'Operação não autorizada.'; end if;
 if p_reason is null or length(btrim(p_reason)) not between 5 and 300 then raise exception 'Informe o motivo da anulação (5 a 300 caracteres).'; end if;
 if e.proof_state='uploading' then raise exception 'Finalize ou cancele o envio antes de anular a despesa.'; end if;
 update public.lab76_expenses set voided_at=now(),voided_by=auth.uid(),void_reason=btrim(p_reason) where id=e.id;
 insert into public.lab7_events(group_id,actor_id,action,subject_id) values(e.group_id,auth.uid(),'despesa_anulada',e.id);
end $$;

-- Same private bucket, distinct receipt paths; no member gains access to another user's Pix or
-- to an expense proof. Existing owner-only delete policy includes all paths of the selected pool.
drop policy if exists lab76_expense_upload on storage.objects;
create policy lab76_expense_upload on storage.objects for insert to authenticated with check(bucket_id='lab7-pix-private' and public.lab76_can_upload(name));
drop policy if exists lab76_expense_download on storage.objects;
create policy lab76_expense_download on storage.objects for select to authenticated using(bucket_id='lab7-pix-private' and public.lab76_can_download(name));
drop policy if exists lab7_pix_guard_insert on storage.objects;
create policy lab7_pix_guard_insert on storage.objects as restrictive for insert to authenticated with check(case when bucket_id='lab7-pix-private' then auth.uid() is not null and (public.lab7_can_upload(name) or public.lab76_can_upload(name)) else true end);
drop policy if exists lab7_pix_guard_read on storage.objects;
create policy lab7_pix_guard_read on storage.objects as restrictive for select to authenticated using(case when bucket_id='lab7-pix-private' then auth.uid() is not null and (public.lab7_can_download(name) or public.lab76_can_download(name) or public.lab7_can_delete_pool_file(name)) else true end);

-- Deletion preview is extended with the expense records, including voided expenses, and pending uploads.
create or replace function public.lab7_pool_delete_preview(p_pool uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare b public.lab7_pools%rowtype; s jsonb;
begin
 select * into b from public.lab7_pools where id=p_pool;
 if not found or auth.uid() is null or not public.lab7_is_owner(b.group_id) or not public.lab7_is_member(b.group_id) then raise exception 'Somente o proprietário do grupo pode excluir este bolão.'; end if;
 select jsonb_build_object('id',b.id,'name',b.name,'games',jsonb_array_length(b.games),'deleting',b.deleting_at is not null,
 'allocations',(select count(*) from public.lab7_allocations where pool_id=b.id),
 'payments',(select count(*) from public.lab7_payments where pool_id=b.id),
 'confirmed',(select count(*) from public.lab7_payments where pool_id=b.id and status='confirmed'),
 'uploading',(select count(*) from public.lab7_payments where pool_id=b.id and status='uploading')+(select count(*) from public.lab76_expenses where pool_id=b.id and proof_state='uploading'),
 'expenses',(select count(*) from public.lab76_expenses where pool_id=b.id),
 'views',(select count(*) from public.lab7_pool_views where pool_id=b.id),
 'files',(select count(*) from storage.objects where bucket_id='lab7-pix-private' and name like b.group_id::text||'/'||b.id::text||'/%'),
 'revision',md5(coalesce((select jsonb_agg(to_jsonb(a) order by a.user_id)::text from public.lab7_allocations a where a.pool_id=b.id),'[]')||
 coalesce((select jsonb_agg(to_jsonb(p) order by p.id)::text from public.lab7_payments p where p.pool_id=b.id),'[]')||
 coalesce((select jsonb_agg(to_jsonb(v) order by v.user_id)::text from public.lab7_pool_views v where v.pool_id=b.id),'[]')||
 coalesce((select jsonb_agg(to_jsonb(e) order by e.id)::text from public.lab76_expenses e where e.pool_id=b.id),'[]')||coalesce(b.reference_price_cents::text,'')))
 into s;return s;
end $$;
revoke all on function public.lab76_transparency(uuid,uuid),public.lab76_set_price(uuid,bigint),public.lab76_create_expense(uuid,text,text,date,bigint,text),public.lab76_expenses_private(uuid),public.lab76_prepare_expense_proof(uuid,text),public.lab76_can_upload(text),public.lab76_can_download(text),public.lab76_finalize_expense_proof(uuid),public.lab76_cancel_expense_proof(uuid),public.lab76_void_expense(uuid,text) from public,anon,authenticated;
grant execute on function public.lab76_transparency(uuid,uuid),public.lab76_set_price(uuid,bigint),public.lab76_create_expense(uuid,text,text,date,bigint,text),public.lab76_expenses_private(uuid),public.lab76_prepare_expense_proof(uuid,text),public.lab76_can_upload(text),public.lab76_can_download(text),public.lab76_finalize_expense_proof(uuid),public.lab76_cancel_expense_proof(uuid),public.lab76_void_expense(uuid,text) to authenticated;
commit;
