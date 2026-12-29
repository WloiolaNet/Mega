// A atualização é testada em PostgreSQL local e efêmero, com dados fictícios.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
const {PGlite}=await import(process.env.PGLITE_MODULE||'@electric-sql/pglite');
const db=new PGlite();
await db.waitReady;
const migration=version=>fs.readFileSync(new URL('./migration_'+version+'.sql',import.meta.url),'utf8');
const update=migration('8_7_1');
const legacy=process.env.LEGACY_GROUP_SCHEMA==='1';
const [admin,member,other,suspended,first,second]=Array.from({length:6},()=>randomUUID());
const end=new Date(Date.now()+86400000).toISOString();
const upcoming=new Date(Date.now()+3600000).toISOString();
async function as(user,role='authenticated'){
  await db.exec('reset role');
  await db.query("select set_config('request.jwt.claim.sub',$1,false)",[user||'']);
  await db.exec('set role '+role);
}
const rpc=async (name,...params)=>(await db.query('select public.lab86_'+name+'('+params.map((_,i)=>'$'+(i+1)).join(',')+') as v',params)).rows[0].v;
const inbox=async(offset=0)=>rpc('inbox',offset);
const find=(page,id)=>page.items.find(x=>x.id===id);
async function publish(scope,group=null,users=[],starts=null,template=false){
  const targets=[scope,group,'{'+users.join(',')+'}'];
  const {fingerprint}=await rpc('preview',...targets);
  const params=['normal',...targets,starts,end,fingerprint];
  return template ? rpc('publish',randomUUID(),'security',...params)
                  : rpc('publish_custom',randomUUID(),'Prazo de confirmação','Confira os detalhes no aplicativo.',...params);
}
async function snapshot(){
  await db.exec('reset role');
  return (await db.query(`select
    (select jsonb_agg(a order by id) from public.lab86_alerts a) as alerts,
    (select jsonb_agg(r order by alert_id,user_id) from public.lab86_recipients r) as recipients,
    (select jsonb_agg(g order by id) from public.lab7_groups g) as groups,
    (select jsonb_agg(m order by group_id,user_id) from public.lab7_members m) as members,
    (select jsonb_agg(jsonb_build_array(p.oid,p.proowner,p.proacl,p.prosecdef,p.proconfig) order by p.oid)
     from pg_proc p where p.proname like 'lab86%') as signatures`)).rows[0];
}
try{
  await db.exec(`
    create role anon nologin; create role authenticated nologin;
    create schema auth;
    create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz);
    create function auth.uid() returns uuid language sql stable as $$
      select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid
    $$;
    grant usage on schema auth to anon,authenticated;
    grant execute on function auth.uid() to anon,authenticated;
    create table public.lab7_groups(id uuid primary key,name text not null);
    create table public.lab7_members(group_id uuid,user_id uuid,active boolean,primary key(group_id,user_id));
    create table public.lab770_admins(user_id uuid primary key);
    create table public.lab770_suspensions(user_id uuid primary key);
    create function public.lab770_is_admin() returns boolean language sql stable security definer set search_path='' as $$
      select exists(select 1 from public.lab770_admins where user_id=auth.uid())
    $$;
    create function public.lab770_allowed() returns boolean language sql stable security definer set search_path='' as $$
      select auth.uid() is not null and not exists(select 1 from public.lab770_suspensions where user_id=auth.uid())
    $$;
    insert into auth.users values
      ('${admin}','admin@example.com',now()),('${member}','member@example.com',now()),
      ('${other}','other@example.com',now()),('${suspended}','suspended@example.com',now());
    insert into public.lab770_admins values('${admin}');
    insert into public.lab770_suspensions values('${suspended}');
    insert into public.lab7_groups values ('${first}','Equipe A & B'),('${second}','Outro grupo');
    insert into public.lab7_members values
      ('${first}','${admin}',true),('${first}','${member}',true),('${first}','${other}',false),
      ('${second}','${other}',true),('${first}','${suspended}',true);
  `);
  if(!legacy)await db.exec('alter table public.lab7_groups add column archived_at timestamptz, add column lifecycle_deleting boolean not null default false');
  await db.exec(migration('8_6'));
  await assert.rejects(()=>db.exec(update),/8\.6\.1/);
  await db.exec('rollback');
  await db.exec(migration('8_6_1'));
  await as(admin);
  const group=await publish('group',first);
  const outsider=await publish('group',second);
  const direct=await publish('selected',null,[member]);
  const global=await publish('all',null,[],null,true);
  const later=await publish('group',first,[],upcoming);
  await as(member);
  assert.equal(await rpc('seen',group),true);
  const original=await inbox();
  assert.equal(original.total,3);
  assert.equal(original.unread,2);
  assert.equal(find(original,group).group_id,undefined);
  const stored=await snapshot();
  await db.exec(update);
  await db.exec(update);
  assert.deepEqual(await snapshot(),stored);
  await as(member);
  const result=await inbox();
  const {group_context,items,...totals}=result;
  assert.equal(group_context,true);
  assert.deepEqual({...totals,items:items.map(({group_id,group_name,scope,...old})=>old)},original);
  assert.equal(find(result,group).group_id,first);
  assert.equal(find(result,group).group_name,'Equipe A & B');
  assert.equal(find(result,group).scope,'group');
  for(const [id,scope] of [[direct,'selected'],[global,'all']]){
    const row=find(result,id);
    assert.equal(row.scope,scope);
    assert.equal(row.group_id,null);
    assert.equal(row.group_name,null);
  }
  assert.equal(find(result,later),undefined);
  assert.equal(find(result,outsider),undefined);
  assert.equal(JSON.stringify(result).includes('Outro grupo'),false);
  assert.deepEqual((await inbox(1)).items,items.slice(1));
  assert.deepEqual((await inbox(25)).items,[]);
  await assert.rejects(()=>inbox(-1),/inválido/);
  await assert.rejects(()=>rpc('directory','groups','',0),/não autorizada/);
  await assert.rejects(()=>rpc('history',0),/não autorizada/);
  await assert.rejects(()=>rpc('cancel',group),/não autorizada/);
  await assert.rejects(()=>db.query('select * from public.lab86_recipients'),/permission denied/);
  await assert.rejects(()=>db.query('select * from public.lab86_alerts'),/permission denied/);
  assert.equal(await rpc('seen',direct),true);
  assert.equal((await inbox()).unread,1);
  await as(other);
  assert.deepEqual((await inbox()).items.map(x=>x.id).sort(),[outsider,global].sort());
  assert.equal(await rpc('seen',group),false);
  await as(admin);
  assert.equal(find(await inbox(),outsider),undefined);
  assert.equal(find(await rpc('history',0),outsider).group_name,'Outro grupo');
  assert.equal(find(await rpc('history',0),group).seen,1);
  assert.equal((await rpc('directory','groups','',0)).total,2);
  const newId=await publish('group',first,[],null,true);
  await as(member);
  assert.equal(find(await inbox(),newId).group_name,'Equipe A & B');
  await as(admin);
  assert.equal(await rpc('cancel',newId),true);
  await as(member);
  assert.equal(find(await inbox(),newId),undefined);
  if(!legacy){
    await db.exec('reset role');
    await db.query('update public.lab7_groups set archived_at=now() where id=$1',[first]);
    await as(member);
    assert.equal(find(await inbox(),group),undefined);
    await db.exec('reset role');
    await db.query('update public.lab7_groups set archived_at=null,lifecycle_deleting=true where id=$1',[first]);
    await as(member);
    assert.equal(find(await inbox(),group),undefined);
    await db.exec('reset role');
    await db.query('update public.lab7_groups set lifecycle_deleting=false where id=$1',[first]);
  }
  await db.exec('reset role');
  await db.query('update public.lab7_members set active=false where group_id=$1 and user_id=$2',[first,member]);
  await as(member);
  const revoked=await inbox();
  assert.deepEqual(revoked.items.map(x=>x.id).sort(),[direct,global].sort());
  assert.equal(await rpc('seen',group),false);
  assert.equal(revoked.unread,1);
  await as(suspended);
  await assert.rejects(()=>inbox(),/não autorizada/);
  await as(null,'anon');
  await assert.rejects(()=>inbox(),/permission denied/);
  console.log('OK 8.7.1 | '+(legacy?'Legado':'Atual')+' | Grupos, escopos, isolamento, leitura, reaplicação, permissões, cancelamento e revogação.');
}finally{
  await db.close();
}
