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
await as(A);const g=await rpc('create_group',['Grupo A','Dono']);const direct=await rpc('make_email_invite',[g,' B@example.com ','Membro B']);const d=await rpc('make_email_invite',[g,'d@example.com','D']);const legacy=await rpc('make_invite',[g]);
await as(C);const g2=await rpc('create_group',['Grupo C','Dono C']);assert.equal(await count('lab7_groups'),1);await assert.rejects(()=>rpc('make_email_invite',[g,'c@example.com','C']));await assert.rejects(()=>rpc('join',[direct,'C']));assert.deepEqual(await rpc('claim_email_invites'),[]);
await as(D);assert.deepEqual(await rpc('claim_email_invites'),[]);await assert.rejects(()=>rpc('join',[d,'D']));assert.equal(await count('lab7_groups'),0);
await as(B);assert.equal(await count('lab7_groups'),0);assert.deepEqual(await rpc('claim_email_invites'),[g]);assert.deepEqual(await rpc('claim_email_invites'),[]);assert.equal(await count('lab7_groups'),1);assert.equal(await rpc('is_owner',[g]),false);assert.equal(await rpc('join',[direct,'B']),g);assert.equal(await count('lab7_invites'),0);assert.equal((await db.query('select nickname from lab7_members')).rows[0].nickname,'Membro B');
await as(A);const pending=await rpc('make_email_invite',[g,'b@example.com','B']);await rpc('revoke_member',[g,B]);
await as(B);assert.deepEqual(await rpc('claim_email_invites'),[]);await assert.rejects(()=>rpc('join',[direct,'B']));await assert.rejects(()=>rpc('join',[pending,'B']));assert.equal(await count('lab7_groups'),0);
await as(A);await rpc('make_email_invite',[g,'b@example.com','B']);
await as(B);assert.deepEqual(await rpc('claim_email_invites'),[g]);assert.equal(await count('lab7_groups'),1);
await as(C);assert.equal(await rpc('join',[legacy,'C']),g);assert.equal(await count('lab7_groups'),2);
await as('', 'anon');await assert.rejects(()=>rpc('claim_email_invites'));await assert.rejects(()=>rpc('make_email_invite',[g,'anon@example.com','Anon']));
await db.close();console.log('OK: convite por e-mail confirmado, isolamento de grupo, conta não confirmada, idempotência, revogação, novo convite, legado e bloqueio anônimo.');
