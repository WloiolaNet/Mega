-- Teste transacional do banco real. Todos os registros fictícios são revertidos.
begin;
insert into auth.users (id,email) values
 ('a7000000-0000-4000-8000-000000000001','audit7-owner@example.invalid'),
 ('a7000000-0000-4000-8000-000000000002','audit7-member@example.invalid'),
 ('a7000000-0000-4000-8000-000000000003','audit7-stranger@example.invalid');
create temporary table audit7_ctx (g uuid, c uuid, p uuid, pay uuid, path text);
insert into audit7_ctx default values;
grant select,update on audit7_ctx to authenticated;
set local role authenticated;
select set_config('request.jwt.claim.sub','a7000000-0000-4000-8000-000000000001',true);
update audit7_ctx set g=public.lab7_create_group('Auditoria fictícia','Proprietário');
update audit7_ctx set c=public.lab7_make_invite(g);
update audit7_ctx set p=public.lab7_create_pool(g,'Bolão fictício','virada',2026,'[[1,2,3,4,5,6]]'::jsonb);
select set_config('request.jwt.claim.sub','a7000000-0000-4000-8000-000000000002',true);
do $$ begin
 if exists(select 1 from lab7_groups where id=(select g from audit7_ctx)) then raise exception 'Vazamento antes de convite'; end if;
 perform public.lab7_join((select c from audit7_ctx),'Membro');
 if not exists(select 1 from lab7_pools where id=(select p from audit7_ctx)) then raise exception 'Membro não visualizou bolão'; end if;
 begin perform public.lab7_make_invite((select g from audit7_ctx)); raise exception 'Membro criou convite'; exception when raise_exception then if sqlerrm='Membro criou convite' then raise; end if; end;
end $$;
select set_config('request.jwt.claim.sub','a7000000-0000-4000-8000-000000000001',true);
select public.lab7_set_allocation((select p from audit7_ctx),'a7000000-0000-4000-8000-000000000002',2,10000);
select set_config('request.jwt.claim.sub','a7000000-0000-4000-8000-000000000002',true);
update audit7_ctx set pay=public.lab7_begin_payment(p,5000,'application/pdf');
update audit7_ctx set path=(select receipt_path from lab7_payments where id=audit7_ctx.pay);
do $$ begin
 begin perform public.lab7_submit_payment((select pay from audit7_ctx)); raise exception 'Sem arquivo foi aceito'; exception when raise_exception then if sqlerrm='Sem arquivo foi aceito' then raise; end if; end;
 begin perform public.lab7_review_payment((select pay from audit7_ctx),true,'Inválido'); raise exception 'Membro confirmou próprio pagamento'; exception when raise_exception then if sqlerrm='Membro confirmou próprio pagamento' then raise; end if; end;
end $$;
-- Only fictitious metadata; object bytes are NOT inserted. Rolled back below.
insert into storage.objects(bucket_id,name,metadata) select 'lab7-pix-private',path,'{"size":100,"mimetype":"application/pdf"}'::jsonb from audit7_ctx;
select public.lab7_submit_payment((select pay from audit7_ctx));
select set_config('request.jwt.claim.sub','a7000000-0000-4000-8000-000000000003',true);
do $$ begin
 if exists(select 1 from lab7_groups where id=(select g from audit7_ctx)) or exists(select 1 from lab7_pools where id=(select p from audit7_ctx)) or exists(select 1 from lab7_payments where id=(select pay from audit7_ctx)) or exists(select 1 from storage.objects where bucket_id='lab7-pix-private' and name=(select path from audit7_ctx)) then raise exception 'Terceiro teve acesso'; end if;
 begin perform public.lab7_join((select c from audit7_ctx),'Terceiro'); raise exception 'Convite reutilizado'; exception when raise_exception then if sqlerrm='Convite reutilizado' then raise; end if; end;
end $$;
select set_config('request.jwt.claim.sub','a7000000-0000-4000-8000-000000000001',true);
do $$ begin
 if not exists(select 1 from storage.objects where bucket_id='lab7-pix-private' and name=(select path from audit7_ctx)) then raise exception 'Dono não visualizou comprovante'; end if;
 perform public.lab7_review_payment((select pay from audit7_ctx),true,'Conferência fictícia');
 if not exists(select 1 from lab7_payments where id=(select pay from audit7_ctx) and status='confirmed') then raise exception 'Conferência falhou'; end if;
 perform public.lab7_revoke_member((select g from audit7_ctx),'a7000000-0000-4000-8000-000000000002');
end $$;
select set_config('request.jwt.claim.sub','a7000000-0000-4000-8000-000000000002',true);
do $$ begin
 if exists(select 1 from lab7_groups where id=(select g from audit7_ctx)) or exists(select 1 from lab7_payments where id=(select pay from audit7_ctx)) or exists(select 1 from storage.objects where bucket_id='lab7-pix-private' and name=(select path from audit7_ctx)) then raise exception 'Revogação falhou'; end if;
end $$;
reset role;
select 'APROVADO: convite único, isolamento dos grupos e arquivos, conferência manual, revogação; rollback' as auditoria;
rollback;
