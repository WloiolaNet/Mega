-- Exclusão explícita de um bolão pelo proprietário. Não executa exclusões na migração.
begin;
alter table public.lab7_pools add column if not exists deleting_at timestamptz;
-- The guard takes a shared lock on the parent, serializing child mutations with delete preparation.
create or replace function public.lab7_guard_pool_active() returns trigger language plpgsql security definer set search_path='' as $$
declare d timestamptz;
begin
 select deleting_at into d from public.lab7_pools where id=new.pool_id and group_id=new.group_id for key share;
 if not found or d is not null then raise exception 'Bolão indisponível ou em exclusão.'; end if;
 return new;
end $$;
revoke all on function public.lab7_guard_pool_active() from public,anon,authenticated;
do $$declare t text;begin
 foreach t in array array['lab7_allocations','lab7_payments','lab7_pool_views'] loop
  execute format('drop trigger if exists lab7_pool_active_guard on public.%I',t);
  execute format('create trigger lab7_pool_active_guard before insert or update on public.%I for each row execute function public.lab7_guard_pool_active()',t);
 end loop;
end $$;

-- Only the owner can see a pool being deleted; existing membership and financial policies still apply.
create or replace function public.lab7_pool_visible(p_pool uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.lab7_pools p where p.id=p_pool and public.lab7_is_member(p.group_id) and (p.deleting_at is null or public.lab7_is_owner(p.group_id)))
$$;
revoke all on function public.lab7_pool_visible(uuid) from public,anon,authenticated;
grant execute on function public.lab7_pool_visible(uuid) to authenticated;
drop policy if exists lab7_pools_read on public.lab7_pools;
create policy lab7_pools_read on public.lab7_pools for select to authenticated using(public.lab7_is_member(group_id) and (deleting_at is null or public.lab7_is_owner(group_id)));
do $$declare t text;begin
 foreach t in array array['lab7_allocations','lab7_payments','lab7_pool_views'] loop
  execute format('drop policy if exists lab7_delete_read_guard on public.%I',t);
  execute format('create policy lab7_delete_read_guard on public.%I as restrictive for select to authenticated using(public.lab7_pool_visible(pool_id))',t);
 end loop;
end $$;

-- Storage API checks this function during inserts. Lock the parent until the metadata transaction completes.
create or replace function public.lab7_can_upload(p_path text) returns boolean language plpgsql volatile security definer set search_path='' as $$
declare p public.lab7_payments%rowtype; d timestamptz;
begin
 select * into p from public.lab7_payments where receipt_path=p_path;
 if not found or auth.uid() is null or p.status<>'uploading' or not (public.lab7_can(p.group_id,'finance') or (p.user_id=auth.uid() and public.lab7_can(p.group_id,'receipt'))) or not exists(select 1 from public.lab7_members m where m.group_id=p.group_id and m.user_id=p.user_id and m.active) then return false; end if;
 select deleting_at into d from public.lab7_pools where id=p.pool_id and group_id=p.group_id for key share;
 return found and d is null;
end $$;
create or replace function public.lab7_can_download(p_path text) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.lab7_payments p join public.lab7_pools b on b.id=p.pool_id and b.group_id=p.group_id
 where p.receipt_path=p_path and b.deleting_at is null and public.lab7_is_member(p.group_id) and p.status in ('submitted','confirmed','rejected')
 and (p.user_id=(select auth.uid()) or public.lab7_can(p.group_id,'finance')))
$$;

-- Scope even orphaned files to the exact immutable group/pool prefix, never the whole bucket.
create or replace function public.lab7_can_delete_pool_file(p_path text) returns boolean language sql stable security definer set search_path='' as $$
 select auth.uid() is not null and exists(select 1 from public.lab7_pools p where p.deleting_at is not null
 and p_path like p.group_id::text||'/'||p.id::text||'/%' and public.lab7_is_owner(p.group_id) and public.lab7_is_member(p.group_id))
$$;
revoke all on function public.lab7_can_delete_pool_file(text) from public,anon,authenticated;
grant execute on function public.lab7_can_delete_pool_file(text) to authenticated;
drop policy if exists lab7_pix_delete_pending on storage.objects;
create policy lab7_pix_delete_pending on storage.objects for delete to authenticated using(bucket_id='lab7-pix-private' and public.lab7_can_delete_pool_file(name));
drop policy if exists lab7_pix_delete_read on storage.objects;
create policy lab7_pix_delete_read on storage.objects for select to authenticated using(bucket_id='lab7-pix-private' and public.lab7_can_delete_pool_file(name));
drop policy if exists lab7_pix_guard_delete on storage.objects;
create policy lab7_pix_guard_delete on storage.objects as restrictive for delete to public using(case when bucket_id='lab7-pix-private' then auth.uid() is not null and public.lab7_can_delete_pool_file(name) else true end);
drop policy if exists lab7_pix_guard_read on storage.objects;
create policy lab7_pix_guard_read on storage.objects as restrictive for select to authenticated using(case when bucket_id='lab7-pix-private' then auth.uid() is not null and (public.lab7_can_download(name) or public.lab7_can_delete_pool_file(name)) else true end);
-- Anon insert/read guards and no-update guard from 7.0 remain intact.

create or replace function public.lab7_pool_delete_preview(p_pool uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare b public.lab7_pools%rowtype; s jsonb;
begin
 select * into b from public.lab7_pools where id=p_pool;
 if not found or auth.uid() is null or not public.lab7_is_owner(b.group_id) or not public.lab7_is_member(b.group_id) then raise exception 'Somente o proprietário do grupo pode excluir este bolão.'; end if;
 select jsonb_build_object('id',b.id,'name',b.name,'games',jsonb_array_length(b.games),'deleting',b.deleting_at is not null,
 'allocations',(select count(*) from public.lab7_allocations where pool_id=b.id),
 'payments',(select count(*) from public.lab7_payments where pool_id=b.id),
 'confirmed',(select count(*) from public.lab7_payments where pool_id=b.id and status='confirmed'),
 'uploading',(select count(*) from public.lab7_payments where pool_id=b.id and status='uploading'),
 'views',(select count(*) from public.lab7_pool_views where pool_id=b.id),
 'files',(select count(*) from storage.objects where bucket_id='lab7-pix-private' and name like b.group_id::text||'/'||b.id::text||'/%'),
 -- Changes in payment state, allocations, or views invalidate the initial confirmation.
 'revision',md5(coalesce((select jsonb_agg(to_jsonb(a) order by a.user_id)::text from public.lab7_allocations a where a.pool_id=b.id),'[]')||
 coalesce((select jsonb_agg(to_jsonb(p) order by p.id)::text from public.lab7_payments p where p.pool_id=b.id),'[]')||
 coalesce((select jsonb_agg(to_jsonb(v) order by v.user_id)::text from public.lab7_pool_views v where v.pool_id=b.id),'[]')))
 into s;
 return s;
end $$;
create or replace function public.lab7_pool_delete_begin(p_pool uuid,p_confirmation text,p_expected jsonb) returns void language plpgsql security definer set search_path='' as $$
declare b public.lab7_pools%rowtype; s jsonb;
begin
 select * into b from public.lab7_pools where id=p_pool for update;
 if not found or auth.uid() is null or not public.lab7_is_owner(b.group_id) or not public.lab7_is_member(b.group_id) then raise exception 'Somente o proprietário do grupo pode excluir este bolão.'; end if;
 if p_confirmation is distinct from 'EXCLUIR' then raise exception 'Confirmação inválida.'; end if;
 s:=public.lab7_pool_delete_preview(p_pool);
 if b.deleting_at is not null then return; end if;
 if p_expected is distinct from s then raise exception 'Os registros mudaram. Abra novamente a confirmação antes de excluir.'; end if;
 if (s->>'uploading')::integer>0 then raise exception 'Existem envios incompletos. Finalize ou cancele esses envios antes da exclusão.'; end if;
 update public.lab7_pools set deleting_at=now() where id=b.id;
 insert into public.lab7_events(group_id,actor_id,action,subject_id) values(b.group_id,auth.uid(),'bolao_exclusao_iniciada',b.id);
end $$;
create or replace function public.lab7_pool_delete_files(p_pool uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare b public.lab7_pools%rowtype;
begin
 select * into b from public.lab7_pools where id=p_pool;
 if not found or b.deleting_at is null or auth.uid() is null or not public.lab7_is_owner(b.group_id) or not public.lab7_is_member(b.group_id) then raise exception 'Exclusão não autorizada.'; end if;
 return coalesce((select jsonb_agg(o.name order by o.name) from (select name from storage.objects where bucket_id='lab7-pix-private' and name like b.group_id::text||'/'||b.id::text||'/%' order by name limit 100) o),'[]'::jsonb);
end $$;
create or replace function public.lab7_pool_delete_finish(p_pool uuid) returns void language plpgsql security definer set search_path='' as $$
declare b public.lab7_pools%rowtype;
begin
 select * into b from public.lab7_pools where id=p_pool for update;
 if not found or b.deleting_at is null or auth.uid() is null or not public.lab7_is_owner(b.group_id) or not public.lab7_is_member(b.group_id) then raise exception 'Exclusão não autorizada.'; end if;
 if exists(select 1 from storage.objects where bucket_id='lab7-pix-private' and name like b.group_id::text||'/'||b.id::text||'/%') then raise exception 'Ainda existem comprovantes no Storage. Retome a exclusão.'; end if;
 delete from public.lab7_pool_views where pool_id=b.id;
 delete from public.lab7_payments where pool_id=b.id;
 delete from public.lab7_allocations where pool_id=b.id;
 delete from public.lab7_pools where id=b.id;
 insert into public.lab7_events(group_id,actor_id,action,subject_id) values(b.group_id,auth.uid(),'bolao_excluido',b.id);
end $$;
revoke all on function public.lab7_pool_delete_preview(uuid),public.lab7_pool_delete_begin(uuid,text,jsonb),public.lab7_pool_delete_files(uuid),public.lab7_pool_delete_finish(uuid) from public,anon,authenticated;
grant execute on function public.lab7_pool_delete_preview(uuid),public.lab7_pool_delete_begin(uuid,text,jsonb),public.lab7_pool_delete_files(uuid),public.lab7_pool_delete_finish(uuid) to authenticated;

-- Prevent an idempotent republication from selecting a pool whose deletion is unfinished.
create or replace function public.lab7_publish_saved(p_group uuid,p_record uuid,p_name text,p_kind text,p_target integer,p_games jsonb)
returns uuid language plpgsql security definer set search_path='' as $$
declare old public.lab7_pools%rowtype; pid uuid;
begin
 if p_record is null or not public.lab7_can(p_group,'publish') then raise exception 'Publicação não autorizada'; end if;
 perform 1 from public.lab7_groups where id=p_group for update;
 select * into old from public.lab7_pools where group_id=p_group and source_record_id=p_record;
 if found then
  if old.deleting_at is not null then raise exception 'O bolão anterior está em exclusão. Finalize a exclusão antes de republicar esta carteira.'; end if;
  if old.name=btrim(p_name) and old.kind=p_kind and old.target=p_target and old.games=p_games then return old.id; end if;
  raise exception 'Esta carteira já foi publicada neste grupo com outros dados';
 end if;
 pid:=public.lab7_create_pool(p_group,p_name,p_kind,p_target,p_games);
 update public.lab7_pools set source_record_id=p_record where id=pid;
 return pid;
end $$;
commit;
