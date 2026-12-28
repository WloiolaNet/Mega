import fs from 'node:fs';import assert from 'node:assert/strict';
const {PGlite}=await import(process.env.PGLITE_MODULE||'@electric-sql/pglite');
const db=new PGlite();await db.waitReady;
const A='11111111-1111-4111-8111-111111111111',B='22222222-2222-4222-8222-222222222222',C='33333333-3333-4333-8333-333333333333',D='44444444-4444-4444-8444-444444444444';
await db.exec(`create role anon nologin; create role authenticated nologin; create schema auth; create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz); insert into auth.users values ('${A}','a@example.com',now()),('${B}','b@example.com',now()),('${C}','c@example.com',now()),('${D}','d@example.com',null); grant usage on schema auth to anon,authenticated; create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$; grant execute on function auth.uid() to anon,authenticated;
create schema storage; create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);create table storage.objects(id uuid default gen_random_uuid(),bucket_id text,name text,metadata jsonb,unique(bucket_id,name));alter table storage.objects enable row level security;grant usage on schema storage to authenticated,anon;grant select,insert,update,delete on storage.objects to authenticated,anon;
-- Deliberately broad existing permissive policy: the new restrictive guards must still protect receipts.
create policy unsafe_other_bucket on storage.objects for all to public using(true) with check(true);
`);
await db.exec(fs.readFileSync(new URL('./migration_7.sql',import.meta.url),'utf8'));
async function as(u,role='authenticated'){await db.exec('reset role');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[u||'']);await db.exec('set role '+role)}
const rpc=async(name,args=[])=>{const r=await db.query('select public.lab7_'+name+'('+args.map((_,i)=>'$'+(i+1)).join(',')+') as v',args);return r.rows[0].v};
const count=async(t)=>Number((await db.query('select count(*) as n from '+t)).rows[0].n);
await db.exec(fs.readFileSync(new URL('./migration_7_0_2.sql',import.meta.url),'utf8'));
await db.exec('alter table storage.objects add column owner_id text'); 
await as(A);const g=await rpc('create_group',['Grupo A','Dono A']);const inv=await rpc('make_invite',[g]);const invC=await rpc('make_invite',[g]);
await as(B);await rpc('join',[inv,'B']);
await as(C);const g2=await rpc('create_group',['Grupo C','Dono C']);await rpc('join',[invC,'C']);
await db.exec('reset role');await db.exec(fs.readFileSync(new URL('./migration_7_0_3.sql',import.meta.url),'utf8'));
const games=JSON.stringify([[1,2,3,4,5,6]]);
await as(A);const p=await rpc('create_pool',[g,'Bolão A','virada',2026,games]);await rpc('set_allocation',[p,B,2,3000]);await rpc('set_access',[g,B,'participant',[],[]]);
await as(B);const original=await rpc('begin_payment',[p,500,'image/png']);const origPath=(await db.query('select receipt_path from lab7_payments where id=$1',[original])).rows[0].receipt_path;
await db.query("insert into storage.objects(bucket_id,name,metadata,owner_id) values('lab7-pix-private',$1,$2,$3)",[origPath,{size:128,mimetype:'image/png'},B]);await rpc('submit_payment',[original]);
await as(A);await rpc('review_payment',[original,true,'Conferido']);await rpc('set_access',[g,B,'viewer',[],[]]);
await db.exec('reset role');await db.exec(fs.readFileSync(new URL('./migration_7_0_4.sql',import.meta.url),'utf8'));
await as(A);await rpc('set_access',[g,C,'administrator',['publish'],['generator']]);
await db.exec('reset role');await db.exec(fs.readFileSync(new URL('./migration_7_1.sql',import.meta.url),'utf8'));
await as(A);const old=(await db.query('select * from lab7_payments where id=$1',[original])).rows[0];assert.equal(old.status,'confirmed');assert.equal(old.created_by,B);assert.equal(old.submitted_by,B);assert.equal(old.uploaded_by,B);assert.equal(old.reviewed_by,A);


const migration=fs.readFileSync(new URL('./migration_7_5_1.sql',import.meta.url),'utf8');
await db.exec('reset role');await db.exec(migration);await db.exec(migration);
await as(A);
const p2=await rpc('create_pool',[g,'Bolão novo','virada',2026,games]);
await rpc('set_allocation',[p2,B,1,2000]);
const p2pay=await rpc('begin_payment_for',[p2,B,300,'image/png']);
const p2path=(await db.query('select receipt_path from lab7_payments where id=$1',[p2pay])).rows[0].receipt_path;
await db.query("insert into storage.objects(bucket_id,name,metadata,owner_id) values('lab7-pix-private',$1,$2,$3)",[p2path,{size:128,mimetype:'image/png'},A]);
await rpc('submit_payment',[p2pay]);await rpc('review_payment',[p2pay,true,'Conferido']);
await rpc('mark_view',[p,true]);
await as(B);await rpc('mark_view',[p,false]);await assert.rejects(()=>rpc('pool_delete_preview',[p]));
await assert.rejects(()=>rpc('pool_delete_begin',[p,'EXCLUIR',{}]));await assert.rejects(()=>rpc('pool_delete_finish',[p]));
await as(C);await assert.rejects(()=>rpc('pool_delete_preview',[p]));await assert.rejects(()=>rpc('pool_delete_begin',[p,'EXCLUIR',{}]));
await as(A);const before=await rpc('pool_delete_preview',[p]);assert.equal(before.payments,1);assert.equal(before.confirmed,1);assert.equal(before.allocations,1);assert.equal(before.files,1);assert.equal(before.views,2);
assert.equal(await rpc('can_delete_pool_file',[origPath]),false);assert.equal(await rpc('can_delete_pool_file',[p2path]),false);
await assert.rejects(()=>rpc('pool_delete_begin',[p,'ERRADO',before]));await assert.rejects(()=>rpc('pool_delete_begin',[p,'EXCLUIR',{...before,files:99}]));
await assert.rejects(()=>rpc('pool_delete_finish',[p]));

await db.exec('reset role');const migration76=fs.readFileSync(new URL('./migration_7_6.sql',import.meta.url),'utf8');await db.exec(migration76);await db.exec(migration76);
const trpc=async(name,args=[])=>{const r=await db.query('select public.lab76_'+name+'('+args.map((_,i)=>'$'+(i+1)).join(',')+') as v',args);return r.rows[0].v};
await as(B);let view=await trpc('transparency',[g,p]);assert.equal(view.can_finance,false);assert.equal(view.group.pools,2);assert.equal(view.group.confirmed,800);assert.equal(view.pools.find(x=>x.id===p).confirmed,500);assert.equal(view.my.confirmed,500);assert.equal(view.participants.length,0);assert.equal(view.group.missing_price,2);
await assert.rejects(()=>trpc('transparency',[g2,null]));await assert.rejects(()=>trpc('set_price',[p,600]));await assert.rejects(()=>trpc('create_expense',[p,'aposta','Teste','2025-12-01',600,null]));await assert.rejects(()=>trpc('expenses_private',[p]));await assert.rejects(()=>db.query('select * from public.lab76_expenses'));
await as(A);await trpc('set_price',[p,600]);await trpc('set_price',[p2,650]);
const expense=await trpc('create_expense',[p,'aposta','Despesa de teste','2025-12-01',600,'image/png']);
assert.equal(expense.path,g+'/'+p+'/expenses/'+expense.id);
const noProof=await trpc('create_expense',[p,'taxa','Taxa de teste','2025-12-01',100,null]);
const path2=await trpc('prepare_expense_proof',[noProof.id,'image/png']);assert.equal(path2,g+'/'+p+'/expenses/'+noProof.id);
await trpc('cancel_expense_proof',[noProof.id]);await trpc('void_expense',[noProof.id,'Registro incorreto']);
await assert.rejects(()=>trpc('finalize_expense_proof',[expense.id]));
await db.query("insert into storage.objects(bucket_id,name,metadata,owner_id) values('lab7-pix-private',$1,$2,$3)",[expense.path,{size:128,mimetype:'image/png'},A]);
await trpc('finalize_expense_proof',[expense.id]);assert.equal(await trpc('can_download',[expense.path]),true);
view=await trpc('transparency',[g,p]);assert.equal(view.can_finance,true);assert.equal(view.group.known_estimated_cost,1250);assert.equal(view.group.expenses,600);assert.equal(view.group.confirmed,800);assert.equal(view.pools.find(x=>x.id===p).expense_proof_count,1);assert.equal(view.participants[0].confirmed,500);assert.equal(view.expense_list.length,1);assert.ok(!JSON.stringify(view.expense_list).includes(expense.path));assert.equal((await trpc('expenses_private',[p])).length,2);
await as(B);view=await trpc('transparency',[g,p]);assert.equal(view.group.expenses,600);assert.equal(view.expense_list[0].proof_state,'stored');assert.equal(view.participants.length,0);assert.equal(await trpc('can_download',[expense.path]),false);assert.equal((await db.query('select * from storage.objects where name=$1',[expense.path])).rows.length,0);assert.equal((await db.query('select * from storage.objects where name=$1',[origPath])).rows.length,1);
await as(C);await assert.rejects(()=>trpc('transparency',[g2,p]));await assert.rejects(()=>trpc('expenses_private',[p]));view=await trpc('transparency',[g2,null]);assert.equal(view.group.pools,0);
await as(A);const preview=await rpc('pool_delete_preview',[p]);assert.equal(preview.expenses,2);assert.equal(preview.files,2);await rpc('pool_delete_begin',[p,'EXCLUIR',preview]);assert.equal(await rpc('can_delete_pool_file',[expense.path]),true);await assert.rejects(()=>rpc('pool_delete_finish',[p]));
// Test metadata transaction simulates Storage API; no production SQL delete of storage metadata.
const removed=await db.query("delete from storage.objects where name=any($1::text[]) returning name",[[origPath,expense.path]]);assert.equal(removed.rows.length,2);
await rpc('pool_delete_finish',[p]);await db.exec('reset role');assert.equal(Number((await db.query('select count(*) as n from lab76_expenses where pool_id=$1',[p])).rows[0].n),0);assert.equal(Number((await db.query('select count(*) as n from storage.objects where name=$1',[p2path])).rows[0].n),1);
await db.close();console.log('OK 7.6: totais, custos, despesas, comprovantes privados, isolamento de grupos, ACL e exclusão integrada.');
