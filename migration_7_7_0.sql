-- 7.7.0 | Administração central e registro de entregas de convites.
-- Não inclui nomeação automática de administrador, nem altera registros financeiros.
begin;
create table if not exists public.lab770_admins(user_id uuid primary key references auth.users(id) on delete cascade);
create table if not exists public.lab770_suspensions(user_id uuid primary key references auth.users(id) on delete cascade, created_at timestamptz not null default now());
create table if not exists public.lab770_audit(id bigint generated always as identity primary key, actor_id uuid not null, subject_id uuid not null, group_id uuid, action text not null, created_at timestamptz not null default now());
create table if not exists public.lab770_delivery(
 code uuid primary key references public.lab7_invites(code) on delete cascade, status text not null check(status in ('processing','accepted','failed')), attempt uuid not null,
 actor_id uuid not null, group_id uuid not null, updated_at timestamptz not null default now(), provider_id text
);
create index if not exists lab770_delivery_rate on public.lab770_delivery(actor_id,updated_at);
create index if not exists lab770_delivery_group on public.lab770_delivery(group_id,updated_at);
alter table public.lab770_admins enable row level security;
alter table public.lab770_suspensions enable row level security;
alter table public.lab770_audit enable row level security;
alter table public.lab770_delivery enable row level security;
revoke all on public.lab770_admins,public.lab770_suspensions,public.lab770_audit,public.lab770_delivery from public,anon,authenticated;
create or replace function public.lab770_is_admin() returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.lab770_admins a join auth.users u on u.id=a.user_id where a.user_id=auth.uid() and u.email_confirmed_at is not null)
$$;
create or replace function public.lab770_allowed() returns boolean language sql stable security definer set search_path='' as $$
 select auth.uid() is not null and not exists(select 1 from public.lab770_suspensions where user_id=auth.uid())
$$;
create or replace function public.lab7_is_owner(g uuid) returns boolean language sql stable security definer set search_path='' as $$
 select public.lab770_allowed() and exists(select 1 from public.lab7_groups a where a.id=g and a.owner_id=auth.uid())
$$;
create or replace function public.lab7_is_member(g uuid) returns boolean language sql stable security definer set search_path='' as $$
 select public.lab770_allowed() and exists(select 1 from public.lab7_members m where m.group_id=g and m.user_id=auth.uid() and m.active)
$$;
create or replace function public.lab7_can_create_group() returns boolean language sql stable security definer set search_path='' as $$
 select public.lab770_allowed() and exists(select 1 from public.lab7_creators where user_id=auth.uid() and enabled)
$$;
create or replace function public.lab7_can(g uuid,p_action text) returns boolean language sql stable security definer set search_path='' as $$
 select public.lab770_allowed() and exists(select 1 from public.lab7_members m join public.lab7_groups gr on gr.id=m.group_id
 where m.group_id=g and m.user_id=auth.uid() and m.active and
 p_action=any(array['members','publish','finance','audit','receipt','ack']) and
 (gr.owner_id=m.user_id or (m.access_role='administrator' and p_action=any(m.permissions)) or
 (m.access_role='participant' and p_action in ('receipt','ack'))))
$$;
-- Suspensão não apaga vínculos ou histórico. Impede novos vínculos e aceitação de convites.
create or replace function public.lab770_member_guard() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.active and (tg_op='INSERT' or not old.active) then
  perform 1 from auth.users where id=new.user_id for share;
  if exists(select 1 from public.lab770_suspensions where user_id=new.user_id) then raise exception 'Acesso aos grupos suspenso.'; end if;
 end if;
 return new;
end $$;
drop trigger if exists lab770_member_guard on public.lab7_members;
create trigger lab770_member_guard before insert or update on public.lab7_members for each row execute function public.lab770_member_guard();
create or replace function public.lab770_admin_require() returns void language plpgsql security definer set search_path='' as $$
begin if not public.lab770_is_admin() then raise exception 'Administração central não autorizada.'; end if; end $$;
create or replace function public.lab770_directory(p_search text,p_offset integer) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare data jsonb; total bigint;
begin
 perform public.lab770_admin_require();
 if p_offset is null or p_offset<0 or length(coalesce(p_search,''))>254 then raise exception 'Pesquisa inválida.'; end if;
 select count(*) into total from auth.users u where position(lower(coalesce(p_search,'')) in lower(coalesce(u.email,'')))>0 or coalesce(p_search,'')='';
 select coalesce(jsonb_agg(to_jsonb(x)),'[]') into data from (
  select u.id,u.email,u.email_confirmed_at,u.created_at,u.last_sign_in_at,
   exists(select 1 from public.lab770_admins a where a.user_id=u.id) as is_admin,
   exists(select 1 from public.lab770_suspensions a where a.user_id=u.id) as suspended,
   exists(select 1 from public.lab7_creators a where a.user_id=u.id and a.enabled) as can_create,
   (select count(*) from public.lab7_members m where m.user_id=u.id and m.active) as groups_count,
   (select count(*) from public.lab7_groups g where g.owner_id=u.id) as owns_count
  from auth.users u where position(lower(coalesce(p_search,'')) in lower(coalesce(u.email,'')))>0 or coalesce(p_search,'')=''
  order by lower(u.email) nulls last,u.id limit 100 offset p_offset
 ) x;
 return jsonb_build_object('users',data,'total',total);
end $$;
create or replace function public.lab770_groups(p_offset integer,p_search text) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare data jsonb; total bigint;
begin
 perform public.lab770_admin_require();
 if p_offset is null or p_offset<0 or length(coalesce(p_search,''))>100 then raise exception 'Pesquisa inválida.'; end if;
 select count(*) into total from public.lab7_groups g where position(lower(coalesce(p_search,'')) in lower(g.name))>0 or coalesce(p_search,'')='';
 select coalesce(jsonb_agg(to_jsonb(x)),'[]') into data from (
 select g.id,g.name,g.owner_id,u.email as owner_email,to_jsonb(g)->>'archived_at' as archived_at,
 (select count(*) from public.lab7_members m where m.group_id=g.id and m.active) as member_count
 from public.lab7_groups g join auth.users u on u.id=g.owner_id where position(lower(coalesce(p_search,'')) in lower(g.name))>0 or coalesce(p_search,'')=''
 order by lower(g.name),g.id limit 100 offset p_offset) x;
 return jsonb_build_object('groups',data,'total',total);
end $$;
create or replace function public.lab770_memberships(p_user uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare data jsonb;
begin
 perform public.lab770_admin_require();
 select coalesce(jsonb_agg(to_jsonb(x)),'[]') into data from (
 select m.group_id,g.name,m.nickname,m.active,m.access_role,g.owner_id=m.user_id as is_owner,to_jsonb(g)->>'archived_at' as archived_at
 from public.lab7_members m join public.lab7_groups g on g.id=m.group_id where m.user_id=p_user order by g.name,g.id) x;
 return data;
end $$;
create or replace function public.lab770_manage_member(p_user uuid,p_group uuid,p_add boolean,p_nickname text) returns void language plpgsql security definer set search_path='' as $$
declare g public.lab7_groups%rowtype; e text; nick text;
begin
 perform public.lab770_admin_require();
 if p_add is null then raise exception 'Ação inválida.'; end if;
 select * into g from public.lab7_groups where id=p_group for update;
 if not found or to_jsonb(g)->>'archived_at' is not null then raise exception 'Grupo indisponível ou arquivado.'; end if;
 if g.owner_id=p_user then raise exception 'O vínculo do proprietário é protegido.'; end if;
 select lower(email) into e from auth.users where id=p_user and email_confirmed_at is not null for share;
 if e is null then raise exception 'A conta precisa ter e-mail confirmado.'; end if;
 if p_add then
  if exists(select 1 from public.lab770_suspensions where user_id=p_user) then raise exception 'Reative primeiro o acesso aos grupos.'; end if;
  nick:=coalesce(nullif(btrim(p_nickname),''),split_part(e,'@',1),'Integrante');
  if length(nick)>80 then raise exception 'Nome muito longo.'; end if;
  insert into public.lab7_members(group_id,user_id,nickname,active,access_role,permissions,menus,permission_group_id)
   values(p_group,p_user,nick,true,'viewer','{}','{}',null)
   on conflict(group_id,user_id) do update set active=true,nickname=excluded.nickname,joined_at=now(),access_role='viewer',permissions='{}',menus='{}',permission_group_id=null
   where not lab7_members.active;
  if not found then raise exception 'Usuário já possui acesso a este grupo.'; end if;
 else
  update public.lab7_members set active=false,access_role='viewer',permissions='{}',menus='{}',permission_group_id=null where group_id=p_group and user_id=p_user and active;
  if not found then raise exception 'Vínculo já está indisponível.'; end if;
  update public.lab7_invites set revoked_at=now() where group_id=p_group and invited_email=e and used_at is null and revoked_at is null;
 end if;
 insert into public.lab770_audit(actor_id,subject_id,group_id,action) values(auth.uid(),p_user,p_group,case when p_add then 'vinculo_criado' else 'vinculo_revogado' end);
end $$;
create or replace function public.lab770_set_creation(p_user uuid,p_enabled boolean) returns void language plpgsql security definer set search_path='' as $$
begin
 perform public.lab770_admin_require();
 if p_enabled is null or not exists(select 1 from auth.users where id=p_user and email_confirmed_at is not null) then raise exception 'Conta ou ação inválida.'; end if;
 insert into public.lab7_creators(user_id,enabled) values(p_user,p_enabled) on conflict(user_id) do update set enabled=excluded.enabled;
 insert into public.lab770_audit(actor_id,subject_id,action) values(auth.uid(),p_user,case when p_enabled then 'criacao_autorizada' else 'criacao_revogada' end);
end $$;
create or replace function public.lab770_set_suspended(p_user uuid,p_suspended boolean) returns void language plpgsql security definer set search_path='' as $$
begin
 perform public.lab770_admin_require();
 if p_suspended is null then raise exception 'Ação inválida.'; end if;
 perform 1 from auth.users where id=p_user for update;
 if not found then raise exception 'Conta não encontrada.'; end if;
 if exists(select 1 from public.lab770_admins where user_id=p_user) or exists(select 1 from public.lab7_groups where owner_id=p_user) then raise exception 'Administradores centrais e proprietários não podem ser suspensos nesta tela.'; end if;
 if p_suspended then insert into public.lab770_suspensions(user_id) values(p_user) on conflict do nothing;
 else delete from public.lab770_suspensions where user_id=p_user; end if;
 insert into public.lab770_audit(actor_id,subject_id,action) values(auth.uid(),p_user,case when p_suspended then 'acesso_grupos_suspenso' else 'acesso_grupos_reativado' end);
end $$;
create or replace function public.lab770_audit_list() returns jsonb language plpgsql stable security definer set search_path='' as $$
declare data jsonb;
begin
 perform public.lab770_admin_require();
 select coalesce(jsonb_agg(to_jsonb(x)),'[]') into data from (
 select a.created_at,a.action,u.email as actor,s.email as subject,g.name as group_name from public.lab770_audit a
 left join auth.users u on u.id=a.actor_id left join auth.users s on s.id=a.subject_id left join public.lab7_groups g on g.id=a.group_id
 order by a.id desc limit 100) x;
 return data;
end $$;
-- Entrega: a conta autenticada só pode solicitar convites pendentes que administra.
create or replace function public.lab770_prepare_email(p_code uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare i public.lab7_invites%rowtype; g public.lab7_groups%rowtype; d public.lab770_delivery%rowtype; attempt_id uuid:=gen_random_uuid();
begin
 select * into i from public.lab7_invites where code=p_code;
 if not found or not public.lab7_can(i.group_id,'members') then raise exception 'Convite indisponível.'; end if;
 select * into g from public.lab7_groups where id=i.group_id for update;
 if not found or to_jsonb(g)->>'archived_at' is not null then raise exception 'Grupo indisponível.'; end if;
 select * into i from public.lab7_invites where code=p_code for update;
 if not found or i.invited_email is null or i.used_at is not null or i.revoked_at is not null or i.expires_at<=now() or not public.lab7_can(i.group_id,'members') then raise exception 'Convite indisponível.'; end if;
 -- Serializa por usuário, além da trava por grupo. O limite é por convite distinto.
 perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text,770));
 select * into d from public.lab770_delivery where code=p_code;
 if d.status='accepted' then return jsonb_build_object('status','accepted'); end if;
 if d.updated_at>now()-interval '1 minute' then raise exception 'Aguarde um minuto para tentar novamente.'; end if;
 if (select count(*) from public.lab770_delivery where actor_id=auth.uid() and updated_at>now()-interval '1 hour')>=15
 or (select count(*) from public.lab770_delivery where group_id=i.group_id and updated_at>now()-interval '1 hour')>=30 then raise exception 'Limite temporário de envios atingido.'; end if;
 insert into public.lab770_delivery(code,attempt,status,actor_id,group_id) values(p_code,attempt_id,'processing',auth.uid(),i.group_id)
 on conflict(code) do update set attempt=excluded.attempt,status='processing',actor_id=excluded.actor_id,updated_at=now(),provider_id=null;
 return jsonb_build_object('status','processing','attempt',attempt_id,'to',i.invited_email,'group',g.name,'expires_at',i.expires_at);
end $$;
create or replace function public.lab770_finish_email(p_code uuid,p_attempt uuid,p_accepted boolean,p_provider_id text) returns void language plpgsql security definer set search_path='' as $$
begin
 update public.lab770_delivery set status=case when p_accepted then 'accepted' else 'failed' end,provider_id=left(p_provider_id,150),updated_at=now() where code=p_code and attempt=p_attempt and status='processing';
end $$;
create or replace function public.lab770_delivery_status(p_group uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare data jsonb;
begin
 if not public.lab7_can(p_group,'members') then raise exception 'Acesso negado.'; end if;
 select coalesce(jsonb_object_agg(code,status),'{}') into data from public.lab770_delivery d where group_id=p_group;
 return data;
end $$;
revoke all on function public.lab770_is_admin(),public.lab770_allowed(),public.lab770_admin_require(),public.lab770_member_guard(),public.lab770_directory(text,integer),public.lab770_groups(integer,text),public.lab770_memberships(uuid),public.lab770_manage_member(uuid,uuid,boolean,text),public.lab770_set_creation(uuid,boolean),public.lab770_set_suspended(uuid,boolean),public.lab770_audit_list(),public.lab770_prepare_email(uuid),public.lab770_finish_email(uuid,uuid,boolean,text),public.lab770_delivery_status(uuid) from public,anon,authenticated;
grant execute on function public.lab770_is_admin(),public.lab770_allowed(),public.lab770_directory(text,integer),public.lab770_groups(integer,text),public.lab770_memberships(uuid),public.lab770_manage_member(uuid,uuid,boolean,text),public.lab770_set_creation(uuid,boolean),public.lab770_set_suspended(uuid,boolean),public.lab770_audit_list(),public.lab770_prepare_email(uuid),public.lab770_delivery_status(uuid) to authenticated;
grant execute on function public.lab770_finish_email(uuid,uuid,boolean,text) to service_role;
commit;
