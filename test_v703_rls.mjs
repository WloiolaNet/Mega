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
// Existing owner A and existing group, before the migration.
await as(A);const g=await rpc('create_group',['Grupo A','Dono A']);const invite=await rpc('make_invite',[g]);
await as(B);await rpc('join',[invite,'B']);
await as(C);const g2=await rpc('create_group',['Grupo C','Dono C']);
await db.exec('reset role');await db.exec(fs.readFileSync(new URL('./migration_7_0_3.sql',import.meta.url),'utf8'));
const games=JSON.stringify([[1,2,3,4,5,6]]),rec='aaaaaaa1-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
await as(A);assert.equal(await rpc('can_create_group'),true);const p=await rpc('publish_saved',[g,rec,'Bolão','virada',2026,games]);assert.equal(await rpc('publish_saved',[g,rec,'Bolão','virada',2026,games]),p);await assert.rejects(()=>rpc('publish_saved',[g,rec,'Outro','virada',2026,games]));await rpc('set_allocation',[p,B,1,600]);
await as(B);assert.equal(await rpc('can_create_group'),false);await assert.rejects(()=>rpc('create_group',['Invasão','B']));assert.equal(await count('lab7_groups'),1);assert.equal(await count('lab7_pools'),1);assert.equal(await count('lab7_allocations'),1);assert.equal(await count('lab7_events'),0);
for(const a of ['members','publish','finance','audit','receipt','ack'])assert.equal(await rpc('can',[g,a]),false);
await assert.rejects(()=>rpc('make_invite',[g]));await assert.rejects(()=>rpc('create_pool',[g,'Invasão','virada',2026,games]));await assert.rejects(()=>rpc('set_access',[g,B,'administrator',['finance'],['settings']]));await assert.rejects(()=>rpc('begin_payment',[p,600,'image/png']));await assert.rejects(()=>rpc('mark_view',[p,true]));await rpc('mark_view',[p,false]);assert.equal(await count('lab7_pool_views'),1);await assert.rejects(()=>db.query("update lab7_pool_views set ack_at=now()"));
await as(C);assert.equal(await count('lab7_pools'),0);assert.equal(await count('lab7_pool_views'),0);await assert.rejects(()=>rpc('mark_view',[p,false]));await assert.rejects(()=>rpc('set_access',[g,B,'administrator',['publish'],[]]));
await as(A);assert.equal(await count('lab7_pool_views'),1);assert.ok(await count('lab7_events')>=3);await rpc('set_access',[g,B,'participant',[],[]]);
await as(B);await rpc('mark_view',[p,true]);const pay=await rpc('begin_payment',[p,600,'image/png']);assert.ok(pay);await rpc('cancel_upload',[pay]);await assert.rejects(()=>rpc('review_payment',[pay,true,'no']));assert.ok((await db.query('select ack_at from lab7_pool_views')).rows[0].ack_at);
await as(A);await rpc('set_access',[g,B,'administrator',['publish','members','audit'],['mygames','generator']]);
await as(B);assert.equal(await rpc('can',[g,'publish']),true);assert.equal(await rpc('can',[g,'finance']),false);assert.equal(await rpc('can_create_group'),false);assert.equal(await rpc('is_owner',[g]),false);assert.ok(await rpc('create_pool',[g,'Delegado','virada',2026,games]));assert.ok(await rpc('make_invite',[g]));await assert.rejects(()=>rpc('revoke_member',[g,A]));await assert.rejects(()=>rpc('set_access',[g,B,'administrator',['finance'],[]]));await assert.rejects(()=>rpc('set_allocation',[p,B,1,600]));assert.ok(await count('lab7_events')>0);assert.equal(await rpc('can',[g2,'publish']),false);
await as(A);await rpc('revoke_member',[g,B]);await as(B);assert.equal(await count('lab7_groups'),0);assert.equal(await count('lab7_pool_views'),0);await assert.rejects(()=>rpc('mark_view',[p,false]));
await as(A);const i=await rpc('make_invite',[g]);await as(B);await rpc('join',[i,'B']);assert.equal(await rpc('can',[g,'publish']),false);assert.equal(await rpc('can_create_group'),false);
await as('', 'anon');await assert.rejects(()=>rpc('can_create_group'));await assert.rejects(()=>rpc('mark_view',[p,false]));
await db.close();console.log('OK 7.0.3: grupos anteriores, padrão visualizador, criação permitida só a criadores, isolamento, publicação idempotente, funções delegadas, ciência, comprovante próprio, auditoria e revogação.');
