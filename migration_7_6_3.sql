-- Livro de premiação pós-sorteio: recebimentos e distribuições JÁ realizados.
-- Não movimenta dinheiro, não registra apostas, não altera cotas ou pagamentos existentes.
begin;
create table if not exists public.lab763_award_accounts(
 pool_id uuid primary key,group_id uuid not null,
 contest integer not null references public.lab75_results(contest),
 draw_date date not null,result_revision integer not null,
 shares_snapshot jsonb not null check(jsonb_typeof(shares_snapshot)='array'),
 created_at timestamptz not null default now(),
 foreign key(group_id,pool_id) references public.lab7_pools(group_id,id) on delete cascade
);
create table if not exists public.lab763_award_entries(
 id uuid primary key default gen_random_uuid(),group_id uuid not null,pool_id uuid not null,
 kind text not null check(kind in ('received','distributed')),
 user_id uuid, amount_cents bigint not null check(amount_cents between 1 and 100000000000000),
 entry_date date not null,
 created_at timestamptz not null default now(),created_by uuid references auth.users(id) on delete set null,
 voided_at timestamptz,void_reason text check(length(void_reason)<=300),
 proof_path text unique,proof_mime text check(proof_mime in ('application/pdf','image/jpeg','image/png')),
 proof_state text not null default 'none' check(proof_state in ('none','uploading','stored','cancelled')),
 foreign key(group_id,pool_id) references public.lab7_pools(group_id,id) on delete cascade,
 foreign key(pool_id) references public.lab763_award_accounts(pool_id) on delete cascade,
 check((kind='received' and user_id is null) or (kind='distributed' and user_id is not null)),
 check((proof_state='none' and proof_path is null and proof_mime is null) or (proof_state<>'none' and proof_path is not null and proof_mime is not null))
);
create index if not exists lab763_entries_pool on public.lab763_award_entries(pool_id,created_at desc);
alter table public.lab763_award_accounts enable row level security;
alter table public.lab763_award_entries enable row level security;
revoke all on public.lab763_award_accounts,public.lab763_award_entries from public,anon,authenticated;
drop trigger if exists lab763_active_guard on public.lab763_award_entries;
create trigger lab763_active_guard before insert or update on public.lab763_award_entries for each row execute function public.lab7_guard_pool_active();
create or replace function public.lab763_award_summary(p_pool uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare b public.lab7_pools%rowtype; a public.lab763_award_accounts%rowtype; finance boolean; received bigint; distributed bigint; total_shares bigint; alloc jsonb; my_data jsonb; rows jsonb; roster jsonb;
begin
 select * into b from public.lab7_pools where id=p_pool;
 if not found or b.deleting_at is not null or auth.uid() is null or not public.lab7_is_member(b.group_id) then raise exception 'Bolão indisponível.'; end if;
 finance:=public.lab7_can(b.group_id,'finance');
 select * into a from public.lab763_award_accounts where pool_id=b.id;
 if not found then return jsonb_build_object('account',null,'received',0,'distributed',0,'total_shares',0,'my',null,'participants','[]'::jsonb,'entries','[]'::jsonb,'can_finance',finance); end if;
 select coalesce(sum(e.amount_cents) filter(where e.kind='received'),0),coalesce(sum(e.amount_cents) filter(where e.kind='distributed'),0) into received,distributed from public.lab763_award_entries e where e.pool_id=b.id and e.voided_at is null;
 select coalesce(sum((v->>'shares')::bigint),0) into total_shares from jsonb_array_elements(a.shares_snapshot) v;
 with shares as (
  select (v->>'user_id')::uuid user_id,(v->>'shares')::bigint shares,v->>'nickname' nickname from jsonb_array_elements(a.shares_snapshot) v
 ), per_user as (
  select x.*,floor(received::numeric*x.shares/nullif(total_shares,0))::bigint due,
   coalesce((select sum(e.amount_cents) from public.lab763_award_entries e where e.pool_id=b.id and e.user_id=x.user_id and e.kind='distributed' and e.voided_at is null),0)::bigint paid from shares x
 )
 select coalesce(jsonb_agg(to_jsonb(x) order by x.nickname,x.user_id) filter(where finance),'[]'::jsonb), (select to_jsonb(y) from per_user y where y.user_id=auth.uid()) into roster,my_data from per_user x;
 select coalesce(jsonb_agg(to_jsonb(e) - 'created_by' - 'group_id' - 'pool_id' order by e.created_at desc,e.id),'[]'::jsonb) into rows
 from public.lab763_award_entries e where e.pool_id=b.id and (finance or (e.user_id=auth.uid() and e.voided_at is null));
 return jsonb_build_object('account',jsonb_build_object('contest',a.contest,'draw_date',a.draw_date,'result_revision',a.result_revision,'created_at',a.created_at),'received',received,'distributed',distributed,'total_shares',total_shares,'my',my_data,'participants',roster,'entries',rows,'can_finance',finance);
end $$;
create or replace function public.lab763_create_entry(p_pool uuid,p_kind text,p_user uuid,p_amount bigint,p_date date,p_mime text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare b public.lab7_pools%rowtype; a public.lab763_award_accounts%rowtype; r public.lab75_results%rowtype; shares jsonb; eid uuid:=gen_random_uuid(); path text; received bigint; distributed bigint; total_shares bigint; user_shares bigint; paid bigint;
begin
 select * into b from public.lab7_pools where id=p_pool for update;
 if not found or b.deleting_at is not null or auth.uid() is null or not public.lab7_is_member(b.group_id) or not public.lab7_can(b.group_id,'finance') then raise exception 'Operação não autorizada.'; end if;
 if p_kind is null or p_kind not in ('received','distributed') or (p_kind='received' and p_user is not null) or (p_kind='distributed' and p_user is null) or p_amount is null or p_amount not between 1 and 100000000000000 or p_date is null or p_date>(now() at time zone 'America/Sao_Paulo')::date then raise exception 'Registro inválido.'; end if;
 if p_mime is not null and p_mime not in ('application/pdf','image/jpeg','image/png') then raise exception 'Formato inválido.'; end if;
 select * into r from public.lab75_results where (b.kind='virada' and virada_year=b.target) or (b.kind='all' and contest=b.target);
 if not found or r.draw_date>p_date then raise exception 'Publique primeiro o resultado correto e informe uma data posterior ou igual ao sorteio.'; end if;
 select * into a from public.lab763_award_accounts where pool_id=b.id;
 if not found then
  if p_kind<>'received' then raise exception 'Registre primeiro o recebimento efetivo.'; end if;
  select jsonb_agg(jsonb_build_object('user_id',x.user_id,'shares',x.shares,'nickname',m.nickname) order by x.user_id) into shares from public.lab7_allocations x join public.lab7_members m on m.group_id=x.group_id and m.user_id=x.user_id where x.pool_id=b.id;
  if shares is null then raise exception 'Nenhuma cota atribuída ao bolão.'; end if;
  insert into public.lab763_award_accounts(pool_id,group_id,contest,draw_date,result_revision,shares_snapshot) values(b.id,b.group_id,r.contest,r.draw_date,r.revision,shares) returning * into a;
 end if;
 if a.contest<>r.contest or a.draw_date<>r.draw_date or a.result_revision<>r.revision then raise exception 'O resultado central mudou após a abertura do livro. Solicite revisão administrativa antes de acrescentar registros.'; end if;
 select coalesce(sum(e.amount_cents) filter(where e.kind='received'),0),coalesce(sum(e.amount_cents) filter(where e.kind='distributed'),0),coalesce(sum(e.amount_cents) filter(where e.kind='distributed' and e.user_id=p_user),0) into received,distributed,paid from public.lab763_award_entries e where e.pool_id=b.id and e.voided_at is null;
 if p_kind='received' then
  if received+p_amount>100000000000000 then raise exception 'Limite do livro excedido.'; end if;
 else
  select sum((v->>'shares')::bigint),max((v->>'shares')::bigint) filter(where v->>'user_id'=p_user::text) into total_shares,user_shares from jsonb_array_elements(a.shares_snapshot) v;
  if user_shares is null or total_shares<1 or paid+p_amount>floor(received::numeric*user_shares/total_shares) or distributed+p_amount>received then raise exception 'Valor excede o saldo de premiação deste integrante.'; end if;
 end if;
 if p_mime is not null then path:=b.group_id::text||'/'||b.id::text||'/awards/'||eid::text; end if;
 insert into public.lab763_award_entries(id,group_id,pool_id,kind,user_id,amount_cents,entry_date,created_by,proof_path,proof_mime,proof_state)
 values(eid,b.group_id,b.id,p_kind,p_user,p_amount,p_date,auth.uid(),path,p_mime,case when p_mime is null then 'none' else 'uploading' end);
 insert into public.lab7_events(group_id,actor_id,action,subject_id) values(b.group_id,auth.uid(),case when p_kind='received' then 'premio_recebido_registrado' else 'premio_distribuicao_registrada' end,eid);
 return jsonb_build_object('id',eid,'path',path);
end $$;
create or replace function public.lab763_can_upload(p_path text) returns boolean
language plpgsql volatile security definer set search_path='' as $$
declare e public.lab763_award_entries%rowtype; d timestamptz;
begin
 select * into e from public.lab763_award_entries where proof_path=p_path;
 if not found or auth.uid() is null or e.voided_at is not null or e.proof_state<>'uploading' or not public.lab7_is_member(e.group_id) or not public.lab7_can(e.group_id,'finance') then return false; end if;
 select deleting_at into d from public.lab7_pools where id=e.pool_id and group_id=e.group_id for key share;
 return found and d is null;
end $$;
create or replace function public.lab763_can_download(p_path text) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.lab763_award_entries e join public.lab7_pools b on b.id=e.pool_id and b.group_id=e.group_id where e.proof_path=p_path and e.proof_state='stored' and b.deleting_at is null and public.lab7_is_member(e.group_id) and (public.lab7_can(e.group_id,'finance') or (e.kind='distributed' and e.user_id=auth.uid() and e.voided_at is null)))
$$;
create or replace function public.lab763_finalize_proof(p_entry uuid) returns void language plpgsql security definer set search_path='' as $$
declare e public.lab763_award_entries%rowtype;
begin
 select * into e from public.lab763_award_entries where id=p_entry for update;
 if not found or not public.lab763_can_upload(e.proof_path) then raise exception 'Envio indisponível.'; end if;
 if not exists(select 1 from storage.objects o where o.bucket_id='lab7-pix-private' and o.name=e.proof_path and o.metadata->>'mimetype'=e.proof_mime and case when o.metadata->>'size' ~ '^[0-9]+$' then (o.metadata->>'size')::numeric between 1 and 5242880 else false end) then raise exception 'Comprovante não localizado ou inválido.'; end if;
 update public.lab763_award_entries set proof_state='stored' where id=e.id;
 insert into public.lab7_events(group_id,actor_id,action,subject_id) values(e.group_id,auth.uid(),'comprovante_premio_anexado',e.id);
end $$;
create or replace function public.lab763_cancel_proof(p_entry uuid) returns void language plpgsql security definer set search_path='' as $$
declare e public.lab763_award_entries%rowtype;
begin
 select * into e from public.lab763_award_entries where id=p_entry for update;
 if not found or not public.lab763_can_upload(e.proof_path) then raise exception 'Envio indisponível.'; end if;
 update public.lab763_award_entries set proof_state='cancelled' where id=e.id;
 insert into public.lab7_events(group_id,actor_id,action,subject_id) values(e.group_id,auth.uid(),'envio_premio_cancelado',e.id);
end $$;
create or replace function public.lab763_void_entry(p_pool uuid,p_entry uuid,p_reason text) returns void language plpgsql security definer set search_path='' as $$
declare b public.lab7_pools%rowtype; e public.lab763_award_entries%rowtype; a public.lab763_award_accounts%rowtype; received bigint; distributed bigint; total_shares bigint;
begin
 select * into b from public.lab7_pools where id=p_pool for update;
 if not found or b.deleting_at is not null or auth.uid() is null or not public.lab7_is_member(b.group_id) or not public.lab7_can(b.group_id,'finance') then raise exception 'Operação não autorizada.'; end if;
 if p_reason is null or length(btrim(p_reason)) not between 5 and 300 then raise exception 'Informe motivo da anulação.'; end if;
 select * into e from public.lab763_award_entries where id=p_entry and pool_id=b.id for update;
 if not found or e.voided_at is not null or e.proof_state='uploading' then raise exception 'Registro indisponível ou envio pendente.'; end if;
 if e.kind='received' then
  select * into a from public.lab763_award_accounts where pool_id=b.id;
  select coalesce(sum(x.amount_cents) filter(where x.kind='received'),0)-e.amount_cents,coalesce(sum(x.amount_cents) filter(where x.kind='distributed'),0) into received,distributed from public.lab763_award_entries x where x.pool_id=b.id and x.voided_at is null;
  select sum((v->>'shares')::bigint) into total_shares from jsonb_array_elements(a.shares_snapshot) v;
  if distributed>received or exists(select 1 from jsonb_array_elements(a.shares_snapshot) v where coalesce((select sum(x.amount_cents) from public.lab763_award_entries x where x.pool_id=b.id and x.kind='distributed' and x.user_id=(v->>'user_id')::uuid and x.voided_at is null),0)>floor(received::numeric*(v->>'shares')::bigint/total_shares)) then raise exception 'Anulação deixaria distribuições superiores ao saldo recebido.'; end if;
 end if;
 update public.lab763_award_entries set voided_at=now(),void_reason=btrim(p_reason) where id=e.id;
 insert into public.lab7_events(group_id,actor_id,action,subject_id) values(e.group_id,auth.uid(),'registro_premio_anulado',e.id);
end $$;
drop policy if exists lab763_award_upload on storage.objects;
create policy lab763_award_upload on storage.objects for insert to authenticated with check(bucket_id='lab7-pix-private' and public.lab763_can_upload(name));
drop policy if exists lab763_award_download on storage.objects;
create policy lab763_award_download on storage.objects for select to authenticated using(bucket_id='lab7-pix-private' and public.lab763_can_download(name));
drop policy if exists lab7_pix_guard_insert on storage.objects;
create policy lab7_pix_guard_insert on storage.objects as restrictive for insert to authenticated with check(case when bucket_id='lab7-pix-private' then auth.uid() is not null and (public.lab7_can_upload(name) or public.lab76_can_upload(name) or public.lab763_can_upload(name)) else true end);
drop policy if exists lab7_pix_guard_read on storage.objects;
create policy lab7_pix_guard_read on storage.objects as restrictive for select to authenticated using(case when bucket_id='lab7-pix-private' then auth.uid() is not null and (public.lab7_can_download(name) or public.lab76_can_download(name) or public.lab763_can_download(name) or public.lab7_can_delete_pool_file(name)) else true end);
create or replace function public.lab7_pool_delete_preview(p_pool uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare b public.lab7_pools%rowtype; s jsonb;
begin
 select * into b from public.lab7_pools where id=p_pool;
 if not found or auth.uid() is null or not public.lab7_is_owner(b.group_id) or not public.lab7_is_member(b.group_id) then raise exception 'Somente o proprietário do grupo pode excluir este bolão.'; end if;
 select jsonb_build_object('id',b.id,'name',b.name,'games',jsonb_array_length(b.games),'deleting',b.deleting_at is not null,
 'allocations',(select count(*) from public.lab7_allocations where pool_id=b.id),
 'payments',(select count(*) from public.lab7_payments where pool_id=b.id),
 'confirmed',(select count(*) from public.lab7_payments where pool_id=b.id and status='confirmed'),
 'uploading',(select count(*) from public.lab7_payments where pool_id=b.id and status='uploading')+(select count(*) from public.lab76_expenses where pool_id=b.id and proof_state='uploading')+(select count(*) from public.lab763_award_entries where pool_id=b.id and proof_state='uploading'),
 'expenses',(select count(*) from public.lab76_expenses where pool_id=b.id),
 'award_entries',(select count(*) from public.lab763_award_entries where pool_id=b.id),
 'views',(select count(*) from public.lab7_pool_views where pool_id=b.id),
 'files',(select count(*) from storage.objects where bucket_id='lab7-pix-private' and name like b.group_id::text||'/'||b.id::text||'/%'),
 'revision',md5(coalesce((select jsonb_agg(to_jsonb(a) order by a.user_id)::text from public.lab7_allocations a where a.pool_id=b.id),'[]')||
 coalesce((select jsonb_agg(to_jsonb(p) order by p.id)::text from public.lab7_payments p where p.pool_id=b.id),'[]')||
 coalesce((select jsonb_agg(to_jsonb(v) order by v.user_id)::text from public.lab7_pool_views v where v.pool_id=b.id),'[]')||
 coalesce((select jsonb_agg(to_jsonb(e) order by e.id)::text from public.lab76_expenses e where e.pool_id=b.id),'[]')||coalesce(b.reference_price_cents::text,'')||coalesce((select jsonb_agg(to_jsonb(z) order by z.id)::text from public.lab763_award_entries z where z.pool_id=b.id),'[]')||coalesce((select to_jsonb(x)::text from public.lab763_award_accounts x where x.pool_id=b.id),'')))
 into s;return s;
end $$;
revoke all on function public.lab763_award_summary(uuid),public.lab763_create_entry(uuid,text,uuid,bigint,date,text),public.lab763_can_upload(text),public.lab763_can_download(text),public.lab763_finalize_proof(uuid),public.lab763_cancel_proof(uuid),public.lab763_void_entry(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.lab763_award_summary(uuid),public.lab763_create_entry(uuid,text,uuid,bigint,date,text),public.lab763_can_upload(text),public.lab763_can_download(text),public.lab763_finalize_proof(uuid),public.lab763_cancel_proof(uuid),public.lab763_void_entry(uuid,uuid,text) to authenticated;
commit;
