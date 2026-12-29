-- 8.6 | Comunicados administrativos privados. Não modifica dados operacionais existentes.
begin;
create table if not exists public.lab86_alerts(
 id uuid primary key default gen_random_uuid(),
 actor_id uuid not null,
 template text not null check(template in ('maintenance','restored','security','account_access','support')),
 priority text not null check(priority in ('normal','important')),
 scope text not null check(scope in ('all','group','selected')),
 group_id uuid references public.lab7_groups(id) on delete cascade,
 created_at timestamptz not null default now(),
 starts_at timestamptz not null,
 ends_at timestamptz not null,
 cancelled_at timestamptz,
 check(ends_at>starts_at),
 check((scope='group')=(group_id is not null))
);
create table if not exists public.lab86_recipients(
 alert_id uuid not null references public.lab86_alerts(id) on delete cascade,
 user_id uuid not null references auth.users(id) on delete cascade,
 seen_at timestamptz,
 primary key(alert_id,user_id)
);
create index if not exists lab86_recipient_user on public.lab86_recipients(user_id,alert_id);
alter table public.lab86_alerts enable row level security;
alter table public.lab86_recipients enable row level security;
revoke all on public.lab86_alerts,public.lab86_recipients from public,anon,authenticated;
create or replace function public.lab86_require() returns void language plpgsql stable security definer set search_path='' as $$
begin
 if not public.lab770_is_admin() or not public.lab770_allowed() then raise exception 'Administração central não autorizada.'; end if;
end $$;
create or replace function public.lab86_eligible(p_user uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from auth.users u where u.id=p_user and u.email_confirmed_at is not null and u.email is not null and not exists(select 1 from public.lab770_suspensions s where s.user_id=u.id))
$$;
create or replace function public.lab86_targets(p_scope text,p_group uuid,p_users uuid[]) returns uuid[] language plpgsql stable security definer set search_path='' as $$
declare ids uuid[];
begin
 perform public.lab86_require();
 if p_scope is null or p_scope not in ('all','group','selected') or (p_scope='group')<>(p_group is not null) or (p_scope<>'selected' and coalesce(cardinality(p_users),0)>0) then raise exception 'Destinatários inválidos.'; end if;
 if p_scope='group' and not exists(select 1 from public.lab7_groups g where g.id=p_group and (to_jsonb(g)->>'archived_at') is null and not coalesce((to_jsonb(g)->>'lifecycle_deleting')::boolean,false)) then raise exception 'Grupo indisponível.'; end if;
 if p_scope='selected' and (coalesce(cardinality(p_users),0) not between 1 and 500 or array_position(p_users,null) is not null) then raise exception 'Selecione de 1 a 500 contas.'; end if;
 select coalesce(array_agg(u.id order by u.id),'{}'::uuid[]) into ids from auth.users u
 where public.lab86_eligible(u.id) and (p_scope='all' or (p_scope='selected' and u.id=any(p_users)) or (p_scope='group' and exists(select 1 from public.lab7_members m where m.group_id=p_group and m.user_id=u.id and m.active)));
 if p_scope='selected' and cardinality(ids)<>(select count(distinct x) from unnest(p_users) x) then raise exception 'Há contas selecionadas indisponíveis.'; end if;
 return ids;
end $$;
create or replace function public.lab86_preview(p_scope text,p_group uuid,p_users uuid[]) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare ids uuid[];
begin
 ids:=public.lab86_targets(p_scope,p_group,p_users);
 return jsonb_build_object('count',cardinality(ids),'fingerprint',md5(ids::text));
end $$;
create or replace function public.lab86_directory(p_kind text,p_search text,p_offset integer) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare items jsonb; total bigint;
begin
 perform public.lab86_require();
 if p_kind is null or p_kind not in ('users','groups') or p_offset is null or p_offset<0 or length(coalesce(p_search,''))>254 then raise exception 'Filtro inválido.'; end if;
 if p_kind='users' then
  select count(*) into total from auth.users u where public.lab86_eligible(u.id) and (coalesce(p_search,'')='' or position(lower(p_search) in lower(u.email))>0);
  select coalesce(jsonb_agg(to_jsonb(x)),'[]') into items from (select u.id,u.email as label from auth.users u where public.lab86_eligible(u.id) and (coalesce(p_search,'')='' or position(lower(p_search) in lower(u.email))>0) order by lower(u.email),u.id limit 50 offset p_offset)x;
 else
  select count(*) into total from public.lab7_groups g where (to_jsonb(g)->>'archived_at') is null and not coalesce((to_jsonb(g)->>'lifecycle_deleting')::boolean,false) and (coalesce(p_search,'')='' or position(lower(p_search) in lower(g.name))>0);
  select coalesce(jsonb_agg(to_jsonb(x)),'[]') into items from (select g.id,g.name as label from public.lab7_groups g where (to_jsonb(g)->>'archived_at') is null and not coalesce((to_jsonb(g)->>'lifecycle_deleting')::boolean,false) and (coalesce(p_search,'')='' or position(lower(p_search) in lower(g.name))>0) order by lower(g.name),g.id limit 50 offset p_offset)x;
 end if;
 return jsonb_build_object('items',items,'total',total);
end $$;
create or replace function public.lab86_publish(p_id uuid,p_template text,p_priority text,p_scope text,p_group uuid,p_users uuid[],p_starts timestamptz,p_ends timestamptz,p_fingerprint text) returns uuid language plpgsql security definer set search_path='' as $$
declare ids uuid[]; starts timestamptz:=coalesce(p_starts,now());
begin
 perform public.lab86_require();
 if p_id is null or p_template is null or p_template not in ('maintenance','restored','security','account_access','support') or p_priority is null or p_priority not in ('normal','important') or starts<now()-interval '2 minutes' or starts>now()+interval '90 days' or p_ends is null or p_ends<=greatest(starts,now()) or p_ends>starts+interval '90 days' then raise exception 'Modelo, prioridade ou período inválido.'; end if;
 perform pg_advisory_xact_lock(hashtextextended('lab86:'||auth.uid()::text,0));
 if exists(select 1 from public.lab86_alerts where id=p_id and actor_id=auth.uid()) then return p_id; end if;
 ids:=public.lab86_targets(p_scope,p_group,p_users);
 if cardinality(ids)=0 or p_fingerprint is distinct from md5(ids::text) then raise exception 'Destinatários alterados. Revise a seleção.'; end if;
 if (select count(*) from public.lab86_alerts where actor_id=auth.uid() and created_at>now()-interval '1 hour')>=20 then raise exception 'Limite de comunicados por hora atingido.'; end if;
 insert into public.lab86_alerts(id,actor_id,template,priority,scope,group_id,starts_at,ends_at) values(p_id,auth.uid(),p_template,p_priority,p_scope,p_group,starts,p_ends);
 insert into public.lab86_recipients(alert_id,user_id) select p_id,unnest(ids);
 return p_id;
end $$;
create or replace function public.lab86_visible(p_alert uuid) returns boolean language sql stable security definer set search_path='' as $$
 select public.lab86_eligible(auth.uid()) and exists(select 1 from public.lab86_alerts a join public.lab86_recipients r on r.alert_id=a.id where a.id=p_alert and r.user_id=auth.uid() and a.cancelled_at is null and a.starts_at<=now() and a.ends_at>now() and (a.group_id is null or exists(select 1 from public.lab7_groups g join public.lab7_members m on m.group_id=g.id where g.id=a.group_id and (to_jsonb(g)->>'archived_at') is null and not coalesce((to_jsonb(g)->>'lifecycle_deleting')::boolean,false) and m.active and m.user_id=auth.uid())))
$$;
create or replace function public.lab86_inbox(p_offset integer) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare items jsonb; total bigint; unread bigint;
begin
 if not public.lab86_eligible(auth.uid()) then raise exception 'Conta não autorizada.'; end if;
 if p_offset is null or p_offset<0 then raise exception 'Filtro inválido.'; end if;
 select count(*),count(*) filter(where r.seen_at is null) into total,unread from public.lab86_recipients r where r.user_id=auth.uid() and public.lab86_visible(r.alert_id);
 select coalesce(jsonb_agg(to_jsonb(x)),'[]') into items from (select a.id,a.template,a.priority,a.starts_at,a.ends_at,r.seen_at from public.lab86_recipients r join public.lab86_alerts a on a.id=r.alert_id where r.user_id=auth.uid() and public.lab86_visible(a.id) order by (r.seen_at is null) desc,(a.priority='important') desc,a.starts_at desc,a.id limit 25 offset p_offset)x;
 return jsonb_build_object('items',items,'total',total,'unread',unread);
end $$;
create or replace function public.lab86_seen(p_id uuid) returns boolean language plpgsql security definer set search_path='' as $$
begin
 if not public.lab86_visible(p_id) then return false; end if;
 update public.lab86_recipients set seen_at=coalesce(seen_at,now()) where alert_id=p_id and user_id=auth.uid();
 return found;
end $$;
create or replace function public.lab86_history(p_offset integer) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare items jsonb; total bigint;
begin
 perform public.lab86_require();
 if p_offset is null or p_offset<0 then raise exception 'Filtro inválido.'; end if;
 select count(*) into total from public.lab86_alerts;
 select coalesce(jsonb_agg(to_jsonb(x)),'[]') into items from (
  select a.id,a.template,a.priority,a.scope,g.name as group_name,a.created_at,a.starts_at,a.ends_at,a.cancelled_at,
   case when a.cancelled_at is not null then 'cancelled' when a.ends_at<=now() then 'expired' when a.starts_at>now() then 'scheduled' else 'active' end as state,
   (select count(*) from public.lab86_recipients r where r.alert_id=a.id) as recipients,
   (select count(*) from public.lab86_recipients r where r.alert_id=a.id and r.seen_at is not null) as seen
  from public.lab86_alerts a left join public.lab7_groups g on g.id=a.group_id order by a.created_at desc,a.id limit 25 offset p_offset)x;
 return jsonb_build_object('items',items,'total',total);
end $$;
create or replace function public.lab86_cancel(p_id uuid) returns boolean language plpgsql security definer set search_path='' as $$
begin
 perform public.lab86_require();
 update public.lab86_alerts set cancelled_at=now() where id=p_id and cancelled_at is null and ends_at>now();
 return found;
end $$;
revoke all on function public.lab86_require(),public.lab86_eligible(uuid),public.lab86_targets(text,uuid,uuid[]),public.lab86_visible(uuid),public.lab86_preview(text,uuid,uuid[]),public.lab86_directory(text,text,integer),public.lab86_publish(uuid,text,text,text,uuid,uuid[],timestamptz,timestamptz,text),public.lab86_inbox(integer),public.lab86_seen(uuid),public.lab86_history(integer),public.lab86_cancel(uuid) from public,anon,authenticated;
grant execute on function public.lab86_preview(text,uuid,uuid[]),public.lab86_directory(text,text,integer),public.lab86_publish(uuid,text,text,text,uuid,uuid[],timestamptz,timestamptz,text),public.lab86_inbox(integer),public.lab86_seen(uuid),public.lab86_history(integer),public.lab86_cancel(uuid) to authenticated;
commit;
