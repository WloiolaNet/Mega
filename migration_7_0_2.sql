-- 7.0.2: convites direcionados a e-mail confirmado e aceitação após login.
-- Preserva grupos, integrantes, pagamentos e convites 7.0 existentes.
begin;
alter table public.lab7_invites add column if not exists invited_email text;
alter table public.lab7_invites add column if not exists invited_name text;
create index if not exists lab7_invite_email_idx on public.lab7_invites(invited_email) where used_at is null and revoked_at is null;

-- O proprietário fornece o endereço. Não consulta nem revela se já existe uma conta.
create or replace function public.lab7_make_email_invite(p_group uuid,p_email text,p_nickname text)
returns uuid language plpgsql security definer set search_path='' as $$
declare c uuid; e text:=lower(btrim(p_email)); nick text:=btrim(coalesce(p_nickname,''));
begin
 if not public.lab7_is_owner(p_group) then raise exception 'Acesso negado'; end if;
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
 on conflict(group_id,user_id) do update set nickname=excluded.nickname,active=true,joined_at=now();
 update public.lab7_invites set used_by=u,used_at=now() where code=p_code;
 return i.group_id;
end $$;

-- Retorna apenas os grupos que o próprio usuário confirmou para seu endereço.
-- E-mail vem de auth.users, não de metadados do cliente nem parâmetro escolhido pelo usuário.
create or replace function public.lab7_claim_email_invites()
returns uuid[] language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); e text; item record; joined uuid; out_ids uuid[]:='{}';
begin
 if u is null then raise exception 'Login obrigatório'; end if;
 select lower(email) into e from auth.users where id=u and email_confirmed_at is not null;
 if e is null then return out_ids; end if;
 -- Ordem global de grupos reduz risco de deadlock; lab7_join verifica novamente sob trava.
 for item in select code,group_id from public.lab7_invites
  where invited_email=e and used_at is null and revoked_at is null and expires_at>now()
  order by group_id,created_at,code
 loop
  begin
   joined:=public.lab7_join(item.code,'Integrante');
   if not (joined=any(out_ids)) then out_ids:=array_append(out_ids,joined); end if;
  exception when raise_exception then
   -- Pode ter expirado, sido consumido ou revogado entre a consulta e o bloqueio.
   continue;
  end;
 end loop;
 return out_ids;
end $$;

create or replace function public.lab7_revoke_member(p_group uuid,p_user uuid)
returns void language plpgsql security definer set search_path='' as $$
declare e text;
begin
 if not public.lab7_is_owner(p_group) or p_user=auth.uid() then raise exception 'Acesso negado'; end if;
 perform 1 from public.lab7_groups where id=p_group for update;
 update public.lab7_members set active=false where group_id=p_group and user_id=p_user and active;
 if not found then raise exception 'Membro indisponível'; end if;
 select lower(email) into e from auth.users where id=p_user;
 update public.lab7_invites set revoked_at=now() where group_id=p_group and invited_email=e and used_at is null and revoked_at is null;
end $$;
revoke all on function public.lab7_make_email_invite(uuid,text,text),public.lab7_claim_email_invites(),public.lab7_join(uuid,text),public.lab7_revoke_member(uuid,uuid) from public,anon,authenticated;
grant execute on function public.lab7_make_email_invite(uuid,text,text),public.lab7_claim_email_invites(),public.lab7_join(uuid,text),public.lab7_revoke_member(uuid,uuid) to authenticated;
commit;
