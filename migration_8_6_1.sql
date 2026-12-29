-- 8.6.1 | Aplicar após migration_8_6.sql. Os cinco modelos continuam disponíveis.
begin;

-- PostgreSQL conta pontos de código Unicode. Rejeitar também espaços que não
-- pertencem à classe POSIX de espaços em algumas configurações de idioma.
create or replace function public.lab861_valid_text(p_text text, p_title boolean)
returns boolean language sql immutable set search_path='' as $$
  select p_text is not null
    and char_length(p_text) between 1 and (case when p_title then 100 else 1000 end)
    and btrim(p_text, U&'\0009\000A\000B\000C\000D\0020\0085\00A0\1680\2000\2001\2002\2003\2004\2005\2006\2007\2008\2009\200A\200B\2028\2029\202F\205F\3000\FEFF') <> ''
    and (not p_title or p_text !~ U&'[\000A\000B\000C\000D\0085\2028\2029]')
$$;
revoke all on function public.lab861_valid_text(text,boolean) from public,anon,authenticated;

alter table public.lab86_alerts
  add column if not exists title text,
  add column if not exists body text,
  drop constraint if exists lab86_alerts_template_check;
alter table public.lab86_alerts add constraint lab86_alerts_template_check check (
  (template in ('maintenance','restored','security','account_access','support')
   and title is null and body is null)
  or (template='custom' and public.lab861_valid_text(title,true) and public.lab861_valid_text(body,false))
);

-- A assinatura lab86_publish da 8.6.0 só aceita os modelos fixos.
create or replace function public.lab86_publish_custom(
  p_id uuid, p_title text, p_body text, p_priority text,
  p_scope text, p_group uuid, p_users uuid[], p_starts timestamptz,
  p_ends timestamptz, p_fingerprint text
) returns uuid language plpgsql security definer set search_path='' as $$
declare
  ids uuid[];
  starts timestamptz := coalesce(p_starts,now());
  previous public.lab86_alerts%rowtype;
begin
  perform public.lab86_require();
  if not public.lab861_valid_text(p_title,true) then
    raise exception 'Informe um título de 1 a 100 caracteres em uma única linha.';
  end if;
  if not public.lab861_valid_text(p_body,false) then
    raise exception 'Informe uma mensagem de 1 a 1.000 caracteres.';
  end if;
  if p_id is null or p_priority is null or p_priority not in ('normal','important')
     or p_ends is null or p_ends<=starts or p_ends>starts+interval '90 days' then
    raise exception 'Identificador, prioridade ou período inválido.';
  end if;

  -- Mesmo bloqueio por administrador e mesma cota da publicação por modelo.
  perform pg_advisory_xact_lock(hashtextextended('lab86:'||auth.uid()::text,0));
  select * into previous from public.lab86_alerts where id=p_id and actor_id=auth.uid();
  if found then
    -- Uma repetição não substitui o texto nem redistribui o alerta.
    if previous.template='custom' and previous.title=p_title and previous.body=p_body
       and previous.priority=p_priority and previous.scope=p_scope
       and previous.group_id is not distinct from p_group
       and previous.starts_at=coalesce(p_starts,previous.created_at)
       and previous.ends_at=p_ends
       and p_fingerprint=(select md5(array_agg(r.user_id order by r.user_id)::text)
                           from public.lab86_recipients r where r.alert_id=p_id) then
      return p_id;
    end if;
    raise exception 'Identificador já utilizado em outro comunicado.';
  end if;

  if starts<now()-interval '2 minutes' or starts>now()+interval '90 days' or p_ends<=now() then
    raise exception 'Período inválido.';
  end if;
  ids := public.lab86_targets(p_scope,p_group,p_users);
  if cardinality(ids)=0 or p_fingerprint is distinct from md5(ids::text) then
    raise exception 'Destinatários alterados. Revise a seleção.';
  end if;
  if (select count(*) from public.lab86_alerts
      where actor_id=auth.uid() and created_at>now()-interval '1 hour')>=20 then
    raise exception 'Limite de comunicados por hora atingido.';
  end if;
  insert into public.lab86_alerts(id,actor_id,template,title,body,priority,scope,group_id,starts_at,ends_at)
  values (p_id,auth.uid(),'custom',p_title,p_body,p_priority,p_scope,p_group,starts,p_ends);
  insert into public.lab86_recipients(alert_id,user_id) select p_id,unnest(ids);
  return p_id;
end $$;

create or replace function public.lab86_inbox(p_offset integer)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare items jsonb; total bigint; unread bigint;
begin
  if not public.lab86_eligible(auth.uid()) then raise exception 'Conta não autorizada.'; end if;
  if p_offset is null or p_offset<0 then raise exception 'Filtro inválido.'; end if;
  select count(*),count(*) filter(where r.seen_at is null) into total,unread
    from public.lab86_recipients r where r.user_id=auth.uid() and public.lab86_visible(r.alert_id);
  select coalesce(jsonb_agg(to_jsonb(x)),'[]') into items from (
    select a.id,a.template,a.title,a.body,a.priority,a.starts_at,a.ends_at,r.seen_at
    from public.lab86_recipients r join public.lab86_alerts a on a.id=r.alert_id
    where r.user_id=auth.uid() and public.lab86_visible(a.id)
    order by (r.seen_at is null) desc,(a.priority='important') desc,a.starts_at desc,a.id
    limit 25 offset p_offset
  ) x;
  return jsonb_build_object('items',items,'total',total,'unread',unread);
end $$;

create or replace function public.lab86_history(p_offset integer)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare items jsonb; total bigint;
begin
  perform public.lab86_require();
  if p_offset is null or p_offset<0 then raise exception 'Filtro inválido.'; end if;
  select count(*) into total from public.lab86_alerts;
  select coalesce(jsonb_agg(to_jsonb(x)),'[]') into items from (
    select a.id,a.template,a.title,a.body,a.priority,a.scope,g.name as group_name,
      a.created_at,a.starts_at,a.ends_at,a.cancelled_at,
      case when a.cancelled_at is not null then 'cancelled' when a.ends_at<=now() then 'expired'
        when a.starts_at>now() then 'scheduled' else 'active' end as state,
      (select count(*) from public.lab86_recipients r where r.alert_id=a.id) as recipients,
      (select count(*) from public.lab86_recipients r where r.alert_id=a.id and r.seen_at is not null) as seen
    from public.lab86_alerts a left join public.lab7_groups g on g.id=a.group_id
    order by a.created_at desc,a.id limit 25 offset p_offset
  ) x;
  return jsonb_build_object('items',items,'total',total,'custom_enabled',true);
end $$;

revoke all on function
  public.lab86_publish_custom(uuid,text,text,text,text,uuid,uuid[],timestamptz,timestamptz,text),
  public.lab86_inbox(integer),public.lab86_history(integer)
  from public,anon,authenticated;
grant execute on function
  public.lab86_publish_custom(uuid,text,text,text,text,uuid,uuid[],timestamptz,timestamptz,text),
  public.lab86_inbox(integer),public.lab86_history(integer)
  to authenticated;
notify pgrst, 'reload schema';
commit;
