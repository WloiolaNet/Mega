'use strict';
// Mesmo fluxo de login e contas sintéticas de 8.6.0. Toda a rede é interceptada no Chromium.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const path = require('node:path');
const A = '11111111-1111-4111-8111-111111111111';
const B = '22222222-2222-4222-8222-222222222222';
const G = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const accounts = [{id:A,label:'dono@example.com'}, {id:B,label:'membro@example.com'}];
const group = {id:G, name:'Grupo de teste', owner_id:A};
const fingerprint = 'abcd'.repeat(8);
const alerts = [], errors = [], published = [], previews = [];
const home = 'https://wloiolanet.github.io/Mega/';
const targets = d => d.p_scope === 'selected' ? d.p_users : [A,B];

async function login(browser, user, width, migrated = true) {
  const ctx = await browser.newContext({
    viewport:{width, height:900}, timezoneId:'America/Sao_Paulo', serviceWorkers:'block', offline:true
  });
  await ctx.route('**/*', async route => {
    const r = route.request(), url = new URL(r.url());
    if (r.url() === home) return route.fulfill({path:path.join(__dirname,'index.html'),contentType:'text/html'});
    if (!url.hostname.endsWith('.supabase.co')) return route.abort();
    const headers = {'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,OPTIONS'};
    const ok = json => route.fulfill({status:200,headers,json});
    if (r.method() === 'OPTIONS') return route.fulfill({status:204,headers});
    const fn = url.pathname.split('/').pop();
    if (fn === 'token') return ok({access_token:user,user:{id:user,email:accounts.find(x=>x.id===user).label}});
    if (fn === 'lab770_is_admin' || fn === 'lab7_can_create_group') return ok(user===A);
    if (fn === 'lab770_allowed' || fn === 'lab84_record_access') return ok(true);
    if (fn === 'lab7_groups') return ok([group]);
    if (fn === 'lab7_members') return ok(accounts.map(x=>({group_id:G,user_id:x.id,nickname:x.label,active:true,access_role:'viewer',permissions:[],menus:[]})));
    if (fn === 'lab82_inbox') return ok({total:0,unread:0,all_unread:0,filtered:0,items:[],groups:[group]});
    if (url.pathname.startsWith('/functions/')) errors.push('Chamada inesperada para '+fn);
    if (!fn.startsWith('lab86_')) return ok([]);
    const d = r.postDataJSON();
    if (fn === 'lab86_inbox') {
      const items = alerts.filter(x=>x.targets.includes(user) && x.state==='active')
        .sort((a,b)=>Number(!!a.seen_at)-Number(!!b.seen_at) ||
          Number(b.priority==='important')-Number(a.priority==='important') ||
          b.starts_at.localeCompare(a.starts_at) || a.id.localeCompare(b.id))
        .map(({id,template,title,body,priority,starts_at,ends_at,seen_at})=>({id,template,title,body,priority,starts_at,ends_at,seen_at}));
      return ok({items:items.slice(d.p_offset,d.p_offset+25),total:items.length,unread:items.filter(x=>!x.seen_at).length});
    }
    if (fn === 'lab86_seen') {
      const row=alerts.find(x=>x.id===d.p_id && x.targets.includes(user));
      if (row) row.seen_at = new Date().toISOString();
      return ok(Boolean(row));
    }
    if (user!==A) { errors.push('RPC administrativo fora do perfil'); return route.abort(); }
    if (fn === 'lab86_history') return ok({
      ...(migrated?{custom_enabled:true}:{}), total:alerts.length,
      items:alerts.map(x=>({...x,seen:Number(!!x.seen_at)})).reverse().slice(d.p_offset,d.p_offset+25)
    });
    if (fn === 'lab86_directory') {
      const items = d.p_kind === 'groups' ? [{id:G,label:group.name}] : accounts;
      return ok({items,total:items.length});
    }
    if (fn === 'lab86_preview') {
      previews.push(d);
      return ok({count:targets(d).length,fingerprint});
    }
    if (fn === 'lab86_publish_custom' && migrated) {
      published.push(d);
      alerts.push({
        id:d.p_id,template:'custom',title:d.p_title,body:d.p_body,priority:d.p_priority,scope:d.p_scope,
        targets:targets(d),recipients:targets(d).length,group_name:d.p_group?group.name:null,
        starts_at:d.p_starts || new Date().toISOString(),ends_at:d.p_ends,
        state:d.p_starts?'scheduled':'active',seen_at:null
      });
      return ok(d.p_id);
    }
    errors.push('RPC inesperado '+fn);
    return route.abort();
  });
  const page = await ctx.newPage();
  page.setDefaultTimeout(12000);
  if (user===B) await page.clock.install();
  page.on('pageerror', e=>errors.push(e.message));
  page.on('dialog', d=>d.accept());
  await page.goto(home);
  await page.waitForSelector('#cloudLogin:enabled');
  await page.fill('#cloudEmail',accounts.find(x=>x.id===user).label);
  await page.fill('#cloudPassword','synthetic-test-only');
  await page.click('#cloudLogin');
  await page.waitForFunction(name=>document.querySelector('#mgGroupName').textContent===name,group.name);
  return page;
}

async function compose(page) {
  await page.click('[data-page=notifications]');
  await page.click('#ntCompose');
  await page.waitForSelector('#alChoices input[value="'+group.id+'"]:checked');
  await page.waitForFunction(()=>alMigrated!==null);
  assert.equal(await page.inputValue('input[name=alScope]:checked'),'group');
  assert.equal(await page.locator('#alChoices input:checked').count(),1);
  assert.ok((await page.innerText('#alSelected')).includes(group.name));
}
async function individual(page) {
  await page.check('input[name=alScope][value=selected]');
  await page.waitForSelector('#alChoices input[value="'+B+'"]');
  assert.equal(await page.inputValue('input[name=alScope]:checked'),'selected');
  assert.equal(await page.locator('#alChoices input:checked').count(),0);
  assert.ok(!(await page.innerText('#alSelected')).includes(group.name));
}
async function metrics(page,expected) {
  await page.waitForFunction(want=>!ntBusy && Array.from(document.querySelectorAll('#ntMetrics .nt-metric strong'),s=>Number(s.textContent)).join(',')===want.join(','),expected);
}
async function afterPublish(page) {
  await page.waitForFunction(()=>!alBusy && document.querySelector('#alStatus').textContent.includes('registrado'));
}
async function invalid(page) {
  const count = previews.length;
  if (await page.isEnabled('#alReview')) await page.click('#alReview');
  await page.waitForFunction(()=>!alBusy);
  assert.equal(await page.isHidden('#alPublish'),true);
  assert.equal(previews.length,count,'Não consultar destinatários de uma mensagem inválida');
}
async function review(page) {
  await page.click('#alReview');
  await page.waitForSelector('#alPublish:enabled');
}
async function mobile(page) {
  for (const width of [390,320]) {
    await page.setViewportSize({width,height:900});
    const scrollWidth = await page.evaluate(async()=>{await document.fonts.ready;return document.documentElement.scrollWidth;});
    assert.ok(scrollWidth<=width+2, 'Rolagem horizontal em '+width+'px (conteúdo '+scrollWidth+'px)');
  }
}
async function plainText(page, selector, title, body) {
  const el = page.locator(selector);
  const text = await el.textContent();
  assert.ok(text.includes(title),'Título literal ausente em '+selector);
  assert.ok(text.includes(body),'Mensagem literal ausente em '+selector);
  assert.equal(await el.locator('[data-test-markup]').count(),0);
}

// As duas RPCs retornam no máximo 25 mensagens. Intercalar estados obriga o histórico
// a encontrar as agendadas além da primeira página, mesmo quando há mais enviadas.
async function pagination(admin,member) {
  const now=Date.now();
  for(let i=0;i<52;i++) {
    const scheduled=i%2===1;
    alerts.push({
      id:'cccccccc-cccc-4ccc-8ccc-'+String(i).padStart(12,'0'), template:'custom', priority:'normal',
      title:(scheduled?'Agendamento ':'Publicação ')+i, body:'Teste de paginação '+i,
      scope:'selected', targets:[B], recipients:1, seen_at:null, state:scheduled?'scheduled':'active',
      starts_at:new Date(now+(scheduled?86400000:-86400000)+i*1000).toISOString(),
      ends_at:new Date(now+3*86400000).toISOString()
    });
  }
  await admin.click('#ntScheduled');
  await admin.waitForSelector('#alHistNext:enabled');
  const scheduled=new Set(await admin.locator('#alHistory [data-al-cancel]').evaluateAll(els=>els.map(e=>e.dataset.alCancel)));
  assert.equal(scheduled.size,25);
  assert.doesNotMatch(await admin.innerText('#alHistory'),/Publicação/);
  await admin.click('#alHistNext');
  await admin.waitForFunction(()=>document.querySelectorAll('#alHistory [data-al-cancel]').length===1);
  assert.ok(await admin.isDisabled('#alHistNext'));
  scheduled.add(await admin.getAttribute('#alHistory [data-al-cancel]','data-al-cancel'));
  assert.deepEqual(scheduled,new Set(alerts.filter(x=>x.state==='scheduled').map(x=>x.id)));
  await admin.click('#ntSent');
  await admin.waitForSelector('#alHistNext:enabled');
  assert.doesNotMatch(await admin.innerText('#alHistory'),/Agendamento/);
  await admin.click('#alHistNext');
  await admin.waitForFunction(()=>document.querySelector('#alHistory').textContent.includes('Cancelado'));
  assert.ok(await admin.isDisabled('#alHistNext'));

  await member.click('#ntRefresh');
  await metrics(member,[27,26,1]);
  const first=await member.locator('#ntList .al-message').allTextContents();
  assert.equal(first.length,25);
  await member.click('#ntNext');
  await member.waitForFunction(()=>!ntBusy && document.querySelectorAll('#ntList .al-message').length===2);
  const last=await member.locator('#ntList .al-message').allTextContents();
  assert.deepEqual(new Set([...first,...last]),new Set(alerts.filter(x=>x.state==='active').map(x=>x.body)));
  assert.ok(await member.isDisabled('#ntNext'));
  await member.selectOption('#ntState','read');
  await member.waitForFunction(()=>!ntBusy && document.querySelectorAll('#ntList .al-message').length===1);
  assert.equal(await member.textContent('#ntList .al-message'),alerts[0].body);
}

(async()=>{
  const executablePath=process.env.CHROMIUM_PATH;
  const browser=await chromium.launch({executablePath,headless:true,args:['--no-sandbox']});
  try {
    const a=await login(browser,A,1440);
    await compose(a);
    assert.equal(await a.inputValue('#alTemplate'),'custom');
    await individual(a);
    assert.equal(await a.getAttribute('#alTitle','maxlength'),'100');
    assert.equal(await a.getAttribute('#alBody','maxlength'),'1000');
    await a.click('#alExample');
    assert.ok((await a.inputValue('#alTitle')).trim());
    assert.ok((await a.inputValue('#alBody')).trim());
    await a.selectOption('#alTemplate','security');
    const fixedTitle=await a.textContent('#alPreviewTitle'),fixedBody=await a.textContent('#alPreviewBody');
    assert.ok(await a.isHidden('#alCustom'));
    await a.click('#alCustomize');
    assert.equal(await a.inputValue('#alTemplate'),'custom');
    assert.equal(await a.inputValue('#alTitle'),fixedTitle);
    assert.equal(await a.inputValue('#alBody'),fixedBody);
    a.removeAllListeners('dialog');
    a.once('dialog',d=>d.dismiss());
    await a.click('#alExample');
    assert.equal(await a.inputValue('#alTitle'),fixedTitle,'Não substituir rascunho sem confirmação');
    assert.equal(await a.inputValue('#alBody'),fixedBody);
    a.removeAllListeners('dialog');
    a.on('dialog',d=>d.accept());
    await a.check('#alChoices input[value="'+B+'"]');
    await a.fill('#alTitle','   ');
    await a.fill('#alBody','Teste');
    await invalid(a);
    const title='Aviso <b data-test-markup>interno</b> & prazos';
    const body='Atenção, turma! 🔔\nConfiram o horário.\n<em data-test-markup>Texto</em> & "aspas"\n'+'X'.repeat(160);
    await a.fill('#alTitle',title);
    await a.fill('#alBody','  \n  ');
    await invalid(a);
    await a.fill('#alBody',body);
    await a.selectOption('#alPriority','important');
    assert.equal(await a.textContent('#alPreviewTitle'),title);
    assert.equal(await a.textContent('#alPreviewBody'),body);
    assert.equal(await a.innerText('#alPreviewBody'),body);
    assert.equal(await a.innerText('#alBadge'),'Importante');
    assert.equal(await a.locator('#alPreviewBody [data-test-markup], #alPreviewTitle [data-test-markup]').count(),0);
    await review(a);
    await a.fill('#alBody',body+'!');
    assert.ok(await a.isHidden('#alPublish'));
    await a.fill('#alBody',body);
    await review(a);
    await a.fill('#alTitle',title+'!');
    assert.ok(await a.isHidden('#alPublish'));
    await a.fill('#alTitle',title);
    await review(a);
    assert.deepEqual(previews.at(-1),{p_scope:'selected',p_group:null,p_users:[B]});
    await plainText(a,'#alStatus',title,body);
    a.removeAllListeners('dialog');
    a.once('dialog',d=>d.dismiss());
    await a.click('#alPublish');
    assert.equal(published.length,0,'Confirmar é obrigatório');
    a.on('dialog',d=>d.accept());
    await a.click('#alPublish');
    await afterPublish(a);
    assert.equal(published.length,1);
    assert.equal(await a.inputValue('#alTitle'),'');
    assert.equal(await a.inputValue('#alBody'),'');
    assert.equal(await a.inputValue('input[name=alScope]:checked'),'selected');
    await a.waitForSelector('#alChoices input[value="'+B+'"]');
    assert.equal(await a.locator('#alChoices input:checked').count(),0);
    assert.deepEqual(published[0],{
      p_id:alerts[0].id,p_title:title,p_body:body,p_priority:'important',p_scope:'selected',p_users:[B],p_group:null,
      p_starts:null,p_ends:alerts[0].ends_at,p_fingerprint:fingerprint
    });
    await a.click('#ntSent');
    await a.waitForFunction(t=>document.querySelector('#alHistory').textContent.includes(t),title);
    await a.click('#alHistory details summary');
    await plainText(a,'#alHistory',title,body);
    const b=await login(browser,B,390);
    assert.equal(await b.locator('[data-page=alertsadmin]').count(),0);
    await b.evaluate(()=>setPage('central'));
    await b.waitForFunction(t=>document.querySelector('#alDashboardText').textContent.includes(t),title);
    assert.equal(await b.locator('#alDashboardText [data-test-markup]').count(),0);
    await b.evaluate(()=>setPage('multigroup'));
    await b.evaluate(()=>alPoll());
    await b.waitForSelector('#alSignal');
    assert.ok((await b.textContent('#alSignalTitle')).includes(title));
    assert.equal(await b.locator('#alSignalTitle [data-test-markup]').count(),0);
    await b.click('#alDismiss');
    assert.ok(await b.isHidden('#alSignal'));
    assert.equal(alerts[0].seen_at,null);
    await b.evaluate(()=>alPoll());
    assert.ok(await b.isHidden('#alSignal'),'Não repetir o alerta dispensado na mesma sessão');
    await b.evaluate(()=>setPage('notifications'));
    await b.waitForSelector('#ntList [data-al-seen]');
    await metrics(b,[1,1,0]);
    for (const id of ['#ntCompose','#ntSent','#ntScheduled','#ntComposePanel','#ntHistoryPanel']) assert.ok(await b.isHidden(id),id);
    await plainText(b,'#ntList',title,body);
    assert.equal(await b.innerText('#ntList .al-message'),body);
    await mobile(b);
    await b.click('#ntList [data-al-seen]');
    await metrics(b,[1,0,1]);
    assert.ok(alerts[0].seen_at);
    assert.equal(await b.locator('#ntList [data-al-seen]').count(),0);

    // Agendar pelo fuso do navegador, sem depender do horário de execução dos testes.
    await a.click('#ntCompose');
    await a.check('input[name=alScope][value=group]');
    await a.check('#alChoices input[value="'+G+'"]');
    await a.fill('#alTitle','Encontro de amanhã');
    await a.fill('#alBody','Tragam as sugestões.');
    const [start,end]=await a.evaluate(()=>[1,2].map(days=>{
      const d=new Date();d.setDate(d.getDate()+days);d.setHours(10,30,0,0);
      return {local:d.toLocaleDateString('sv-SE')+'T10:30',utc:d.toISOString()};
    }));
    await a.fill('#alStarts',start.local);
    await a.fill('#alEnds',start.local);
    await invalid(a);
    await a.fill('#alEnds',end.local);
    await review(a);
    await a.click('#alPublish');
    await afterPublish(a);
    await a.click('#ntScheduled');
    await a.waitForFunction(()=>document.querySelector('#alHistory').textContent.includes('Agendado'));
    assert.match(await a.textContent('#alHistory'),/Encontro de amanhã/);
    assert.ok(!(await a.textContent('#alHistory')).includes(title));
    assert.equal(published.length,2);
    assert.deepEqual([published[1].p_scope,published[1].p_group,published[1].p_users,published[1].p_starts,published[1].p_ends],
                     ['group',G,[],start.utc,end.utc]);
    // Os dois comprimentos máximos ainda podem ser revisados, inclusive para todos.
    await a.click('#ntCompose');
    await a.check('input[name=alScope][value=all]');
    await a.fill('#alStarts','');
    await a.fill('#alTitle','T'.repeat(100));
    await a.fill('#alBody','M'.repeat(1000));
    await review(a);
    assert.deepEqual(previews.at(-1),{p_scope:'all',p_group:null,p_users:[]});
    await mobile(a);
    await a.fill('#alTitle','Rascunho particular');
    await a.fill('#alBody','Rascunho particular');
    assert.ok(await a.isHidden('#alPublish'));
    // Um rascunho permanece entre as abas. Ao sair da Central os dados privados são removidos.
    await a.click('#ntInbox');
    await metrics(a,[0,0,0]);
    assert.ok(await a.isHidden('#ntComposePanel'));
    await a.click('#ntCompose');
    assert.equal(await a.inputValue('#alTitle'),'Rascunho particular');
    assert.equal(await a.inputValue('#alBody'),'Rascunho particular');
    await a.evaluate(()=>setPage('central'));
    assert.equal(await a.inputValue('#alTitle'),'');
    assert.equal(await a.inputValue('#alBody'),'');
    assert.equal(await a.textContent('#alHistory'),'');
    assert.equal(await a.textContent('#alChoices'),'');
    await a.evaluate(()=>setPage('notifications'));
    await metrics(a,[0,0,0]);
    await a.waitForFunction(()=>document.querySelector('#ntList').textContent.trim().length>0);
    assert.ok(!(await a.textContent('#ntList')).includes(title));
    assert.ok(!(await a.textContent('#ntList')).includes('Encontro de amanhã'));
    // O banco simulado libera o agendamento. Avançar o relógio dispara o intervalo real da tela.
    await b.evaluate(()=>setPage('multigroup'));
    await b.evaluate(()=>alPoll());
    assert.ok(await b.isHidden('#alSignal'));
    alerts[1].state='active';
    await b.clock.fastForward(61000);
    await b.waitForSelector('#alSignal');
    assert.equal(await b.textContent('#alSignalTitle'),'Encontro de amanhã');
    await b.click('#alSignalOpen');
    await b.waitForFunction(()=>document.querySelector('#ntList').textContent.includes('Tragam as sugestões.'));
    await metrics(b,[2,1,1]);
    alerts[1].state='cancelled';
    await b.clock.fastForward(61000);
    await metrics(b,[1,0,1]);
    assert.ok(!(await b.textContent('#ntList')).includes('Encontro de amanhã'));
    assert.ok((await b.textContent('#ntList')).includes(title));
    await pagination(a,b);
    // O histórico 8.6.0 omite custom_enabled e não oferece a RPC de texto livre.
    const legacy=await login(browser,A,1440,false);
    await compose(legacy);
    await individual(legacy);
    assert.ok(await legacy.isVisible('#alSetup'));
    assert.ok(await legacy.isDisabled('#alReview'));
    if (await legacy.isEditable('#alTitle') && await legacy.isEditable('#alBody')) {
      await legacy.check('#alChoices input[value="'+B+'"]');
      await legacy.fill('#alTitle','Aviso antigo');
      await legacy.fill('#alBody','Sem migração');
      await invalid(legacy);
    }
    await legacy.selectOption('#alTemplate','security');
    assert.ok(await legacy.isHidden('#alSetup'));
    await legacy.check('#alChoices input[value="'+B+'"]');
    await review(legacy);
    assert.equal(published.length,2);
    assert.deepEqual(errors,[]);
    console.log('OK 8.6.1/8.7 — texto livre, prévia, revisão, escopo, agendamento, histórico, caixa privada e telas móveis.');
  } finally { await browser.close(); }
})().catch(e=>{console.error(e);process.exitCode=1});
