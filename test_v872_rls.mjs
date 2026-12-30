// Banco local descartável. As duas RPCs são exercitadas com usuários e endereços fictícios.
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
const {PGlite}=await import(process.env.PGLITE_MODULE||'@electric-sql/pglite');
const db=new PGlite();
const legacy=process.env.LEGACY_GROUP_SCHEMA==='1';
const migrate=v=>db.exec(readFileSync(new URL('./migration_'+v+'.sql',import.meta.url),'utf8'));
const [admin,owner,member,candidate]=Array.from({length:4},()=>randomUUID());
async function as(user,role='authenticated'){
  await db.exec('reset role');
  await db.query("select set_config('request.jwt.claim.sub',$1,false)",[user||'']);
  await db.exec('set role '+role);
}
const rpc=async(name,...args)=>(await db.query('select public.'+name+'('+args.map((_,i)=>'$'+(i+1)).join(',')+') as v',args)).rows[0].v;
const progress=group=>rpc('lab872_invite_progress',group);
const resend=(group,code)=>rpc('lab872_prepare_resend',group,code);
const invite=(group,email)=>rpc('lab7_make_email_invite',group,email,'Convidado');
const find=async(group,code)=>(await progress(group)).find(row=>row.code===code);
async function denied(group,code,reason=/não autorizada/){
  await assert.rejects(()=>progress(group),reason);
  await assert.rejects(()=>resend(group,code),reason);
}
async function fixture(sql){
  await db.exec('reset role');
  await db.exec(sql);
  await as(admin);
}
async function snapshot(){
  await db.exec('reset role');
  const result=(await db.query(`select
    (select jsonb_agg(u order by id) from auth.users u) as users,
    (select jsonb_agg(i order by code) from lab7_invites i) as invites,
    (select jsonb_agg(m order by group_id,user_id) from lab7_members m) as members,
    (select jsonb_agg(l order by id) from lab771_mail_log l) as log,
    (select jsonb_agg(d order by code) from lab770_delivery d) as deliveries,
    (select jsonb_agg(jsonb_build_array(p.oid,p.proacl) order by p.oid)
     from pg_proc p where p.proname like 'lab%' and p.proname not like 'lab872%') as grants`)).rows[0];
  await as(admin);
  return result;
}

try{
  await db.exec(`
    create role service_role nologin; create role anon nologin; create role authenticated nologin;
    create schema auth;
    create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz,
      created_at timestamptz default now(),last_sign_in_at timestamptz,confirmation_sent_at timestamptz,
      banned_until timestamptz,invited_at timestamptz,deleted_at timestamptz,raw_app_meta_data jsonb,
      is_anonymous boolean,is_sso_user boolean);
    create function auth.uid() returns uuid language sql stable as $$
      select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid
    $$;
    create schema storage;
    create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
    create table storage.objects(id uuid default gen_random_uuid(),bucket_id text,name text,metadata jsonb,owner_id text,unique(bucket_id,name));
    alter table storage.objects enable row level security;
    grant usage on schema auth,storage to authenticated,anon;
    grant select,insert,update,delete on storage.objects to authenticated,anon;
    insert into auth.users(id,email,email_confirmed_at) values
      ('${admin}','admin@example.com',now()),('${owner}','owner@example.com',now()),
      ('${member}','member@example.com',now());
  `);
  await assert.rejects(()=>migrate('8_7_2'),/Instale primeiro/);
  await db.exec('rollback');
  for(const version of ['7','7_0_2','7_0_3','7_0_4','7_1','7_5_1','7_6','7_6_4',
    ...(legacy?[]:['7_6_5']),'7_7_0','7_7_1','7_7_2','7_7_3','7_7_4',
    '8_0','8_1','8_2','8_3','8_4','8_6','8_6_1','8_7_1'])await migrate(version);
  await fixture(`
    insert into lab770_admins(user_id) values ('${admin}');
    insert into lab7_creators(user_id) values ('${admin}'),('${owner}') on conflict(user_id) do update set enabled=true;
  `);
  const group=await rpc('lab7_create_group','Grupo A','Ana');
  const code=await invite(group,' Candidate@EXAMPLE.COM ');
  const waiting=await invite(group,'waiting@example.com');
  const link=await rpc('lab7_make_invite',group);
  const expired=await invite(group,'expired@example.com');
  const revoked=await invite(group,'revoked@example.com');
  await rpc('lab7_revoke_invite',revoked);
  await as(member);
  await rpc('lab7_join',link,'Membro');
  await as(owner);
  const other=await rpc('lab7_create_group','Grupo B','Bia');
  const foreign=await invite(other,'candidate@example.com');
  await fixture(`update lab7_invites set expires_at=now()-interval '1 day' where code='${expired}'`);
  const before=await snapshot();
  await db.exec('reset role');
  await migrate('8_7_2');
  await migrate('8_7_2');
  assert.deepEqual(await snapshot(),before);
  const empty={code,invite_sent_at:null,account_created_at:null,confirmation_sent_at:null,
    email_confirmed_at:null,first_access_at:null,joined_at:null,can_resend:false};
  assert.deepEqual(await find(group,code),empty);
  assert.deepEqual((await progress(group)).map(r=>r.code).sort(),[code,waiting].sort());
  for(const id of [foreign,link,revoked,expired,code,randomUUID(),null]){
    await assert.rejects(()=>resend(group,id),/Reenvio indisponível/);
  }

  // O serviço aceitou o convite. Falhas, tentativas de outro tipo e de outro grupo não contam.
  await fixture(`
    insert into lab771_mail_log(kind,target_id,group_id,actor_id,recipient_mask,provider,status,created_at,finished_at) values
      ('invite','${code}','${group}','${admin}','c***','gmail','accepted','2020-01-01Z',null),
      ('invite','${code}','${group}','${admin}','c***','gmail','accepted','2020-01-02Z','2020-01-03Z'),
      ('invite','${code}','${group}','${admin}','c***','gmail','failed',now(),now()),
      ('test','${code}','${group}','${admin}','c***','gmail','accepted',now(),now()),
      ('invite','${code}','${other}','${admin}','c***','gmail','accepted',now(),now());
    insert into lab770_delivery(code,status,attempt,actor_id,group_id,updated_at)
      values ('${waiting}','accepted',gen_random_uuid(),'${admin}','${group}','2020-01-04Z');
  `);
  assert.equal(Date.parse((await find(group,code)).invite_sent_at),Date.parse('2020-01-03Z'));
  assert.equal(Date.parse((await find(group,waiting)).invite_sent_at),Date.parse('2020-01-04Z'));
  await fixture(`
    insert into auth.users(id,email,created_at,confirmation_sent_at,last_sign_in_at)
      values ('${candidate}','Candidate@example.com','2020-01-05Z','2020-01-06Z',now());
  `);
  const pending=await find(group,code);
  assert.equal(Date.parse(pending.account_created_at),Date.parse('2020-01-05Z'));
  assert.equal(Date.parse(pending.confirmation_sent_at),Date.parse('2020-01-06Z'));
  assert.equal(pending.first_access_at,null);
  assert.equal(pending.can_resend,true);
  const pendingState=await snapshot();
  assert.equal(await resend(group,code),'candidate@example.com');
  assert.deepEqual(await snapshot(),pendingState);

  await denied(other,foreign);
  await denied(randomUUID(),code);
  await as(owner);
  await denied(other,foreign);
  await as(member);
  await denied(group,code);
  await as(null,'anon');
  await denied(group,code,/permission denied/);
  await as(admin);
  await rpc('lab7_set_access',group,member,'administrator','{members}','{}');
  await as(member);
  assert.equal(await rpc('lab7_can',group,'members'),true);
  await denied(group,code);
  await fixture(`insert into lab770_suspensions(user_id) values ('${admin}')`);
  await denied(group,code);
  await fixture(`delete from lab770_suspensions where user_id='${admin}'`);
  if(!legacy){
    for(const state of ['archived_at=now()','lifecycle_deleting=true']){
      await fixture(`update lab7_groups set ${state} where id='${group}'`);
      await denied(group,code);
      await fixture(`update lab7_groups set archived_at=null,lifecycle_deleting=false where id='${group}'`);
    }
  }

  // O servidor revalida a situação atual, mesmo se a tela já estiver aberta.
  for(const [field,value] of Object.entries({confirmation_sent_at:'now()',banned_until:"now()+interval '1 day'",
       deleted_at:'now()',is_sso_user:'true',is_anonymous:'true',invited_at:'now()',raw_app_meta_data:`'{"provider":"google"}'`})){
    await fixture(`update auth.users set ${field}=${value} where id='${candidate}'`);
    assert.equal((await find(group,code)).can_resend,false,field);
    await assert.rejects(()=>resend(group,code),/Reenvio indisponível/);
    await fixture(`update auth.users set ${field}=${field==='confirmation_sent_at'?"'2020-01-06Z'":'null'} where id='${candidate}'`);
    assert.equal((await find(group,code)).can_resend,true,field);
  }
  await fixture(`update auth.users set confirmation_sent_at=null where id='${candidate}'`);
  await assert.rejects(()=>resend(group,code),/Reenvio indisponível/);
  await fixture(`
    update auth.users set confirmation_sent_at='2020-01-06Z' where id='${candidate}';
    insert into lab770_suspensions(user_id) values ('${candidate}');
  `);
  await assert.rejects(()=>resend(group,code),/Reenvio indisponível/);
  await fixture(`
    delete from lab770_suspensions where user_id='${candidate}';
    insert into auth.users(id,email) values (gen_random_uuid(),'candidate@example.com');
  `);
  assert.equal((await find(group,code)).account_created_at,null);
  await assert.rejects(()=>resend(group,code),/Reenvio indisponível/);
  await fixture(`delete from auth.users where email='candidate@example.com'`);
  assert.equal(await resend(group,code),'candidate@example.com');
  await fixture(`update auth.users set email_confirmed_at='2020-01-07Z' where id='${candidate}'`);
  await assert.rejects(()=>resend(group,code),/Reenvio indisponível/);
  assert.equal(Date.parse((await find(group,code)).email_confirmed_at),Date.parse('2020-01-07Z'));
  await as(candidate);
  assert.equal(await rpc('lab7_join',code,'Novo'),group);
  await fixture(`
    insert into lab84_access(user_id,access_day,created_at) values
      ('${candidate}','2020-01-10','2020-01-10Z'),('${candidate}','2020-01-08','2020-01-08Z');
    update lab7_invites set expires_at=now()-interval '1 day' where code='${code}';
  `);
  const joined=await find(group,code);
  assert.equal(Date.parse(joined.first_access_at),Date.parse('2020-01-08Z'));
  assert.equal(Date.parse(joined.joined_at),(await db.query('select joined_at from lab7_members where group_id=$1 and user_id=$2',[group,candidate])).rows[0].joined_at.getTime());
  assert.equal(joined.can_resend,false);
  await assert.rejects(()=>resend(group,code),/Reenvio indisponível/);
  await rpc('lab7_revoke_member',group,candidate);
  assert.equal(await find(group,code),undefined);
  const newCode=await invite(group,'candidate@example.com');
  await as(candidate);
  await rpc('lab7_join',newCode,'Reingresso');
  await as(admin);
  assert.equal(await find(group,code),undefined);
  assert.ok((await find(group,newCode)).joined_at);

  // As duas cotas são independentes mesmo com mais de 100 convites de cada tipo.
  await fixture(`
    insert into lab7_invites(group_id,invited_email,created_at)
    select '${group}','batch'||n||'@example.com',now()-n*interval '1 second' from generate_series(1,102) n;
    insert into auth.users(id,email,email_confirmed_at)
    select gen_random_uuid(),'joined'||n||'@example.com',now() from generate_series(1,102) n;
    insert into lab7_members(group_id,user_id,nickname,joined_at)
    select '${group}',id,email,now()-interval '1 day' from auth.users where email like 'joined%';
    insert into lab7_invites(group_id,invited_email,used_by,used_at)
    select '${group}',email,id,now()-interval '1 hour' from auth.users where email like 'joined%';
  `);
  const page=await progress(group);
  assert.equal(page.length,200);
  assert.equal(page.filter(row=>row.joined_at).length,100);
  assert.ok(page.some(row=>row.code===newCode));
  assert.ok(page.some(row=>row.code===waiting));
  console.log('8.7.2 OK – convites, confirmação, acessos, reenvio, permissões e limites ('+(legacy?'legado':'atual')+').');
} catch(e){
  console.error(e.message,e.detail||'',e.position||'',e.stack?.split('\n').slice(0,8).join('\n'));
  process.exitCode=1;
} finally{
  await db.close();
}
