const {chromium}=require('playwright'),assert=require('node:assert/strict'),path=require('node:path');
(async()=>{
const br=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,headless:true,args:['--no-sandbox']});
const A='11111111-1111-4111-8111-111111111111',B='22222222-2222-4222-8222-222222222222',G='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',I='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',P='cccccccc-cccc-4ccc-8ccc-cccccccccccc',PAY='dddddddd-dddd-4ddd-8ddd-dddddddddddd';
const groups=[],members=[],invites=[],pools=[],allocations=[],payments=[],uploads=[],errors=[];
const state={groups,members,invites,pools,allocations,payments};
async function ctxLogin(user,width=1440){
 const ctx=await br.newContext({viewport:{width,height:900},acceptDownloads:true});
 await ctx.route('https://*.supabase.co/**',async route=>{
  const req=route.request(),u=new URL(req.url()),method=req.method(),headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,OPTIONS'};
  const ok=json=>route.fulfill({status:200,headers,json}),empty=()=>route.fulfill({status:204,headers});
  if(method==='OPTIONS')return empty();
  if(u.pathname.includes('/auth/v1/token'))return ok({access_token:user,user:{id:user,email:user===A?'dono@example.com':'membro@example.com'}});
  if(u.pathname==='/auth/v1/logout')return empty();
  assert.equal(req.headers().authorization,'Bearer '+user);
  if(u.pathname.startsWith('/rest/v1/rpc/lab7_')){
   const action=u.pathname.split('lab7_')[1],b=req.postDataJSON();
   if(action==='claim_email_invites'){const e=user===A?'dono@example.com':'membro@example.com',i=invites.find(i=>i.invited_email===e&&!i.used_at);if(!i)return ok([]);i.used_at='2026-12-28T00:00:00Z';members.push({group_id:G,user_id:user,nickname:i.invited_name,active:true});return ok([G])}
   if(action==='make_email_invite'){assert.equal(user,A);invites.push({code:I,group_id:G,expires_at:'2099-01-01T00:00:00Z',invited_email:b.p_email,invited_name:b.p_nickname});return ok(I)}
   if(action==='create_group'){groups.push({id:G,name:b.p_name,owner_id:A});members.push({group_id:G,user_id:A,nickname:b.p_nickname,active:true});return ok(G)}
   if(action==='make_invite'){invites.push({code:I,group_id:G,expires_at:'2099-01-01T00:00:00Z'});return ok(I)}
   if(action==='join'){members.push({group_id:G,user_id:B,nickname:b.p_nickname,active:true});invites[0].used_at='2026-12-28T00:00:00Z';return ok(G)}
   if(action==='create_pool'){pools.push({id:P,group_id:G,name:b.p_name,kind:b.p_kind,target:b.p_target,games:b.p_games});return ok(P)}
   if(action==='set_allocation'){allocations.push({pool_id:P,group_id:G,user_id:b.p_user,shares:b.p_shares,due_cents:b.p_due_cents});return empty()}
   if(action==='begin_payment'){assert.equal(user,B);payments.push({id:PAY,pool_id:P,group_id:G,user_id:B,amount_cents:b.p_amount,mime:b.p_mime,receipt_path:[G,P,B,PAY].join('/'),status:'uploading',created_at:'2026-12-28T00:00:00Z'});return ok(PAY)}
   if(action==='submit_payment'){assert.equal(uploads.length,1);payments[0].status='submitted';return empty()}
   if(action==='review_payment'){assert.equal(user,A);payments[0].status='confirmed';return empty()}
   throw Error('RPC missing '+action);
  }
  if(u.pathname.startsWith('/rest/v1/lab7_')){
   const t=u.pathname.split('lab7_')[1];
   if(!members.some(m=>m.user_id===user&&m.active))return ok([]);
   let data=state[t];if(t==='members'&&user!==A)data=data.filter(m=>m.user_id===user);if(['allocations','payments'].includes(t)&&user!==A)data=data.filter(m=>m.user_id===user);
   return ok(data);
  }
  if(u.pathname.startsWith('/storage/v1/object/')){
   if(method==='POST'){assert.equal(user,B);assert.equal(req.headers()['content-type'],'image/png');uploads.push(req.postDataBuffer());return ok({Key:'lab7-pix-private/'+payments[0].receipt_path})}
   return route.fulfill({status:200,headers:{...headers,'content-type':'image/png'},body:uploads[0]});
  }
  return route.fulfill({status:404,headers});
 });
 const page=await ctx.newPage();page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
 await page.goto('file://'+path.resolve(__dirname,'index.html'));await page.waitForFunction(()=>!document.querySelector('#cloudSignup').disabled);
 await page.evaluate(()=>setPage('settings'));await page.fill('#cloudEmail',user===A?'dono@example.com':'membro@example.com');await page.fill('#cloudPassword','synthetic-test-only');await page.click('#cloudLogin');await page.waitForFunction(()=>document.querySelector('#cloudStateLabel').textContent.includes('Nuvem conectada'));await page.waitForFunction(()=>document.querySelector('#multigroup').classList.contains('active'));
 return page;
}
const wait=(p,txt)=>p.waitForFunction(t=>document.querySelector('#mgStatus').textContent.includes(t),txt);
const a=await ctxLogin(A);
await wait(a,'Nenhum grupo');await a.fill('#mgNewName','Grupo A');await a.fill('#mgNewNick','Admin');await a.click('#mgCreate');await wait(a,'Grupo privado criado');await a.fill('#mgInviteEmail','membro@example.com');await a.fill('#mgInviteName','Membro');await a.click('#mgMakeEmailInvite');await wait(a,'Convite direcionado registrado');
const b=await ctxLogin(B,390);await wait(b,'Grupo aberto automaticamente');assert.equal(await b.locator('#mgGroupName').textContent(),'Grupo A');assert.ok(await b.locator('#mgOwnerPanel').isHidden());
assert.ok(await b.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));
await a.click('#mgRefresh');await wait(a,'Grupo carregado');await a.locator('#mgOwnerPanel details summary').last().click();await a.fill('#mgPoolName','Bolão teste');await a.fill('#mgPoolTarget','2026');await a.fill('#mgPoolGames','01 02 03 04 05 06');await a.click('#mgCreatePool');await wait(a,'Bolão privado publicado');await a.selectOption('#mgAllocUser',B);await a.fill('#mgAllocShares','2');await a.fill('#mgAllocDue','50,00');await a.click('#mgAllocSave');await wait(a,'Cotas gravadas');
await b.click('#mgRefresh');await wait(b,'Bolão e registros');assert.match(await b.locator('#mgPoolDetail').textContent(),/Minhas cotas/);assert.ok(await b.locator('#mgAllocSave').count()===0);
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aH6sAAAAASUVORK5CYII=','base64');await b.locator('#mgPayFile').setInputFiles({name:'ficticio.png',mimeType:'image/png',buffer:png});await b.click('#mgPaySubmit');await wait(b,'Aguardando conferência');assert.equal(uploads.length,1);assert.equal(payments[0].amount_cents,5000);assert.ok(await b.locator('[data-mg-confirm]').count()===0);
await a.click('#mgRefreshPool');await wait(a,'Bolão e registros');const dlPromise=a.waitForEvent('download');await a.locator('[data-mg-download]').click();const dl=await dlPromise;assert.match(dl.suggestedFilename(),/comprovante-pix/);await a.locator('[data-mg-confirm]').click();await wait(a,'Pagamento confirmado manualmente');await b.click('#mgRefreshPool');await wait(b,'Bolão e registros');assert.match(await b.locator('#mgPoolDetail').textContent(),/Saldo zerado/);
await b.click('#mgLogout');await b.waitForFunction(()=>document.querySelector('#cloudStateLabel').textContent.includes('faça login'));assert.ok(await b.locator('#mgPoolDetail').textContent()==='');assert.deepEqual(errors,[]);await br.close();console.log('OK: desktop + celular, login simulado, grupo, convite, bolão, cotas, upload/download fictício, conferência, saldo, logout e remoção de dados em memória.')
})().catch(e=>{console.error(e);process.exit(1)})
