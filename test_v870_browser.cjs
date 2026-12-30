'use strict';
// Central unificada. Chromium fica offline e todas as respostas são simuladas em memória.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const path=require('node:path');
const os=require('node:os');
const home='https://wloiolanet.github.io/Mega/';
const admin='11111111-1111-4111-8111-111111111111';
const member='22222222-2222-4222-8222-222222222222';
const accounts=[{id:admin,label:'marina@example.com'},{id:member,label:'pedro@example.com'}];
const groups=[
  {id:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',name:'Mega dos Amigos',owner_id:admin},
  {id:'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',name:'Turma do Café',owner_id:admin}
];
const instant=Date.parse('2026-12-29T21:45:00Z');
const ago=minutes=>new Date(instant-minutes*60000).toISOString();
const uuid=n=>'cccccccc-cccc-4ccc-8ccc-'+String(n).padStart(12,'0');
const unread=rows=>rows.filter(r=>!r.seen_at).length;
const recent=(x,y)=>Date.parse(y.starts_at||y.created_at)-Date.parse(x.starts_at||x.created_at);
const errors=[];
const administrative=['#ntCompose','#ntSent','#ntScheduled'];
function alertRow(n,minutes,title,body,seen=false){
  return {id:uuid(n),template:'custom',title,body,priority:n%3===0?'important':'normal',
    starts_at:ago(minutes),ends_at:ago(-4320),seen_at:seen?ago(minutes-5):null};
}
function noticeRow(n,minutes,group,pool,kind,category,seen=false){
  return {id:uuid(100+n),group_id:group.id,group_name:group.name,pool_id:uuid(300+n),
    pool_name:pool,kind,category,created_at:ago(minutes),seen_at:seen?ago(minutes-5):null};
}
function sample(){
  return {
    alerts:[
      alertRow(0,15,'Prazo do bolão da Virada','As cotas ficam disponíveis até amanhã, às 18h. Confira sua participação em Meus grupos.'),
      alertRow(1,185,'Conferência dos jogos','Os comprovantes dos jogos já estão disponíveis para consulta no portal do grupo.',true)
    ],
    notices:[
      noticeRow(0,48,groups[0],'Mega da Virada 2026','payment_confirmed','finance'),
      noticeRow(1,265,groups[1],'Especial de dezembro','pool_published','pools',true),
      noticeRow(2,420,groups[0],'Bolão de fim de ano','allocation_changed','finance')
    ],
    scheduled:alertRow(90,-600,'Reunião de encerramento','O encontro do grupo começa às 19h.'),
    fail:null,writes:[],calls:[]
  };
}
function sampleWithGroups(){
  const data=sample(),[g,h]=groups;
  data.groupContext=true;
  // Não inclua nomes de grupos no título ou no corpo. O rótulo visível precisa vir da RPC.
  data.alerts=[
    {...data.alerts[0],scope:'group',group_id:g.id,group_name:g.name},
    {...alertRow(2,31,'Escolha dos jogos','A lista de palpites já está disponível para conferência.'),scope:'group',group_id:h.id,group_name:h.name},
    {...alertRow(3,62,'Atualização do aplicativo','Confira as novidades da Central de notificações.'),scope:'all',group_id:null,group_name:null},
    {...alertRow(4,98,'Aviso individual','Confirme se os dados da sua conta estão corretos.'),scope:'selected',group_id:null,group_name:null},
    {...data.alerts[1],scope:'group',group_id:g.id,group_name:g.name}
  ];
  data.notices[1].seen_at=null; // H permanece pendente depois da leitura em massa de G.
  return data;
}
function longInbox(data){
  // O comunicado mais novo, já lido, só vem na segunda página do banco.
  data.alerts=Array.from({length:29},(_,i)=>alertRow(i,10+2*i,'Comunicado '+String(i).padStart(2,'0'),
    'Atualização do grupo.',i===0||i===12));
  data.notices=Array.from({length:28},(_,i)=>noticeRow(i,11+2*i,groups[i%2],
    'Concurso '+(3200-i),'result_published','results',i%4===0));
  data.calls.length=0;
}
const stream=d=>[...d.alerts,...d.notices].sort(recent);

// As duas RPCs entregam páginas independentes de 25 e usam ordenações diferentes.
function groupInbox(data,params){
  const {p_group,p_state='all',p_category='all',p_offset=0}=params;
  const scoped=data.notices.filter(n=>!p_group||n.group_id===p_group);
  const filtered=scoped.filter(n=>(p_category==='all'||n.category===p_category)&&
    (p_state==='all'||(p_state==='read'&&n.seen_at)||(p_state==='unread'&&!n.seen_at))).sort(recent);
  return {groups:groups.map(({id,name})=>({id,name,audit:false,finance:false,reminders:false})),
    total:scoped.length,unread:unread(scoped),all_unread:unread(data.notices),filtered:filtered.length,
    items:filtered.slice(p_offset,p_offset+25)};
}
function alertInbox(data,offset){
  const sorted=[...data.alerts].sort((x,y)=>Number(!!x.seen_at)-Number(!!y.seen_at)||
    Number(y.priority==='important')-Number(x.priority==='important')||recent(x,y));
  // Na versão 8.6.1 não havia indicador de suporte a grupos nem escopo nos itens.
  return {...(data.groupContext?{group_context:true}:{}),
    total:sorted.length,unread:unread(sorted),items:sorted.slice(offset,offset+25)};
}
async function login(browser,user,data){
  const context=await browser.newContext({offline:true,serviceWorkers:'block',locale:'pt-BR',
    viewport:{width:1440,height:1050},timezoneId:'America/Sao_Paulo',reducedMotion:'reduce'});
  await context.route('**/*',async route=>{
    const request=route.request(),url=new URL(request.url());
    if(request.url()===home)return route.fulfill({path:path.join(__dirname,'index.html'),contentType:'text/html'});
    if(!url.hostname.endsWith('.supabase.co'))return route.abort();
    const headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,OPTIONS'};
    if(request.method()==='OPTIONS')return route.fulfill({status:204,headers});
    const fn=url.pathname.split('/').pop(),ok=json=>route.fulfill({status:200,headers,json});
    const blocked=()=>{errors.push('Operação inesperada de '+user+' em '+fn);return route.abort();};
    if(url.pathname.startsWith('/functions/'))return blocked();
    if(fn==='token')return ok({access_token:user,user:{id:user,email:accounts.find(a=>a.id===user).label}});
    if(fn==='lab770_is_admin'||fn==='lab7_can_create_group')return ok(user===admin);
    if(fn==='lab770_allowed'||fn==='lab84_record_access')return ok(true);
    if(fn==='lab7_groups')return ok(groups);
    if(fn==='lab7_members')return ok(accounts.map(a=>({group_id:groups[0].id,user_id:a.id,nickname:a.label,
      active:true,access_role:'viewer',permissions:[],menus:[]})));
    if(!/^lab(82_|86_|800_seen)/.test(fn))return ok([]);
    const d=request.postDataJSON()||{},offset=d.p_offset||0;
    data.calls.push({fn,offset});
    if(fn===data.stall)return; // Leitura sem resposta até o AbortController cancelar.
    if(fn===data.fail)return route.fulfill({status:503,headers,json:{message:'Origem temporariamente indisponível'}});
    if(fn==='lab82_inbox')return ok(groupInbox(data,d));
    if(fn==='lab82_mark_all'){
      const changed=data.notices.filter(n=>(!d.p_group||n.group_id===d.p_group)&&!n.seen_at);
      changed.forEach(n=>{n.seen_at=ago(0);});
      data.writes.push([fn,d.p_group]);
      return ok(changed.length);
    }
    if(fn==='lab86_inbox')return ok(alertInbox(data,offset));
    if(fn==='lab800_seen'||fn==='lab86_seen'){
      const row=(fn==='lab800_seen'?data.notices:data.alerts).find(x=>x.id===d.p_id);
      data.writes.push([fn,d.p_id]);
      if(row)row.seen_at=ago(0);
      return ok(!!row);
    }
    if(user!==admin)return blocked();
    if(fn==='lab86_directory'){
      const items=d.p_kind==='groups'?groups.map(g=>({id:g.id,label:g.name})):accounts;
      return ok({items,total:items.length});
    }
    if(fn==='lab86_history'){
      const rows=[data.scheduled,...data.alerts].map((x,i)=>({...x,scope:x.scope||'all',group_name:x.group_name||null,
        created_at:i?x.starts_at:ago(5),state:i?'active':'scheduled',recipients:2,seen:Number(!!x.seen_at)}));
      return ok({items:rows.slice(offset,offset+25),total:rows.length,custom_enabled:true});
    }
    return blocked();
  });
  const page=await context.newPage();
  page.setDefaultTimeout(8500);
  page.on('pageerror',e=>errors.push(e.message));
  page.on('dialog',d=>d.dismiss());
  if(data.virtualClock)await page.clock.install({time:new Date(instant)});
  else await page.clock.setFixedTime(new Date(instant));
  await page.goto(home);
  await page.waitForSelector('#cloudLogin:enabled');
  await page.fill('#cloudEmail',accounts.find(a=>a.id===user).label);
  await page.fill('#cloudPassword','synthetic-test-only');
  await page.click('#cloudLogin');
  await page.waitForFunction(name=>document.querySelector('#mgGroupName').textContent===name,groups[0].name);
  assert.equal(await page.locator('[data-page=alertsadmin]:visible').count(),0,'O menu antigo duplicaria a Central');
  await page.click('[data-page=notifications]');
  await page.waitForSelector('#notifications.active #ntList .nt-item');
  return page;
}

async function checkList(page,expected){
  const labels=expected.map(r=>r.title||r.pool_name);
  await page.waitForFunction(wanted=>{
    const rows=[...document.querySelectorAll('#ntList .nt-item')];
    return rows.length===wanted.length&&rows.every((row,i)=>row.textContent.includes(wanted[i]));
  },labels,{timeout:3500}).catch(async()=>{
    const actual=await page.locator('#ntList .nt-item').allInnerTexts();
    assert.fail(JSON.stringify({expected:labels,actual,status:await page.textContent('#ntStatus'),errors},null,2));
  });
  const controls=await page.locator('#ntList .nt-item').evaluateAll(rows=>rows.map(row=>{
    const b=row.querySelector('[data-al-seen],[data-nt-seen]');
    return b?b.dataset.alSeen?'al:'+b.dataset.alSeen:'nt:'+b.dataset.ntSeen:null;
  }));
  assert.deepEqual(controls,expected.map(r=>r.seen_at?null:(r.title?'al:':'nt:')+r.id),
    'Cada mensagem não lida usa o comando da sua origem');
}
async function metrics(page,rows){
  const counts=[rows.length,unread(rows),rows.length-unread(rows)];
  const values=await page.locator('#ntMetrics .nt-metric strong').allTextContents();
  assert.deepEqual(values.map(v=>Number(v.trim())),counts,'Total, não lidas e lidas do escopo atual');
}
async function portraits(page){
  await page.mouse.move(0,0);
  for(const [width,height,name] of [[1440,1050,'admin'],[390,844,'mobile'],[320,780,null]]){
    await page.setViewportSize({width,height});
    const layout=await page.evaluate(async()=>{
      await document.fonts.ready;
      window.scrollTo({top:0,behavior:'instant'});
      await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
      return document.documentElement.scrollWidth;
    });
    if(name)await page.screenshot({path:path.join(os.tmpdir(),'nt870-'+name+'.png'),fullPage:true,animations:'disabled'});
    assert.ok(layout<=width+2,'Conteúdo de '+layout+'px em tela de '+width+'px');
  }
  await page.setViewportSize({width:1440,height:1050});
}
async function tabs(page,data){
  for(const id of ['#ntInbox',...administrative])assert.ok(await page.isVisible(id),'Aba administrativa ausente '+id);
  await page.click('#ntCompose');
  await page.waitForSelector('#alTitle:visible');
  assert.ok(await page.isVisible('#alBody'));
  await page.click('#ntSent');
  await page.locator('#alHistory').getByText(data.alerts[0].title,{exact:true}).waitFor();
  assert.ok(!(await page.innerText('#notifications')).includes(data.scheduled.title),'Agendada não pode aparecer em Enviadas');
  await page.click('#ntScheduled');
  await page.locator('#alHistory').getByText(data.scheduled.title,{exact:true}).waitFor();
  assert.ok(!(await page.innerText('#notifications')).includes(data.alerts[0].title),'Enviada não pode aparecer em Agendadas');
  await page.click('#ntInbox');
  await page.waitForSelector('#ntList .nt-item');
}
async function readOneEach(page,data){
  const [alert]=data.alerts,[notice]=data.notices;
  await page.click('[data-al-seen="'+alert.id+'"]');
  await page.waitForSelector('[data-al-seen="'+alert.id+'"]',{state:'detached'});
  await checkList(page,stream(data));
  assert.deepEqual(data.writes,[['lab86_seen',alert.id]]);
  assert.equal(notice.seen_at,null);
  await metrics(page,stream(data));
  await page.click('[data-nt-seen="'+notice.id+'"]');
  await page.waitForSelector('[data-nt-seen="'+notice.id+'"]',{state:'detached'});
  await checkList(page,stream(data));
  assert.deepEqual(data.writes,[['lab86_seen',alert.id],['lab800_seen',notice.id]]);
  await metrics(page,stream(data));
}
async function filters(page,data){
  await page.selectOption('#ntState','unread');
  await checkList(page,stream(data).filter(x=>!x.seen_at));
  await page.selectOption('#ntState','read');
  await checkList(page,stream(data).filter(x=>x.seen_at));
  await page.selectOption('#ntState','all');
  await checkList(page,stream(data));
  await page.selectOption('#ntCategory','alerts');
  await checkList(page,data.alerts);
  await page.selectOption('#ntCategory','events');
  await checkList(page,data.notices);
  await page.selectOption('#ntCategory','finance');
  await checkList(page,data.notices.filter(n=>n.category==='finance'));
  await page.selectOption('#ntCategory','all');
  await checkList(page,stream(data));
  for(const g of groups){
    const scoped=data.notices.filter(n=>n.group_id===g.id);
    await page.selectOption('#ntGroup',g.id);
    await checkList(page,scoped);
    await metrics(page,scoped);
  }
  await page.selectOption('#ntGroup','');
  await checkList(page,stream(data));
  await metrics(page,stream(data));
}
async function failures(page,data){
  for(const fn of ['lab86_inbox','lab82_inbox']){
    data.fail=fn;
    await page.click('#ntRefresh');
    await checkList(page,fn==='lab86_inbox'?data.notices:data.alerts);
    assert.ok(await page.isVisible('#ntStatus'));
    assert.match(await page.innerText('#ntStatus'),/indispon|parcial|não foi possível|falh|não (?:puderam|carreg|estão|responde)/i);
    data.fail=null;
    await page.click('#ntRefresh');
    await checkList(page,stream(data));
    await metrics(page,stream(data));
  }
}
async function stalledReads(browser){
  const data={...sample(),virtualClock:true};
  const page=await login(browser,admin,data);
  const stall=async(fn,button)=>{
    data.stall=fn;
    const other=fn==='lab82_inbox'?'lab86_inbox':'lab82_inbox';
    await Promise.all([
      page.waitForEvent('requestfinished',r=>r.method()==='POST'&&r.url().endsWith('/'+other)),
      page.waitForRequest(r=>r.method()==='POST'&&r.url().endsWith('/'+fn)),
      page.click(button)
    ]);
    await page.clock.fastForward(11000);
    data.stall=null;
  };
  for(const fn of ['lab82_inbox','lab86_inbox']){
    await stall(fn,'#ntRefresh');
    await checkList(page,fn==='lab82_inbox'?data.alerts:data.notices);
    assert.match(await page.innerText('#ntScope'),/parcial/i);
    assert.match(await page.innerText('#ntStatus'),/Atualizar/);
    assert.ok(await page.isDisabled('#ntMarkAll'));
    assert.ok(await page.isEnabled('#ntRefresh'));
    assert.equal(await page.evaluate(()=>ntBusy),false);
    if(fn==='lab82_inbox')await page.click('#ntRefresh');
    else await page.clock.fastForward(60000); // A atualização periódica também deve se recuperar.
    await checkList(page,stream(data));
    await metrics(page,stream(data));
    assert.ok(await page.isEnabled('#ntMarkAll'));
  }
  await stall('lab86_history','#ntSent');
  await page.locator('#alHistory').getByText(/Histórico indisponível/).waitFor();
  await page.click('#ntRefresh');
  await page.locator('#alHistory').getByText(data.alerts[0].title,{exact:true}).waitFor();
  await stall('lab86_directory','#ntCompose');
  await page.locator('#alChoices').getByText(/consultar os destinatários/).waitFor();
  await page.click('#ntRefresh');
  await page.waitForSelector('#alChoices input:checked');
  assert.deepEqual(data.writes,[],'As consultas e suas tentativas de recuperação não podem alterar mensagens.');
  await page.context().close();
}
async function paginate(page,data){
  longInbox(data);
  const all=stream(data);
  assert.ok(!alertInbox(data,0).items.some(x=>x.id===all[0].id));
  await page.click('#ntRefresh');
  for(const i of [0,1,2]){
    await checkList(page,all.slice(i*25,i*25+25));
    await metrics(page,all);
    assert.equal(await page.isDisabled('#ntPrev'),i===0);
    assert.equal(await page.isDisabled('#ntNext'),i===2);
    if(i===2)break;
    await page.click('#ntNext');
  }
  for(const i of [1,0]){
    await page.click('#ntPrev');
    await checkList(page,all.slice(i*25,i*25+25));
  }
  for(const fn of ['lab86_inbox','lab82_inbox'])
    assert.ok(data.calls.some(c=>c.fn===fn&&c.offset>=25),'Segundo lote não consultado em '+fn);
  await page.selectOption('#ntCategory','alerts');
  await checkList(page,data.alerts.slice(0,25));
  await page.click('#ntNext');
  await checkList(page,data.alerts.slice(25));
  await page.selectOption('#ntState','read');
  await checkList(page,data.alerts.filter(x=>x.seen_at));
  assert.ok(await page.isDisabled('#ntPrev'),'O filtro volta à primeira página');
}
async function captureGroupView(page,name){
  await page.mouse.move(0,0);
  await page.evaluate(async()=>{await document.fonts.ready;window.scrollTo({top:0,behavior:'instant'});});
  await page.screenshot({path:path.join(os.tmpdir(),'nt871-'+name+'.png'),fullPage:true,animations:'disabled'});
}
async function verifyGroupInbox(browser){
  const data=sampleWithGroups(),[g,h]=groups;
  const page=await login(browser,member,data);
  const scoped=group=>stream(data).filter(x=>x.group_id===group.id);
  const messages=group=>scoped(group).filter(x=>x.scope==='group');
  await checkList(page,stream(data));
  await metrics(page,stream(data));
  for(const alert of data.alerts){
    const card=page.locator('#ntList .nt-item').filter({hasText:alert.title});
    const text=await card.innerText();
    for(const group of groups){
      assert.equal(text.includes(group.name),alert.group_id===group.id,
        'O destinatário deve ver apenas o grupo associado ao comunicado “'+alert.title+'”');
    }
  }
  await captureGroupView(page,'inbox');
  // Filtrar alertas e depois escolher um grupo não pode descartar a categoria.
  await page.selectOption('#ntCategory','alerts');
  await checkList(page,data.alerts);
  for(const group of [h,g]){
    await page.selectOption('#ntGroup',group.id);
    await checkList(page,messages(group));
    assert.equal(await page.inputValue('#ntCategory'),'alerts');
    assert.equal(await page.inputValue('#ntGroup'),group.id);
    await metrics(page,scoped(group));
  }
  await page.selectOption('#ntCategory','all');
  await checkList(page,scoped(g));
  await metrics(page,scoped(g));
  await page.selectOption('#ntCategory','alerts');
  await checkList(page,messages(g));
  assert.equal(await page.inputValue('#ntGroup'),g.id,'Filtrar comunicados preserva o grupo');
  // A ação abrange inclusive os eventos do grupo fora do filtro de categoria.
  const untouched=stream(data).filter(x=>x.group_id!==g.id).map(x=>[x.id,x.seen_at]);
  page.removeAllListeners('dialog');
  page.on('dialog',d=>d.accept());
  await page.click('#ntMarkAll');
  await page.waitForFunction(()=>!ntBusy&&!ntWriting&&ntData?.unread===0);
  await checkList(page,messages(g));
  await metrics(page,scoped(g));
  assert.equal(unread(scoped(g)),0);
  assert.equal(unread(scoped(h)),2);
  assert.equal(unread(data.alerts.filter(x=>!x.group_id)),2);
  assert.deepEqual(stream(data).filter(x=>x.group_id!==g.id).map(x=>[x.id,x.seen_at]),untouched);
  assert.deepEqual(data.writes.filter(([fn])=>fn==='lab82_mark_all'),[['lab82_mark_all',g.id]]);
  assert.deepEqual(data.writes.filter(([fn])=>fn==='lab86_seen'),[['lab86_seen',data.alerts[0].id]]);
  await page.selectOption('#ntGroup','');
  await checkList(page,data.alerts);
  await page.selectOption('#ntCategory','all');
  await checkList(page,stream(data));
  await metrics(page,stream(data));
  assert.ok(!data.calls.some(c=>['lab86_directory','lab86_history'].includes(c.fn)));
  await page.context().close();
}
async function verifyGroupCompose(browser,filterGroup){
  // Abra uma sessão limpa por cenário, sem rascunho que tenha sido escolhido manualmente.
  const data=sampleWithGroups(),[current,other]=groups;
  const page=await login(browser,admin,data);
  assert.equal(await page.evaluate(()=>mgGroupId),current.id);
  if(filterGroup){
    await page.selectOption('#ntGroup',filterGroup.id);
    await checkList(page,stream(data).filter(x=>x.group_id===filterGroup.id));
  }
  const choice=g=>'#alChoices input[value="'+g.id+'"]';
  const expectTarget=async group=>{
    await page.waitForSelector('input[name=alScope][value=group]:checked');
    await page.waitForSelector(choice(group)+':checked');
    assert.equal(await page.locator('#alChoices input:checked').count(),1);
    for(const selector of ['#alTargetName','#alPreviewTarget']){
      await page.waitForSelector(selector+':visible');
      const label=await page.innerText(selector);
      assert.ok(label.includes(group.name),'Falta o destino em '+selector+': '+label);
      assert.ok(!label.includes(groups.find(x=>x.id!==group.id).name),'Destino anterior ainda visível em '+selector);
    }
    assert.equal(await page.evaluate(()=>mgGroupId),current.id,'O destino do comunicado não altera o grupo em uso');
  };
  await page.click('#ntCompose');
  await expectTarget(filterGroup||current);
  if(filterGroup){
    await page.fill('#alTitle',data.alerts[1].title);
    await page.fill('#alBody',data.alerts[1].body);
    await captureGroupView(page,'compose');
  }
  const alternate=filterGroup?current:other;
  await page.click('#alEditTarget');
  await page.check(choice(alternate));
  await expectTarget(alternate);
  assert.equal(await page.inputValue('#ntGroup'),filterGroup?.id||'');
  await page.click('#ntInbox');
  await page.waitForFunction(()=>!ntBusy);
  await page.selectOption('#ntGroup',filterGroup?'':other.id);
  await page.waitForFunction(()=>!ntBusy);
  await page.click('#ntCompose');
  await expectTarget(alternate);
  if(filterGroup)assert.equal(await page.inputValue('#alTitle'),data.alerts[1].title);
  assert.deepEqual(data.writes,[],'Selecionar o grupo não envia nem marca mensagens');
  await page.context().close();
}
(async()=>{
  const executablePath=process.env.CHROMIUM_PATH;
  const browser=await chromium.launch({executablePath,headless:true,args:['--no-sandbox']});
  try{
    const data=sample(),a=await login(browser,admin,data);
    await checkList(a,stream(data));
    await metrics(a,stream(data));
    await portraits(a);
    await tabs(a,data);
    await readOneEach(a,data);
    await filters(a,data);
    await failures(a,data);
    await paginate(a,data);
    await a.context().close();
    const privateData=sample(),b=await login(browser,member,privateData);
    await checkList(b,stream(privateData));
    await metrics(b,stream(privateData));
    for(const id of [...administrative,'#alTitle','#alBody'])assert.ok(await b.isHidden(id),'Controle administrativo visível ao integrante '+id);
    assert.ok(!privateData.calls.some(c=>['lab86_directory','lab86_history'].includes(c.fn)));
    // Marcação em massa respeita o escopo e exige confirmação em ambos os casos.
    b.removeAllListeners('dialog');
    b.on('dialog',d=>d.accept());
    await b.selectOption('#ntGroup',groups[0].id);
    await checkList(b,privateData.notices.filter(x=>x.group_id===groups[0].id));
    await b.click('#ntMarkAll');
    await b.waitForFunction(()=>!ntBusy&&ntData?.unread===0);
    assert.equal(unread(privateData.alerts),1);
    assert.deepEqual(privateData.writes,[['lab82_mark_all',groups[0].id]]);
    privateData.notices[1].seen_at=null;
    await b.selectOption('#ntGroup','');
    await checkList(b,stream(privateData));
    await b.click('#ntMarkAll');
    await b.waitForFunction(()=>!ntBusy&&ntData?.unread===0);
    assert.equal(unread(stream(privateData)),0);
    assert.deepEqual(privateData.writes.slice(1),[['lab82_mark_all',null],['lab86_seen',privateData.alerts[0].id]]);
    await metrics(b,stream(privateData));
    await b.evaluate(()=>setPage('alertsadmin'));
    assert.ok(await b.isVisible('#notifications'));
    assert.ok(await b.isHidden('#ntCompose'));
    await b.context().close();
    await stalledReads(browser);
    await verifyGroupInbox(browser);
    await verifyGroupCompose(browser,null);
    await verifyGroupCompose(browser,groups[1]);
    assert.deepEqual(errors,[]);
    console.log('OK 8.7.5 — espera limitada, caixa parcial, recuperação manual e automática, histórico e destinatários.');
    console.log('OK 8.7.1 — contexto de grupo, destinatários, prévia, filtros, contagem e leitura em massa restrita ao grupo.');
    console.log('OK 8.7.0 — caixa unificada, leituras independentes, filtros, duas origens paginadas, falhas isoladas, perfis e telas móveis.');
  }finally{await browser.close();}
})().catch(e=>{console.error(e,errors);process.exitCode=1});
