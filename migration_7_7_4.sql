-- 7.7.4: recuperação administrativa e histórico mínimo de autenticação.
-- Nenhuma senha, link, token ou dado de autenticação é enviado ao navegador administrador.
begin;
alter table public.lab771_mail_log drop constraint if exists lab771_mail_log_kind_check;
alter table public.lab771_mail_log add constraint lab771_mail_log_kind_check check(kind in ('invite','test','pool','receipt','recovery'));
create or replace function public.lab774_prepare_recovery(p_user uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare destination text; selected_provider text; job uuid;
begin
 perform public.lab770_admin_require();
 select u.email into destination from auth.users u where u.id=p_user and u.email_confirmed_at is not null;
 if destination is null or length(destination)>254 or destination !~ '^[A-Za-z0-9.!#$%&''*+/=?^_`{|}~-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$' then raise exception 'Conta confirmada indisponível.'; end if;
 -- Proteger outras contas centrais; cada administrador pode recuperar a própria conta.
 if p_user<>auth.uid() and exists(select 1 from public.lab770_admins where user_id=p_user) then raise exception 'Conta administrativa protegida.'; end if;
 perform pg_advisory_xact_lock(771);
 if exists(select 1 from public.lab771_mail_log where kind='recovery' and recipient_id=p_user and created_at>now()-interval '5 minutes')
 or (select count(*) from public.lab771_mail_log where kind='recovery' and actor_id=auth.uid() and created_at>now()-interval '1 hour')>=10
 or (select count(*) from public.lab771_mail_log where created_at>now()-interval '1 day')>=300 then return jsonb_build_object('status','rate_limited'); end if;
 select provider into selected_provider from public.lab771_mail_config where singleton;
 insert into public.lab771_mail_log(kind,target_id,recipient_id,actor_id,recipient_mask,provider)
 values('recovery',p_user,p_user,auth.uid(),left(destination,1)||'***@'||split_part(destination,'@',2),selected_provider) returning id into job;
 insert into public.lab770_audit(actor_id,subject_id,action) values(auth.uid(),p_user,'recuperacao_solicitada');
 return jsonb_build_object('status','processing','id',job,'provider',selected_provider);
end $$;
create or replace function public.lab774_recovery_payload(p_id uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare destination text;
begin
 select u.email into destination from public.lab771_mail_log l join auth.users u on u.id=l.recipient_id
 where l.id=p_id and l.kind='recovery' and l.status='processing' and l.created_at>now()-interval '2 minutes'
 and u.email_confirmed_at is not null
 and exists(select 1 from public.lab770_admins a join auth.users au on au.id=a.user_id where a.user_id=l.actor_id and au.email_confirmed_at is not null)
 and not exists(select 1 from public.lab770_suspensions s where s.user_id=l.actor_id)
 and (l.actor_id=l.recipient_id or not exists(select 1 from public.lab770_admins a where a.user_id=l.recipient_id));
 if destination is null then raise exception 'Reserva indisponível.'; end if;
 return jsonb_build_object('to',destination);
end $$;
create or replace function public.lab774_account_history(p_user uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare last_login timestamptz; events jsonb:='[]'; recovery jsonb:='[]'; available boolean:=false;
begin
 perform public.lab770_admin_require();
 select last_sign_in_at into last_login from auth.users where id=p_user;
 if not found then raise exception 'Conta indisponível.'; end if;
 if to_regclass('auth.audit_log_entries') is not null then
  begin
   execute $q$select coalesce(jsonb_agg(to_jsonb(x)),'[]') from (
     select created_at,payload->>'action' as action from auth.audit_log_entries
     where coalesce(payload->>'actor_id',payload->>'user_id')=$1
     and payload->>'action' in ('login','logout','user_recovery_requested','user_updated_password','user_signedup','user_repeated_signup','user_confirmation_requested')
     order by created_at desc limit 50
   ) x$q$ into events using p_user::text;
   available:=true;
  exception when undefined_column or insufficient_privilege then available:=false;
  end;
 end if;
 select coalesce(jsonb_agg(to_jsonb(x)),'[]') into recovery from (
  select created_at,case when status='processing' and created_at<now()-interval '2 minutes' then 'uncertain' else status end as status
  from public.lab771_mail_log where kind='recovery' and recipient_id=p_user order by created_at desc limit 20
 ) x;
 return jsonb_build_object('last_sign_in_at',last_login,'auth_log_available',available,'events',events,'recovery',recovery);
end $$;
revoke all on function public.lab774_prepare_recovery(uuid),public.lab774_recovery_payload(uuid),public.lab774_account_history(uuid) from public,anon,authenticated;
grant execute on function public.lab774_prepare_recovery(uuid),public.lab774_account_history(uuid) to authenticated;
grant execute on function public.lab774_recovery_payload(uuid) to service_role;
commit;
