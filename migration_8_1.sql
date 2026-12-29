-- 8.1: drafts are separate from published pools. Install without changing existing data.
begin;
alter table public.lab7_pools add column if not exists lab81_closed_at timestamptz;
alter table public.lab7_pools add column if not exists lab81_archived_at timestamptz;
alter table public.lab7_pools add column if not exists lab81_revision integer not null default 1;
alter table public.lab7_pools add column if not exists lab81_result_revision integer;
alter table public.lab7_pools add column if not exists lab81_result_contest integer;
create table if not exists public.lab81_drafts(
 id uuid primary key, group_id uuid not null references public.lab7_groups(id) on delete cascade,
 name text not null check(length(btrim(name)) between 1 and 100),
 kind text not null check(kind in ('virada','all')),
 target integer not null check(target between 1 and 100000),
 games jsonb not null check(jsonb_typeof(games)='array' and jsonb_array_length(games) between 1 and 200 and octet_length(games::text)<50000),
 reference_price_cents bigint check(reference_price_cents between 1 and 100000),
 source_record_id uuid, revision integer not null default 1,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 published_at timestamptz, published_pool uuid, discarded_at timestamptz
);
create index if not exists lab81_draft_group on public.lab81_drafts(group_id,updated_at desc);
alter table public.lab81_drafts enable row level security;
revoke all on public.lab81_drafts from public,anon,authenticated;
grant select on public.lab81_drafts to authenticated;
drop policy if exists lab81_publishers_read on public.lab81_drafts;
create policy lab81_publishers_read on public.lab81_drafts for select to authenticated
 using(public.lab7_is_member(group_id) and public.lab7_can(group_id,'publish'));
-- Canonicalize distinct numbers per game; duplicate complete games are refused in new drafts.
create or replace function public.lab81_normalize(p_games jsonb) returns jsonb
language plpgsql immutable set search_path='' as $$
declare g jsonb; n jsonb; norm jsonb; rows jsonb:='[]';
begin
 if jsonb_typeof(p_games) is distinct from 'array' then raise exception 'Informe os jogos.'; end if;
 if jsonb_array_length(p_games) not between 1 and 200 then raise exception 'Informe de 1 a 200 jogos.'; end if;
 for g in select value from jsonb_array_elements(p_games) loop
  if jsonb_typeof(g) is distinct from 'array' then raise exception 'Jogo inválido.'; end if;
  if jsonb_array_length(g) not between 6 and 20 then raise exception 'Cada jogo precisa de 6 a 20 dezenas.'; end if;
  for n in select value from jsonb_array_elements(g) loop
   if jsonb_typeof(n) is distinct from 'number' or n::text !~ '^[0-9]+$' or (n::text)::numeric not between 1 and 60 then raise exception 'Dezena inválida.'; end if;
  end loop;
  if (select count(distinct value) from jsonb_array_elements(g))<>jsonb_array_length(g) then raise exception 'Dezenas duplicadas no jogo.'; end if;
  select jsonb_agg(value order by (value::text)::integer) into norm from jsonb_array_elements(g);
  if rows @> jsonb_build_array(norm) and exists(select 1 from jsonb_array_elements(rows) x where x.value=norm) then raise exception 'Há jogos integralmente duplicados. Remova a repetição.'; end if;
  rows:=rows || jsonb_build_array(norm);
 end loop;
 return rows;
end $$;
-- Lock and verify group authorization for every new write, including optional group archival.
create or replace function public.lab81_group_write(p_group uuid,p_action text) returns void
language plpgsql security definer set search_path='' as $$
declare g jsonb;
begin
 select to_jsonb(x) into g from public.lab7_groups x where id=p_group for update;
 if not found or auth.uid() is null or not public.lab7_is_member(p_group) or not public.lab7_can(p_group,p_action)
 or g->>'archived_at' is not null or coalesce((g->>'lifecycle_deleting')::boolean,false) then raise exception 'Grupo indisponível ou operação não autorizada.'; end if;
end $$;
create or replace function public.lab81_save_draft(p_id uuid,p_group uuid,p_revision integer,p_name text,p_kind text,p_target integer,p_games jsonb,p_price bigint,p_source uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare d public.lab81_drafts%rowtype; normalized jsonb;
begin
 perform public.lab81_group_write(p_group,'publish');
 if p_id is null or p_revision is null or p_revision<0 or p_name is null or length(btrim(p_name)) not between 1 and 100 or p_kind is null or p_kind not in ('virada','all') or p_target is null or p_target not between 1 and 100000 then raise exception 'Dados do bolão inválidos.'; end if;
 normalized:=public.lab81_normalize(p_games);
 select * into d from public.lab81_drafts where id=p_id and group_id=p_group for update;
 if found then
  if d.published_at is not null or d.discarded_at is not null then raise exception 'Rascunho já finalizado.'; end if;
  if d.revision<>p_revision then raise exception 'Rascunho alterado em outra sessão. Atualize antes de editar.'; end if;
  if not public.lab7_can(p_group,'finance') then p_price:=d.reference_price_cents; end if;
  update public.lab81_drafts set name=btrim(p_name),kind=p_kind,target=p_target,games=normalized,reference_price_cents=p_price,source_record_id=p_source,revision=revision+1,updated_at=now() where id=d.id returning * into d;
 else
  if p_revision<>0 then raise exception 'Rascunho indisponível.'; end if;
  if not public.lab7_can(p_group,'finance') then p_price:=null; end if;
  insert into public.lab81_drafts(id,group_id,name,kind,target,games,reference_price_cents,source_record_id)
   values(p_id,p_group,btrim(p_name),p_kind,p_target,normalized,p_price,p_source) returning * into d;
 end if;
 return to_jsonb(d);
end $$;
create or replace function public.lab81_discard_draft(p_group uuid,p_id uuid,p_revision integer) returns void
language plpgsql security definer set search_path='' as $$
begin
 perform public.lab81_group_write(p_group,'publish');
 update public.lab81_drafts set discarded_at=now(),revision=revision+1,updated_at=now()
 where group_id=p_group and id=p_id and revision=p_revision and published_at is null and discarded_at is null;
 if not found then raise exception 'Rascunho alterado ou indisponível.'; end if;
end $$;
create or replace function public.lab81_publish(p_group uuid,p_id uuid,p_revision integer) returns uuid
language plpgsql security definer set search_path='' as $$
declare d public.lab81_drafts%rowtype; pid uuid; signature jsonb;
begin
 perform public.lab81_group_write(p_group,'publish');
 select * into d from public.lab81_drafts where group_id=p_group and id=p_id for update;
 if not found or d.discarded_at is not null then raise exception 'Rascunho indisponível.'; end if;
 if d.published_at is not null then
  if exists(select 1 from public.lab7_pools p where p.id=d.published_pool and p.group_id=p_group and p.deleting_at is null) then return d.published_pool; end if;
  raise exception 'O rascunho já foi publicado. Crie um novo rascunho.';
 end if;
 if p_revision is distinct from d.revision then raise exception 'Rascunho alterado. Atualize antes de publicar.'; end if;
 select jsonb_agg(value order by value) into signature from jsonb_array_elements(d.games);
 -- compare normalized game sets, including reordered games/numbers in old published records.
 if exists(select 1 from public.lab7_pools p where p.group_id=p_group and p.kind=d.kind and p.target=d.target and
  (select jsonb_agg(z.game order by z.game) from
    (select (select jsonb_agg(n.value order by (n.value::text)::integer) from jsonb_array_elements(g.value) n) as game from jsonb_array_elements(p.games) g) z)=signature)
 then raise exception 'Este grupo já tem uma carteira idêntica para este concurso. Consulte o bolão publicado.'; end if;
 if d.reference_price_cents is not null and not public.lab7_can(p_group,'finance') then raise exception 'A referência foi cadastrada pela gestão financeira. Solicite a publicação por um administrador autorizado.'; end if;
 if d.source_record_id is null then
  pid:=public.lab7_create_pool(p_group,d.name,d.kind,d.target,d.games);
 else
  pid:=public.lab7_publish_saved(p_group,d.source_record_id,d.name,d.kind,d.target,d.games);
 end if;
 if d.reference_price_cents is not null then perform public.lab76_set_price(pid,d.reference_price_cents); end if;
 update public.lab81_drafts set published_at=now(),published_pool=pid,updated_at=now() where id=d.id;
 return pid;
end $$;
-- Name only after publication: never replace games/contest or move financial records to a different pool.
create or replace function public.lab81_rename(p_group uuid,p_pool uuid,p_revision integer,p_name text) returns void
language plpgsql security definer set search_path='' as $$
begin
 perform public.lab81_group_write(p_group,'publish');
 if p_name is null or length(btrim(p_name)) not between 1 and 100 then raise exception 'Nome inválido.'; end if;
 update public.lab7_pools set name=btrim(p_name),lab81_revision=lab81_revision+1 where id=p_pool and group_id=p_group and lab81_revision=p_revision and deleting_at is null and lab81_closed_at is null;
 if not found then raise exception 'Bolão alterado, encerrado ou indisponível.'; end if;
 insert into public.lab7_events(group_id,actor_id,action,subject_id) values(p_group,auth.uid(),'bolao_renomeado',p_pool);
end $$;
-- A closed pool is read-only for financial records even through older clients.
create or replace function public.lab81_guard_pool() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if old.lab81_closed_at is not null and
 (to_jsonb(old)-array['lab81_closed_at','lab81_archived_at','lab81_revision','lab81_result_contest','lab81_result_revision']) is distinct from
 (to_jsonb(new)-array['lab81_closed_at','lab81_archived_at','lab81_revision','lab81_result_contest','lab81_result_revision'])
 then raise exception 'Bolão encerrado. Reabra antes de alterar ou excluir.'; end if;
 return new;
end $$;
drop trigger if exists lab81_pool_guard on public.lab7_pools;
create trigger lab81_pool_guard before update on public.lab7_pools for each row execute function public.lab81_guard_pool();
create or replace function public.lab81_guard_finance() returns trigger language plpgsql security definer set search_path='' as $$
declare p uuid; g uuid; closed timestamptz;
begin
 if tg_op='DELETE' then p:=old.pool_id;g:=old.group_id;else p:=new.pool_id;g:=new.group_id;end if;
 select lab81_closed_at into closed from public.lab7_pools where id=p and group_id=g for share;
 if closed is not null then raise exception 'Bolão encerrado. Reabra para alterar registros financeiros.'; end if;
 if tg_op='DELETE' then return old; end if; return new;
end $$;
do $$declare t text;begin
 foreach t in array array['lab7_allocations','lab7_payments','lab76_expenses','lab763_award_accounts','lab763_award_entries'] loop
  if to_regclass('public.'||t) is not null then
   execute format('drop trigger if exists lab81_finance_guard on public.%I',t);
   execute format('create trigger lab81_finance_guard before insert or update or delete on public.%I for each row execute function public.lab81_guard_finance()',t);
  end if;
 end loop;
end $$;
-- An active draft must be resolved before group deletion, rather than silently cascaded.
create or replace function public.lab81_guard_group_delete() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if exists(select 1 from public.lab81_drafts where group_id=old.id and published_at is null and discarded_at is null) then raise exception 'Há rascunhos em aberto. Restaure o grupo e descarte ou publique antes de excluir.'; end if;
 return old;
end $$;
drop trigger if exists lab81_group_delete_guard on public.lab7_groups;
create trigger lab81_group_delete_guard before delete on public.lab7_groups for each row execute function public.lab81_guard_group_delete();
revoke all on function public.lab81_guard_group_delete() from public,anon,authenticated;
-- No deletion on close or archive. Close only after result, no unpaid quotas, pending receipts or unsettled recorded awards.
create or replace function public.lab81_transition(p_group uuid,p_pool uuid,p_revision integer,p_action text) returns void
language plpgsql security definer set search_path='' as $$
declare p public.lab7_pools%rowtype; rc integer; rr integer; pend bigint; remaining bigint;
begin
 perform public.lab81_group_write(p_group,'publish');
 if not public.lab7_is_owner(p_group) then raise exception 'Somente o proprietário pode encerrar, arquivar ou reabrir.'; end if;
 select * into p from public.lab7_pools where id=p_pool and group_id=p_group for update;
 if not found or p.deleting_at is not null or p.lab81_revision is distinct from p_revision then raise exception 'Bolão alterado ou indisponível. Atualize.'; end if;
 if p_action='close' and p.lab81_closed_at is null then
  if to_regclass('public.lab75_results') is null then raise exception 'Base central de resultados indisponível.'; end if;
  execute 'select contest,revision from public.lab75_results where (($1=''virada'' and virada_year=$2) or ($1=''all'' and contest=$2)) and draw_date <= (now() at time zone ''America/Sao_Paulo'')::date for share' into rc,rr using p.kind,p.target;
  if rc is null then raise exception 'Publique o resultado do concurso na base central antes de encerrar.'; end if;
  if exists(select 1 from public.lab7_payments where pool_id=p.id and status in ('uploading','submitted')) then raise exception 'Há pagamentos em envio ou conferência.'; end if;
  if exists(select 1 from public.lab7_allocations a where a.pool_id=p.id and a.due_cents>(select coalesce(sum(amount_cents),0) from public.lab7_payments where pool_id=a.pool_id and user_id=a.user_id and status='confirmed')) then raise exception 'Há cotas com saldo a pagar. Resolva as pendências antes de encerrar.'; end if;
  if to_regclass('public.lab76_expenses') is not null then
   execute 'select count(*) from public.lab76_expenses where pool_id=$1 and proof_state=''uploading'' and voided_at is null' into pend using p.id;
   if pend>0 then raise exception 'Há comprovantes de despesas em envio.'; end if;
  end if;
  if to_regclass('public.lab763_award_entries') is not null then
   execute 'select count(*) from public.lab763_award_entries where pool_id=$1 and proof_state=''uploading'' and voided_at is null' into pend using p.id;
   if pend>0 then raise exception 'Há comprovantes de premiação em envio.'; end if;
   -- Each beneficiary must have received its integer-cent entitlement; residual rounding may remain.
   execute 'select count(*) from public.lab763_award_accounts a cross join lateral jsonb_array_elements(a.shares_snapshot) x where a.pool_id=$1 and floor((select coalesce(sum(e.amount_cents),0) from public.lab763_award_entries e where e.pool_id=a.pool_id and e.kind=''received'' and e.voided_at is null)::numeric*(x->>''shares'')::bigint/nullif((select sum((v->>''shares'')::bigint) from jsonb_array_elements(a.shares_snapshot) v),0)) > (select coalesce(sum(e.amount_cents),0) from public.lab763_award_entries e where e.pool_id=a.pool_id and e.kind=''distributed'' and e.user_id=(x->>''user_id'')::uuid and e.voided_at is null)' into remaining using p.id;
   if remaining>0 then raise exception 'Há valores de premiação registrados pendentes de distribuição.'; end if;
   execute 'select count(*) from public.lab763_award_accounts where pool_id=$1 and (contest<>$2 or result_revision<>$3)' into pend using p.id,rc,rr;
   if pend>0 then raise exception 'Resultado revisado após abertura do livro de premiação. Revise o registro antes de encerrar.'; end if;
  end if;
  update public.lab7_pools set lab81_closed_at=now(),lab81_revision=lab81_revision+1,lab81_result_contest=rc,lab81_result_revision=rr where id=p.id;
 elsif p_action='archive' and p.lab81_closed_at is not null and p.lab81_archived_at is null then
  update public.lab7_pools set lab81_archived_at=now(),lab81_revision=lab81_revision+1 where id=p.id;
 elsif p_action='restore' and p.lab81_archived_at is not null then
  update public.lab7_pools set lab81_archived_at=null,lab81_revision=lab81_revision+1 where id=p.id;
 elsif p_action='reopen' and p.lab81_closed_at is not null and p.lab81_archived_at is null then
  update public.lab7_pools set lab81_closed_at=null,lab81_revision=lab81_revision+1,lab81_result_contest=null,lab81_result_revision=null where id=p.id;
 else raise exception 'Transição inválida.';
 end if;
 insert into public.lab7_events(group_id,actor_id,action,subject_id) values(p_group,auth.uid(),case p_action when 'close' then 'bolao_encerrado' when 'archive' then 'bolao_arquivado' when 'restore' then 'bolao_restaurado' else 'bolao_reaberto' end,p_pool);
end $$;
revoke all on function public.lab81_normalize(jsonb),public.lab81_group_write(uuid,text),public.lab81_guard_pool(),public.lab81_guard_finance() from public,anon,authenticated;
revoke all on function public.lab81_save_draft(uuid,uuid,integer,text,text,integer,jsonb,bigint,uuid),public.lab81_discard_draft(uuid,uuid,integer),public.lab81_publish(uuid,uuid,integer),public.lab81_rename(uuid,uuid,integer,text),public.lab81_transition(uuid,uuid,integer,text) from public,anon,authenticated;
grant execute on function public.lab81_save_draft(uuid,uuid,integer,text,text,integer,jsonb,bigint,uuid),public.lab81_discard_draft(uuid,uuid,integer),public.lab81_publish(uuid,uuid,integer),public.lab81_rename(uuid,uuid,integer,text),public.lab81_transition(uuid,uuid,integer,text) to authenticated;
commit;
