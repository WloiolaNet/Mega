-- 8.4 | Diagnóstico administrativo e registros mínimos de acesso e verificação de backup.
-- Não altera grupos, pagamentos, cotas, arquivos privados ou credenciais.
begin;
create table if not exists public.lab84_access(
 user_id uuid not null references auth.users(id) on delete cascade,
 access_day date not null,
 created_at timestamptz not null default now(),
 primary key(user_id,access_day)
);
create index if not exists lab84_access_date on public.lab84_access(created_at desc);
create table if not exists public.lab84_backup_checks(
 kind text not null check(kind in ('database','storage','source','restore')),
 verified_day date not null,
 actor_id uuid references auth.users(id) on delete set null,
 created_at timestamptz not null default now(),
 primary key(kind,verified_day)
);
alter table public.lab84_access enable row level security;
alter table public.lab84_backup_checks enable row level security;
revoke all on public.lab84_access,public.lab84_backup_checks from public,anon,authenticated;
create or replace function public.lab84_require() returns void
language plpgsql stable security definer set search_path='' as $$
begin
 if not public.lab770_is_admin() or not public.lab770_allowed() then
  raise exception 'Central de segurança não autorizada.';
 end if;
end $$;
-- Daily observation of authenticated application access, not an authentication-provider event.
create or replace function public.lab84_record_access() returns boolean
language plpgsql security definer set search_path='' as $$
begin
 if not public.lab770_allowed() or not exists(select 1 from auth.users u where u.id=auth.uid() and u.email_confirmed_at is not null) then
  raise exception 'Acesso não autorizado.';
 end if;
 insert into public.lab84_access(user_id,access_day) values(auth.uid(),(now() at time zone 'America/Sao_Paulo')::date)
 on conflict do nothing;
 return true;
end $$;
create or replace function public.lab84_record_backup(p_kind text) returns boolean
language plpgsql security definer set search_path='' as $$
begin
 perform public.lab84_require();
 if p_kind is null or p_kind not in ('database','storage','source','restore') then raise exception 'Tipo inválido.'; end if;
 insert into public.lab84_backup_checks(kind,verified_day,actor_id) values(p_kind,(now() at time zone 'America/Sao_Paulo')::date,auth.uid())
 on conflict do nothing;
 return true;
end $$;
create or replace function public.lab84_health() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare checks jsonb; inventory jsonb; backups jsonb; mail jsonb;
begin
 perform public.lab84_require();
 select jsonb_agg(jsonb_build_object('name',x.title,'ok',coalesce(c.relrowsecurity,false)) order by x.title) into checks
 from (values ('lab7_groups','Grupos'),('lab7_members','Integrantes'),('lab7_pools','Bolões'),('lab7_allocations','Cotas'),
 ('lab7_payments','Pagamentos'),('lab76_expenses','Despesas'),('lab770_admins','Administradores centrais'),
 ('lab770_audit','Auditoria central'),('lab771_mail_log','Histórico de e-mail'),('lab772_gmail_credential','Credenciais de e-mail'),
 ('lab800_notices','Notificações'),('lab84_access','Acessos'),('lab84_backup_checks','Verificações de backup')) x(tbl,title)
 left join pg_catalog.pg_namespace n on n.nspname='public' left join pg_catalog.pg_class c on c.relnamespace=n.oid and c.relname=x.tbl;
 inventory:=jsonb_build_object('accounts',(select count(*) from auth.users),
 'groups',(select count(*) from public.lab7_groups),'pools',(select count(*) from public.lab7_pools),
 'allocations',(select count(*) from public.lab7_allocations),'payments',(select count(*) from public.lab7_payments),
 'expenses',(select count(*) from public.lab76_expenses),'files',(select count(*) from storage.objects where bucket_id='lab7-pix-private'));
 select coalesce(jsonb_agg(to_jsonb(b) order by b.kind),'[]'::jsonb) into backups from
 (select distinct on (kind) kind,created_at from public.lab84_backup_checks order by kind,verified_day desc) b;
 select jsonb_build_object('accepted',count(*) filter(where status='accepted'),'failed',count(*) filter(where status='failed'),
 'uncertain',count(*) filter(where status='uncertain'),'processing',count(*) filter(where status='processing'),
 'last_accepted',max(finished_at) filter(where status='accepted')) into mail
 from public.lab771_mail_log where created_at>=now()-interval '7 days';
 return jsonb_build_object('checked_at',now(),'inventory',inventory,'rls',checks,'private_bucket',
 exists(select 1 from storage.buckets where id='lab7-pix-private' and public=false),
 'storage_rls',coalesce((select c.relrowsecurity from pg_catalog.pg_class c join pg_catalog.pg_namespace n on n.oid=c.relnamespace where n.nspname='storage' and c.relname='objects'),false),
 'private_guards',(select count(*)=2 from pg_catalog.pg_policy p where p.polrelid='storage.objects'::regclass and p.polname in ('lab7_pix_guard_read','lab7_pix_guard_insert') and not p.polpermissive),
 'backups',backups,'mail',mail);
end $$;
-- Only current central administrators; no group-level details, no paths, no token or passwords.
create or replace function public.lab84_history(p_kind text,p_offset integer default 0) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare entries jsonb; total bigint;
begin
 perform public.lab84_require();
 if p_kind is null or p_kind not in ('access','audit','backup') or p_offset is null or p_offset<0 or p_offset>100000 then raise exception 'Filtro inválido.'; end if;
 if p_kind='access' then
  select count(*) into total from public.lab84_access where created_at>=now()-interval '90 days';
  select coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb) into entries from
  (select a.created_at,u.email as account,'access' as action from public.lab84_access a join auth.users u on u.id=a.user_id
   where a.created_at>=now()-interval '90 days' order by a.created_at desc,a.user_id limit 25 offset p_offset) x;
 elsif p_kind='audit' then
  select count(*) into total from public.lab770_audit;
  select coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb) into entries from
  (select a.created_at,u.email as account,s.email as subject,a.action from public.lab770_audit a
   left join auth.users u on u.id=a.actor_id left join auth.users s on s.id=a.subject_id
   order by a.id desc limit 25 offset p_offset) x;
 else
  select count(*) into total from public.lab84_backup_checks;
  select coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb) into entries from
  (select a.created_at,u.email as account,a.kind as action from public.lab84_backup_checks a
   left join auth.users u on u.id=a.actor_id order by a.created_at desc,a.kind limit 25 offset p_offset) x;
 end if;
 return jsonb_build_object('total',total,'items',entries);
end $$;
revoke all on function public.lab84_require(),public.lab84_record_access(),public.lab84_record_backup(text),public.lab84_health(),public.lab84_history(text,integer) from public,anon,authenticated;
grant execute on function public.lab84_record_access(),public.lab84_record_backup(text),public.lab84_health(),public.lab84_history(text,integer) to authenticated;
commit;
