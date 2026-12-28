-- MegaSena Lab 7.0.4: anexo administrativo de comprovante Pix já realizado.
-- Preserva comprovantes, estados, usuários, cotas, bolões e políticas restritivas.
begin;
alter table public.lab7_payments add column if not exists created_by uuid references auth.users(id);
alter table public.lab7_payments add column if not exists submitted_by uuid references auth.users(id);
alter table public.lab7_payments add column if not exists uploaded_by uuid references auth.users(id);
alter table public.lab7_payments add column if not exists receipt_size_bytes bigint check(receipt_size_bytes between 1 and 5242880);
-- Nas versões anteriores somente o participante podia criar e finalizar seu registro.
update public.lab7_payments set created_by=user_id where created_by is null;
update public.lab7_payments set submitted_by=user_id,uploaded_by=coalesce(uploaded_by,user_id)
 where submitted_at is not null and submitted_by is null;
alter table public.lab7_payments alter column created_by set not null;

-- Financeiro do próprio grupo pode registrar para outro integrante ativo,
-- mesmo se o perfil desse integrante for exclusivamente de leitura.
create or replace function public.lab7_begin_payment_for(p_pool uuid,p_user uuid,p_amount bigint,p_mime text)
returns uuid language plpgsql security definer set search_path='' as $$
declare a public.lab7_allocations%rowtype; actor uuid:=auth.uid(); pid uuid:=gen_random_uuid(); paid bigint;
begin
 if actor is null or p_user is null then raise exception 'Conta ou integrante indisponível'; end if;
 select * into a from public.lab7_allocations where pool_id=p_pool and user_id=p_user for update;
 if not found or not (public.lab7_can(a.group_id,'finance') or (p_user=actor and public.lab7_can(a.group_id,'receipt'))) then raise exception 'Cota indisponível ou operação não autorizada'; end if;
 if not exists(select 1 from public.lab7_members m where m.group_id=a.group_id and m.user_id=p_user and m.active) then raise exception 'Integrante não autorizado'; end if;
 if p_mime is null or p_mime not in ('application/pdf','image/jpeg','image/png') then raise exception 'Formato de comprovante inválido'; end if;
 if exists(select 1 from public.lab7_payments where pool_id=p_pool and user_id=p_user and status in ('uploading','submitted')) then raise exception 'Já existe um pagamento em processamento'; end if;
 select coalesce(sum(amount_cents),0) into paid from public.lab7_payments where pool_id=p_pool and user_id=p_user and status='confirmed';
 if p_amount is null or p_amount<1 or p_amount>a.due_cents-paid then raise exception 'Valor maior que o saldo ou inválido'; end if;
 insert into public.lab7_payments(id,group_id,pool_id,user_id,amount_cents,receipt_path,mime,created_by)
 values(pid,a.group_id,p_pool,p_user,p_amount,a.group_id::text||'/'||p_pool::text||'/'||p_user::text||'/'||pid::text,p_mime,actor);
 return pid;
end $$;
-- Mantém assinatura da versão anterior.
create or replace function public.lab7_begin_payment(p_pool uuid,p_amount bigint,p_mime text)
returns uuid language plpgsql security definer set search_path='' as $$
begin
 return public.lab7_begin_payment_for(p_pool,auth.uid(),p_amount,p_mime);
end $$;

create or replace function public.lab7_can_upload(p_path text) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.lab7_payments p join public.lab7_members m on m.group_id=p.group_id and m.user_id=p.user_id and m.active
 where p.receipt_path=p_path and p.status='uploading' and
 (public.lab7_can(p.group_id,'finance') or (p.user_id=(select auth.uid()) and public.lab7_can(p.group_id,'receipt'))))
$$;

create or replace function public.lab7_submit_payment(p_payment uuid) returns void language plpgsql security definer set search_path='' as $$
declare p public.lab7_payments%rowtype; actor uuid:=auth.uid(); actual_owner text; actual_size bigint; actual_uploader uuid;
begin
 select * into p from public.lab7_payments where id=p_payment for update;
 if not found or not public.lab7_can_upload(p.receipt_path) then raise exception 'Pagamento indisponível ou operação não autorizada'; end if;
 -- Os metadados do Storage são obtidos no servidor, nunca do formulário.
 select coalesce(nullif(to_jsonb(o)->>'owner_id',''),nullif(to_jsonb(o)->>'owner','')),
 case when o.metadata->>'size' ~ '^[0-9]+$' then (o.metadata->>'size')::bigint end
 into actual_owner,actual_size from storage.objects o
 where o.bucket_id='lab7-pix-private' and o.name=p.receipt_path and o.metadata->>'mimetype'=p.mime
 and case when o.metadata->>'size' ~ '^[0-9]+$' then (o.metadata->>'size')::numeric between 1 and 5242880 else false end;
 if not found or actual_size is null then raise exception 'Comprovante não localizado ou inválido'; end if;
 -- Versões diferentes do Storage podem expor owner_id ou owner. Não supor identidade ausente.
 if actual_owner ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
  select id into actual_uploader from auth.users where id=actual_owner::uuid;
 end if;
 update public.lab7_payments set status='submitted',submitted_at=now(),submitted_by=actor,uploaded_by=actual_uploader,receipt_size_bytes=actual_size where id=p_payment;
end $$;

create or replace function public.lab7_cancel_upload(p_payment uuid) returns void language plpgsql security definer set search_path='' as $$
begin
 update public.lab7_payments set status='cancelled' where id=p_payment and status='uploading' and
 (public.lab7_can(group_id,'finance') or (user_id=auth.uid() and public.lab7_can(group_id,'receipt')));
 if not found then raise exception 'Envio não pode ser cancelado'; end if;
end $$;

-- Arquivos finalizados: próprio pagador ou administração financeira autorizada.
-- Os arquivos de tentativas incompletas/canceladas permanecem não baixáveis.
create or replace function public.lab7_can_download(p_path text) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.lab7_payments p where p.receipt_path=p_path and public.lab7_is_member(p.group_id)
 and p.status in ('submitted','confirmed','rejected')
 and (p.user_id=(select auth.uid()) or public.lab7_can(p.group_id,'finance')))
$$;
-- As políticas restritivas do bucket continuam utilizando estas funções.
revoke all on function public.lab7_begin_payment_for(uuid,uuid,bigint,text),public.lab7_begin_payment(uuid,bigint,text),public.lab7_submit_payment(uuid),public.lab7_cancel_upload(uuid),public.lab7_can_upload(text),public.lab7_can_download(text) from public,anon,authenticated;
grant execute on function public.lab7_begin_payment_for(uuid,uuid,bigint,text),public.lab7_begin_payment(uuid,bigint,text),public.lab7_submit_payment(uuid),public.lab7_cancel_upload(uuid),public.lab7_can_upload(text),public.lab7_can_download(text) to authenticated;
commit;
