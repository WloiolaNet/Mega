-- 7.0.3: perfis por grupo, criação controlada, acompanhamento e auditoria.
-- Não exclui grupos, jogos, cotas, contas ou comprovantes. Integrantes anteriores
-- passam a visualizadores; proprietários existentes são criadores autorizados.
begin;
alter table public.lab7_members add column if not exists access_role text not null default 'viewer' check(access_role in ('viewer','participant','administrator'));
alter table public.lab7_members add column if not exists permissions text[] not null default '{}'
 check(permissions <@ array['members','publish','finance','audit','receipt','ack']::text[]);
alter table public.lab7_members add column if not exists menus text[] not null default '{}'
 check(menus <@ array['overview','dashboard','intelligence','generator','conference','mygames','budget','expert','models','groups','backtest','simulation','history','settings']::text[]);
create table if not exists public.lab7_creators(user_id uuid primary key references auth.users(id), enabled boolean not null default true);
alter table public.lab7_creators enable row level security;
revoke all on public.lab7_creators from public,anon,authenticated;
insert into public.lab7_creators(user_id) select distinct owner_id from public.lab7_groups on conflict(user_id) do nothing;

create or replace function public.lab7_can_create_group() returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.lab7_creators where user_id=(select auth.uid()) and enabled)
$$;
-- Mantém grupos legados, mas não deixa a versão anterior contornar a criação controlada.
do $$begin
 if to_regclass('public.lab6_groups') is not null then
  execute 'insert into public.lab7_creators(user_id) select distinct owner_id from public.lab6_groups on conflict(user_id) do nothing';
  execute 'drop policy if exists lab6_group_create on public.lab6_groups';
  execute 'create policy lab6_group_create on public.lab6_groups for insert to authenticated with check(owner_id=(select auth.uid()) and public.lab7_can_create_group())';
 end if;
end $$;
create or replace function public.lab7_can(g uuid,p_action text) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.lab7_members m join public.lab7_groups gr on gr.id=m.group_id
 where m.group_id=g and m.user_id=(select auth.uid()) and m.active and
 p_action=any(array['members','publish','finance','audit','receipt','ack']) and
 (gr.owner_id=m.user_id or (m.access_role='administrator' and p_action=any(m.permissions)) or
 (m.access_role='participant' and p_action in ('receipt','ack'))))
$$;
create or replace function public.lab7_set_access(p_group uuid,p_user uuid,p_role text,p_permissions text[],p_menus text[])
returns void language plpgsql security definer set search_path='' as $$
begin
 if not public.lab7_is_owner(p_group) or p_user is null or p_user=auth.uid() then raise exception 'Somente o proprietário pode configurar perfis'; end if;
 if p_role is null or p_role not in ('viewer','participant','administrator') then raise exception 'Perfil inválido'; end if;
 if p_permissions is null or p_menus is null or array_position(p_permissions,null) is not null or array_position(p_menus,null) is not null or
 not (p_permissions <@ array['members','publish','finance','audit','receipt','ack']::text[]) or
 not (p_menus <@ array['overview','dashboard','intelligence','generator','conference','mygames','budget','expert','models','groups','backtest','simulation','history','settings']::text[]) then raise exception 'Permissões inválidas'; end if;
 perform 1 from public.lab7_groups where id=p_group for update;
 update public.lab7_members set access_role=p_role,permissions=case when p_role='administrator' then p_permissions else '{}'::text[] end,
 menus=case when p_role='administrator' then p_menus else '{}'::text[] end where group_id=p_group and user_id=p_user and active;
 if not found then raise exception 'Integrante indisponível'; end if;
end $$;
-- Administração delegada não significa propriedade, nem autorização global de criação.
drop policy if exists lab7_members_read on public.lab7_members;
create policy lab7_members_read on public.lab7_members for select to authenticated using(public.lab7_is_member(group_id) and
 (user_id=(select auth.uid()) or public.lab7_can(group_id,'members') or public.lab7_can(group_id,'finance') or public.lab7_can(group_id,'audit')));
drop policy if exists lab7_invites_read on public.lab7_invites;
create policy lab7_invites_read on public.lab7_invites for select to authenticated using(public.lab7_can(group_id,'members'));
drop policy if exists lab7_allocations_read on public.lab7_allocations;
create policy lab7_allocations_read on public.lab7_allocations for select to authenticated using(public.lab7_is_member(group_id) and (public.lab7_can(group_id,'finance') or user_id=(select auth.uid())));
drop policy if exists lab7_payments_read on public.lab7_payments;
create policy lab7_payments_read on public.lab7_payments for select to authenticated using(public.lab7_is_member(group_id) and (public.lab7_can(group_id,'finance') or user_id=(select auth.uid())));


create or replace function public.lab7_create_group(p_name text,p_nickname text) returns uuid language plpgsql security definer set search_path='' as $$
declare g uuid; u uuid:=auth.uid();
begin
 if u is null or not public.lab7_can_create_group() then raise exception 'Conta não autorizada a criar grupos'; end if;
 insert into public.lab7_groups(owner_id,name) values(u,btrim(p_name)) returning id into g;
 insert into public.lab7_members(group_id,user_id,nickname) values(g,u,btrim(p_nickname));
 return g;
end $$;

create or replace function public.lab7_make_invite(p_group uuid) returns uuid language plpgsql security definer set search_path='' as $$
declare c uuid;
begin
 if not public.lab7_can(p_group,'members') then raise exception 'Acesso negado'; end if;
 insert into public.lab7_invites(group_id) values(p_group) returning code into c; return c;
end $$;

create or replace function public.lab7_revoke_invite(p_code uuid) returns void language plpgsql security definer set search_path='' as $$
begin
 update public.lab7_invites set revoked_at=now() where code=p_code and public.lab7_can(group_id,'members') and used_at is null and revoked_at is null;
 if not found then raise exception 'Convite indisponível'; end if;
end $$;

create or replace function public.lab7_make_email_invite(p_group uuid,p_email text,p_nickname text)
returns uuid language plpgsql security definer set search_path='' as $$
declare c uuid; e text:=lower(btrim(p_email)); nick text:=btrim(coalesce(p_nickname,''));
begin
 if not public.lab7_can(p_group,'members') then raise exception 'Acesso negado'; end if;
 if e is null or length(e)>254 or e !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' then raise exception 'Informe um e-mail válido'; end if;
 if length(nick)>80 then raise exception 'Nome muito longo'; end if;
 -- Serializa criação de convites deste grupo; reenvio invalida o código anterior.
 perform 1 from public.lab7_groups where id=p_group for update;
 update public.lab7_invites set revoked_at=now() where group_id=p_group and invited_email=e and used_at is null and revoked_at is null;
 insert into public.lab7_invites(group_id,invited_email,invited_name)
 values(p_group,e,nullif(nick,'')) returning code into c;
 return c;
end $$;

create or replace function public.lab7_join(p_code uuid,p_nickname text)
returns uuid language plpgsql security definer set search_path='' as $$
declare i public.lab7_invites%rowtype; u uuid:=auth.uid(); e text; nick text;
begin
 if u is null then raise exception 'Login obrigatório'; end if;
 select lower(email) into e from auth.users where id=u and email_confirmed_at is not null;
 if e is null then raise exception 'Confirme seu e-mail antes de aceitar o convite'; end if;
 select * into i from public.lab7_invites where code=p_code;
 if not found then raise exception 'Convite inválido, usado ou expirado'; end if;
 -- Sempre trave o grupo antes do convite. Revogação utiliza a mesma ordem.
 perform 1 from public.lab7_groups where id=i.group_id for update;
 select * into i from public.lab7_invites where code=p_code for update;
 if not found then raise exception 'Convite inválido, usado ou expirado'; end if;
 -- Idempotência: acessos já aceitos pela mesma conta apenas abrem o grupo; não reativam revogações.
 if i.used_by=u and i.used_at is not null and public.lab7_is_member(i.group_id) then return i.group_id; end if;
 if i.used_at is not null or i.revoked_at is not null or i.expires_at<=now() then raise exception 'Convite inválido, usado ou expirado'; end if;
 if i.invited_email is not null and i.invited_email<>e then raise exception 'Este convite pertence a outro e-mail'; end if;
 if public.lab7_is_member(i.group_id) then
  -- O administrador que abriu seu próprio convite não o consome.
  if i.invited_email=e then update public.lab7_invites set used_by=u,used_at=now() where code=p_code; end if;
  return i.group_id;
 end if;
 nick:=coalesce(nullif(btrim(i.invited_name),''),nullif(btrim(p_nickname),''),'Integrante');
 if length(nick)>80 then raise exception 'Nome muito longo'; end if;
 insert into public.lab7_members(group_id,user_id,nickname,active) values(i.group_id,u,nick,true)
 on conflict(group_id,user_id) do update set nickname=excluded.nickname,active=true,joined_at=now(),access_role='viewer',permissions='{}',menus='{}';
 update public.lab7_invites set used_by=u,used_at=now() where code=p_code;
 return i.group_id;
end $$;

create or replace function public.lab7_revoke_member(p_group uuid,p_user uuid)
returns void language plpgsql security definer set search_path='' as $$
declare e text;
begin
 if not public.lab7_can(p_group,'members') or p_user=auth.uid() then raise exception 'Acesso negado'; end if;
 perform 1 from public.lab7_groups where id=p_group for update;
 if exists(select 1 from public.lab7_groups where id=p_group and owner_id=p_user) or
 (not public.lab7_is_owner(p_group) and exists(select 1 from public.lab7_members where group_id=p_group and user_id=p_user and access_role='administrator')) then raise exception 'Não pode revogar proprietário ou administrador'; end if;
 update public.lab7_members set active=false,access_role='viewer',permissions='{}',menus='{}' where group_id=p_group and user_id=p_user and active;
 if not found then raise exception 'Membro indisponível'; end if;
 select lower(email) into e from auth.users where id=p_user;
 update public.lab7_invites set revoked_at=now() where group_id=p_group and invited_email=e and used_at is null and revoked_at is null;
end $$;

create or replace function public.lab7_create_pool(p_group uuid,p_name text,p_kind text,p_target integer,p_games jsonb) returns uuid language plpgsql security definer set search_path='' as $$
declare pid uuid; g jsonb; n jsonb; c int; distinct_c int;
begin
 if not public.lab7_can(p_group,'publish') then raise exception 'Acesso negado'; end if;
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
 if g is null or not public.lab7_can(g,'finance') then raise exception 'Acesso negado'; end if;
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
 if not found or not public.lab7_can(a.group_id,'receipt') then raise exception 'Cota indisponível'; end if;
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
 if not found or not public.lab7_can(p.group_id,'receipt') or p.status<>'uploading' then raise exception 'Pagamento indisponível'; end if;
 if not exists(select 1 from storage.objects o where o.bucket_id='lab7-pix-private' and o.name=p.receipt_path and o.metadata->>'mimetype'=p.mime and case when o.metadata->>'size' ~ '^[0-9]+$' then (o.metadata->>'size')::numeric between 1 and 5242880 else false end) then raise exception 'Comprovante não localizado ou inválido'; end if;
 update public.lab7_payments set status='submitted',submitted_at=now() where id=p_payment;
end $$;

create or replace function public.lab7_cancel_upload(p_payment uuid) returns void language plpgsql security definer set search_path='' as $$
begin
 update public.lab7_payments set status='cancelled' where id=p_payment and user_id=auth.uid() and public.lab7_can(group_id,'receipt') and status='uploading';
 if not found then raise exception 'Envio não pode ser cancelado'; end if;
end $$;

create or replace function public.lab7_review_payment(p_payment uuid,p_accept boolean,p_note text) returns void language plpgsql security definer set search_path='' as $$
declare p public.lab7_payments%rowtype; due bigint; paid bigint;
begin
 select * into p from public.lab7_payments where id=p_payment for update;
 if not found or not public.lab7_can(p.group_id,'finance') or p.status<>'submitted' or p_accept is null then raise exception 'Acesso negado ou pagamento indisponível'; end if;
 select due_cents into due from public.lab7_allocations where pool_id=p.pool_id and user_id=p.user_id for update;
 select coalesce(sum(amount_cents),0) into paid from public.lab7_payments where pool_id=p.pool_id and user_id=p.user_id and status='confirmed';
 if p_accept and p.amount_cents>due-paid then raise exception 'Valor excede saldo'; end if;
 update public.lab7_payments set status=case when p_accept then 'confirmed' else 'rejected' end,reviewed_at=now(),reviewed_by=auth.uid(),review_note=left(coalesce(p_note,''),300) where id=p_payment;
end $$;

create or replace function public.lab7_can_upload(p_path text) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.lab7_payments p where p.receipt_path=p_path and p.user_id=(select auth.uid()) and p.status='uploading' and public.lab7_can(p.group_id,'receipt'))
$$;

create or replace function public.lab7_can_download(p_path text) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.lab7_payments p where p.receipt_path=p_path and public.lab7_is_member(p.group_id) and (p.user_id=(select auth.uid()) or (public.lab7_can(p.group_id,'finance') and p.status in ('submitted','confirmed','rejected'))))
$$;


-- Importação idempotente de carteira local: cada identificador pode gerar um bolão por grupo.
alter table public.lab7_pools add column if not exists source_record_id uuid;
create unique index if not exists lab7_pool_source_unique on public.lab7_pools(group_id,source_record_id) where source_record_id is not null;
create or replace function public.lab7_publish_saved(p_group uuid,p_record uuid,p_name text,p_kind text,p_target integer,p_games jsonb)
returns uuid language plpgsql security definer set search_path='' as $$
declare old public.lab7_pools%rowtype; pid uuid;
begin
 if p_record is null or not public.lab7_can(p_group,'publish') then raise exception 'Publicação não autorizada'; end if;
 perform 1 from public.lab7_groups where id=p_group for update;
 select * into old from public.lab7_pools where group_id=p_group and source_record_id=p_record;
 if found then
  if old.name=btrim(p_name) and old.kind=p_kind and old.target=p_target and old.games=p_games then return old.id; end if;
  raise exception 'Esta carteira já foi publicada neste grupo com outros dados';
 end if;
 pid:=public.lab7_create_pool(p_group,p_name,p_kind,p_target,p_games);
 update public.lab7_pools set source_record_id=p_record where id=pid;
 return pid;
end $$;
revoke all on function public.lab7_publish_saved(uuid,uuid,text,text,integer,jsonb) from public,anon,authenticated;
grant execute on function public.lab7_publish_saved(uuid,uuid,text,text,integer,jsonb) to authenticated;
-- Rastreamento por usuário e por bolão; o cliente não informa identidade ou horários.
create table if not exists public.lab7_pool_views(
 group_id uuid not null,pool_id uuid not null,user_id uuid not null,
 first_seen_at timestamptz not null default now(),last_seen_at timestamptz not null default now(),ack_at timestamptz,
 primary key(pool_id,user_id),foreign key(group_id,pool_id) references public.lab7_pools(group_id,id),
 foreign key(group_id,user_id) references public.lab7_members(group_id,user_id)
);
alter table public.lab7_pool_views enable row level security;
revoke all on public.lab7_pool_views from public,anon,authenticated;
grant select on public.lab7_pool_views to authenticated;
drop policy if exists lab7_views_read on public.lab7_pool_views;
create policy lab7_views_read on public.lab7_pool_views for select to authenticated using(public.lab7_is_member(group_id) and (user_id=(select auth.uid()) or public.lab7_can(group_id,'audit')));
create or replace function public.lab7_mark_view(p_pool uuid,p_ack boolean default false) returns void language plpgsql security definer set search_path='' as $$
declare g uuid; u uuid:=auth.uid();
begin
 select group_id into g from public.lab7_pools where id=p_pool;
 if g is null or not public.lab7_is_member(g) or u is null then raise exception 'Bolão indisponível'; end if;
 if p_ack is true and not public.lab7_can(g,'ack') then raise exception 'Perfil sem confirmação de ciência'; end if;
 insert into public.lab7_pool_views(group_id,pool_id,user_id,ack_at) values(g,p_pool,u,case when p_ack is true then now() end)
 on conflict(pool_id,user_id) do update set last_seen_at=now(),ack_at=coalesce(public.lab7_pool_views.ack_at,excluded.ack_at);
end $$;
create table if not exists public.lab7_events(
 id bigint generated always as identity primary key,group_id uuid not null references public.lab7_groups(id),
 actor_id uuid, action text not null, subject_id uuid, created_at timestamptz not null default now()
);
create index if not exists lab7_events_group on public.lab7_events(group_id,created_at desc);
alter table public.lab7_events enable row level security;
revoke all on public.lab7_events from public,anon,authenticated;
grant select on public.lab7_events to authenticated;
drop policy if exists lab7_events_read on public.lab7_events;
create policy lab7_events_read on public.lab7_events for select to authenticated using(public.lab7_can(group_id,'audit'));
-- Sem números de jogos, e-mails, códigos, arquivos ou conteúdo de pagamentos no log.
create or replace function public.lab7_event_trigger() returns trigger language plpgsql security definer set search_path='' as $$
declare a text; g uuid; subject uuid;
begin
 g:=new.group_id;
 case tg_table_name
 when 'lab7_members' then
 subject:=new.user_id;
 if tg_op='INSERT' then a:='integrante_adicionado';
 elsif old.active and not new.active then a:='acesso_revogado';
 elsif not old.active and new.active then a:='acesso_reativado';
 elsif old.access_role is distinct from new.access_role or old.permissions is distinct from new.permissions or old.menus is distinct from new.menus then a:='perfil_alterado'; end if;
 when 'lab7_invites' then
 if tg_op='INSERT' then a:='convite_criado'; elsif old.revoked_at is null and new.revoked_at is not null then a:='convite_revogado'; elsif old.used_at is null and new.used_at is not null then a:='convite_aceito'; subject:=new.used_by; end if;
 when 'lab7_pools' then if tg_op='INSERT' then a:='bolao_publicado'; subject:=new.id; end if;
 when 'lab7_allocations' then a:='cotas_atualizadas'; subject:=new.user_id;
 when 'lab7_payments' then subject:=new.user_id; if tg_op='INSERT' then a:='registro_pix_criado'; elsif old.status is distinct from new.status then a:='pix_'||new.status; end if;
 when 'lab7_pool_views' then subject:=new.user_id; if tg_op='INSERT' then a:=case when new.ack_at is null then 'bolao_visualizado' else 'ciencia_confirmada' end; elsif old.ack_at is null and new.ack_at is not null then a:='ciencia_confirmada'; end if;
 else null;
 end case;
 if a is not null then insert into public.lab7_events(group_id,actor_id,action,subject_id) values(g,auth.uid(),a,subject); end if;
 return new;
end $$;
do $$declare t text;begin
 foreach t in array array['lab7_members','lab7_invites','lab7_pools','lab7_allocations','lab7_payments','lab7_pool_views'] loop
 execute format('drop trigger if exists lab7_event_log on public.%I',t);
 execute format('create trigger lab7_event_log after insert or update on public.%I for each row execute function public.lab7_event_trigger()',t);
 end loop;
end $$;
revoke all on function public.lab7_event_trigger() from public,anon,authenticated;
revoke all on function public.lab7_can_create_group(),public.lab7_can(uuid,text),public.lab7_set_access(uuid,uuid,text,text[],text[]),public.lab7_mark_view(uuid,boolean) from public,anon,authenticated;
grant execute on function public.lab7_can_create_group(),public.lab7_can(uuid,text),public.lab7_set_access(uuid,uuid,text,text[],text[]),public.lab7_mark_view(uuid,boolean) to authenticated;
commit;
