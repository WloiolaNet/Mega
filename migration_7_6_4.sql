-- Exclusão do vínculo de um integrante, jamais da conta Auth ou de histórico.
-- Instala somente duas RPCs; nenhuma linha existente é excluída na migração.
begin;
create or replace function public.lab7_member_delete_preview(p_group uuid,p_user uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare m public.lab7_members%rowtype; linked boolean; award_link boolean:=false;
begin
 if auth.uid() is null or p_user is null or p_user=auth.uid() or not public.lab7_is_owner(p_group) or not public.lab7_is_member(p_group) then
  raise exception 'Somente o proprietário pode excluir outro integrante do seu grupo.';
 end if;
 select * into m from public.lab7_members where group_id=p_group and user_id=p_user;
 if not found then raise exception 'Integrante indisponível. Atualize a lista.'; end if;
 -- Preserve every allocation, receipt and view/acknowledgement, including inactive ones.
 linked:=exists(select 1 from public.lab7_allocations where group_id=p_group and user_id=p_user)
   or exists(select 1 from public.lab7_payments where group_id=p_group and user_id=p_user)
   or exists(select 1 from public.lab7_pool_views where group_id=p_group and user_id=p_user);
 -- The optional 7.6.3 migration may not be installed yet.
 if to_regclass('public.lab763_award_accounts') is not null then
  execute 'select exists(select 1 from public.lab763_award_accounts where group_id=$1 and shares_snapshot @> jsonb_build_array(jsonb_build_object(''user_id'',$2::text)))'
   into award_link using p_group,p_user;
 end if;
 return jsonb_build_object('allowed',not(linked or award_link),'joined_at',m.joined_at,'active',m.active);
end $$;
create or replace function public.lab7_delete_member(p_group uuid,p_user uuid,p_expected_joined_at timestamptz)
returns void language plpgsql security definer set search_path='' as $$
declare preview jsonb; addr text;
begin
 if auth.uid() is null or p_user is null or p_user=auth.uid() or not public.lab7_is_owner(p_group) or not public.lab7_is_member(p_group) then
  raise exception 'Somente o proprietário pode excluir outro integrante do seu grupo.';
 end if;
 -- Serialize with invitations, role changes and new membership. FK checks also prevent racing allocations/views.
 perform 1 from public.lab7_groups where id=p_group for update;
 perform 1 from public.lab7_members where group_id=p_group and user_id=p_user for update;
 preview:=public.lab7_member_delete_preview(p_group,p_user);
 if p_expected_joined_at is null or (preview->>'joined_at')::timestamptz is distinct from p_expected_joined_at then
  raise exception 'Vínculo alterado. Atualize e confirme novamente.';
 end if;
 if not (preview->>'allowed')::boolean then
  raise exception 'Integrante possui cotas, pagamentos, visualizações ou histórico de premiação. Revogue o acesso para preservar os registros.';
 end if;
 -- Pending directed invitations must not reattach the removed member on their next login.
 select lower(email) into addr from auth.users where id=p_user;
 update public.lab7_invites set revoked_at=now()
  where group_id=p_group and invited_email=addr and used_at is null and revoked_at is null;
 delete from public.lab7_members where group_id=p_group and user_id=p_user;
 if not found then raise exception 'Integrante indisponível. Atualize a lista.'; end if;
 insert into public.lab7_events(group_id,actor_id,action,subject_id) values(p_group,auth.uid(),'integrante_excluido',p_user);
end $$;
revoke all on function public.lab7_member_delete_preview(uuid,uuid),public.lab7_delete_member(uuid,uuid,timestamptz) from public,anon,authenticated;
grant execute on function public.lab7_member_delete_preview(uuid,uuid),public.lab7_delete_member(uuid,uuid,timestamptz) to authenticated;
commit;
