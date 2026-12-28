-- 7.1: grupos de permissões reutilizáveis, isolados por grupo privado.
-- Não modifica os poderes existentes; somente associa perfis padrão equivalentes.
begin;
create table if not exists public.lab7_permission_groups(
 id uuid primary key default gen_random_uuid(),
 group_id uuid not null references public.lab7_groups(id),
 name text not null check(length(btrim(name)) between 1 and 60),
 builtin_key text check(builtin_key in ('user','power','admin')),
 permissions text[] not null default '{}' check(array_position(permissions,null) is null and permissions <@ array['members','publish','finance','audit','receipt','ack']::text[]),
 menus text[] not null default '{}' check(array_position(menus,null) is null and menus <@ array['overview','dashboard','intelligence','generator','conference','mygames','budget','expert','models','groups','backtest','simulation','history','settings']::text[]),
 revision integer not null default 1 check(revision>0),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 unique(group_id,id),unique(group_id,builtin_key)
);
create unique index if not exists lab7_permission_groups_name on public.lab7_permission_groups(group_id,lower(name));
alter table public.lab7_members add column if not exists permission_group_id uuid;
do $$begin
 if not exists(select 1 from pg_constraint where conrelid='public.lab7_members'::regclass and conname='lab7_member_permission_group_fk') then
  alter table public.lab7_members add constraint lab7_member_permission_group_fk foreign key(group_id,permission_group_id) references public.lab7_permission_groups(group_id,id);
 end if;
end$$;
create index if not exists lab7_member_permission_group on public.lab7_members(group_id,permission_group_id) where permission_group_id is not null;
alter table public.lab7_permission_groups enable row level security;
revoke all on public.lab7_permission_groups from public,anon,authenticated;
grant select on public.lab7_permission_groups to authenticated;
drop policy if exists lab7_permission_groups_read on public.lab7_permission_groups;
create policy lab7_permission_groups_read on public.lab7_permission_groups for select to authenticated using(public.lab7_is_owner(group_id) and public.lab7_is_member(group_id));

-- Seed without granting anything: future invitees enter with the existing viewer default.
create or replace function public.lab7_seed_permission_groups(p_group uuid) returns void
language sql security definer set search_path='' as $$
 insert into public.lab7_permission_groups(group_id,name,builtin_key,permissions,menus)
 values
 (p_group,'User','user','{}','{}'),
 (p_group,'Power User','power',array['receipt','ack'],'{}'),
 (p_group,'Admin','admin',array['members','publish','finance','audit','receipt','ack'],array['overview','dashboard','intelligence','generator','conference','mygames','budget','expert','models','groups','backtest','simulation','history','settings'])
 on conflict(group_id,builtin_key) do nothing;
$$;
revoke all on function public.lab7_seed_permission_groups(uuid) from public,anon,authenticated;
create or replace function public.lab7_seed_permission_groups_trigger() returns trigger
language plpgsql security definer set search_path='' as $$begin perform public.lab7_seed_permission_groups(new.id);return new;end$$;
revoke all on function public.lab7_seed_permission_groups_trigger() from public,anon,authenticated;
drop trigger if exists lab7_seed_permission_groups on public.lab7_groups;
create trigger lab7_seed_permission_groups after insert on public.lab7_groups for each row execute function public.lab7_seed_permission_groups_trigger();

-- Only on first migration: link exact equivalent profiles; leave custom delegates untouched.
do $$declare g record;begin
 if not exists(select 1 from public.lab7_permission_groups) then
  for g in select id from public.lab7_groups loop perform public.lab7_seed_permission_groups(g.id);end loop;
  update public.lab7_members m set permission_group_id=p.id
   from public.lab7_permission_groups p,public.lab7_groups gr
   where m.group_id=p.group_id and gr.id=m.group_id and m.user_id<>gr.owner_id and m.active and m.permission_group_id is null and
   ((p.builtin_key='user' and m.access_role='viewer' and m.permissions='{}' and m.menus='{}')
   or (p.builtin_key='power' and m.access_role='participant' and m.permissions='{}' and m.menus='{}')
   or (p.builtin_key='admin' and m.access_role='administrator' and m.permissions @> p.permissions and m.permissions <@ p.permissions and m.menus @> p.menus and m.menus <@ p.menus));
 end if;
end$$;

-- Serialize all profile changes on the private group. Owners cannot edit their own implicit rights.
create or replace function public.lab7_permission_admin_lock(p_group uuid) returns void
language plpgsql security definer set search_path='' as $$begin
 if not public.lab7_is_owner(p_group) or not public.lab7_is_member(p_group) then raise exception 'Somente o proprietário ativo pode administrar grupos de permissões';end if;
 perform 1 from public.lab7_groups where id=p_group for update;
 if not found or not public.lab7_is_owner(p_group) or not public.lab7_is_member(p_group) then raise exception 'Grupo indisponível';end if;
end$$;
revoke all on function public.lab7_permission_admin_lock(uuid) from public,anon,authenticated;

create or replace function public.lab7_apply_permission_group(p_group uuid,p_profile uuid,p_user uuid default null) returns void
language plpgsql security definer set search_path='' as $$
declare x public.lab7_permission_groups%rowtype; r text;
begin
 select * into x from public.lab7_permission_groups where group_id=p_group and id=p_profile;
 if not found then raise exception 'Grupo de permissões indisponível';end if;
 r:=case when cardinality(x.permissions)=0 and cardinality(x.menus)=0 then 'viewer'
 when cardinality(x.menus)=0 and x.permissions @> array['receipt','ack']::text[] and x.permissions <@ array['receipt','ack']::text[] then 'participant'
 else 'administrator' end;
 update public.lab7_members m set permission_group_id=x.id,access_role=r,
 permissions=case when r='administrator' then x.permissions else '{}'::text[] end,
 menus=case when r='administrator' then x.menus else '{}'::text[] end
 where m.group_id=p_group and m.active and m.user_id<>(select owner_id from public.lab7_groups where id=p_group)
 and ((p_user is null and m.permission_group_id=x.id) or m.user_id=p_user);
 if p_user is not null and not found then raise exception 'Integrante indisponível';end if;
end$$;
revoke all on function public.lab7_apply_permission_group(uuid,uuid,uuid) from public,anon,authenticated;

create or replace function public.lab7_save_permission_group(p_group uuid,p_profile uuid,p_name text,p_permissions text[],p_menus text[],p_revision integer,p_expected_members integer)
returns uuid language plpgsql security definer set search_path='' as $$
declare x public.lab7_permission_groups%rowtype; pid uuid; n integer; nm text:=btrim(p_name); perms text[]; ms text[];
begin
 perform public.lab7_permission_admin_lock(p_group);
 if nm is null or length(nm) not between 1 and 60 then raise exception 'Nome inválido (1 a 60 caracteres)';end if;
 if p_permissions is null or p_menus is null or array_position(p_permissions,null) is not null or array_position(p_menus,null) is not null
 or not(p_permissions <@ array['members','publish','finance','audit','receipt','ack']::text[])
 or not(p_menus <@ array['overview','dashboard','intelligence','generator','conference','mygames','budget','expert','models','groups','backtest','simulation','history','settings']::text[])
 then raise exception 'Permissões inválidas';end if;
 select coalesce(array_agg(distinct k order by k),'{}') into perms from unnest(p_permissions) k;
 select coalesce(array_agg(distinct k order by k),'{}') into ms from unnest(p_menus) k;
 if exists(select 1 from public.lab7_permission_groups where group_id=p_group and lower(name)=lower(nm) and id is distinct from p_profile) then raise exception 'Já existe um grupo de permissões com esse nome';end if;
 if p_profile is null then
  if (select count(*) from public.lab7_permission_groups where group_id=p_group)>=100 then raise exception 'Limite de 100 grupos de permissões';end if;
  insert into public.lab7_permission_groups(group_id,name,permissions,menus) values(p_group,nm,perms,ms) returning id into pid;
  insert into public.lab7_events(group_id,actor_id,action,subject_id) values(p_group,auth.uid(),'grupo_permissao_criado',pid);
 else
  select * into x from public.lab7_permission_groups where group_id=p_group and id=p_profile;
  if not found or x.revision is distinct from p_revision then raise exception 'Grupo de permissões alterado; atualize e confira novamente';end if;
  select count(*) into n from public.lab7_members where group_id=p_group and permission_group_id=p_profile and active;
  if n is distinct from p_expected_members then raise exception 'Integrantes alterados; atualize e confira novamente';end if;
  update public.lab7_permission_groups set name=nm,permissions=perms,menus=ms,revision=revision+1,updated_at=now() where id=p_profile and group_id=p_group;
  perform public.lab7_apply_permission_group(p_group,p_profile,null);
  pid:=p_profile;
  insert into public.lab7_events(group_id,actor_id,action,subject_id) values(p_group,auth.uid(),'grupo_permissao_alterado',pid);
 end if;
 return pid;
end$$;

create or replace function public.lab7_assign_permission_group(p_group uuid,p_user uuid,p_profile uuid,p_revision integer,p_expected_profile uuid)
returns void language plpgsql security definer set search_path='' as $$
declare x public.lab7_permission_groups%rowtype; old_id uuid;
begin
 perform public.lab7_permission_admin_lock(p_group);
 if p_user is null or p_user=auth.uid() then raise exception 'O proprietário tem acesso protegido';end if;
 select permission_group_id into old_id from public.lab7_members where group_id=p_group and user_id=p_user and active;
 if not found or old_id is distinct from p_expected_profile then raise exception 'Integrante alterado; atualize e confira novamente';end if;
 select * into x from public.lab7_permission_groups where group_id=p_group and id=p_profile;
 if not found or x.revision is distinct from p_revision then raise exception 'Grupo de permissões alterado; atualize e confira novamente';end if;
 perform public.lab7_apply_permission_group(p_group,p_profile,p_user);
 insert into public.lab7_events(group_id,actor_id,action,subject_id) values(p_group,auth.uid(),'grupo_permissao_atribuido',p_user);
end$$;

create or replace function public.lab7_delete_permission_group(p_group uuid,p_profile uuid,p_revision integer)
returns void language plpgsql security definer set search_path='' as $$
begin
 perform public.lab7_permission_admin_lock(p_group);
 if exists(select 1 from public.lab7_members where group_id=p_group and permission_group_id=p_profile) then raise exception 'Grupo em uso; transfira os integrantes antes de excluir';end if;
 delete from public.lab7_permission_groups where group_id=p_group and id=p_profile and revision=p_revision and builtin_key is null;
 if not found then raise exception 'Grupo padrão, indisponível ou alterado; atualize a lista';end if;
 insert into public.lab7_events(group_id,actor_id,action,subject_id) values(p_group,auth.uid(),'grupo_permissao_excluido',p_profile);
end$$;

-- Legacy clients can still edit an individual explicitly; detach them from the template.
create or replace function public.lab7_set_access(p_group uuid,p_user uuid,p_role text,p_permissions text[],p_menus text[])
returns void language plpgsql security definer set search_path='' as $$
begin
 perform public.lab7_permission_admin_lock(p_group);
 if p_user is null or p_user=auth.uid() then raise exception 'Somente o proprietário pode configurar perfis'; end if;
 if p_role is null or p_role not in ('viewer','participant','administrator') then raise exception 'Perfil inválido'; end if;
 if p_permissions is null or p_menus is null or array_position(p_permissions,null) is not null or array_position(p_menus,null) is not null or
 not (p_permissions <@ array['members','publish','finance','audit','receipt','ack']::text[]) or
 not (p_menus <@ array['overview','dashboard','intelligence','generator','conference','mygames','budget','expert','models','groups','backtest','simulation','history','settings']::text[]) then raise exception 'Permissões inválidas';end if;
 update public.lab7_members set permission_group_id=null,access_role=p_role,
 permissions=case when p_role='administrator' then p_permissions else '{}'::text[] end,
 menus=case when p_role='administrator' then p_menus else '{}'::text[] end where group_id=p_group and user_id=p_user and active;
 if not found then raise exception 'Integrante indisponível';end if;
end$$;
-- Revocation/renewed invitation must never restore a privileged profile.
create or replace function public.lab7_clear_revoked_profile() returns trigger
language plpgsql security definer set search_path='' as $$begin
 if not new.active or (not old.active and new.active) then new.permission_group_id:=null;end if;return new;
end$$;
revoke all on function public.lab7_clear_revoked_profile() from public,anon,authenticated;
drop trigger if exists lab7_clear_revoked_profile on public.lab7_members;
create trigger lab7_clear_revoked_profile before update on public.lab7_members for each row execute function public.lab7_clear_revoked_profile();

revoke all on function public.lab7_save_permission_group(uuid,uuid,text,text[],text[],integer,integer),public.lab7_assign_permission_group(uuid,uuid,uuid,integer,uuid),public.lab7_delete_permission_group(uuid,uuid,integer),public.lab7_set_access(uuid,uuid,text,text[],text[]) from public,anon,authenticated;
grant execute on function public.lab7_save_permission_group(uuid,uuid,text,text[],text[],integer,integer),public.lab7_assign_permission_group(uuid,uuid,uuid,integer,uuid),public.lab7_delete_permission_group(uuid,uuid,integer),public.lab7_set_access(uuid,uuid,text,text[],text[]) to authenticated;
commit;
