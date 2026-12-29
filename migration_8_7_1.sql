-- 8.7.1 | Acrescenta o grupo de destino aos comunicados recebidos.
-- Aplicar sobre a 8.6.1. A assinatura e as permissões da função são mantidas.
begin;

do $check$
begin
  if to_regprocedure('public.lab86_inbox(integer)') is null
     or to_regprocedure('public.lab861_valid_text(text,boolean)') is null then
    raise exception 'A instalação dos comunicados da versão 8.6.1 precisa estar concluída.';
  end if;
end;
$check$;

create or replace function public.lab86_inbox(p_offset integer)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare items jsonb; total bigint; unread bigint;
begin
  if not public.lab86_eligible(auth.uid()) then raise exception 'Conta não autorizada.'; end if;
  if p_offset is null or p_offset<0 then raise exception 'Filtro inválido.'; end if;
  select count(*),count(*) filter(where r.seen_at is null) into total,unread
    from public.lab86_recipients r where r.user_id=auth.uid() and public.lab86_visible(r.alert_id);
  select coalesce(jsonb_agg(to_jsonb(x)),'[]') into items from (
    select a.id,a.template,a.title,a.body,a.priority,a.starts_at,a.ends_at,r.seen_at,
           a.scope,a.group_id,g.name as group_name
    from public.lab86_recipients r
    join public.lab86_alerts a on a.id=r.alert_id
    left join public.lab7_groups g on a.scope='group' and g.id=a.group_id
    where r.user_id=auth.uid() and public.lab86_visible(a.id)
    order by (r.seen_at is null) desc,(a.priority='important') desc,a.starts_at desc,a.id
    limit 25 offset p_offset
  ) x;
  return jsonb_build_object('items',items,'total',total,'unread',unread,'group_context',true);
end $$;

commit;
