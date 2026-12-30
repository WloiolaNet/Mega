-- MegaSena Lab 8.7.2 | Acompanhamento dos convites por e-mail.
-- As duas funções são de leitura. A confirmação continua a cargo do Supabase Auth.
begin;

do $check$
begin
  if to_regprocedure('public.lab770_is_admin()') is null
     or to_regprocedure('public.lab770_allowed()') is null
     or to_regprocedure('public.lab7_can(uuid,text)') is null
     or to_regclass('public.lab84_access') is null
     or to_regclass('public.lab771_mail_log') is null
     or to_regclass('public.lab770_delivery') is null then
    raise exception 'Instale primeiro as migrações de administração, e-mail e acessos.';
  end if;
end;
$check$;

create or replace function public.lab872_invite_progress(p_group uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
  -- Administrar apenas o grupo não permite consultar cadastros da plataforma.
  if public.lab770_is_admin() is not true or public.lab770_allowed() is not true
     or public.lab7_can(p_group,'members') is not true
     or not exists (
       select 1 from public.lab7_groups g where g.id=p_group
         and (to_jsonb(g)->>'archived_at') is null
         and not coalesce((to_jsonb(g)->>'lifecycle_deleting')::boolean,false)
     ) then
    raise exception 'Consulta de convites não autorizada.';
  end if;

  with invitations as (
    -- As duas cotas são independentes. Um aceite antigo não oculta um convite pendente.
    (select i.code,i.invited_email,i.used_by,i.used_at,i.created_at,null::timestamptz as joined_at
     from public.lab7_invites i
     where i.group_id=p_group and i.invited_email is not null and i.revoked_at is null
       and i.used_at is null and i.used_by is null and i.expires_at>now()
     order by i.created_at desc,i.code limit 100)
    union all
    (select i.code,i.invited_email,i.used_by,i.used_at,i.created_at,m.joined_at
     from public.lab7_invites i
     join public.lab7_members m on m.group_id=i.group_id and m.user_id=i.used_by
       and m.active and m.joined_at<=i.used_at
     where i.group_id=p_group and i.invited_email is not null and i.revoked_at is null
       and i.used_at is not null
     order by i.used_at desc,i.code limit 100)
  ), accounts as (
    -- Só os campos necessários das contas vinculadas aos endereços desses convites.
    select lower(u.email) as email,u.id,u.created_at,u.confirmation_sent_at,u.email_confirmed_at,
      count(*) over(partition by lower(u.email)) as matches,
      (u.email_confirmed_at is null and u.invited_at is null
       and u.confirmation_sent_at is not null and u.confirmation_sent_at<=now()-interval '60 seconds'
       and (u.banned_until is null or u.banned_until<=now())
       and coalesce(u.raw_app_meta_data->>'provider','email')='email'
       and not exists (select 1 from public.lab770_suspensions s where s.user_id=u.id)
       and not exists (select 1 from public.lab7_members m where m.group_id=p_group and m.user_id=u.id and m.active)
      ) as eligible
    from auth.users u
    where lower(u.email) in (select invited_email from invitations)
      and u.deleted_at is null and not coalesce(u.is_anonymous,false) and not coalesce(u.is_sso_user,false)
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'code',i.code,
    'invite_sent_at',coalesce((
      select max(coalesce(l.finished_at,l.created_at)) from public.lab771_mail_log l
      where l.kind='invite' and l.group_id=p_group and l.target_id=i.code and l.status='accepted'
    ),d.updated_at),
    'account_created_at',a.created_at,
    'confirmation_sent_at',a.confirmation_sent_at,
    'email_confirmed_at',a.email_confirmed_at,
    -- Primeiro acesso observado pela aplicação desde a 8.4, não o último login no Auth.
    'first_access_at',(select min(x.created_at) from public.lab84_access x where x.user_id=a.id),
    'joined_at',i.joined_at,
    'can_resend',i.used_at is null and coalesce(a.eligible,false)
  ) order by i.used_at is not null,coalesce(i.used_at,i.created_at) desc,i.code),'[]'::jsonb)
  into result
  from invitations i
  left join accounts a on a.email=i.invited_email and a.matches=1 and (i.used_by is null or i.used_by=a.id)
  left join public.lab770_delivery d on d.code=i.code and d.group_id=p_group and d.status='accepted';

  return result;
end $$;

create or replace function public.lab872_prepare_resend(p_group uuid,p_code uuid)
returns text language plpgsql stable security definer set search_path='' as $$
declare destination text;
begin
  -- Revalidar no mesmo instante as permissões, a conta e o intervalo desde o último envio.
  -- Nem o destinatário nem o estado da confirmação vêm do navegador.
  select i.invited_email into destination
  from jsonb_to_recordset(public.lab872_invite_progress(p_group)) as r(code uuid,can_resend boolean)
  join public.lab7_invites i on i.group_id=p_group and i.code=r.code
  where r.code=p_code and r.can_resend;
  if destination is null then
    raise exception 'Reenvio indisponível. Atualize os convites e confira a situação do cadastro.';
  end if;
  return destination;
end $$;

revoke all on function public.lab872_invite_progress(uuid),public.lab872_prepare_resend(uuid,uuid)
  from public,anon,authenticated;
grant execute on function public.lab872_invite_progress(uuid),public.lab872_prepare_resend(uuid,uuid)
  to authenticated;
commit;
