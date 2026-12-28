-- MegaSena Lab 7.5 — publicação central de resultados, sem alterar bolões ou pagamentos.
begin;
create table if not exists public.lab75_result_editors (
 user_id uuid primary key references auth.users(id) on delete cascade
);
create table if not exists public.lab75_results (
 contest integer primary key check(contest > 0),
 draw_date date not null,
 nums smallint[] not null check(cardinality(nums)=6),
 virada_year integer unique check(virada_year between 2009 and 2200),
 rates bigint[] not null default array[null,null,null]::bigint[] check(cardinality(rates)=3),
 source text not null check(source in ('manual','caixa')),
 revision integer not null check(revision > 0),
 updated_at timestamptz not null default now()
);
create table if not exists public.lab75_result_audit (
 id bigint generated always as identity primary key,
 contest integer not null references public.lab75_results(contest),
 revision integer not null,
 actor uuid references auth.users(id) on delete set null,
 reason text not null,
 previous jsonb,
 current_data jsonb not null,
 created_at timestamptz not null default now(),
 unique(contest,revision)
);
alter table public.lab75_result_editors enable row level security;
alter table public.lab75_results enable row level security;
alter table public.lab75_result_audit enable row level security;
revoke all on public.lab75_result_editors,public.lab75_results,public.lab75_result_audit from public,anon,authenticated;
grant select on public.lab75_results,public.lab75_result_audit to authenticated;
-- Conceda acesso somente a contas verificadas, mediante ação explícita no SQL Editor.
-- Exemplo (substitua pelo UUID verificado, nunca pela chave de serviço):
-- insert into public.lab75_result_editors(user_id) values ('UUID_DA_CONTA') on conflict do nothing;
create or replace function public.lab75_can_edit_results()
returns boolean language sql stable security definer set search_path='' as $$
 select auth.uid() is not null and exists(select 1 from public.lab75_result_editors where user_id=auth.uid())
$$;
revoke all on function public.lab75_can_edit_results() from public,anon,authenticated;
grant execute on function public.lab75_can_edit_results() to authenticated;
drop policy if exists lab75_result_read on public.lab75_results;
create policy lab75_result_read on public.lab75_results for select to authenticated using(true);
drop policy if exists lab75_audit_read on public.lab75_result_audit;
create policy lab75_audit_read on public.lab75_result_audit for select to authenticated using(public.lab75_can_edit_results());

create or replace function public.lab75_save_result(
 p_contest integer,p_date date,p_nums smallint[],p_virada_year integer,p_rates bigint[],
 p_source text,p_revision integer,p_reason text
) returns public.lab75_results language plpgsql security definer set search_path='' as $$
declare before_row public.lab75_results; after_row public.lab75_results; ordered_nums smallint[]; why text;
begin
 if not public.lab75_can_edit_results() then raise exception 'Sem autorização para publicar resultados.' using errcode='42501'; end if;
 if p_contest is null or p_contest<1 or p_date is null or p_date<date '1996-03-11' or p_date>(now() at time zone 'America/Sao_Paulo')::date then raise exception 'Concurso ou data inválidos.'; end if;
 if p_nums is null or array_ndims(p_nums)<>1 or cardinality(p_nums)<>6 or exists(select 1 from unnest(p_nums) as n where n is null or n<1 or n>60) or (select count(distinct n) from unnest(p_nums) as n)<>6 then raise exception 'Informe seis dezenas distintas de 1 a 60.'; end if;
 if p_virada_year is not null then
  if p_virada_year not between 2009 and 2200 then raise exception 'Edição especial inválida.'; end if;
  if p_date<make_date(p_virada_year,12,1) or p_date>make_date(p_virada_year+1,1,7) then raise exception 'Data incompatível com o ano da edição da Virada.'; end if;
 end if;
 if p_rates is null or array_ndims(p_rates)<>1 or cardinality(p_rates)<>3 or exists(select 1 from unnest(p_rates) as r where r<0 or r>100000000000000) then raise exception 'Rateios inválidos.'; end if;
 if p_source is null or p_source not in ('manual','caixa') or p_revision is null or p_revision<0 then raise exception 'Origem ou revisão inválida.'; end if;
 select array_agg(n order by n) into ordered_nums from unnest(p_nums) n;
 why=trim(coalesce(p_reason,''));
 if length(why)>500 then raise exception 'Motivo limitado a 500 caracteres.'; end if;
 perform pg_advisory_xact_lock(75,p_contest);
 select * into before_row from public.lab75_results where contest=p_contest for update;
 if found then
  if before_row.revision<>p_revision then raise exception 'Resultado atualizado por outra sessão. Recarregue antes de alterar.'; end if;
  if length(why)<5 then raise exception 'Informe o motivo da alteração (mínimo de 5 caracteres).'; end if;
  update public.lab75_results set draw_date=p_date,nums=ordered_nums,virada_year=p_virada_year,rates=p_rates,source=p_source,revision=revision+1,updated_at=now()
   where contest=p_contest returning * into after_row;
 else
  if p_revision<>0 then raise exception 'Resultado alterado. Recarregue a base.'; end if;
  insert into public.lab75_results(contest,draw_date,nums,virada_year,rates,source,revision) values(p_contest,p_date,ordered_nums,p_virada_year,p_rates,p_source,1) returning * into after_row;
  if why='' then why='Publicação inicial'; end if;
 end if;
 insert into public.lab75_result_audit(contest,revision,actor,reason,previous,current_data)
 values(after_row.contest,after_row.revision,auth.uid(),why,case when after_row.revision=1 then null else to_jsonb(before_row) end,to_jsonb(after_row));
 return after_row;
end $$;
revoke all on function public.lab75_save_result(integer,date,smallint[],integer,bigint[],text,integer,text) from public,anon,authenticated;
grant execute on function public.lab75_save_result(integer,date,smallint[],integer,bigint[],text,integer,text) to authenticated;
commit;
