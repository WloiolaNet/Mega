-- 7.7.3 | Hotfix: compatibilidade com bancos sem migração de ciclo de vida 7.6.5.
-- Mantém as verificações de grupo arquivado/exclusão quando as colunas existem.
-- Não altera dados, credenciais ou permissões de usuários.
begin;
create or replace function public.lab771_prepare(p_kind text,p_target uuid,p_user uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare destination text; gid uuid; uid uuid; gname text; pname text; selected_provider text; prev text; invite jsonb; job uuid; attempt uuid; member_ok boolean;
begin
 if not public.lab770_allowed() then raise exception 'Acesso não autorizado.'; end if;
 if p_kind not in ('invite','test','pool','receipt') or p_kind is null then raise exception 'Ação inválida.'; end if;
 if p_kind='test' then
  perform public.lab770_admin_require();
  uid=auth.uid();
  select u.email into destination from auth.users u where u.id=uid and u.email_confirmed_at is not null;
 elsif p_kind='invite' then
  select i.group_id,i.invited_email,g.name into gid,destination,gname from public.lab7_invites i join public.lab7_groups g on g.id=i.group_id where i.code=p_target and i.used_at is null and i.revoked_at is null and i.expires_at>now() and to_jsonb(g)->>'archived_at' is null and not coalesce((to_jsonb(g)->>'lifecycle_deleting')::boolean,false);
  if not found or not public.lab7_can(gid,'members') then raise exception 'Convite indisponível.'; end if;
 elsif p_kind='pool' then
  select p.group_id,g.name,p.name into gid,gname,pname from public.lab7_pools p join public.lab7_groups g on g.id=p.group_id where p.id=p_target and p.deleting_at is null and to_jsonb(g)->>'archived_at' is null and not coalesce((to_jsonb(g)->>'lifecycle_deleting')::boolean,false);
  if not found or not public.lab7_can(gid,'publish') then raise exception 'Bolão indisponível.'; end if;
  uid=p_user;
 else
  select p.group_id,p.user_id,g.name,b.name into gid,uid,gname,pname from public.lab7_payments p join public.lab7_groups g on g.id=p.group_id join public.lab7_pools b on b.id=p.pool_id and b.group_id=p.group_id where p.id=p_target and p.status in ('submitted','confirmed','rejected') and p.submitted_at is not null and b.deleting_at is null and to_jsonb(g)->>'archived_at' is null and not coalesce((to_jsonb(g)->>'lifecycle_deleting')::boolean,false);
  if not found or not public.lab7_can(gid,'finance') then raise exception 'Comprovante indisponível.'; end if;
 end if;
 if p_kind in ('pool','receipt') then
  select u.email into destination from public.lab7_members m join auth.users u on u.id=m.user_id where m.group_id=gid and m.user_id=uid and m.active and u.email_confirmed_at is not null and not exists(select 1 from public.lab770_suspensions s where s.user_id=uid);
 end if;
 if destination is null or length(destination)>254 or destination !~ '^[A-Za-z0-9.!#$%&''*+/=?^_`{|}~-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$' then raise exception 'Endereço confirmado indisponível.'; end if;
 -- Serializar reservas impede envios duplicados concorrentes e limita abuso.
 perform pg_advisory_xact_lock(771);
 if p_kind='test' then
  if exists(select 1 from public.lab771_mail_log where actor_id=auth.uid() and kind='test' and created_at>now()-interval '1 minute') then return jsonb_build_object('status','rate_limited'); end if;
 else
  select case when status='processing' then 'uncertain' else status end into prev from public.lab771_mail_log where kind=p_kind and target_id=p_target and recipient_id is not distinct from uid order by created_at desc limit 1;
  if prev in ('accepted','uncertain') then return jsonb_build_object('status',prev); end if;
  if exists(select 1 from public.lab771_mail_log where kind=p_kind and target_id=p_target and recipient_id is not distinct from uid and created_at>now()-interval '1 minute') then return jsonb_build_object('status','rate_limited'); end if;
 end if;
 if (select count(*) from public.lab771_mail_log where created_at>now()-interval '1 day')>=300 or (select count(*) from public.lab771_mail_log where actor_id=auth.uid() and created_at>now()-interval '1 hour')>=30 or (gid is not null and (select count(*) from public.lab771_mail_log where group_id=gid and created_at>now()-interval '1 hour')>=60) then return jsonb_build_object('status','rate_limited'); end if;
 if p_kind='invite' then
  select status into prev from public.lab770_delivery where code=p_target;
  if prev='accepted' then return jsonb_build_object('status','accepted'); end if;
  if prev in ('processing','uncertain') then return jsonb_build_object('status','uncertain'); end if;
  invite=public.lab770_prepare_email(p_target);
  if invite->>'status'<>'processing' then return invite; end if;
  attempt=(invite->>'attempt')::uuid;
 end if;
 select provider into selected_provider from public.lab771_mail_config where singleton;
 insert into public.lab771_mail_log(kind,target_id,recipient_id,group_id,actor_id,recipient_mask,provider,invite_attempt)
 values(p_kind,case when p_kind='test' then null else p_target end,uid,gid,auth.uid(),left(destination,1)||'***@'||split_part(destination,'@',2),selected_provider,attempt) returning id into job;
 return jsonb_build_object('status','processing','id',job,'provider',selected_provider);
end $$;
-- Somente a Edge Function resolve o endereço real. O navegador recebe apenas o identificador da reserva.
create or replace function public.lab771_payload(p_id uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare l public.lab771_mail_log%rowtype; destination text; gname text;
begin
 select * into l from public.lab771_mail_log where id=p_id and status='processing' and created_at>now()-interval '2 minutes';
 if not found then raise exception 'Reserva indisponível.'; end if;
 if l.group_id is not null then
  select g.name into gname from public.lab7_groups g where g.id=l.group_id and to_jsonb(g)->>'archived_at' is null and not coalesce((to_jsonb(g)->>'lifecycle_deleting')::boolean,false);
  if not found then raise exception 'Grupo indisponível.'; end if;
 end if;
 if l.kind='invite' then
  select invited_email into destination from public.lab7_invites where code=l.target_id and group_id=l.group_id and used_at is null and revoked_at is null and expires_at>now();
 elsif l.kind='test' then
  select email into destination from auth.users where id=l.recipient_id and email_confirmed_at is not null;
 else
  select u.email into destination from public.lab7_members m join auth.users u on u.id=m.user_id where m.group_id=l.group_id and m.user_id=l.recipient_id and m.active and u.email_confirmed_at is not null and not exists(select 1 from public.lab770_suspensions s where s.user_id=u.id);
  if l.kind='pool' and not exists(select 1 from public.lab7_pools where id=l.target_id and group_id=l.group_id and deleting_at is null) then raise exception 'Bolão indisponível.'; end if;
  if l.kind='receipt' and not exists(select 1 from public.lab7_payments p join public.lab7_pools b on b.id=p.pool_id and b.group_id=p.group_id where p.id=l.target_id and p.user_id=l.recipient_id and p.group_id=l.group_id and p.submitted_at is not null and p.status in ('submitted','confirmed','rejected') and b.deleting_at is null) then raise exception 'Registro indisponível.'; end if;
 end if;
 if destination is null then raise exception 'Destino indisponível.'; end if;
 return jsonb_build_object('to',destination,'group',gname);
end $$;
revoke all on function public.lab771_prepare(text,uuid,uuid),public.lab771_payload(uuid) from public,anon,authenticated;
grant execute on function public.lab771_prepare(text,uuid,uuid) to authenticated;
grant execute on function public.lab771_payload(uuid) to service_role;
commit;
