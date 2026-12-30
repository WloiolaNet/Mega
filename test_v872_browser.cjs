'use strict';
// As rotas de cadastro, login e banco são simuladas. Nenhum e-mail sai do teste.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const path=require('node:path');

const home='https://wloiolanet.github.io/Mega/';
const uuid=n=>'aaaaaaaa-aaaa-4aaa-8aaa-'+String(n).padStart(12,'0');
const [owner,member,group,other]=[1,2,3,4].map(uuid);
const now=Date.parse('2026-12-30T12:00:00Z');
const at=min=>new Date(now+min*60000).toISOString();
const groups=[{id:group,name:'Grupo A',owner_id:owner},{id:other,name:'Grupo B',owner_id:member}];
const people=[owner,member].map((user_id,i)=>({user_id,nickname:['Ana','Bruno'][i],active:true,access_role:'viewer',permissions:[],menus:[]}));
const pending='pendente@example.com',unknown='sem.conta@example.com',verified='confirmado@example.com',joined='integrante@example.com';
const invite=(n,invited_email,fields={})=>({code:uuid(n),group_id:group,invited_email,created_at:at(-200),expires_at:at(400),used_at:null,revoked_at:null,...fields});
const invites=[invite(10,pending),invite(11,unknown),invite(12,verified),invite(13,null),
  invite(14,joined,{used_at:at(-30),used_by:member}),invite(15,'expirado@example.com',{expires_at:at(-5)}),
  invite(16,'revogado@example.com',{revoked_at:at(-8)})];
const deliveries={[uuid(10)]:'accepted',[uuid(11)]:'failed',[uuid(12)]:'accepted',[uuid(14)]:'accepted'};
const progress=(n,fields={})=>({code:uuid(n),invite_sent_at:null,account_created_at:null,confirmation_sent_at:null,
  email_confirmed_at:null,first_access_at:null,joined_at:null,can_resend:false,...fields});
const account={invite_sent_at:at(-193),account_created_at:at(-125),confirmation_sent_at:at(-123)};
const confirmation={...account,email_confirmed_at:at(-95)};
const errors=[];
const resend='[data-mg-confirm-resend]';
const waitIdle=page=>page.waitForFunction(()=>!mgBusy&&!mgQueuedRefresh);
const card=(page,email)=>page.locator('#mgInviteList .mg-item').filter({hasText:email});

async function setup(browser,{width=1440,admin=true,user=owner}={}){
  const context=await browser.newContext({viewport:{width,height:920},locale:'pt-BR',timezoneId:'America/Sao_Paulo',
    offline:true,serviceWorkers:'block',reducedMotion:'reduce'});
  const state={requests:[],dispatch:[],prepare:[],dialogs:[],accept:false,unavailable:false,badAddress:false,authError:false,
    progress:[progress(10,{...account,can_resend:true}),progress(11),progress(12,confirmation),
      progress(14,{...confirmation,first_access_at:at(-50),joined_at:at(-30)})]};
  const email=user===owner?'admin@example.com':joined;
  await context.route('**/*',async route=>{
    const request=route.request(),url=new URL(request.url()),fn=url.pathname.split('/').pop();
    if(request.url()===home)return route.fulfill({path:path.join(__dirname,'index.html'),contentType:'text/html'});
    if(!url.hostname.endsWith('.supabase.co'))return route.abort();
    const headers={'access-control-allow-origin':'*','access-control-allow-methods':'GET,POST,OPTIONS','access-control-allow-headers':'*'};
    const json=(body,status=200)=>route.fulfill({status,headers,json:body});
    if(request.method()==='OPTIONS')return route.fulfill({status:204,headers});
    const body=request.postDataJSON()||{};
    const gid=url.searchParams.get('group_id')?.slice(3);
    if(fn==='token')return json({access_token:user,user:{id:user,email}});
    if(fn==='logout')return json({});
    if(fn==='lab770_is_admin')return json(admin);
    if(fn==='lab770_allowed'||fn==='lab84_record_access')return json(true);
    if(fn==='lab7_can_create_group')return json(admin);
    if(fn==='lab7_groups')return json(groups);
    if(fn==='lab7_members')return json(people.map(m=>({...m,group_id:gid})));
    if(fn==='lab7_invites'){
      const q=url.searchParams;
      if(q.get('revoked_at')!=='is.null'||q.get('limit')!=='100')return json([],400);
      const active=invites.filter(i=>i.group_id===gid&&!i.revoked_at);
      if(q.get('used_at')==='is.null'&&q.has('expires_at'))return json(active.filter(i=>!i.used_at&&Date.parse(i.expires_at)>Date.parse(q.get('expires_at').slice(3))));
      if(admin&&q.get('used_at')==='not.is.null')return json(active.filter(i=>i.used_at&&i.invited_email));
      return json([],403);
    }
    if(fn==='lab770_delivery_status')return json(deliveries);
    if(fn==='lab872_invite_progress'){
      state.requests.push(body);
      return state.unavailable?json({message:'Indisponível'},503):json(state.progress);
    }
    if(fn==='lab872_prepare_resend'){
      state.prepare.push(body);
      return json(state.badAddress?'outra.conta@example.com':pending);
    }
    if(url.pathname==='/auth/v1/resend'){
      state.dispatch.push({body,method:request.method(),redirect:url.searchParams.get('redirect_to')});
      if(state.authError)return json({code:'over_email_send_rate_limit',message:'Too many requests'},429);
      state.progress[0]={...state.progress[0],confirmation_sent_at:at(0),can_resend:false};
      return json({});
    }
    if(!url.pathname.startsWith('/rest/v1/')||/lab872_|make_.*invite|revoke_invite/.test(fn)){
      errors.push('Operação inesperada em '+fn);
      return route.abort();
    }
    return json([]);
  });
  const page=await context.newPage();
  page.setDefaultTimeout(7000);
  page.on('pageerror',e=>errors.push(e.message));
  page.on('dialog',async dialog=>{
    state.dialogs.push(dialog.message());
    if(state.accept)await dialog.accept();else await dialog.dismiss();
  });
  await page.clock.setFixedTime(new Date(now));
  await page.goto(home);
  await page.waitForSelector('#cloudLogin:enabled');
  await page.fill('#cloudEmail',email);
  await page.fill('#cloudPassword','synthetic-test-only');
  await page.click('#cloudLogin');
  await page.waitForFunction(()=>document.querySelector('#mgGroupName').textContent==='Grupo A');
  await waitIdle(page);
  if(!await page.locator('[data-page="multigroup"]').isVisible())await page.click('#modernMenuToggle');
  await page.click('[data-page="multigroup"]');
  await waitIdle(page);
  if(user===owner){
    await page.click('#mgTabMembers');
    await page.waitForSelector('#mgInviteList [data-mg-copy]');
  }
  return {context,page,state};
}

async function inspect(browser){
  const {page,state,context}=await setup(browser);
  const list=page.locator('#mgInviteList'),history=page.locator('#mgInviteHistory');
  assert.ok(state.requests.length>0,'Progresso dos convites não consultado');
  assert.ok(state.requests.every(q=>q.p_group===group));
  assert.equal(await list.locator('[data-mg-copy]').count(),4);
  assert.doesNotMatch(await list.innerText(),/expirado@example|revogado@example|integrante@example/);
  assert.equal(await list.locator(resend+':enabled').count(),1);
  const send=card(page,pending).locator(resend);
  assert.equal(await send.getAttribute('data-mg-confirm-resend'),uuid(10));
  assert.match(await card(page,pending).innerText(),/Aguardando confirmação/);
  assert.match(await card(page,verified).innerText(),/Aguardando entrada/);
  assert.match(await card(page,unknown).innerText(),/Aguardando cadastro/);
  assert.match(await card(page,pending).innerText(),/05:47/);
  assert.match(await card(page,pending).innerText(),/06:55/);
  assert.match(await card(page,pending).innerText(),/06:57/);
  assert.match(await card(page,verified).innerText(),/07:25/);
  assert.doesNotMatch(await card(page,unknown).innerText(),/06:55|06:57|07:25/);
  assert.match(await card(page,unknown).innerText(),/falha/i);
  const linkCard=card(page,'Convite individual por link');
  assert.equal(await linkCard.locator('[data-mg-copy="'+uuid(13)+'"]').count(),1);
  assert.doesNotMatch(await linkCard.innerText(),/06:55|06:57|07:25|reenviar confirma/i);
  assert.match(await history.textContent(),/integrante@example.com/);
  assert.match(await history.textContent(),/Participante ativo/);
  assert.match(await history.textContent(),/08:10/);
  assert.match(await history.textContent(),/08:30/);
  assert.equal(await history.locator(resend).count(),0);
  assert.ok(await page.isVisible('#mgInviteRefresh'));
  for(const width of [1440,390,320]){
    await page.setViewportSize({width,height:850});
    const layout=await page.evaluate(()=>{
      const list=document.querySelector('#mgInviteList'),b=list.querySelector('[data-mg-confirm-resend]').getBoundingClientRect();
      return {overflow:list.scrollWidth-list.clientWidth,outside:b.left<0||b.right>innerWidth+1||!b.width};
    });
    assert.ok(layout.overflow<3&&!layout.outside,'Layout em '+width+' px '+JSON.stringify(layout));
  }
  await page.setViewportSize({width:390,height:844});
  await send.click();await waitIdle(page);
  assert.equal(state.dialogs.length,1);
  assert.ok(state.dialogs[0].includes(pending)&&state.dialogs[0].includes('Grupo A'));
  assert.equal(state.dispatch.length,0);
  assert.equal(state.prepare.length,0);
  state.accept=true;
  await send.click();await waitIdle(page);
  assert.equal(state.dialogs.length,2);
  assert.deepEqual(state.prepare,[{p_group:group,p_code:uuid(10)}]);
  assert.match(await card(page,pending).locator('.mi-feedback').innerText(),/envio de confirmação registrado/i);
  assert.deepEqual(state.dispatch,[{method:'POST',body:{type:'signup',email:pending},redirect:home}]);
  assert.equal(await list.locator(resend+':enabled').count(),0);
  const before=state.requests.length;
  state.unavailable=true;
  await page.click('#mgInviteRefresh');await waitIdle(page);
  assert.ok(state.requests.length>before);
  assert.match(await page.locator('#mgInviteStatus').innerText(),/consulta de cadastros falhou/i);
  assert.equal(await list.locator('[data-mg-copy]').count(),4);
  assert.doesNotMatch(await list.innerText(),/06:55|06:57|07:25/);
  assert.equal(await list.locator(resend+':enabled').count(),0);
  assert.doesNotMatch(await history.textContent(),/integrante@example.com/);
  state.unavailable=false;
  await page.click('#mgInviteRefresh');await waitIdle(page);
  assert.match(await card(page,pending).innerText(),/09:00/);
  assert.equal(state.dispatch.length,1);
  await page.selectOption('#mgGroup',other);await waitIdle(page);
  assert.doesNotMatch(await list.textContent()+await history.textContent(),/@example.com/);
  assert.equal(await page.isVisible('#mgTabMembers'),false);
  assert.ok(state.requests.every(q=>q.p_group===group));
  await context.close();
}

async function resendGuidance(browser){
  const {page,state,context}=await setup(browser);
  const row=card(page,pending);
  for(const [when,expected] of [[null,/não há registro de envio/i],[at(-120),/indisponível para esta conta/i],[at(0),/aguarde um minuto/i]]){
    state.progress[0]=progress(10,{...account,confirmation_sent_at:when,can_resend:false});
    await page.click('#mgInviteRefresh');await waitIdle(page);
    const text=await row.innerText();
    assert.match(text,expected);
    if(when!==at(0))assert.doesNotMatch(text,/aguarde|um minuto/i);
    assert.equal(await row.locator(resend).count(),0);
  }
  assert.equal(state.dispatch.length,0);assert.equal(state.prepare.length,0);
  await context.close();
}

async function failed(browser){
  const {page,state,context}=await setup(browser);
  state.accept=true;state.authError=true;
  await page.click(resend);await waitIdle(page);
  assert.equal(state.dispatch.length,1);
  assert.match(await card(page,pending).locator('.mi-feedback').innerText(),/limite|tente novamente|aguarde/i);
  assert.equal(await page.locator('#mgInviteList [data-mg-copy]').count(),4);
  await context.close();
}

async function changedAddress(browser){
  const {page,state,context}=await setup(browser);
  state.accept=true;state.badAddress=true;
  await page.click(resend);await waitIdle(page);
  assert.equal(state.prepare.length,1);
  assert.deepEqual(state.dispatch,[],'Se o endereço devolvido mudar, não disparar o e-mail');
  await context.close();
}

async function restrictions(browser){
  for(const who of [{admin:false,user:owner},{admin:false,user:member},{admin:true,user:member}]){
    const {page,state,context}=await setup(browser,who);
    assert.deepEqual(state.requests,[]);
    assert.equal(await page.locator(resend).count(),0);
    if(await page.isVisible('#mgInviteRefresh')){
      assert.equal(who.user,owner);
      await page.click('#mgInviteRefresh');await waitIdle(page);
      assert.deepEqual(state.requests,[]);
      assert.equal(await page.locator('#mgInviteList .mi-steps').count(),0);
    }
    assert.equal(await page.isVisible('#mgTabMembers'),who.user===owner);
    if(who.user===owner)assert.equal(await page.locator('#mgInviteList [data-mg-copy]').count(),4);
    assert.equal(state.dispatch.length,0);
    await context.close();
  }
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
 try{
   await inspect(browser);
   await resendGuidance(browser);
   await failed(browser);
   await changedAddress(browser);
   await restrictions(browser);
   assert.deepEqual(errors,[]);
   console.log('OK 8.7.2 — convites, etapas da conta, reenvio, atualização, falhas, perfis e layout móvel, com rede simulada.');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
