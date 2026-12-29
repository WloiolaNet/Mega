-- 8.3 | Relatórios financeiros somente leitura. Nenhum registro é alterado.
begin;
create or replace function public.lab83_transparency(p_group uuid,p_pool uuid default null)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare original jsonb; totals jsonb; pool_rows jsonb;
begin
 -- The previous RPC enforces active membership, suspension, and group/pool scope.
 original:=public.lab76_transparency(p_group,p_pool);
 with per_member as (
   select a.pool_id,a.due_cents,coalesce(sum(x.amount_cents) filter(where x.status='confirmed'),0)::bigint confirmed
   from public.lab7_allocations a
   join public.lab7_pools b on b.group_id=a.group_id and b.id=a.pool_id and b.deleting_at is null
   left join public.lab7_payments x on x.group_id=a.group_id and x.pool_id=a.pool_id and x.user_id=a.user_id
   where a.group_id=p_group
   group by a.pool_id,a.user_id,a.due_cents
 ), per_pool as (
   select pool_id, sum(greatest(due_cents-confirmed,0))::bigint as balance,
    sum(greatest(confirmed-due_cents,0))::bigint as excess,
    sum(least(due_cents,confirmed))::bigint as credited,
    count(*) filter(where confirmed<due_cents) as unpaid_members
   from per_member group by pool_id
 ), enriched as (
   select j.value||jsonb_build_object('balance',coalesce(q.balance,0),'excess',coalesce(q.excess,0),
    'credited',coalesce(q.credited,0),'unpaid_members',coalesce(q.unpaid_members,0)) as item,j.ordinality
   from jsonb_array_elements(original->'pools') with ordinality j
   left join per_pool q on q.pool_id=(j.value->>'id')::uuid
 )
 select coalesce(jsonb_agg(item order by ordinality),'[]'),
 jsonb_build_object('balance',coalesce(sum((item->>'balance')::bigint),0),
   'excess',coalesce(sum((item->>'excess')::bigint),0),
   'credited',coalesce(sum((item->>'credited')::bigint),0),
   'unpaid_allocations',coalesce(sum((item->>'unpaid_members')::bigint),0))
 into pool_rows,totals from enriched;
 return original||jsonb_build_object('group',(original->'group')||totals,'pools',pool_rows);
end $$;

-- Only the member's own payment rows or the explicitly authorized financial manager's
-- rows. Expenses are the same sanitized public-to-group information as the existing
-- portal; no receipt path, email, reviewer, review note or account identifier is exposed.
-- Payment period = record creation date in Sao Paulo, not unverified bank settlement date.
create or replace function public.lab83_statement(
 p_group uuid,p_pool uuid,p_scope text,p_from date,p_to date,p_status text,p_offset integer,p_limit integer
) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
 if auth.uid() is null or not public.lab7_is_member(p_group) or not exists(
  select 1 from public.lab7_pools b where b.group_id=p_group and b.id=p_pool and b.deleting_at is null
 ) then raise exception 'Bolão indisponível ou acesso negado.';end if;
 if p_scope is null or p_scope not in ('mine','payments','expenses') then raise exception 'Escopo inválido.';end if;
 if p_scope='payments' and not public.lab7_can(p_group,'finance') then raise exception 'Consulta financeira não autorizada.';end if;
 if p_offset is null or p_offset<0 or p_limit is null or p_limit not between 1 and 1000
   or (p_from is not null and p_to is not null and p_from>p_to)
   or p_status is null or (p_scope='expenses' and p_status<>'all')
   or p_status not in ('all','uploading','submitted','confirmed','rejected','cancelled') then raise exception 'Filtros inválidos.';end if;
 with records as (
  select x.id,(x.created_at at time zone 'America/Sao_Paulo')::date as record_date,
   x.created_at,x.reviewed_at,case when p_scope='mine' then 'Você' else m.nickname end as label,
   x.status as status,x.amount_cents,(''::text) as description
   from public.lab7_payments x join public.lab7_members m on m.group_id=x.group_id and m.user_id=x.user_id
   where p_scope in ('mine','payments') and x.group_id=p_group and x.pool_id=p_pool
    and (p_scope='payments' or x.user_id=auth.uid()) and (p_status='all' or x.status=p_status)
  union all
  select e.id,e.expense_date,e.created_at,null,e.category,e.proof_state,e.amount_cents,e.description
   from public.lab76_expenses e where p_scope='expenses' and e.group_id=p_group and e.pool_id=p_pool and e.voided_at is null
 ), filtered as materialized (
  select * from records where (p_from is null or record_date>=p_from) and (p_to is null or record_date<=p_to)
 ), page_rows as (
  select record_date,reviewed_at,label,status,amount_cents,description,created_at,id from filtered
  order by record_date desc,created_at desc,id desc offset p_offset limit p_limit
 )
 select jsonb_build_object('total',(select count(*) from filtered),
   'amount',(select coalesce(sum(amount_cents),0) from filtered),
   'confirmed',(select coalesce(sum(amount_cents) filter(where status='confirmed'),0) from filtered),
   'items',coalesce((select jsonb_agg(to_jsonb(r)-'id'-'created_at' order by record_date desc,created_at desc,id desc) from page_rows r),'[]'::jsonb))
 into result;
 return result;
end $$;
revoke all on function public.lab83_transparency(uuid,uuid),public.lab83_statement(uuid,uuid,text,date,date,text,integer,integer) from public,anon,authenticated;
grant execute on function public.lab83_transparency(uuid,uuid),public.lab83_statement(uuid,uuid,text,date,date,text,integer,integer) to authenticated;
commit;
