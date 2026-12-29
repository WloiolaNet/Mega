import fs from 'node:fs';import assert from 'node:assert/strict';import {randomUUID} from 'node:crypto';
const {PGlite}=await import(process.env.PGLITE_MODULE||'@electric-sql/pglite');
const db=new PGlite();await db.waitReady;
const [A,B,C,D,E,G,H]=Array.from({length:7},()=>randomUUID());
await db.exec(`create role service_role nologin; create role authenticated nologin; create role anon nologin;
create schema auth; create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz);
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
grant usage on schema auth to anon,authenticated;grant execute on function auth.uid() to anon,authenticated;
create table public.lab7_groups(id uuid primary key, name text,archived_at timestamptz,lifecycle_deleting boolean not null default false);
create table public.lab7_members(group_id uuid,user_id uuid,active boolean,primary key(group_id,user_id));
create table public.lab770_admins(user_id uuid primary key);create table public.lab770_suspensions(user_id uuid primary key);
create function public.lab770_is_admin() returns boolean language sql stable security definer set search_path='' as $$select exists(select 1 from public.lab770_admins a join auth.users u on u.id=a.user_id where a.user_id=auth.uid() and u.email_confirmed_at is not null)$$;
create function public.lab770_allowed() returns boolean language sql stable security definer set search_path='' as $$select auth.uid() is not null and not exists(select 1 from public.lab770_suspensions where user_id=auth.uid())$$;
insert into auth.users values ('${A}','a@example.com',now()),('${B}','b@example.com',now()),('${C}','c@example.com',now()),('${D}','unconfirmed@example.com',null),('${E}','suspended@example.com',now());
insert into public.lab770_admins values('${A}');insert into public.lab770_suspensions values('${E}');
insert into public.lab7_groups values('${G}','Grupo 1',null,false),('${H}','Grupo 2',null,false);
insert into public.lab7_members values('${G}','${A}',true),('${G}','${B}',true),('${G}','${C}',false),('${G}','${D}',true),('${G}','${E}',true),('${H}','${C}',true);
`);
if(process.env.LEGACY_GROUP_SCHEMA==='1')await db.exec('alter table public.lab7_groups drop column archived_at,drop column lifecycle_deleting');
const m=fs.readFileSync(new URL('./migration_8_6.sql',import.meta.url),'utf8');await db.exec(m);await db.exec(m);
async function as(u,role='authenticated'){await db.exec('reset role');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[u||'']);await db.exec('set role '+role);}
const rpc=async(name,args=[]) => (await db.query('select public.lab86_'+name+'('+args.map((_,i)=>'$'+(i+1)).join(',')+') as v',args)).rows[0].v;
const arr=a=>'{'+a.join(',')+'}';
const future=new Date(Date.now()+3600000).toISOString(),end=new Date(Date.now()+86400000).toISOString();

// A atualização deve preservar comunicados e marcações de leitura já existentes.
const update=fs.readFileSync(new URL('./migration_8_6_1.sql',import.meta.url),'utf8');
await as(A);
const audience=await rpc('preview',['all',null,'{}']);
const fixed=(id=randomUUID(),template='support')=>
  rpc('publish',[id,template,'normal','all',null,'{}',null,end,audience.fingerprint]);
const before=await fixed();
await as(B);
assert.equal(await rpc('seen',[before]),true);
const seen=(await rpc('inbox',[0])).items[0].seen_at;
await db.exec('reset role');
await db.exec(update);
await as(A);
const history=()=>rpc('history',[0]);
const inbox=()=>rpc('inbox',[0]);
const find=(data,id)=>data.items.find(x=>x.id===id);
assert.equal((await history()).custom_enabled,true);
assert.equal(find(await history(),before).title,null);
assert.equal(find(await history(),before).seen,1);
await assert.rejects(()=>fixed(randomUUID(),'custom'),/inválido/);

const title='Atenção ao prazo 🔔';
const body='Amanhã é o último dia.\nConfira a hora com o grupo.\n<b>Texto</b> & "aspas"';
const preview=await rpc('preview',['selected',null,arr([B])]);
const publish=({
  id=randomUUID(),t=title,b=body,priority='important',scope='selected',group=null,
  users=[B],start=null,finish=end,fingerprint=preview.fingerprint
}={})=>rpc('publish_custom',[id,t,b,priority,scope,group,arr(users),start,finish,fingerprint]);

for(const value of [null,'',' \t\r\n','\u00a0\u200b\u3000','\uFEFF']) {
  await assert.rejects(()=>publish({t:value}),/título/);
  await assert.rejects(()=>publish({b:value}),/mensagem/);
}
for(const value of ['ab\rde','ab\nde','ab\u0085de','ab\u2028de','ab\u2029de','🔔'.repeat(101)])
  await assert.rejects(()=>publish({t:value}),/título/);
await assert.rejects(()=>publish({b:'a'.repeat(1001)}),/mensagem/);
await assert.rejects(()=>publish({users:[C]}),/alterados/);
await assert.rejects(()=>publish({fingerprint:null}),/alterados/);
await assert.rejects(()=>publish({users:[D]}),/indisponíveis/);
await assert.rejects(()=>publish({users:[E]}),/indisponíveis/);
await assert.rejects(()=>publish({users:[]}),/Selecione/);
await assert.rejects(()=>publish({priority:'urgent'}),/inválido/);
const day=n=>new Date(Date.now()+n*86400000).toISOString();
for(const [start,finish] of [[null,null],[day(-1),end],[future,future],[null,day(91)],[day(92),day(93)]])
  await assert.rejects(()=>publish({start,finish}),/inválido/);
assert.equal((await history()).total,1);

const id=await publish();
assert.equal(await publish({id}),id);
await assert.rejects(()=>publish({id,b:'Texto diferente'}),/já utilizado/);
await assert.rejects(()=>publish({id:before}),/já utilizado/);
assert.equal((await history()).total,2);
const maximum=await publish({t:'🔔'.repeat(100),b:'🚩'.repeat(1000)});
const scheduled=await publish({start:future});
assert.equal(find(await history(),scheduled).state,'scheduled');
const targetGroup=await rpc('preview',['group',G,'{}']);
const groupId=await publish({scope:'group',group:G,users:[],fingerprint:targetGroup.fingerprint});
assert.equal(find(await history(),groupId).recipients,2);
const everyone=await publish({scope:'all',users:[],fingerprint:audience.fingerprint});
assert.equal(find(await history(),everyone).recipients,3);

await db.exec('reset role');
await db.exec(update); // reaplicação com dados personalizados e modelos
await assert.rejects(()=>db.query("update public.lab86_alerts set title=null where id=$1",[id]),/check constraint/);
await assert.rejects(()=>db.query("update public.lab86_alerts set body='texto' where id=$1",[before]),/check constraint/);
await as(B);
const received=await inbox();
assert.equal(received.unread,4);
assert.equal(find(received,before).seen_at,seen);
assert.equal(find(received,maximum).body,'🚩'.repeat(1000));
assert.equal(find(received,id).title,title);
assert.equal(find(received,id).body,body);
assert.equal(find(received,id).template,'custom');
assert.equal(find(received,id).priority,'important');
assert.equal(find(received,id).actor_id,undefined);
assert.equal(find(received,id).user_id,undefined);
assert.equal(find(received,scheduled),undefined);
assert.equal(await rpc('seen',[scheduled]),false);
assert.equal(await rpc('seen',[id]),true);
assert.equal((await inbox()).unread,3);
await assert.rejects(()=>publish(),/não autorizada/);
await assert.rejects(()=>history(),/não autorizada/);
await assert.rejects(()=>rpc('cancel',[id]),/não autorizada/);
await assert.rejects(()=>db.query('select title,body from public.lab86_alerts'),/permission denied/);
await assert.rejects(()=>db.query('select * from public.lab86_recipients'),/permission denied/);
await as(C);
assert.deepEqual((await inbox()).items.map(x=>x.id).sort(),[before,everyone].sort());
assert.equal(await rpc('seen',[id]),false);
await as(A);
const record=find(await history(),id);
assert.equal(record.body,body);
assert.equal(record.title,title);
assert.equal(record.recipients,1);
assert.equal(record.seen,1);
assert.equal(await rpc('cancel',[id]),true);
assert.equal(find(await history(),id).state,'cancelled');
await db.exec('reset role');
await db.query('update public.lab7_members set active=false where group_id=$1 and user_id=$2',[G,B]);
await db.query("update public.lab86_alerts set starts_at=now()-interval '1 minute' where id=$1",[scheduled]);
await db.query("update public.lab86_alerts set starts_at=now()-interval '2 hours', ends_at=now()-interval '1 hour' where id=$1",[maximum]);
await as(B);
const refreshed=await inbox();
assert.equal(find(refreshed,groupId),undefined);
assert.equal(find(refreshed,id),undefined);
assert.equal(find(refreshed,maximum),undefined);
assert.equal(find(refreshed,scheduled).body,body);
if(process.env.LEGACY_GROUP_SCHEMA!=='1') {
  await db.exec('reset role');
  await db.query('update public.lab7_groups set archived_at=now() where id=$1',[G]);
  await as(A);
  assert.equal(find(await inbox(),groupId),undefined);
}

// Modelos e mensagens personalizadas compartilham a cota de 20 por hora.
await as(A);
for(let i=(await history()).total;i<20;i++) await fixed();
await assert.rejects(()=>publish(),/Limite/);
await assert.rejects(()=>fixed(),/Limite/);
assert.equal(await publish({id:everyone,scope:'all',users:[],fingerprint:audience.fingerprint}),everyone);
assert.equal((await history()).total,20);
await as(null,'anon');
await assert.rejects(()=>publish(),/permission denied/);
await assert.rejects(()=>inbox(),/permission denied/);
await as(D);
await assert.rejects(()=>inbox(),/não autorizada/);
await as(E);
await assert.rejects(()=>inbox(),/não autorizada/);
await db.exec('reset role');
await db.query('insert into public.lab770_suspensions values($1)',[A]);
await as(A);
await assert.rejects(()=>publish(),/não autorizada/);
await db.close();
console.log('OK 8.6.1 | alertas personalizados, migração, Unicode, modelos, privacidade, agendamento, leitura, cancelamento, reenvio e limite conjunto.');
