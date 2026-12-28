const {chromium}=require('playwright'),assert=require('node:assert/strict'),path=require('node:path');
(async()=>{
const br=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,headless:true,args:['--no-sandbox']});
const A='11111111-1111-4111-8111-111111111111',B='22222222-2222-4222-8222-222222222222',G='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',P='cccccccc-cccc-4ccc-8ccc-cccccccccccc',I='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',PAY='dddddddd-dddd-4ddd-8ddd-dddddddddddd';
const groups=[],members=[],invites=[],pools=[],allocations=[],payments=[],pool_views=[],events=[],errors=[],uploads=[];
let failNextUpload=false;
const state={groups,members,invites,pools,allocations,payments,pool_views,events};
const person=u=>members.find(m=>m.user_id===u&&m.active);
const can=(u,a)=>u===A||person(u)?.access_role==='administrator'&&person(u).permissions.includes(a)||person(u)?.access_role==='participant'&&['receipt','ack'].includes(a);
async function login(user,width=1440){
 const ctx=await br.newContext({viewport:{width,height:900}});await ctx.route('https://*.supabase.co/**',async route=>{
 const r=route.request(),url=new URL(r.url()),method=r.method(),headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,OPTIONS'};
 const ok=json=>route.fulfill({status:200,headers,json}),empty=()=>route.fulfill({status:204,headers}),bad=()=>route.fulfill({status:400,headers,json:{code:'P0001',message:'Acesso negado'}});
 if(method==='OPTIONS')return empty();
 if(url.pathname.includes('/auth/v1/token'))return ok({access_token:user,user:{id:user,email:user===A?'dono@example.com':'convidado@example.com'}});
 if(url.pathname==='/auth/v1/logout')return empty();
 if(url.pathname.startsWith('/rest/v1/rpc/lab7_')){
 const a=url.pathname.split('lab7_')[1],b=r.postDataJSON();
 if(a==='can_create_group')return ok(user===A);
 if(a==='claim_email_invites'){if(user===B&&invites.length&&!person(B)){members.push({group_id:G,user_id:B,nickname:'Convidado',active:true,access_role:'viewer',permissions:[],menus:[]});invites[0].used_at=new Date().toISOString();return ok([G])}return ok([])}
 if(a==='create_group'){assert.equal(user,A);groups.push({id:G,name:b.p_name,owner_id:A});members.push({group_id:G,user_id:A,nickname:b.p_nickname,active:true,access_role:'viewer',permissions:[],menus:[]});return ok(G)}
 if(a==='make_email_invite'){assert.equal(user,A);invites.push({code:I,group_id:G,expires_at:'2099-01-01T00:00:00Z',invited_email:b.p_email,invited_name:b.p_nickname});return ok(I)}
 if(a==='publish_saved'||a==='create_pool'){if(!can(user,'publish'))return bad();if(a==='publish_saved')assert.ok(b.p_record);pools.push({id:P,group_id:G,name:b.p_name,kind:b.p_kind,target:b.p_target,games:b.p_games});return ok(P)}
 if(a==='set_access'){assert.equal(user,A);const m=person(b.p_user);m.access_role=b.p_role;m.permissions=b.p_permissions;m.menus=b.p_menus;return empty()}
 if(a==='mark_view'){if(!person(user)||b.p_ack&&!can(user,'ack'))return bad();let v=pool_views.find(v=>v.user_id===user);if(!v){v={group_id:G,pool_id:P,user_id:user,first_seen_at:'2026-12-28T20:00:00Z'};pool_views.push(v)}v.last_seen_at='2026-12-28T20:00:00Z';if(b.p_ack)v.ack_at=v.last_seen_at;return empty()}
 if(a==='set_allocation'){assert.equal(user,A);allocations.push({pool_id:P,group_id:G,user_id:b.p_user,shares:b.p_shares,due_cents:b.p_due_cents});return empty()}
 if(a==='begin_payment'||a==='begin_payment_for'){const forUser=a==='begin_payment_for'?b.p_user:user;if(a==='begin_payment_for'){assert.equal(user,A);assert.equal(forUser,B)}else{assert.equal(user,B);assert.ok(can(B,'receipt'))}const id=payments.length===0?PAY:'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';payments.push({id,pool_id:P,group_id:G,user_id:forUser,created_by:user,amount_cents:b.p_amount,mime:b.p_mime,receipt_path:[G,P,forUser,id].join('/'),status:'uploading',created_at:'2026-12-28T20:00:00Z'});return ok(id)}
 if(a==='submit_payment'){const p=payments.find(p=>p.id===b.p_payment);p.status='submitted';p.submitted_by=user;p.uploaded_by=user;p.receipt_size_bytes=uploads.at(-1).length;p.submitted_at='2026-12-28T20:00:00Z';return empty()}
 if(a==='review_payment'){assert.equal(user,A);const p=payments.find(p=>p.id===b.p_payment);p.status='confirmed';p.reviewed_by=user;p.reviewed_at='2026-12-28T20:01:00Z';return empty()}
 throw Error('RPC não simulada '+a);
 }
 if(url.pathname.startsWith('/rest/v1/lab7_')){
 const t=url.pathname.split('lab7_')[1];if(!person(user))return ok([]);
 let rows=state[t];if(!rows)throw Error('Tabela não simulada '+t);
 if(t==='members'&&!can(user,'members')&&!can(user,'finance')&&!can(user,'audit'))rows=rows.filter(m=>m.user_id===user);
 if(['payments','allocations'].includes(t)&&!can(user,'finance'))rows=rows.filter(x=>x.user_id===user);
 if(t==='pool_views'&&!can(user,'audit'))rows=rows.filter(x=>x.user_id===user);
 if(t==='events'&&!can(user,'audit')||t==='invites'&&!can(user,'members'))rows=[];
 return ok(rows)
 }
 if(url.pathname.startsWith('/storage/v1/object/')&&method==='POST'){assert.ok([A,B].includes(user));if(failNextUpload){failNextUpload=false;return bad()}uploads.push(r.postDataBuffer());return ok({Key:'test'})}
 if(url.pathname.startsWith('/storage/v1/object/authenticated/')&&method==='GET'){assert.ok([A,B].includes(user));const idx=payments.findIndex(p=>url.pathname.endsWith(p.receipt_path));assert.ok(idx>=0);return route.fulfill({status:200,headers:{...headers,'content-type':payments[idx].mime},body:uploads[idx]})}
 return route.fulfill({status:404,headers})
 });
 const page=await ctx.newPage();page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
 await page.goto('file://'+path.resolve(__dirname,'index.html'));await page.waitForFunction(()=>!document.querySelector('#cloudLogin').disabled);await page.evaluate(()=>setPage('settings'));
 await page.fill('#cloudEmail',user===A?'dono@example.com':'convidado@example.com');await page.fill('#cloudPassword','synthetic-only');await page.click('#cloudLogin');await page.waitForFunction(()=>document.querySelector('#multigroup').classList.contains('active'));return page
}
const wait=(p,txt)=>p.waitForFunction(t=>document.querySelector('#mgStatus').textContent.includes(t),txt);
const refresh=async p=>{await p.click('#mgRefresh');await wait(p,'Bolão e registros')};
// Legacy RPC compatibility is covered here; reusable profile UI is tested in test_v71_browser.cjs.
const setLegacyAccess=(page,role,permissions=[],menus=[])=>page.evaluate(({user,role,permissions,menus})=>mgRpc(cloudSession,'set_access',{p_group:mgGroupId,p_user:user,p_role:role,p_permissions:permissions,p_menus:menus}),{user:B,role,permissions,menus});
const a=await login(A);await wait(a,'Nenhum grupo');assert.ok(await a.locator('#mgCreateCard').isVisible());await a.fill('#mgNewName','Grupo teste');await a.fill('#mgNewNick','Dono');await a.click('#mgCreate');await wait(a,'Grupo privado criado');
await a.fill('#mgInviteEmail','convidado@example.com');await a.click('#mgMakeEmailInvite');await wait(a,'Convite direcionado registrado');
await a.evaluate(()=>{records=[Lab5.makeRecord({name:'Carteira de teste',kind:'virada',target:2026,games:[[1,2,3,4,5,6]],price:6,group:[],confirmed:false})];renderSaved();setPage('mygames')});
await a.locator('[data-mg-publish-record]').click();await a.waitForFunction(()=>document.querySelector('#mgPoolName').value==='Carteira de teste');await a.click('#mgCreatePool');await wait(a,'Bolão privado publicado');assert.equal(pools.length,1);
const b=await login(B,390);await wait(b,'Grupo aberto automaticamente');assert.equal(await b.locator('#mgGroupName').textContent(),'Grupo teste');assert.ok(await b.locator('#mgCreateCard').isHidden());assert.ok(await b.locator('#mgJoinCard').isHidden());assert.ok(await b.locator('#mgOwnerPanel').isHidden());assert.deepEqual(await b.locator('.nav button:not([hidden])').evaluateAll(bs=>bs.map(b=>b.dataset.page)),['multigroup']);
await b.evaluate(()=>setPage('generator'));assert.ok(await b.locator('#multigroup').evaluate(e=>e.classList.contains('active')));assert.ok(await b.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));
await b.locator('#mgGamesDetails summary').click();await wait(b,'Visualização registrada');assert.equal(pool_views.length,1);await refresh(a);assert.match(await a.locator('#mgTracking').textContent(),/Convidado/);
// Owner allocates and uploads on behalf of a read-only viewer.
await a.selectOption('#mgAllocUser',B);await a.fill('#mgAllocDue','6,00');await a.click('#mgAllocSave');await wait(a,'Cotas gravadas');
assert.ok(await a.locator('#mgAdminPaySubmit').isVisible());await a.selectOption('#mgAdminPayUser',B);assert.equal(await a.locator('#mgAdminPayAmount').inputValue(),'6,00');await a.fill('#mgAdminPayAmount','3,00');
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aH6sAAAAASUVORK5CYII=','base64');
// 7.3.1: custom picker, invalid and oversized files, remove, drag/drop, no automatic upload.
const adminBox=a.locator('[data-mg-upload]').filter({has:a.locator('#mgAdminPayFile')});
assert.ok(await adminBox.locator('[data-mg-pick]').isVisible());assert.ok(await a.locator('#mgAdminPaySubmit').isDisabled());
await a.locator('#mgAdminPayFile').setInputFiles({name:'arquivo-invalido.png',mimeType:'image/png',buffer:Buffer.from('not a png')});
await adminBox.locator('.mg-file-error').waitFor({state:'visible'});assert.ok(await a.locator('#mgAdminPaySubmit').isDisabled());
await a.locator('#mgAdminPayFile').setInputFiles({name:'grande.png',mimeType:'image/png',buffer:Buffer.alloc(5242881)});
await adminBox.locator('.mg-file-error').waitFor({state:'visible'});assert.ok(await a.locator('#mgAdminPaySubmit').isDisabled());
await adminBox.scrollIntoViewIfNeeded();await a.locator('#mgAdminPaySubmit').scrollIntoViewIfNeeded();await a.locator('.mg-receipt-form').first().screenshot({path:'/tmp/mega731-admin-empty.png'});
const fc=a.waitForEvent('filechooser');await adminBox.locator('[data-mg-pick]').click();await (await fc).setFiles({name:'comprovante-teste.png',mimeType:'image/png',buffer:png});await adminBox.locator('[data-mg-selected]').waitFor({state:'visible'});
assert.match(await adminBox.locator('[data-mg-filename]').textContent(),/comprovante-teste.png/);assert.equal(payments.length,0);assert.equal(uploads.length,0);
await adminBox.locator('[data-mg-clear]').click();assert.ok(await adminBox.locator('[data-mg-selected]').isHidden());assert.ok(await a.locator('#mgAdminPaySubmit').isDisabled());
await adminBox.locator('[data-mg-pick]').evaluate((el,bytes)=>{const d=new DataTransfer();d.items.add(new File([new Uint8Array(bytes)],'comprovante-arrastado.png',{type:'image/png'}));el.dispatchEvent(new DragEvent('drop',{dataTransfer:d,bubbles:true,cancelable:true}))},Array.from(png));
await adminBox.locator('[data-mg-selected]').waitFor({state:'visible'});assert.match(await adminBox.locator('[data-mg-filename]').textContent(),/arrastado/);
assert.ok(await a.locator('#mgAdminPaySubmit').isEnabled());assert.equal(payments.length,0);await a.locator('.mg-receipt-form').first().screenshot({path:'/tmp/mega731-admin-file.png'});
await a.click('#mgAdminPaySubmit');await wait(a,'Comprovante anexado para o integrante');assert.equal(payments[0].user_id,B);assert.equal(payments[0].uploaded_by,A);assert.equal(payments[0].status,'submitted');
assert.match(await a.locator('.mg-receipt-meta').first().textContent(),/Arquivo enviado por\s*Você/);
await a.locator('[data-mg-preview]').first().click();await a.locator('#mgReceiptDialog').waitFor({state:'visible'});assert.ok(await a.locator('#mgReceiptPreview img').isVisible());assert.match(await a.locator('#mgReceiptDownload').getAttribute('href'),/^blob:/);await a.click('#mgReceiptClose');assert.ok(await a.locator('#mgReceiptDialog').isHidden());
const dlP=a.waitForEvent('download');await a.locator('[data-mg-download]').first().click();const dl=await dlP;assert.match(dl.suggestedFilename(),/comprovante-pix-.*\.png/);
await refresh(b);assert.ok(await b.locator('[data-mg-preview]').isVisible());assert.ok(await b.locator('#mgPaySubmit').count()===0);assert.ok(await b.locator('[data-mg-confirm]').count()===0);assert.ok(await b.locator('#mgAdminPaySubmit').count()===0);
await b.locator('[data-mg-preview]').click();await b.locator('#mgReceiptDialog').waitFor({state:'visible'});await b.click('#mgReceiptClose');
await a.locator('[data-mg-confirm]').click();await wait(a,'Pagamento confirmado manualmente');
await setLegacyAccess(a,'participant');await refresh(a);
await refresh(b);await b.click('#mgAck');await wait(b,'Ciência confirmada');assert.ok(pool_views[0].ack_at);
await refresh(b);assert.ok(await b.locator('#mgPaySubmit').isVisible());assert.equal(await b.locator('#mgPayAmount').inputValue(),'3,00');const pdf=Buffer.from('%PDF-1.4\n%Synthetic test only\n%%EOF');const memberBox=b.locator('[data-mg-upload]').filter({has:b.locator('#mgPayFile')});
assert.ok(await b.locator('#mgPaySubmit').isDisabled());assert.ok(await b.locator('#mgPaySubmit').isVisible());
assert.ok(await b.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));
await b.locator('.mg-receipt-form').screenshot({path:'/tmp/mega731-mobile-empty.png'});
await b.locator('#mgPayFile').setInputFiles({name:'comprovante-participante.pdf',mimeType:'application/pdf',buffer:pdf});await memberBox.locator('[data-mg-selected]').waitFor({state:'visible'});
await b.locator('.mg-receipt-form').screenshot({path:'/tmp/mega731-mobile-file.png'});
assert.equal(payments.length,1);assert.equal(uploads.length,1);assert.ok(await b.locator('#mgPaySubmit').isEnabled());
failNextUpload=true;await b.click('#mgPaySubmit');await wait(b,'Registro criado, envio não confirmado');
const retryBox=b.locator('[data-mg-upload]');assert.ok(await retryBox.locator('[data-mg-pick]').isVisible());assert.ok(await b.locator('[data-mg-retry]').isDisabled());
await retryBox.locator('input[type=file]').setInputFiles({name:'formato-incorreto.png',mimeType:'image/png',buffer:png});await retryBox.locator('.mg-file-error').waitFor({state:'visible'});assert.ok(await b.locator('[data-mg-retry]').isDisabled());
await retryBox.locator('input[type=file]').setInputFiles({name:'retomar.pdf',mimeType:'application/pdf',buffer:pdf});await retryBox.locator('[data-mg-selected]').waitFor({state:'visible'});await b.click('[data-mg-retry]');await wait(b,'Comprovante enviado para conferência.');await refresh(a);await a.locator('[data-mg-preview]').filter({hasText:'Visualizar comprovante'}).first().click();await a.locator('#mgReceiptDialog').waitFor({state:'visible'});assert.ok(await a.locator('#mgReceiptPreview img').isVisible());await a.click('#mgReceiptClose');await a.locator('[data-mg-preview]').last().click();await a.locator('#mgReceiptDialog').waitFor({state:'visible'});assert.ok(await a.locator('#mgReceiptOpen').isVisible());assert.match(await a.locator('#mgReceiptOpen').getAttribute('href'),/^blob:/);await a.click('#mgReceiptClose');await a.locator('[data-mg-confirm]').click();await wait(a,'Pagamento confirmado manualmente');assert.equal(payments.reduce((n,x)=>n+x.amount_cents,0),600);
await setLegacyAccess(a,'administrator',['publish'],['mygames']);await refresh(a);await refresh(b);assert.ok(await b.locator('#mgTabPublish').isVisible());await b.click('#mgTabPublish');assert.ok(await b.locator('#mgPublishPanel').isVisible());assert.ok(await b.locator('#mgAccessPanel').isHidden());assert.ok(await b.locator('#mgManageMembers').isHidden());assert.ok(await b.locator('#mgAllocSave').count()===0);assert.deepEqual(await b.locator('.nav button:not([hidden])').evaluateAll(bs=>bs.map(b=>b.dataset.page)),['mygames','multigroup']);
await setLegacyAccess(a,'viewer');await refresh(a);await refresh(b);assert.ok(await b.locator('#mgPublishPanel').isHidden());assert.equal(await b.locator('#mgTabPools').getAttribute('aria-selected'),'true');assert.deepEqual(await b.locator('.nav button:not([hidden])').evaluateAll(bs=>bs.map(b=>b.dataset.page)),['multigroup']);assert.deepEqual(errors,[]);
await br.close();console.log('OK 7.3.1: seleção, validação, remoção, arrastar arquivo, envio explícito, retomada, anexo administrativo para visualizador, autoria, prévia e download privados, conferência separada, participante e permissões.')
})().catch(e=>{console.error(e);process.exit(1)})
