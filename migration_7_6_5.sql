-- Ciclo de vida dos grupos. Instalação não arquiva nem exclui grupos existentes.
begin;
alter table public.lab7_groups add column if not exists archived_at timestamptz;
alter table public.lab7_groups add column if not exists lifecycle_deleting boolean not null default false;
create table if not exists public.lab765_group_audit(
 id bigint generated always as identity primary key,
 group_id uuid not null, actor_id uuid not null, action text not null,
 counts jsonb not null default '{}'::jsonb, created_at timestamptz not null default now()
);
alter table public.lab765_group_audit enable row level security;
revoke all on public.lab765_group_audit from public,anon,authenticated;
grant select on public.lab765_group_audit to authenticated;
drop policy if exists lab765_own_audit on public.lab765_group_audit;
create policy lab765_own_audit on public.lab765_group_audit for select to authenticated using(actor_id=(select auth.uid()));

-- Lock the group for every child mutation; archiving and removal serialize against writers.
create or replace function public.lab765_guard() returns trigger language plpgsql security definer set search_path='' as $$
declare gid uuid; a timestamptz; d boolean;
begin
 if tg_op='DELETE' then gid:=old.group_id; else gid:=new.group_id; end if;
 if tg_op='UPDATE' and new.group_id is distinct from old.group_id then raise exception 'Grupo do registro não pode mudar.'; end if;
 select archived_at,lifecycle_deleting into a,d from public.lab7_groups where id=gid for share;
 if not found then raise exception 'Grupo indisponível.'; end if;
 if a is not null and not (d and tg_op='DELETE') then raise exception 'Grupo arquivado: somente consulta. Restaure antes de alterar.'; end if;
 if tg_op='DELETE' then return old; end if; return new;
end $$;
revoke all on function public.lab765_guard() from public,anon,authenticated;
do $$declare t text;begin
 foreach t in array array['lab7_members','lab7_invites','lab7_pools','lab7_allocations','lab7_payments','lab7_pool_views','lab7_events','lab7_permission_groups','lab76_expenses','lab763_award_accounts','lab763_award_entries'] loop
  if to_regclass('public.'||t) is not null then
   execute format('drop trigger if exists lab765_archive_guard on public.%I',t);
   execute format('create trigger lab765_archive_guard before insert or update or delete on public.%I for each row execute function public.lab765_guard()',t);
  end if;
 end loop;
end $$;
-- Protect Storage independently of old/new UI and of existing receipt permissions.
create or replace function public.lab765_storage_writable(p_path text) returns boolean language plpgsql volatile security definer set search_path='' as $$
declare a timestamptz;
begin
 select archived_at into a from public.lab7_groups where id::text=split_part(p_path,'/',1) and public.lab7_is_member(id) for share;
 return found and a is null;
end $$;
revoke all on function public.lab765_storage_writable(text) from public,anon,authenticated;
grant execute on function public.lab765_storage_writable(text) to authenticated;
drop policy if exists lab765_storage_insert on storage.objects;
create policy lab765_storage_insert on storage.objects as restrictive for insert to authenticated with check(case when bucket_id='lab7-pix-private' then public.lab765_storage_writable(name) else true end);
drop policy if exists lab765_storage_delete on storage.objects;
create policy lab765_storage_delete on storage.objects as restrictive for delete to authenticated using(case when bucket_id='lab7-pix-private' then public.lab765_storage_writable(name) else true end);

-- Read-only groups remain visible to existing authorized members; invitations cannot be redeemed while archived.
-- Existing claim_email_invites handles per-invite P0001 errors; the child guards abort the attempted join.
create or replace function public.lab765_preview(p_group uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare g public.lab7_groups%rowtype; c jsonb; t text; n bigint; rows_json jsonb; blocked boolean; uploading bigint;
begin
 select * into g from public.lab7_groups where id=p_group for share;
 if not found or auth.uid() is null or g.owner_id is distinct from auth.uid() or not public.lab7_is_member(p_group) then raise exception 'Somente o proprietário ativo pode gerenciar este grupo.'; end if;
 c:='{}';
 foreach t in array array['lab7_members','lab7_invites','lab7_pools','lab7_allocations','lab7_payments','lab7_pool_views','lab7_events','lab7_permission_groups','lab76_expenses','lab763_award_accounts','lab763_award_entries'] loop
  n:=0;
  if to_regclass('public.'||t) is not null then
   execute format('select count(*) from public.%I where group_id=$1',t) into n using p_group;
  end if;
  c:=c||jsonb_build_object(t,n);
 end loop;
 c:=c||jsonb_build_object('files',(select count(*) from storage.objects where bucket_id='lab7-pix-private' and name like p_group::text||'/%'),
 'games',(select coalesce(sum(jsonb_array_length(games)),0) from public.lab7_pools where group_id=p_group),
 'financial_events',(select count(*) from public.lab7_events where group_id=p_group and (action='cotas_atualizadas' or action like 'pix_%' or action='registro_pix_criado' or action like '%despesa%' or action like '%premio%')),
 'pending_pool',(select count(*) from public.lab7_pools where group_id=p_group and deleting_at is not null));
 uploading:=(select count(*) from public.lab7_payments where group_id=p_group and status in ('uploading','submitted'));
 if to_regclass('public.lab76_expenses') is not null then
  execute 'select count(*) from public.lab76_expenses where group_id=$1 and proof_state=''uploading''' into n using p_group; uploading:=uploading+n;
 end if;
 if to_regclass('public.lab763_award_entries') is not null then
  execute 'select count(*) from public.lab763_award_entries where group_id=$1 and proof_state=''uploading''' into n using p_group; uploading:=uploading+n;
 end if;
 c:=c||jsonb_build_object('pending_uploads',uploading);
 blocked:=(c->>'lab7_allocations')::bigint+(c->>'lab7_payments')::bigint+(c->>'lab76_expenses')::bigint+(c->>'lab763_award_accounts')::bigint+(c->>'lab763_award_entries')::bigint+(c->>'files')::bigint+(c->>'financial_events')::bigint>0;
 -- Archive only after completing in-flight work; archival preserves all financial history.
 return jsonb_build_object('id',g.id,'name',g.name,'archived_at',g.archived_at,'counts',c,
 'can_archive',g.archived_at is null and uploading=0 and (c->>'pending_pool')::bigint=0,
 'can_delete',g.archived_at is not null and not blocked and (c->>'pending_pool')::bigint=0,
 'has_financial_history',blocked);
end $$;
create or replace function public.lab765_set_archive(p_group uuid,p_archive boolean,p_expected jsonb) returns void language plpgsql security definer set search_path='' as $$
declare s jsonb;
begin
 perform 1 from public.lab7_groups where id=p_group for update;
 s:=public.lab765_preview(p_group);
 if s is distinct from p_expected then raise exception 'Grupo alterado. Atualize a confirmação.'; end if;
 if p_archive is null then raise exception 'Ação inválida.'; end if;
 if p_archive and not (s->>'can_archive')::boolean then raise exception 'Finalize pagamentos em conferência, envios ou exclusões pendentes antes de arquivar.'; end if;
 if not p_archive and s->>'archived_at' is null then raise exception 'Grupo já está ativo.'; end if;
 update public.lab7_groups set archived_at=case when p_archive then now() else null end where id=p_group;
 insert into public.lab765_group_audit(group_id,actor_id,action,counts) values(p_group,auth.uid(),case when p_archive then 'grupo_arquivado' else 'grupo_restaurado' end,s->'counts');
end $$;
-- Export only eligible, already archived groups. No invitation tokens or private payment files.
create or replace function public.lab765_backup(p_group uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare s jsonb; data jsonb; t text; items jsonb;
begin
 s:=public.lab765_preview(p_group);
 if not (s->>'can_delete')::boolean then raise exception 'Backup de exclusão disponível apenas para grupos arquivados sem histórico financeiro.'; end if;
 data:=jsonb_build_object('format','MegaSena Lab group archival export 7.6.5','group',s,'exported_at',now());
 foreach t in array array['lab7_members','lab7_pools','lab7_pool_views','lab7_events','lab7_permission_groups','lab7_invites'] loop
  if t='lab7_invites' then
   select coalesce(jsonb_agg(jsonb_build_object('created_at',created_at,'expires_at',expires_at,'used_at',used_at,'revoked_at',revoked_at)),'[]'::jsonb) into items from public.lab7_invites where group_id=p_group;
  else
   execute format('select coalesce(jsonb_agg(to_jsonb(x)),''[]''::jsonb) from public.%I x where group_id=$1',t) into items using p_group;
  end if;
  data:=data||jsonb_build_object(t,items);
 end loop;
 return data;
end $$;
-- In one transaction, remove only nonfinancial records; refuse unknown FK dependencies rather than cascade them silently.
create or replace function public.lab765_delete(p_group uuid,p_name text,p_expected jsonb) returns void language plpgsql security definer set search_path='' as $$
declare s jsonb;
begin
 perform 1 from public.lab7_groups where id=p_group for update;
 s:=public.lab765_preview(p_group);
 if not (s->>'can_delete')::boolean then raise exception 'Exclusão não permitida: arquive primeiro e preserve grupos com histórico financeiro ou comprovantes.'; end if;
 if p_name is distinct from s->>'name' or p_expected is distinct from s then raise exception 'Nome ou resumo alterado. Atualize e confirme novamente.'; end if;
 update public.lab7_groups set lifecycle_deleting=true where id=p_group;
 delete from public.lab7_pool_views where group_id=p_group;
 delete from public.lab7_pools where group_id=p_group;
 delete from public.lab7_invites where group_id=p_group;
 delete from public.lab7_members where group_id=p_group;
 delete from public.lab7_permission_groups where group_id=p_group;
 delete from public.lab7_events where group_id=p_group;
 delete from public.lab7_groups where id=p_group;
 insert into public.lab765_group_audit(group_id,actor_id,action,counts) values(p_group,auth.uid(),'grupo_excluido',s->'counts');
end $$;
revoke all on function public.lab765_preview(uuid),public.lab765_set_archive(uuid,boolean,jsonb),public.lab765_backup(uuid),public.lab765_delete(uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.lab765_preview(uuid),public.lab765_set_archive(uuid,boolean,jsonb),public.lab765_backup(uuid),public.lab765_delete(uuid,text,jsonb) to authenticated;
commit;
