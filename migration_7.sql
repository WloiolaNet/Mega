-- MegaSena Lab 7.0 | multi-grupos, cotas e comprovantes privados.
-- Não altera nem remove as tabelas das versões anteriores.
begin;
create table if not exists public.lab7_groups (
 id uuid primary key default gen_random_uuid(),
 owner_id uuid not null references auth.users(id),
 name text not null check (length(btrim(name)) between 1 and 100),
 created_at timestamptz not null default now()
);
create table if not exists public.lab7_members (
 group_id uuid not null references public.lab7_groups(id),
 user_id uuid not null references auth.users(id),
 nickname text not null check (length(btrim(nickname)) between 1 and 80),
 active boolean not null default true,
 joined_at timestamptz not null default now(),
 primary key(group_id,user_id)
);
create table if not exists public.lab7_invites (
 code uuid primary key default gen_random_uuid(),
 group_id uuid not null references public.lab7_groups(id),
 created_at timestamptz not null default now(),
 expires_at timestamptz not null default now()+interval '7 days',
 used_by uuid references auth.users(id),
 used_at timestamptz,
 revoked_at timestamptz
);
create table if not exists public.lab7_pools (
 id uuid primary key default gen_random_uuid(),
 group_id uuid not null references public.lab7_groups(id),
 name text not null check(length(btrim(name)) between 1 and 100),
 kind text not null check(kind in ('virada','all')),
 target integer not null check(target between 1 and 100000),
 games jsonb not null check(jsonb_typeof(games)='array' and jsonb_array_length(games) between 1 and 200 and octet_length(games::text)<50000),
 created_at timestamptz not null default now(),
 unique(group_id,id)
);
create table if not exists public.lab7_allocations (
 group_id uuid not null,
 pool_id uuid not null,
 user_id uuid not null,
 shares integer not null check(shares between 1 and 100000),
 due_cents bigint not null check(due_cents between 1 and 100000000),
 created_at timestamptz not null default now(),
 primary key(pool_id,user_id),
 foreign key(group_id,pool_id) references public.lab7_pools(group_id,id),
 foreign key(group_id,user_id) references public.lab7_members(group_id,user_id)
);
create table if not exists public.lab7_payments (
 id uuid primary key default gen_random_uuid(),
 group_id uuid not null,
 pool_id uuid not null,
 user_id uuid not null,
 amount_cents bigint not null check(amount_cents between 1 and 100000000),
 method text not null default 'pix' check(method='pix'),
 status text not null default 'uploading' check(status in ('uploading','submitted','confirmed','rejected','cancelled')),
 receipt_path text not null unique,
 mime text not null check(mime in ('application/pdf','image/jpeg','image/png')),
 created_at timestamptz not null default now(),
 submitted_at timestamptz,
 reviewed_at timestamptz,
 reviewed_by uuid references auth.users(id),
 review_note text check(length(review_note)<=300),
 foreign key(group_id,pool_id) references public.lab7_pools(group_id,id),
 foreign key(pool_id,user_id) references public.lab7_allocations(pool_id,user_id)
);
create unique index if not exists lab7_one_open_payment on public.lab7_payments(pool_id,user_id) where status in ('uploading','submitted');
create index if not exists lab7_member_user on public.lab7_members(user_id,active);
create index if not exists lab7_pool_group on public.lab7_pools(group_id);
create index if not exists lab7_payment_group_user on public.lab7_payments(group_id,user_id);

create or replace function public.lab7_is_owner(g uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.lab7_groups a where a.id=g and a.owner_id=(select auth.uid()))
$$;
create or replace function public.lab7_is_member(g uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.lab7_members m where m.group_id=g and m.user_id=(select auth.uid()) and m.active)
$$;

alter table public.lab7_groups enable row level security;
alter table public.lab7_members enable row level security;
alter table public.lab7_invites enable row level security;
alter table public.lab7_pools enable row level security;
alter table public.lab7_allocations enable row level security;
alter table public.lab7_payments enable row level security;
revoke all on public.lab7_groups,public.lab7_members,public.lab7_invites,public.lab7_pools,public.lab7_allocations,public.lab7_payments from public,anon,authenticated;
grant select on public.lab7_groups,public.lab7_members,public.lab7_invites,public.lab7_pools,public.lab7_allocations,public.lab7_payments to authenticated;
drop policy if exists lab7_group_read on public.lab7_groups;
create policy lab7_group_read on public.lab7_groups for select to authenticated using(public.lab7_is_member(id));
drop policy if exists lab7_members_read on public.lab7_members;
create policy lab7_members_read on public.lab7_members for select to authenticated using(public.lab7_is_member(group_id) and (public.lab7_is_owner(group_id) or user_id=(select auth.uid())));
drop policy if exists lab7_invites_read on public.lab7_invites;
create policy lab7_invites_read on public.lab7_invites for select to authenticated using(public.lab7_is_owner(group_id));
drop policy if exists lab7_pools_read on public.lab7_pools;
create policy lab7_pools_read on public.lab7_pools for select to authenticated using(public.lab7_is_member(group_id));
drop policy if exists lab7_allocations_read on public.lab7_allocations;
create policy lab7_allocations_read on public.lab7_allocations for select to authenticated using(public.lab7_is_member(group_id) and (public.lab7_is_owner(group_id) or user_id=(select auth.uid())));
drop policy if exists lab7_payments_read on public.lab7_payments;
create policy lab7_payments_read on public.lab7_payments for select to authenticated using(public.lab7_is_member(group_id) and (public.lab7_is_owner(group_id) or user_id=(select auth.uid())));

-- Escritas exclusivamente por RPC: evita alterar permissões, valores ou estados pelo cliente.
create or replace function public.lab7_create_group(p_name text,p_nickname text) returns uuid language plpgsql security definer set search_path='' as $$
declare g uuid; u uuid:=auth.uid();
begin
 if u is null then raise exception 'Login obrigatório'; end if;
 insert into public.lab7_groups(owner_id,name) values(u,btrim(p_name)) returning id into g;
 insert into public.lab7_members(group_id,user_id,nickname) values(g,u,btrim(p_nickname));
 return g;
end $$;
create or replace function public.lab7_make_invite(p_group uuid) returns uuid language plpgsql security definer set search_path='' as $$
declare c uuid;
begin
 if not public.lab7_is_owner(p_group) then raise exception 'Acesso negado'; end if;
 insert into public.lab7_invites(group_id) values(p_group) returning code into c; return c;
end $$;
create or replace function public.lab7_revoke_invite(p_code uuid) returns void language plpgsql security definer set search_path='' as $$
begin
 update public.lab7_invites set revoked_at=now() where code=p_code and public.lab7_is_owner(group_id) and used_at is null and revoked_at is null;
 if not found then raise exception 'Convite indisponível'; end if;
end $$;
create or replace function public.lab7_join(p_code uuid,p_nickname text) returns uuid language plpgsql security definer set search_path='' as $$
declare g uuid; u uuid:=auth.uid();
begin
 if u is null then raise exception 'Login obrigatório'; end if;
 select group_id into g from public.lab7_invites where code=p_code and used_at is null and revoked_at is null and expires_at>now() for update;
 if g is null then raise exception 'Convite inválido, usado ou expirado'; end if;
 if public.lab7_is_member(g) then raise exception 'Conta já integrante'; end if;
 insert into public.lab7_members(group_id,user_id,nickname,active) values(g,u,btrim(p_nickname),true)
 on conflict(group_id,user_id) do update set nickname=excluded.nickname,active=true,joined_at=now();
 update public.lab7_invites set used_by=u,used_at=now() where code=p_code;
 return g;
end $$;
create or replace function public.lab7_revoke_member(p_group uuid,p_user uuid) returns void language plpgsql security definer set search_path='' as $$
begin
 if not public.lab7_is_owner(p_group) or p_user=auth.uid() then raise exception 'Acesso negado'; end if;
 update public.lab7_members set active=false where group_id=p_group and user_id=p_user and active;
 if not found then raise exception 'Membro indisponível'; end if;
end $$;
create or replace function public.lab7_create_pool(p_group uuid,p_name text,p_kind text,p_target integer,p_games jsonb) returns uuid language plpgsql security definer set search_path='' as $$
declare pid uuid; g jsonb; n jsonb; c int; distinct_c int;
begin
 if not public.lab7_is_owner(p_group) then raise exception 'Acesso negado'; end if;
 if jsonb_typeof(p_games) is distinct from 'array' or jsonb_array_length(p_games) not between 1 and 200 then raise exception 'Jogos inválidos'; end if;
 for g in select value from jsonb_array_elements(p_games) loop
  if jsonb_typeof(g) is distinct from 'array' or jsonb_array_length(g) not between 6 and 20 then raise exception 'Cada jogo precisa de 6 a 20 dezenas'; end if;
  for n in select value from jsonb_array_elements(g) loop
   if jsonb_typeof(n) is distinct from 'number' or n::text !~ '^[0-9]+$' or (n::text)::numeric not between 1 and 60 then raise exception 'Dezena inválida'; end if;
  end loop;
  select count(*),count(distinct value) into c,distinct_c from jsonb_array_elements(g);
  if c<>distinct_c then raise exception 'Dezenas repetidas no jogo'; end if;
 end loop;
 insert into public.lab7_pools(group_id,name,kind,target,games) values(p_group,btrim(p_name),p_kind,p_target,p_games) returning id into pid;
 return pid;
end $$;
create or replace function public.lab7_set_allocation(p_pool uuid,p_user uuid,p_shares integer,p_due_cents bigint) returns void language plpgsql security definer set search_path='' as $$
declare g uuid;
begin
 select group_id into g from public.lab7_pools where id=p_pool;
 if g is null or not public.lab7_is_owner(g) then raise exception 'Acesso negado'; end if;
 if not exists(select 1 from public.lab7_members where group_id=g and user_id=p_user and active) then raise exception 'Integrante não autorizado'; end if;
 -- locks existing allocation so initiation of payment and editing cannot race
 perform 1 from public.lab7_allocations where pool_id=p_pool and user_id=p_user for update;
 if exists(select 1 from public.lab7_payments where pool_id=p_pool and user_id=p_user and status<>'cancelled') then raise exception 'Cota com registro de pagamento não pode ser alterada'; end if;
 insert into public.lab7_allocations(group_id,pool_id,user_id,shares,due_cents) values(g,p_pool,p_user,p_shares,p_due_cents)
 on conflict(pool_id,user_id) do update set shares=excluded.shares,due_cents=excluded.due_cents;
end $$;
create or replace function public.lab7_begin_payment(p_pool uuid,p_amount bigint,p_mime text) returns uuid language plpgsql security definer set search_path='' as $$
declare a public.lab7_allocations%rowtype; u uuid:=auth.uid(); pid uuid:=gen_random_uuid(); paid bigint;
begin
 select * into a from public.lab7_allocations where pool_id=p_pool and user_id=u for update;
 if not found or not public.lab7_is_member(a.group_id) then raise exception 'Cota indisponível'; end if;
 if exists(select 1 from public.lab7_payments where pool_id=p_pool and user_id=u and status in ('uploading','submitted')) then raise exception 'Já existe um pagamento em processamento'; end if;
 select coalesce(sum(amount_cents),0) into paid from public.lab7_payments where pool_id=p_pool and user_id=u and status='confirmed';
 if p_amount is null or p_amount<1 or p_amount>a.due_cents-paid then raise exception 'Valor maior que o saldo ou inválido'; end if;
 insert into public.lab7_payments(id,group_id,pool_id,user_id,amount_cents,receipt_path,mime)
 values(pid,a.group_id,p_pool,u,p_amount,a.group_id::text||'/'||p_pool::text||'/'||u::text||'/'||pid::text,p_mime);
 return pid;
end $$;
create or replace function public.lab7_submit_payment(p_payment uuid) returns void language plpgsql security definer set search_path='' as $$
declare p public.lab7_payments%rowtype;
begin
 select * into p from public.lab7_payments where id=p_payment and user_id=auth.uid() for update;
 if not found or not public.lab7_is_member(p.group_id) or p.status<>'uploading' then raise exception 'Pagamento indisponível'; end if;
 if not exists(select 1 from storage.objects o where o.bucket_id='lab7-pix-private' and o.name=p.receipt_path and o.metadata->>'mimetype'=p.mime and case when o.metadata->>'size' ~ '^[0-9]+$' then (o.metadata->>'size')::numeric between 1 and 5242880 else false end) then raise exception 'Comprovante não localizado ou inválido'; end if;
 update public.lab7_payments set status='submitted',submitted_at=now() where id=p_payment;
end $$;
create or replace function public.lab7_cancel_upload(p_payment uuid) returns void language plpgsql security definer set search_path='' as $$
begin
 update public.lab7_payments set status='cancelled' where id=p_payment and user_id=auth.uid() and public.lab7_is_member(group_id) and status='uploading';
 if not found then raise exception 'Envio não pode ser cancelado'; end if;
end $$;
create or replace function public.lab7_review_payment(p_payment uuid,p_accept boolean,p_note text) returns void language plpgsql security definer set search_path='' as $$
declare p public.lab7_payments%rowtype; due bigint; paid bigint;
begin
 select * into p from public.lab7_payments where id=p_payment for update;
 if not found or not public.lab7_is_owner(p.group_id) or p.status<>'submitted' or p_accept is null then raise exception 'Acesso negado ou pagamento indisponível'; end if;
 select due_cents into due from public.lab7_allocations where pool_id=p.pool_id and user_id=p.user_id for update;
 select coalesce(sum(amount_cents),0) into paid from public.lab7_payments where pool_id=p.pool_id and user_id=p.user_id and status='confirmed';
 if p_accept and p.amount_cents>due-paid then raise exception 'Valor excede saldo'; end if;
 update public.lab7_payments set status=case when p_accept then 'confirmed' else 'rejected' end,reviewed_at=now(),reviewed_by=auth.uid(),review_note=left(coalesce(p_note,''),300) where id=p_payment;
end $$;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
 values ('lab7-pix-private','lab7-pix-private',false,5242880,array['image/jpeg','image/png','application/pdf'])
 on conflict(id) do nothing;
do $$ begin
 if not exists(select 1 from storage.buckets where id='lab7-pix-private' and not public and file_size_limit=5242880 and allowed_mime_types @> array['image/jpeg','image/png','application/pdf']::text[] and cardinality(allowed_mime_types)=3) then raise exception 'Bucket pré-existente não é privado ou tem configuração diferente'; end if;
end $$;
create or replace function public.lab7_can_upload(p_path text) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.lab7_payments p where p.receipt_path=p_path and p.user_id=(select auth.uid()) and p.status='uploading' and public.lab7_is_member(p.group_id))
$$;
create or replace function public.lab7_can_download(p_path text) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.lab7_payments p where p.receipt_path=p_path and public.lab7_is_member(p.group_id) and (p.user_id=(select auth.uid()) or (public.lab7_is_owner(p.group_id) and p.status in ('submitted','confirmed','rejected'))))
$$;
drop policy if exists lab7_pix_upload on storage.objects;
create policy lab7_pix_upload on storage.objects for insert to authenticated with check(bucket_id='lab7-pix-private' and public.lab7_can_upload(name));
drop policy if exists lab7_pix_read on storage.objects;
create policy lab7_pix_read on storage.objects for select to authenticated using(bucket_id='lab7-pix-private' and public.lab7_can_download(name));
-- Restrictive policies prevent broader pre-existing permissive policies from opening this private bucket.
drop policy if exists lab7_pix_guard_read on storage.objects;
create policy lab7_pix_guard_read on storage.objects as restrictive for select to authenticated using(case when bucket_id='lab7-pix-private' then auth.uid() is not null and public.lab7_can_download(name) else true end);
drop policy if exists lab7_pix_guard_insert on storage.objects;
create policy lab7_pix_guard_insert on storage.objects as restrictive for insert to authenticated with check(case when bucket_id='lab7-pix-private' then auth.uid() is not null and public.lab7_can_upload(name) else true end);
drop policy if exists lab7_pix_anon_read on storage.objects;
create policy lab7_pix_anon_read on storage.objects as restrictive for select to anon using(bucket_id<>'lab7-pix-private');
drop policy if exists lab7_pix_anon_insert on storage.objects;
create policy lab7_pix_anon_insert on storage.objects as restrictive for insert to anon with check(bucket_id<>'lab7-pix-private');
drop policy if exists lab7_pix_guard_update on storage.objects;
create policy lab7_pix_guard_update on storage.objects as restrictive for update to public using(bucket_id<>'lab7-pix-private') with check(bucket_id<>'lab7-pix-private');
drop policy if exists lab7_pix_guard_delete on storage.objects;
create policy lab7_pix_guard_delete on storage.objects as restrictive for delete to public using(bucket_id<>'lab7-pix-private');

-- explicit grants to authenticated only. Security-definer functions always check auth.uid().
do $$ declare f record; begin
 for f in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on p.pronamespace=n.oid where n.nspname='public' and p.proname in ('lab7_is_owner','lab7_is_member','lab7_create_group','lab7_make_invite','lab7_revoke_invite','lab7_join','lab7_revoke_member','lab7_create_pool','lab7_set_allocation','lab7_begin_payment','lab7_submit_payment','lab7_cancel_upload','lab7_review_payment','lab7_can_upload','lab7_can_download') loop
  execute format('revoke all on function %s from public,anon,authenticated',f.sig);
  execute format('grant execute on function %s to authenticated',f.sig);
 end loop;
end $$;
grant usage on schema public to authenticated;
commit;
