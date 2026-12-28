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
// An incomplete upload blocks deletion until explicitly cancelled or finalized.
const p3=await rpc('create_pool',[g,'Envio pendente','virada',2026,games]);
await rpc('set_allocation',[p3,B,1,1000]);const pend=await rpc('begin_payment_for',[p3,B,100,'image/png']);
let pp=await rpc('pool_delete_preview',[p3]);assert.equal(pp.uploading,1);
await assert.rejects(()=>rpc('pool_delete_begin',[p3,'EXCLUIR',pp]));
await rpc('cancel_upload',[pend]);pp=await rpc('pool_delete_preview',[p3]);
await rpc('pool_delete_begin',[p3,'EXCLUIR',pp]);await rpc('pool_delete_finish',[p3]);
// Start the actual deletion of the former pool, not the replacement.
await rpc('pool_delete_begin',[p,'EXCLUIR',before]);assert.equal(await rpc('can_delete_pool_file',[origPath]),true);
assert.equal(await rpc('can_delete_pool_file',[p2path]),false);
await assert.rejects(()=>rpc('pool_delete_finish',[p])); // files still exist
await assert.rejects(()=>rpc('set_allocation',[p,A,1,1000]));await assert.rejects(()=>rpc('mark_view',[p,true]));await assert.rejects(()=>rpc('begin_payment_for',[p,B,50,'image/png']));
await as(B);assert.equal((await db.query('select count(*) as n from lab7_pools where id=$1',[p])).rows[0].n,0);assert.equal(await rpc('can_delete_pool_file',[origPath]),false);await assert.rejects(()=>rpc('pool_delete_files',[p]));
await as(C);assert.equal(await rpc('can_delete_pool_file',[origPath]),false);await assert.rejects(()=>rpc('pool_delete_files',[p]));
await as(A);const files=await rpc('pool_delete_files',[p]);assert.deepEqual(files,[origPath]);
const attempt=await db.query("delete from storage.objects where name=$1 returning name",[p2path]);assert.equal(attempt.rows.length,0); // other pool protected
// This is a local RLS simulation of Storage API's metadata transaction, NOT production SQL file removal.
const removed=await db.query("delete from storage.objects where bucket_id='lab7-pix-private' and name=$1 returning name",[origPath]);assert.equal(removed.rows.length,1);
assert.deepEqual(await rpc('pool_delete_files',[p]),[]);await rpc('pool_delete_finish',[p]);
await db.exec('reset role');
for(const table of ['lab7_pools','lab7_payments','lab7_allocations','lab7_pool_views']){const field=table==='lab7_pools'?'id':'pool_id';assert.equal(Number((await db.query('select count(*) as n from '+table+' where '+field+'=$1',[p])).rows[0].n),0)}
assert.equal(Number((await db.query('select count(*) as n from lab7_payments where pool_id=$1',[p2])).rows[0].n),1);assert.equal(Number((await db.query('select count(*) as n from storage.objects where name=$1',[p2path])).rows[0].n),1);
assert.equal(Number((await db.query("select count(*) as n from lab7_events where subject_id=$1 and action='bolao_excluido'",[p])).rows[0].n),1);
assert.equal(Number((await db.query('select count(*) as n from lab7_groups where id=$1',[g])).rows[0].n),1);
await db.close();console.log('OK 7.5.1: exclusão restrita, confirmação, pagamentos e arquivos do bolão antigo, retomada, proteção do novo bolão e auditoria.');
