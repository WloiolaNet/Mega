import fs from 'node:fs';import assert from 'node:assert/strict';
const {PGlite}=await import(process.env.PGLITE_MODULE||'@electric-sql/pglite');
const db=new PGlite();await db.waitReady;
const A='11111111-1111-4111-8111-111111111111',B='22222222-2222-4222-8222-222222222222',C='33333333-3333-4333-8333-333333333333',D='44444444-4444-4444-8444-444444444444';
await db.exec(`create role service_role nologin; create role anon nologin; create role authenticated nologin; create schema auth; create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz); insert into auth.users values ('${A}','a@example.com',now()),('${B}','b@example.com',now()),('${C}','c@example.com',now()),('${D}','d@example.com',null); grant usage on schema auth to anon,authenticated; create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$; grant execute on function auth.uid() to anon,authenticated;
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

await db.exec("alter table auth.users add column created_at timestamptz default now(), add column last_sign_in_at timestamptz");
const migration770=fs.readFileSync(new URL('./migration_7_7_0.sql',import.meta.url),'utf8');await db.exec(migration770);await db.exec(migration770);
const pa=async(name,args=[])=> (await db.query('select public.lab770_'+name+'('+args.map((_,i)=>'$'+(i+1)).join(',')+') as v',args)).rows[0].v;
await db.query('insert into lab770_admins values($1)',[A]);
await as(A); assert.equal(await pa('is_admin'),true);
assert.equal((await pa('directory',['',0])).total,4);
assert.equal((await pa('directory',['d@example.com',0])).users[0].groups_count,0);
assert.equal((await pa('groups',[0,''])).total,2);
assert.equal((await db.query('select * from lab7_groups where id=$1',[g2])).rows.length,0);
await as(C);assert.equal(await pa('is_admin'),false);await assert.rejects(()=>pa('directory',['',0]),/não autorizada/);
await assert.rejects(()=>pa('manage_member',[B,g2,true,'B']),/não autorizada/);
await as(A);await assert.rejects(()=>pa('manage_member',[D,g2,true,'D']),/confirmado/);
await pa('manage_member',[B,g2,true,'B']);assert.equal((await pa('memberships',[B])).length,2);
await as(B);assert.equal(await rpc('is_member',[g2]),true);assert.equal(await rpc('can',[g2,'finance']),false);
await as(A);await assert.rejects(()=>pa('set_suspended',[C,true]),/proprietários/);
await pa('set_suspended',[B,true]);await as(B);
assert.equal(await pa('allowed'),false);assert.equal(await rpc('is_member',[g]),false);assert.equal(await rpc('is_member',[g2]),false);
assert.equal((await db.query('select * from lab7_pools')).rows.length,0);assert.equal((await db.query('select * from storage.objects where name=$1',[origPath])).rows.length,0);
await as(A);const emailInvite=await rpc('make_email_invite',[g,'b@example.com','B']);
await as(B);await assert.rejects(()=>rpc('join',[emailInvite,'B']),/suspenso/);
await assert.rejects(()=>pa('prepare_email',[emailInvite]),/indisponível/);
await as(A);const delivery=await pa('prepare_email',[emailInvite]);assert.equal(delivery.to,'b@example.com');assert.equal(delivery.status,'processing');await assert.rejects(()=>pa('prepare_email',[emailInvite]),/Aguarde um minuto/);
await assert.rejects(()=>pa('finish_email',[emailInvite,delivery.attempt,true,'provider-id']));
await as(null,'service_role');await pa('finish_email',[emailInvite,delivery.attempt,true,'provider-id']);
await as(A);assert.equal((await pa('delivery_status',[g]))[emailInvite],'accepted');assert.equal((await pa('prepare_email',[emailInvite])).status,'accepted');
await pa('set_suspended',[B,false]);await as(B);assert.equal(await rpc('is_member',[g2]),true);assert.equal(await rpc('is_member',[g]),true);
await as(A);await pa('manage_member',[B,g2,false,'']);assert.equal((await pa('memberships',[B])).find(m=>m.group_id===g2).active,false);
await pa('set_creation',[B,true]);await as(B);assert.equal(await rpc('can_create_group'),true);
await as(A);assert.ok((await pa('audit_list')).length>=5);
await as(null,'anon');await assert.rejects(()=>pa('directory',['',0]));await db.exec('reset role');assert.equal(await count('public.lab7_payments'),1);assert.equal(await count('storage.objects'),1);
if(process.env.WITH_LIFECYCLE==='1'){await db.exec(fs.readFileSync(new URL('./migration_7_6_5.sql',import.meta.url),'utf8'));await db.exec(migration770);}

await db.exec('reset role');
const migration771=fs.readFileSync(new URL('./migration_7_7_1.sql',import.meta.url),'utf8');await db.exec(migration771);await db.exec(migration771);
const migration773=fs.readFileSync(new URL('./migration_7_7_3.sql',import.meta.url),'utf8');await db.exec(migration773);await db.exec(migration773);
const mail=async(name,args=[])=> (await db.query('select public.lab771_'+name+'('+args.map((_,i)=>'$'+(i+1)).join(',')+') as v',args)).rows[0].v;
await as(B);await assert.rejects(()=>mail('config'),/não autorizada/);await assert.rejects(()=>mail('set_provider',['resend']),/não autorizada/);await assert.rejects(()=>mail('history'),/não autorizada/);await assert.rejects(()=>mail('prepare',['test',null,null]),/não autorizada/);await assert.rejects(()=>mail('prepare',['pool',p,C]),/indisponível/);await assert.rejects(()=>mail('prepare',['receipt',original,null]),/indisponível/);await assert.rejects(()=>mail('payload',[original]));await assert.rejects(()=>mail('finish',[original,'accepted',null]));
await as(A);assert.equal((await mail('config')).provider,'gmail');await mail('set_provider',['resend']);assert.equal((await mail('config')).provider,'resend');await mail('set_provider',['gmail']);
const test=await mail('prepare',['test',null,null]);assert.equal(test.provider,'gmail');assert.ok(!('to' in test));assert.equal((await mail('prepare',['test',null,null])).status,'rate_limited');
assert.equal((await mail('prepare',['invite',emailInvite,null])).status,'accepted');
const invite2=await rpc('make_email_invite',[g,'novo@example.com','Novo']);const prepared=await mail('prepare',['invite',invite2,null]);assert.equal(prepared.status,'processing');
assert.equal((await mail('prepare',['invite',invite2,null])).status,'uncertain');
const notice=await mail('prepare',['pool',p,B]);assert.equal(notice.status,'processing');assert.ok(!('to' in notice));await assert.rejects(()=>mail('prepare',['pool',p,D]),/indisponível/);const receipt=await mail('prepare',['receipt',original,null]);assert.equal(receipt.status,'processing');
await as(null,'service_role');assert.equal((await mail('payload',[test.id])).to,'a@example.com');assert.equal((await mail('payload',[prepared.id])).to,'novo@example.com');assert.equal((await mail('payload',[notice.id])).to,'b@example.com');assert.equal((await mail('payload',[receipt.id])).to,'b@example.com');
await mail('finish',[test.id,'failed','not_configured']);await mail('finish',[prepared.id,'uncertain','delivery_ambiguous']);await mail('finish',[notice.id,'accepted',null]);await mail('finish',[receipt.id,'accepted',null]);
await as(A);assert.equal((await mail('prepare',['pool',p,B])).status,'accepted');assert.equal((await mail('prepare',['invite',invite2,null])).status,'uncertain');assert.equal((await pa('delivery_status',[g]))[invite2],'uncertain');const history=await mail('history');assert.equal(history.length,4);assert.ok(history.every(h=>h.recipient_mask.includes('***@')&&!('to' in h)));
await as(null,'anon');await assert.rejects(()=>mail('history'));await db.exec('reset role');assert.equal(await count('lab7_payments'),1);assert.equal(await count('storage.objects'),1);

const migration772=fs.readFileSync(new URL('./migration_7_7_2.sql',import.meta.url),'utf8');await db.exec(migration772);await db.exec(migration772);
const cred=async(name,args=[])=> (await db.query('select public.lab772_credential_'+name+'('+args.map((_,i)=>'$'+(i+1)).join(',')+') as v',args)).rows[0].v;
const ciphertext='A'.repeat(44),nonce='B'.repeat(16);
await as(B);await assert.rejects(()=>cred('access'));await assert.rejects(()=>cred('read'));await assert.rejects(()=>cred('write',[A,'a@example.com',ciphertext,nonce]));await assert.rejects(()=>db.query('select * from public.lab772_gmail_credential'));
await as(A);assert.equal((await cred('access')).id,A);await assert.rejects(()=>cred('read'));await assert.rejects(()=>cred('write',[A,'a@example.com',ciphertext,nonce]));
await as(null,'anon');await assert.rejects(()=>cred('access'));
await as(null,'service_role');assert.deepEqual(await cred('read'),{});await assert.rejects(()=>cred('write',[B,'b@example.com',ciphertext,nonce]));await assert.rejects(()=>cred('write',[A,'b@example.com',ciphertext,nonce]));
await cred('write',[A,'a@example.com',ciphertext,nonce]);assert.equal((await cred('read')).ciphertext,ciphertext);await cred('write',[A,'a@example.com','C'.repeat(44),nonce]);assert.equal((await cred('read')).ciphertext,'C'.repeat(44));
await as(A);const audits=await pa('audit_list');assert.ok(audits.some(e=>e.action==='credencial_gmail_atualizada'));assert.ok(!JSON.stringify(audits).includes(ciphertext));await db.exec('reset role');assert.equal(await count('lab772_gmail_credential'),1);assert.equal(await count('lab7_payments'),1);assert.equal(await count('storage.objects'),1);
if(process.env.WITH_LIFECYCLE==='1'){
 await as(A);const securityInvite=await rpc('make_email_invite',[g,'guard@example.com','Guard']);const guard=await mail('prepare',['invite',securityInvite,null]);assert.equal(guard.status,'processing');
 await db.exec('reset role');await db.query('update public.lab7_groups set lifecycle_deleting=true where id=$1',[g]);
 await as(A);await assert.rejects(()=>mail('prepare',['invite',securityInvite,null]),/indisponível/);
 await as(null,'service_role');await assert.rejects(()=>mail('payload',[guard.id]),/indisponível/);
 await db.exec('reset role');await db.query('update public.lab7_groups set lifecycle_deleting=false,archived_at=now() where id=$1',[g]);
 await as(A);await assert.rejects(()=>mail('prepare',['invite',securityInvite,null]),/indisponível/);
 await as(null,'service_role');await assert.rejects(()=>mail('payload',[guard.id]),/indisponível/);
}
await db.exec('reset role');
await db.exec("create table auth.audit_log_entries(created_at timestamptz default now(),payload jsonb)");
await db.query("insert into auth.audit_log_entries(payload) values($1),($2),($3)",[{actor_id:B,action:'login',token:'not-to-be-returned'},{actor_id:C,action:'login'},{actor_id:B,action:'token_refreshed'}]);
const m774=fs.readFileSync(new URL('./migration_7_7_4.sql',import.meta.url),'utf8');await db.exec(m774);await db.exec(m774);
const account=async(name,args=[])=> (await db.query('select public.lab774_'+name+'('+args.map((_,i)=>'$'+(i+1)).join(',')+') as v',args)).rows[0].v;
await as(B);await assert.rejects(()=>account('account_history',[B]),/não autorizada/);await assert.rejects(()=>account('prepare_recovery',[B]),/não autorizada/);await assert.rejects(()=>account('recovery_payload',[B]));
await as(A);const hist=await account('account_history',[B]);assert.equal(hist.events.length,1);assert.equal(hist.events[0].action,'login');assert.ok(!JSON.stringify(hist).includes('not-to-be-returned'));
await assert.rejects(()=>account('prepare_recovery',[D]),/confirmada/);
const recovery=await account('prepare_recovery',[B]);assert.equal(recovery.status,'processing');assert.ok(!('to' in recovery));assert.equal((await account('prepare_recovery',[B])).status,'rate_limited');
await assert.rejects(()=>account('recovery_payload',[recovery.id]));await as(null,'service_role');assert.equal((await account('recovery_payload',[recovery.id])).to,'b@example.com');
await mail('finish',[recovery.id,'accepted',null]);await assert.rejects(()=>account('recovery_payload',[recovery.id]),/indisponível/);
await as(A);assert.equal((await account('account_history',[B])).recovery[0].status,'accepted');assert.ok((await pa('audit_list')).some(x=>x.action==='recuperacao_solicitada'));
await db.exec('reset role');assert.equal(await count('lab7_payments'),1);assert.equal(await count('storage.objects'),1);
await db.close();console.log('OK 7.7.4: recuperação protegida e limitada, histórico filtrado, cotas e arquivos preservados.');
