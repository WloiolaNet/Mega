'use strict';
// Este teste lê o HTML compilado. O resultado de 2026 é uma amostra fictícia
// restrita aos contextos descartáveis. Nenhum pedido sai do navegador.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');

const index=path.resolve(__dirname,'index.html');
const home='https://wloiolanet.github.io/Mega/';
const start='2026-12-30T05:30:42Z';
const draw='2027-01-01T14:00:00Z';
const sample=[1,2,3,4,5,6];
const errors=[];

async function open(browser,width,mode='local'){
  const central=mode!=='local',lookup=mode==='lookup';
  const context=await browser.newContext({
    offline:true,serviceWorkers:'block',reducedMotion:'reduce',locale:'pt-BR',
    timezoneId:width===320?'America/Los_Angeles':'America/Sao_Paulo',
    viewport:{width,height:width<500?1120:920}
  });
  await context.route(/^https?:/,async route=>{
    const req=route.request(),url=new URL(req.url()),op=url.pathname.split('/').pop();
    if(!central)return route.abort();
    if(req.url()===home)return route.fulfill({path:index,contentType:'text/html'});
    const headers={'access-control-allow-origin':'*','access-control-allow-methods':'GET,POST,OPTIONS','access-control-allow-headers':'*'};
    const ok=json=>route.fulfill({headers,json});
    if(req.method()==='OPTIONS')return route.fulfill({status:204,headers});
    if(lookup&&req.method()==='GET'&&req.url()==='https://servicebus2.caixa.gov.br/portaldeloterias/api/megasena/3100'){
      return ok({numero:3100,dataApuracao:'01/01/2027',tipoJogo:'MEGA_SENA',listaDezenas:sample.map(String)});
    }
    if(!url.hostname.endsWith('.supabase.co'))return route.abort();
    if(op==='token')return ok({access_token:'teste',user:{id:'00000000-0000-4000-8000-000000000001',email:'teste@example.com'}});
    if(op==='lab75_results')return ok(lookup?[]:[{contest:3100,draw_date:'2027-01-01',virada_year:2026,
      nums:sample,revision:1,source:'manual',rates:[null,null,null],updated_at:draw}]);
    if(op==='lab75_can_edit_results')return ok(lookup);
    if(op==='lab770_is_admin')return ok(false);
    if(['lab770_allowed','lab7_can_create_group','lab84_record_access'].includes(op))return ok(true);
    if(!url.pathname.startsWith('/rest/v1/')||/save_result|invite_email|send_mail/.test(op)){
      errors.push('Operação inesperada em '+op);
      return route.abort();
    }
    return ok([]);
  });
  const page=await context.newPage();
  page.setDefaultTimeout(8000);
  page.on('pageerror',e=>errors.push(e.message));
  await page.clock.setFixedTime(new Date(mode==='published'?'2027-01-01T15:00:00Z':start));
  await page.goto(central?home:pathToFileURL(index).href);
  if(central){
    await page.waitForSelector('#cloudLogin:enabled');
    await page.fill('#cloudEmail','teste@example.com');
    await page.fill('#cloudPassword','teste-simulado');
    await page.click('#cloudLogin');
    await page.waitForFunction(n=>document.getElementById('resCount').textContent===n,lookup?'0':'1');
    await page.click('[data-page="overview"]');
  }else await page.click('#authLocal');
  await page.waitForSelector('#overview.active');
  return {context,page};
}

async function latest(page,edition,contest,date,nums){
  assert.match(await page.innerText('#latestTitle'),new RegExp(edition));
  const data=(await page.innerText('#latestDate')).replace(/\.(?=\d{3})/g,'');
  assert.ok(data.includes(String(contest))&&data.includes(date),data);
  assert.deepEqual((await page.locator('#latestBalls .ball').allTextContents()).map(Number),nums);
}

async function stats(page,count){
  const values=await page.locator('#metrics strong').allTextContents();
  assert.deepEqual(values.slice(0,2),[String(count),String(count*6)]);
}

async function checkWidth(page,width){
  const overflow=await page.evaluate(()=>{
    const problems=[];
    if(document.documentElement.scrollWidth>innerWidth+1)problems.push('página');
    for(const el of document.querySelectorAll('#viradaUpcoming,#viradaUpcomingTitle,#viradaSchedule,#viradaPrize,#viradaWaiting,#viradaCountdown,#latestTitle,#latestDate,#latestBalls,#latestBalls .ball')){
      const r=el.getBoundingClientRect();
      if(r.width&&(r.left< -1||r.right>innerWidth+1||el.scrollWidth>el.clientWidth+2))problems.push(el.id||el.className);
    }
    return problems;
  });
  assert.deepEqual(overflow,[],'Conteúdo excede a largura de '+width+' px em '+overflow.join(', '));
}

async function inspect(browser,width){
  const {page,context}=await open(browser,width);
  const pending=page.locator('#viradaUpcoming'),counter=page.locator('#viradaCountdown');
  assert.ok(await pending.isVisible(),'Cartão do próximo sorteio ausente');
  assert.match(await page.innerText('#viradaUpcomingTitle'),/Mega da Virada 2026/i);
  const text=await pending.innerText();
  assert.match(text,/3\.?100/);
  assert.match(text,/01\/01\/2027|1º? de janeiro de 2027/i);
  assert.match(text,/11(?:h|:00)/i);
  assert.match(text,/R\$/);
  assert.ok(await counter.isVisible());
  const time=async()=>Promise.all(['Days','Hours','Minutes','Seconds'].map(async field=>Number(await page.textContent('#virada'+field))));
  assert.deepEqual(await time(),[2,8,29,18]);
  await latest(page,'Mega da Virada 2025',2955,'01/01/2026',[9,13,21,32,33,59]);
  await stats(page,17);
  await checkWidth(page,width);
  if(process.env.MEGA_SCREENSHOTS&&[1440,390].includes(width)){
    await page.screenshot({path:width===1440?'/tmp/v873desktop.png':'/tmp/v873mobile.png',animations:'disabled'});
  }
  await page.selectOption('#window','5');
  await stats(page,5);
  assert.ok(await pending.isVisible());
  await page.selectOption('#window','all');
  await page.selectOption('#baseType','all');
  assert.ok(await pending.isHidden());
  await latest(page,'Mega-Sena',3099,'15/12/2026',[28,30,33,43,51,57]);
  await checkWidth(page,width);
  await page.selectOption('#baseType','virada');
  assert.ok(await pending.isVisible());
  assert.deepEqual(await time(),[2,8,29,18]);
  await page.clock.setFixedTime(new Date(Date.parse(draw)-1000));
  await page.waitForFunction(()=>Number(document.getElementById('viradaSeconds').textContent)===1);
  assert.deepEqual(await time(),[0,0,0,1]);
  await page.clock.setFixedTime(new Date(draw));
  await counter.waitFor({state:'hidden'});
  assert.ok(await pending.isVisible());
  assert.match(await pending.innerText(),/aguardando (?:o )?resultado oficial/i);
  await latest(page,'Mega da Virada 2025',2955,'01/01/2026',[9,13,21,32,33,59]);
  await stats(page,17);
  await checkWidth(page,width);
  if(width===1440||width===390){
    const general=width===390;
    const base=await page.textContent(general?'#initialFull':'#initialData');
    const csv=base.trim()+'\n'+(general?'':'2026,')+'3100,2027-01-01,'+sample.join(',')+'\n';
    await page.setInputFiles(general?'#allImport':'#importFile',{name:'simulacao.csv',mimeType:'text/csv',buffer:Buffer.from(csv)});
    await page.waitForFunction(()=>/3\.?100/.test(document.getElementById('latestDate').textContent));
    if(general)await page.selectOption('#baseType','virada');
    assert.ok(await pending.isHidden());
    await latest(page,'Mega da Virada 2026',3100,'01/01/2027',sample);
    await stats(page,general?17:18);
    await checkWidth(page,width);
  }
  await context.close();
}

async function inspectLookup(browser){
  const {page,context}=await open(browser,1440,'lookup');
  await page.click('[data-page="officialresults"]');
  await page.waitForFunction(()=>document.getElementById('resStatus').textContent.includes('Base central atualizada'));
  assert.equal(await page.inputValue('#resType'),'regular');
  await page.fill('#resContest','3100');
  // Virada de ano com a tela aberta, ainda sem resultado na base central.
  await page.clock.setFixedTime(new Date('2027-01-01T15:00:00Z'));
  await page.click('#resLookup');
  await page.waitForFunction(()=>document.getElementById('resStatus').textContent.includes('Dados consultados'));
  assert.equal(await page.inputValue('#resType'),'virada');
  assert.equal(await page.inputValue('#resEdition'),'2026');
  assert.equal(await page.inputValue('#resDate'),'2027-01-01');
  assert.equal(await page.getAttribute('#resDate','max'),'2027-01-01');
  assert.equal(await page.textContent('#resCount'),'0');
  await page.click('[data-page="overview"]');
  await page.waitForSelector('#viradaWaiting');
  await latest(page,'Mega da Virada 2025',2955,'01/01/2026',[9,13,21,32,33,59]);
  await context.close();
}

(async()=>{
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox','--disable-dev-shm-usage']});
  try{
    for(const width of [1440,390,320])await inspect(browser,width);
    const {page,context}=await open(browser,1440,'published');
    assert.ok(await page.locator('#viradaUpcoming').isHidden());
    await latest(page,'Mega da Virada 2026',3100,'01/01/2027',sample);
    await stats(page,17);
    await context.close();
    await inspectLookup(browser);
    assert.deepEqual(errors,[]);
    console.log('OK 8.7.3 — edições, contagem em dois fusos, virada de ano, bases locais, consulta e resultado central simulados e layout responsivo.');
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
