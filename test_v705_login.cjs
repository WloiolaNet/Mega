const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
(async()=>{
 const app=fs.readFileSync(path.join(__dirname,'index.html'),'utf8');
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,headless:true,args:['--no-sandbox']});
 const ctx=await browser.newContext({viewport:{width:1440,height:900},serviceWorkers:'block'});
 const A='11111111-1111-4111-8111-111111111111',B='22222222-2222-4222-8222-222222222222',G='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
 const emails={[A]:'admin@example.com',[B]:'integrante.com.email.comprido@example.com'};
 let expire=false,logins=0,logouts=0,errors=[],groupRequests=0;
 await ctx.route('https://wloiolanet.github.io/Mega/**',r=>r.fulfill({status:200,contentType:'text/html',body:app}));
 await ctx.route('https://*.supabase.co/**',async r=>{
  const q=r.request(),u=new URL(q.url()),h={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,OPTIONS'},ok=json=>r.fulfill({status:200,headers:h,json});
  if(q.method()==='OPTIONS')return r.fulfill({status:204,headers:h});
  if(u.pathname==='/auth/v1/token'){
   logins++;const b=q.postDataJSON(),user=Object.keys(emails).find(id=>emails[id]===b.email);
   if(!user||b.password!=='synthetic-test-only')return r.fulfill({status:400,headers:h,json:{error_code:'invalid_credentials'}});
   return ok({access_token:user,user:{id:user,email:emails[user]}})
  }
  if(u.pathname==='/auth/v1/logout'){logouts++;assert.equal(u.searchParams.get('scope'),'local');return r.fulfill({status:204,headers:h})}
  let user=q.headers().authorization?.split(' ')[1];assert.ok([A,B].includes(user));
  if(expire)return r.fulfill({status:401,headers:h,json:{message:'expired'}});
  if(u.pathname.endsWith('/lab7_can_create_group'))return ok(user===A);
  if(u.pathname.endsWith('/lab7_claim_email_invites'))return ok([]);
  if(u.pathname.endsWith('/lab7_groups')){groupRequests++;return ok([{id:G,owner_id:A,name:'Grupo privado de teste',created_at:'2026-12-28'}])}
  if(u.pathname.endsWith('/lab7_members'))return ok([{group_id:G,user_id:user,active:true,nickname:user===A?'Administrador':'Integrante',access_role:'viewer',permissions:[],menus:[]}]);
  if(/\/lab7_(pools|events|invites)$/.test(u.pathname))return ok([]);
  return ok([]);
 });
 const p=await ctx.newPage();p.on('pageerror',e=>errors.push(e.message));
 await p.goto('https://wloiolanet.github.io/Mega/');
 await p.waitForFunction(()=>!document.querySelector('#cloudLogin').disabled);
 assert.ok(await p.locator('#appShell').isHidden());assert.ok(await p.locator('#loginGate').isVisible());assert.ok(await p.locator('#authLocal').isHidden());assert.ok(await p.locator('#cloudSetup').isHidden());assert.equal(groupRequests,0);
 assert.equal(await p.locator('#appShell').getAttribute('inert'),'');
 await p.screenshot({path:'/tmp/mega705-login-desktop.png'});
 await p.fill('#cloudEmail',emails[A]);await p.fill('#cloudPassword','wrong-password');await p.click('#togglePassword');assert.equal(await p.locator('#cloudPassword').getAttribute('type'),'text');await p.press('#cloudPassword','Enter');await p.waitForFunction(()=>document.querySelector('#cloudStatus').textContent.includes('incorretos'));assert.equal(await p.locator('#cloudPassword').getAttribute('type'),'password');assert.equal(await p.locator('#cloudPassword').inputValue(),'');
 assert.ok(await p.locator('#appShell').isHidden());assert.equal(logins,1);
 await p.fill('#cloudPassword','synthetic-test-only');await p.press('#cloudPassword','Enter');await p.waitForFunction(()=>document.querySelector('#mgGroupName').textContent==='Grupo privado de teste');assert.ok(await p.locator('#loginGate').isHidden());assert.ok(await p.locator('#appShell').isVisible());assert.equal(await p.locator('#sessionEmail').textContent(),emails[A]);assert.ok(await p.locator('#cloudLogout').isVisible());assert.ok(await p.locator('[data-page="generator"]').isVisible());assert.equal(logins,2);
 await p.screenshot({path:'/tmp/mega705-account-desktop.png'});
 await p.click('#cloudLogout');assert.ok(await p.locator('#loginGate').isVisible());assert.ok(await p.locator('#appShell').isHidden());assert.equal(await p.locator('#cloudEmail').inputValue(),'');assert.equal(await p.locator('#sessionEmail').textContent(),'Modo local');assert.equal(await p.locator('#mgGroupName').textContent(),'Grupo');
 await p.setViewportSize({width:390,height:844});await p.screenshot({path:'/tmp/mega705-login-mobile.png'});assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
 await p.fill('#cloudEmail',emails[B]);await p.fill('#cloudPassword','synthetic-test-only');await p.click('#cloudLogin');await p.waitForFunction(()=>document.querySelector('#mgRole').textContent.includes('Visualizador'));assert.equal(await p.locator('#sessionEmail').textContent(),emails[B]);assert.ok(await p.locator('#cloudLogout').isVisible());assert.deepEqual(await p.locator('.nav button:not([hidden])').evaluateAll(bs=>bs.map(b=>b.dataset.page)),['multigroup']);assert.ok(await p.locator('#mgOwnerPanel').isHidden());assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
 await p.screenshot({path:'/tmp/mega705-account-mobile.png'});
 expire=true;await p.click('#mgRefresh');await p.waitForFunction(()=>!document.querySelector('#loginGate').hidden);assert.match(await p.locator('#cloudStatus').textContent(),/Sessão expirada/);assert.ok(await p.locator('#appShell').isHidden());assert.equal(await p.locator('#sessionEmail').textContent(),'Modo local');
 expire=false;await p.fill('#cloudEmail',emails[B]);await p.fill('#cloudPassword','synthetic-test-only');await p.click('#cloudLogin');await p.waitForFunction(()=>document.querySelector('#mgRole').textContent.includes('Visualizador'));await p.reload();await p.waitForFunction(()=>!document.querySelector('#cloudLogin').disabled);assert.ok(await p.locator('#loginGate').isVisible());assert.ok(await p.locator('#appShell').isHidden());
 assert.equal(await p.evaluate(()=>localStorage.length),0);assert.equal(await p.evaluate(()=>sessionStorage.length),0);assert.deepEqual(errors,[]);assert.ok(logouts>=1);
 // Portable copy still has an explicit local mode; the published origin does not.
 const local=await ctx.newPage();await local.goto('file://'+path.join(__dirname,'index.html'));await local.waitForFunction(()=>!document.querySelector('#authLocal').hidden);await local.click('#authLocal');assert.ok(await local.locator('#appShell').isVisible());assert.equal(await local.locator('#sessionEmail').textContent(),'Modo local');await local.click('#localLogin');assert.ok(await local.locator('#loginGate').isVisible());
 await browser.close();console.log('OK 7.0.5: login inicial, credencial inválida, Enter, e-mail validado, logout, troca de conta, perfil de visualizador, expiração, nova abertura, modo local portátil e layout móvel.');
})().catch(e=>{console.error(e);process.exit(1)});
