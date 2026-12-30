'use strict';
// As requisições são interceptadas antes do login. Não há conexão com o banco real.
const assert=require('node:assert/strict');
const path=require('node:path');
const {chromium}=require('playwright');

const home='https://wloiolanet.github.io/Mega/';
const id=n=>'aaaaaaaa-aaaa-4aaa-8aaa-'+String(n).padStart(12,'0');
const admin=id(1);
const groups=['Grupo Azul','Grupo Verde'].map((name,i)=>({id:id(10+i),owner_id:admin,name}));
const pools=groups.map((g,i)=>({group_id:g.id,id:id(20+i),name:'Bolão '+g.name,kind:'virada',
  target:2026,games:[[1,2,3,4,5,6]],reference_price_cents:600,lab81_revision:1}));
const ticket={code:id(30),group_id:groups[0].id,invited_email:'pendente@example.com',
  created_at:'2026-12-30T08:00:00Z',expires_at:'2027-01-05T12:00:00Z',used_at:null,revoked_at:null};
const idle=page=>page.waitForFunction(()=>!mgBusy&&!mgQueuedRefresh);
const errors=[];

async function setup(browser,fault){
  const state={fault,held:[],events:[],missing:0};
  const context=await browser.newContext({offline:true,serviceWorkers:'block',reducedMotion:'reduce',
    viewport:{width:1440,height:900},locale:'pt-BR',timezoneId:'America/Sao_Paulo'});
  await context.route('**/*',async route=>{
    const req=route.request(),url=new URL(req.url()),fn=url.pathname.split('/').pop();
    if(req.url()===home)return route.fulfill({path:path.join(__dirname,'index.html'),contentType:'text/html'});
    if(!url.hostname.endsWith('.supabase.co'))return route.abort();
    const headers={'access-control-allow-origin':'*','access-control-allow-methods':'GET,POST,OPTIONS','access-control-allow-headers':'*'};
    if(req.method()==='OPTIONS')return route.fulfill({status:204,headers});
    const json=(body,status=200)=>route.fulfill({status,headers,json:body});
    const delay=body=>{state.held.push(()=>json(body))};
    const body=req.postDataJSON()||{},gid=body.p_group||url.searchParams.get('group_id')?.slice(3);
    state.events.push({fn,gid});
    if(fn==='token')return json({access_token:'sessao-simulada',user:{id:admin,email:'admin@example.com'}});
    if(fn==='logout')return json({});
    if(!url.pathname.startsWith('/rest/v1/')||/save_|make_.*invite|revoke_invite|send_|prepare_resend/.test(fn)){
      errors.push('Ação inesperada em '+fn);
      return route.abort();
    }
    if(['lab770_is_admin','lab770_allowed','lab84_record_access','lab7_can_create_group'].includes(fn))return json(true);
    if(fn==='lab75_can_edit_results')return json(false);
    if(fn==='lab7_groups')return state.fault==='groups'?delay(groups):json(groups);
    if(fn==='lab7_members'){
      if(state.fault==='missing'){
        // Freio do teste para que uma regressão recursiva não gere chamadas sem fim.
        if(++state.missing>2)return json({message:'Repetição da consulta de vínculo'},500);
        return json([{group_id:gid,user_id:id(2),nickname:'Outro integrante',active:true}]);
      }
      return json([{group_id:gid,user_id:admin,nickname:'Ana',active:true,access_role:'viewer',permissions:[],menus:[]}]);
    }
    if(fn==='lab7_pools')return json(pools.filter(p=>p.group_id===gid));
    if(fn==='lab7_invites'){
      if(state.fault==='invites')return json({message:'Consulta indisponível'},503);
      return json(gid===ticket.group_id&&url.searchParams.get('used_at')!=='not.is.null'?[ticket]:[]);
    }
    if(fn==='lab770_delivery_status')return json(gid===ticket.group_id?{[ticket.code]:'accepted'}:{});
    if(fn==='lab872_invite_progress'){
      const rows=[{code:ticket.code,can_resend:true,account_created_at:'2026-12-30T08:15:00Z',confirmation_sent_at:'2026-12-30T08:16:00Z'}];
      return state.fault==='progress'?delay(rows):json(rows);
    }
    if(fn==='lab800_inbox'&&state.fault==='inbox')return delay([]);
    if(fn==='lab83_transparency'){
      const value=gid===groups[0].id?11111:22222;
      const totals={due:value,confirmed:value,submitted:0,expenses:0,shares:1};
      const summary={group:totals,can_finance:true,pools:pools.filter(p=>p.group_id===gid).map(p=>({id:p.id,...totals})),expense_list:[]};
      return state.fault==='finance'&&gid===groups[0].id?delay(summary):json(summary);
    }
    return json([]);
  });
  const page=await context.newPage();
  page.setDefaultTimeout(6500);
  page.on('pageerror',e=>errors.push(e.message));
  await page.clock.install({time:new Date('2026-12-30T12:00:00Z')});
  await page.goto(home);
  await page.fill('#cloudEmail','admin@example.com');
  await page.fill('#cloudPassword','senha-ficticia');
  // Guarda a promessa original para observar o processamento de uma resposta tardia sem pausas arbitrárias.
  if(fault==='finance')await page.evaluate(()=>{
    const load=opsLoad;
    opsLoad=(...args)=>{
      const task=load(...args);
      window.primeiroResumo??=task;
      return task;
    };
  });
  await page.click('#cloudLogin:enabled');
  await page.waitForSelector('#central.active');
  return {page,state,context};
}

async function dashboard(page,i=0){
  await page.waitForSelector('#opsWorkspace:not([hidden])');
  await idle(page);
  assert.ok(await page.isEnabled('#opsGroup'));
  assert.equal(await page.inputValue('#opsGroup'),groups[i].id);
  assert.equal(await page.innerText('#opsWelcome'),groups[i].name);
  assert.equal(await page.inputValue('#opsPool'),pools[i].id);
  assert.doesNotMatch(await page.innerText('#opsSync'),/aguardando sincronização/i);
}

async function workspace(page,i){
  await page.waitForFunction(name=>document.getElementById('mgGroupName').textContent===name,groups[i].name);
  await idle(page);
  assert.ok(await page.isVisible('#mgGroupPanel'));
  assert.ok(await page.isEnabled('#mgGroup'));
  assert.equal(await page.inputValue('#mgGroup'),groups[i].id);
  assert.equal(await page.inputValue('#mgPool'),pools[i].id);
}

async function partial(page,state){
  // Nenhum avanço artificial do relógio. O andamento dos convites não pode bloquear o painel.
  await dashboard(page);
  assert.equal(state.events.filter(r=>r.fn==='lab7_groups').length,1,'O login carregou a lista de grupos mais de uma vez');
  assert.ok(!state.events.some(r=>r.fn==='lab872_invite_progress'));
  await page.selectOption('#opsGroup',groups[1].id);
  await dashboard(page,1);
  await page.click('[data-page="multigroup"]');
  await workspace(page,1);
  await page.selectOption('#mgGroup',groups[0].id);
  await workspace(page,0);
  await page.click('#mgTabMembers');
  await page.waitForSelector('#mgInviteRefresh');
  if(state.fault==='progress'){
    await poll(()=>state.held.length>0,'O andamento do convite deveria estar em consulta');
  }else{
    await poll(()=>state.events.some(r=>r.fn==='lab7_invites'&&r.gid===groups[0].id),'Consulta de convites ausente');
  }
  state.fault='';
  await page.selectOption('#mgGroup',groups[1].id);
  await workspace(page,1);
  for(const resume of state.held)await resume();
  await page.click('#mgTabMembers');
  assert.doesNotMatch(await page.textContent('#mgInviteList'),/pendente@example/);
  assert.equal(await page.locator('[data-mg-confirm-resend]').count(),0);
  await page.click('#mgInviteRefresh');
  await idle(page);
  await page.selectOption('#mgGroup',groups[0].id);
  await workspace(page,0);
  await page.click('#mgTabMembers');
  await page.waitForSelector('[data-mg-confirm-resend]');
  assert.match(await page.textContent('#mgInviteList'),/pendente@example/);
}

async function poll(predicate,message){
  const end=Date.now()+4000;
  while(!predicate()&&Date.now()<end)await new Promise(resolve=>setTimeout(resolve,25));
  assert.ok(predicate(),message);
}

async function finance(page,state){
  await dashboard(page);
  await poll(()=>state.held.length===1,'Resumo financeiro inicial ausente');
  assert.ok(await page.isDisabled('#opsExport'));
  await page.selectOption('#opsGroup',groups[1].id);
  await dashboard(page,1);
  await page.waitForSelector('#opsExport:enabled');
  assert.match(await page.innerText('#opsFinance'),/222,22/);
  await state.held[0]();
  await page.evaluate(()=>window.primeiroResumo);
  await dashboard(page,1);
  for(const selector of ['#opsFinance','#opsMetrics']){
    const text=await page.innerText(selector);
    assert.match(text,/222,22/);
    assert.doesNotMatch(text,/111,11/);
  }
  assert.doesNotMatch(await page.innerText('#opsPools'),/Grupo Azul/);
}

async function inbox(page,state){
  await poll(()=>state.held.length>0,'A consulta de avisos deveria estar em andamento');
  await page.clock.fastForward(20000);
  await dashboard(page);
  state.fault='';
  await page.selectOption('#opsGroup',groups[1].id);
  await dashboard(page,1);
}

async function recover(page,state){
  if(state.fault==='groups'){
    await poll(()=>state.held.length>0,'A lista de grupos deveria estar em consulta');
    await page.clock.fastForward(20000);
  }else{
    await poll(()=>state.missing>0,'O aplicativo deveria consultar os integrantes');
  }
  await idle(page);
  assert.ok(state.missing<=2,'A consulta de vínculo entrou em recursão');
  assert.ok(await page.isHidden('#opsWorkspace'));
  assert.ok(await page.isHidden('#mgGroupPanel'));
  assert.doesNotMatch(await page.innerText('#opsSync'),/aguardando sincronização/i);
  assert.ok(!state.events.some(r=>['lab83_transparency','lab872_invite_progress'].includes(r.fn)));
  state.fault='';
  await page.click('#opsRefresh');
  await dashboard(page);
  await page.click('[data-page="multigroup"]');
  await workspace(page,0);
}

(async()=>{
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox','--disable-dev-shm-usage']});
  try{
    for(const fault of ['finance','progress','invites','missing','groups','inbox']){
      const {context,page,state}=await setup(browser,fault);
      try{
        if(fault==='progress'||fault==='invites')await partial(page,state);
        else if(fault==='inbox')await inbox(page,state);
        else if(fault==='finance')await finance(page,state);
        else await recover(page,state);
      }catch(e){
        console.error('Falha simulada em '+fault,await page.evaluate(()=>({
          sincronizacao:document.getElementById('opsSync').textContent,grupo:document.getElementById('mgStatus').textContent,
          ocupado:mgBusy,pendente:mgQueuedRefresh})),state.events.slice(-5));
        throw e;
      }finally{await context.close()}
    }
    assert.deepEqual(errors,[]);
    console.log('OK 8.7.4 — painel, troca de grupo com resposta tardia, convites indisponíveis, vínculo ausente, limite de espera e recuperação.');
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
