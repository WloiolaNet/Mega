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



await db.exec('reset role');
for(const f of ['migration_7_5_1.sql','migration_7_6.sql','migration_7_6_4.sql'])await db.exec(fs.readFileSync(new URL('./'+f,import.meta.url),'utf8'));
const migration765=fs.readFileSync(new URL('./migration_7_6_5.sql',import.meta.url),'utf8');
await db.exec(migration765);await db.exec(migration765);
const lc=async(name,args=[])=> (await db.query('select public.lab765_'+name+'('+args.map((_,i)=>'$'+(i+1)).join(',')+') as v',args)).rows[0].v;
await as(A);let s=await lc('preview',[g]);assert.equal(s.has_financial_history,true);assert.equal(s.can_archive,true);
await assert.rejects(()=>lc('delete',[g,'Grupo A',s]),/Exclusão não permitida/);
await as(C);await assert.rejects(()=>lc('preview',[g]),/proprietário/);await assert.rejects(()=>lc('set_archive',[g,true,s]),/proprietário/);
await as(null,'anon');await assert.rejects(()=>lc('preview',[g]));
await as(A);await lc('set_archive',[g,true,s]);s=await lc('preview',[g]);assert.ok(s.archived_at);assert.equal(s.can_delete,false);
await assert.rejects(()=>rpc('create_pool',[g,'Novo','virada',2026,games]),/arquivado/);await assert.rejects(()=>rpc('make_invite',[g]),/arquivado/);
await assert.rejects(()=>rpc('mark_view',[p,false]),/arquivado/);
await assert.rejects(()=>lc('delete',[g,'Grupo A',s]),/Exclusão não permitida/);
await as(B);assert.equal(await rpc('is_member',[g]),true);assert.equal((await db.query('select * from lab7_pools where group_id=$1',[g])).rows.length,1);assert.equal((await db.query('select * from storage.objects where name=$1',[origPath])).rows.length,1);
await as(A);await lc('set_archive',[g,false,s]);assert.equal((await lc('preview',[g])).archived_at,null);
const g3=await rpc('create_group',['Grupo teste vazio','Dono']);const p3=await rpc('create_pool',[g3,'Jogo teste','virada',2026,games]);const i3=await rpc('make_invite',[g3]);
await as(C);await rpc('join',[i3,'C']);await rpc('mark_view',[p3,false]);
await as(A);let s3=await lc('preview',[g3]);assert.equal(s3.has_financial_history,false);assert.equal(s3.can_delete,false);await lc('set_archive',[g3,true,s3]);s3=await lc('preview',[g3]);assert.equal(s3.can_delete,true);
const backup=await lc('backup',[g3]);assert.equal(backup.group.id,g3);assert.equal(backup.lab7_members.length,2);assert.equal(backup.lab7_pools.length,1);assert.ok(!JSON.stringify(backup.lab7_invites).includes(i3));
await assert.rejects(()=>lc('delete',[g3,'ERRADO',s3]),/Nome ou resumo/);await as(C);await assert.rejects(()=>lc('delete',[g3,'Grupo teste vazio',s3]),/proprietário/);
await as(A);await lc('delete',[g3,'Grupo teste vazio',s3]);assert.equal((await db.query('select * from lab7_groups where id=$1',[g3])).rows.length,0);assert.equal((await db.query("select * from lab765_group_audit where group_id=$1 and action='grupo_excluido'",[g3])).rows.length,1);
await db.exec('reset role');assert.equal(await count('auth.users'),4);assert.equal(await count('public.lab7_payments'),1);assert.equal(await count('storage.objects'),1);assert.equal(await count('public.lab7_groups'),2);
await as(C);assert.equal(await rpc('is_member',[g2]),true);
await db.close();console.log('OK 7.6.5: arquivamento e restauração, escrita bloqueada, leitura preservada, histórico financeiro protegido, backup, nome e autorização, exclusão isolada, auditoria e Auth preservados.');
