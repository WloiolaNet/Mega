-- 7.7.2: credential ciphertext only, accessible exclusively by backend service.
begin;
create table if not exists public.lab772_gmail_credential(
 singleton boolean primary key default true check(singleton),
 sender text not null check(length(sender) between 3 and 254),
 ciphertext text not null check(ciphertext ~ '^[A-Za-z0-9+/]+={0,2}$' and length(ciphertext) between 40 and 256),
 nonce text not null check(nonce ~ '^[A-Za-z0-9+/]{16}$'),
 updated_at timestamptz not null default now()
);
alter table public.lab772_gmail_credential enable row level security;
revoke all on public.lab772_gmail_credential from public,anon,authenticated,service_role;
create or replace function public.lab772_credential_access() returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
 perform public.lab770_admin_require();
 if not public.lab770_allowed() then raise exception 'Acesso não autorizado.'; end if;
 return (select jsonb_build_object('id',u.id,'email',u.email) from auth.users u where u.id=auth.uid() and u.email_confirmed_at is not null);
end $$;
create or replace function public.lab772_credential_read() returns jsonb
language sql stable security definer set search_path='' as $$
 select coalesce((select jsonb_build_object('sender',sender,'ciphertext',ciphertext,'nonce',nonce,'updated_at',updated_at) from public.lab772_gmail_credential where singleton),'{}'::jsonb)
$$;
create or replace function public.lab772_credential_write(p_actor uuid,p_sender text,p_ciphertext text,p_nonce text) returns void
language plpgsql security definer set search_path='' as $$
begin
 if not exists(select 1 from public.lab770_admins a join auth.users u on u.id=a.user_id where a.user_id=p_actor and u.email_confirmed_at is not null and lower(u.email)=lower(p_sender) and not exists(select 1 from public.lab770_suspensions s where s.user_id=u.id)) then
  raise exception 'Administração do remetente não autorizada.';
 end if;
 insert into public.lab772_gmail_credential(singleton,sender,ciphertext,nonce) values(true,lower(p_sender),p_ciphertext,p_nonce)
 on conflict(singleton) do update set sender=excluded.sender,ciphertext=excluded.ciphertext,nonce=excluded.nonce,updated_at=now();
 insert into public.lab770_audit(actor_id,subject_id,action) values(p_actor,p_actor,'credencial_gmail_atualizada');
end $$;
revoke all on function public.lab772_credential_access(),public.lab772_credential_read(),public.lab772_credential_write(uuid,text,text,text) from public,anon,authenticated,service_role;
grant execute on function public.lab772_credential_access() to authenticated;
grant execute on function public.lab772_credential_read(),public.lab772_credential_write(uuid,text,text,text) to service_role;
commit;
