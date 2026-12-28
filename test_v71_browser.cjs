const {chromium}=require('playwright'),assert=require('node:assert/strict'),path=require('node:path');
(async()=>{
 const br=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,headless:true,args:['--no-sandbox']});
 const A='11111111-1111-4111-8111-111111111111',B='22222222-2222-4222-8222-222222222222',C='33333333-3333-4333-8333-333333333333',G='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',H='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
 const profileId=n=>'cccccccc-cccc-4ccc-8ccc-'+String(n).padStart(12,'0');
 const groups=[{id:G,name:'Mega dos Amigos (teste)',owner_id:A},{id:H,name:'Outro grupo (teste)',owner_id:A}];
 const profiles=groups.flatMap((g,i)=>[{id:profileId(1+3*i),group_id:g.id,name:'User',builtin_key:'user',permissions:[],menus:[],revision:1},{id:profileId(2+3*i),group_id:g.id,name:'Power User',builtin_key:'power',permissions:['receipt','ack'],menus:[],revision:1},{id:profileId(3+3*i),group_id:g.id,name:'Admin',builtin_key:'admin',permissions:['members','publish','finance','audit','receipt','ack'],menus:['generator','mygames'],revision:1}]);
 const members=[{group_id:G,user_id:A,nickname:'Dono',active:true,access_role:'viewer',permissions:[],menus:[]},{group_id:G,user_id:B,nickname:'Branco (teste)',active:true,permission_group_id:profiles[0].id,access_role:'viewer',permissions:[],menus:[]},{group_id:G,user_id:C,nickname:'Outro integrante',active:true,permission_group_id:profiles[0].id,access_role:'viewer',permissions:[],menus:[]},{group_id:H,user_id:A,nickname:'Dono',active:true,access_role:'viewer',permissions:[],menus:[]}];
 const errors=[],own=(u,g)=>groups.some(x=>x.id===g&&x.owner_id===u),member=(u,g)=>members.find(x=>x.group_id===g&&x.user_id===u&&x.active);
 const apply=(m,r)=>{m.permission_group_id=r.id;m.access_role=r.permissions.length||r.menus.length?'administrator':'viewer';m.permissions=[...r.permissions];m.menus=[...r.menus]};
 const can=(u,g,k)=>own(u,g)||member(u,g)?.permissions.includes(k);
 const P='dddddddd-dddd-4ddd-8ddd-dddddddddddd',pools=[{group_id:G,id:P,name:'Bolão teste',kind:'virada',target:2026,games:[[1,2,3,4,5,6]]}];
 let num=10;
 async function login(user,width=1440){
  const ctx=await br.newContext({viewport:{width,height:900}});await ctx.route('https://*.supabase.co/**',async route=>{
   const r=route.request(),url=new URL(r.url()),method=r.method(),headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,OPTIONS'};
   const ok=json=>route.fulfill({status:200,headers,json}),empty=()=>route.fulfill({status:204,headers}),bad=()=>route.fulfill({status:400,headers,json:{code:'P0001',message:'Acesso negado'}});
   if(method==='OPTIONS')return empty();
   if(url.pathname.includes('/auth/v1/token'))return ok({access_token:user,user:{id:user,email:user===A?'dono@example.com':'membro@example.com'}});
   if(url.pathname==='/auth/v1/logout')return empty();
   if(url.pathname.startsWith('/rest/v1/rpc/lab7_')){
    const a=url.pathname.split('lab7_')[1],b=r.postDataJSON();
    if(a==='can_create_group')return ok(user===A);
    if(a==='claim_email_invites')return ok([]);
    if(a==='save_permission_group'){if(!own(user,b.p_group))return bad();let p=profiles.find(x=>x.id===b.p_profile&&x.group_id===b.p_group);if(p){assert.equal(p.revision,b.p_revision);assert.equal(b.p_expected_members,members.filter(m=>m.active&&m.permission_group_id===p.id).length);Object.assign(p,{name:b.p_name,permissions:b.p_permissions,menus:b.p_menus,revision:p.revision+1});members.filter(m=>m.active&&m.permission_group_id===p.id).forEach(m=>apply(m,p));return ok(p.id)}p={id:profileId(num++),group_id:b.p_group,name:b.p_name,permissions:b.p_permissions,menus:b.p_menus,revision:1};profiles.push(p);return ok(p.id)}
    if(a==='assign_permission_group'){if(!own(user,b.p_group))return bad();const p=profiles.find(x=>x.group_id===b.p_group&&x.id===b.p_profile),m=member(b.p_user,b.p_group);assert.ok(p&&m);assert.equal(p.revision,b.p_revision);assert.equal(m.permission_group_id||null,b.p_expected_profile);apply(m,p);return empty()}
    if(a==='delete_permission_group'){if(!own(user,b.p_group))return bad();const i=profiles.findIndex(x=>x.group_id===b.p_group&&x.id===b.p_profile&&!x.builtin_key&&!members.some(m=>m.permission_group_id===x.id));assert.ok(i>=0);profiles.splice(i,1);return empty()}
    if(a==='revoke_member'){assert.ok(own(user,b.p_group));const m=member(b.p_user,b.p_group);m.active=false;m.permission_group_id=null;m.permissions=[];m.menus=[];m.access_role='viewer';return empty()}
    return empty()
   }
   if(url.pathname.startsWith('/rest/v1/lab7_')){
    const t=url.pathname.split('lab7_')[1],g=url.searchParams.get('group_id')?.slice(3);
    if(t==='groups')return ok(groups.filter(x=>member(user,x.id)&&(!url.searchParams.has('owner_id')||x.owner_id===user)));
    if(t==='permission_groups')return ok(own(user,g)?profiles.filter(p=>p.group_id===g):[]);
    if(t==='members')return ok(member(user,g)?members.filter(m=>m.group_id===g&&(can(user,g,'members')||can(user,g,'finance')||can(user,g,'audit')||m.user_id===user)):[]);
    if(t==='pools')return ok(member(user,g)?pools.filter(p=>p.group_id===g):[]);
    if(['invites','events','allocations','payments','pool_views'].includes(t))return ok([]);
   }
   return route.fulfill({status:404,headers});
  });
  const p=await ctx.newPage();p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>d.accept());await p.goto('file://'+path.resolve(__dirname,'index.html'));await p.waitForFunction(()=>!document.querySelector('#cloudLogin').disabled);await p.fill('#cloudEmail',user===A?'dono@example.com':'membro@example.com');await p.fill('#cloudPassword','synthetic-test-only');await p.click('#cloudLogin');await p.waitForFunction(()=>document.querySelector('#mgGroupName').textContent==='Mega dos Amigos (teste)');return p
 }
 const wait=(p,txt)=>p.waitForFunction(t=>document.querySelector('#pgStatus').textContent.includes(t),txt);
 const a=await login(A),b=await login(B,390);
 // 7.3 — group workspace, responsive tabs and icons.
 assert.equal(await a.locator('#mgPoolCount').textContent(),'1');
 assert.equal(await a.locator('#mgGameCount').textContent(),'1');
 assert.equal(await a.locator('#mgCreateCard').evaluate(e=>e.open),false);
 assert.equal(await a.locator('[data-mg-tab]:not([hidden])').count(),5);
 assert.equal(await b.locator('[data-mg-tab]:not([hidden])').count(),2);
 await b.evaluate(()=>mgUiSelect('members'));assert.equal(await b.locator('#mgTabPools').getAttribute('aria-selected'),'true');
 assert.ok(await b.locator('#mgManageMembers').isHidden());
 await a.locator('#mgTabMembers').click();
 assert.ok(await a.locator('#mgManageMembers').isVisible());assert.ok(await a.locator('#mgPanePools').isHidden());
 assert.ok(await a.locator('#mgTabMembers svg').isVisible());assert.ok(await a.locator('#mgMakeEmailInvite svg').isVisible());
 await a.evaluate(()=>window.scrollTo(0,0));await a.screenshot({path:'/tmp/mega73-members.png'});
 await a.locator('#mgTabMembers').press('ArrowRight');assert.equal(await a.locator('#mgTabPublish').getAttribute('aria-selected'),'true');assert.ok(await a.locator('#mgPublishPanel').isVisible());
 await a.screenshot({path:'/tmp/mega73-publish.png'});
 await a.click('#mgTabAudit');assert.ok(await a.locator('#mgAuditPanel').isVisible());
 await a.click('#mgTabPools');assert.ok(await a.locator('#mgPanePools').isVisible());await a.evaluate(()=>window.scrollTo(0,0));await a.screenshot({path:'/tmp/mega73-pools.png'});
 await a.setViewportSize({width:390,height:844});await a.click('#mgTabMembers');await a.evaluate(()=>window.scrollTo(0,0));
 assert.ok(await a.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));await a.screenshot({path:'/tmp/mega73-mobile.png'});
 await a.setViewportSize({width:1440,height:900});await a.click('#mgTabPools');
 // 7.2 — navigation search, restricted account, keyboard and no overflow.
 assert.ok(await a.locator('#modernNavFilter').isVisible());await a.fill('#modernNavFilter','administracao');
 assert.ok(await a.locator('[data-page=access]').isVisible());assert.ok(await a.locator('[data-page=generator]').isHidden());
 await a.locator('#modernNavFilter').press('Enter');await wait(a,'carregados');assert.equal(await a.locator('#modernNavFilter').inputValue(),'');
 assert.equal(await a.locator('[data-page=access]').getAttribute('aria-current'),'page');
 await a.fill('#modernNavFilter','inexistente');assert.ok(await a.locator('#modernNoResults').isVisible());await a.click('#modernSearchClear');assert.ok(await a.locator('#modernNoResults').isHidden());
 await b.click('#modernMenuToggle');assert.equal(await b.locator('#modernMenuToggle').getAttribute('aria-expanded'),'true');
 assert.ok(await b.locator('[data-page=multigroup]').isVisible());assert.ok(await b.locator('[data-page=access]').isHidden());assert.ok(await b.locator('#modernNavFilter').isHidden());
 await b.keyboard.press('Escape');assert.equal(await b.locator('#modernMenuToggle').getAttribute('aria-expanded'),'false');
 await a.locator('[data-page=overview]').click();await a.screenshot({path:'/tmp/mega72-dashboard.png'});

 assert.ok(await a.locator('[data-page=access]').isVisible());assert.ok(await b.locator('[data-page=access]').isHidden());await b.evaluate(()=>setPage('access'));assert.ok(await b.locator('#multigroup').evaluate(x=>x.classList.contains('active')));
 await a.locator('[data-page=access]').click();await wait(a,'carregados');assert.equal(await a.locator('#pgRoleList button').count(),3);
 await a.screenshot({path:'/tmp/mega71-perfis.png'});
 await a.click('#pgNew');await a.fill('#pgName','Financeiro teste');await a.check('[data-pg-action=finance]');await a.check('[data-pg-menu=dashboard]');await a.click('#pgSave');await wait(a,'Grupo de permissões salvo');
 const f=profiles.find(x=>x.name==='Financeiro teste');assert.ok(f);assert.equal(await a.locator('#pgRoleList button').count(),4);
 await a.click('#pgTabUsers');await a.selectOption('#pgUser',B);await a.selectOption('#pgAssignRole',f.id);await a.click('#pgAssign');await wait(a,'atribuído');assert.equal(member(B,G).permission_group_id,f.id);
 await a.selectOption('#pgUser',C);await a.selectOption('#pgAssignRole',f.id);await a.click('#pgAssign');await wait(a,'atribuído');assert.equal(member(C,G).permission_group_id,f.id);
 await a.screenshot({path:'/tmp/mega71-usuarios.png'});
 await b.click('#mgRefresh');await b.waitForFunction(()=>!document.querySelector('[data-page=dashboard]').hidden);await b.locator('#mgAllocSave').waitFor({state:'visible'});assert.ok(await b.locator('[data-page=access]').isHidden());
 await a.click('#pgTabRoles');await a.locator('[data-pg-role="'+f.id+'"]').click();assert.ok(await a.locator('#pgDelete').isDisabled());assert.match(await a.locator('#pgEditorMeta').textContent(),/2 integrante/);await a.uncheck('[data-pg-action=finance]');await a.uncheck('[data-pg-menu=dashboard]');await a.check('[data-pg-action=ack]');await a.check('[data-pg-menu=history]');await a.click('#pgSave');await wait(a,'Acesso atualizado para 2');assert.deepEqual(member(B,G).permissions,['ack']);assert.deepEqual(member(C,G).menus,['history']);
 await b.click('#mgRefresh');await b.waitForFunction(()=>document.querySelector('[data-page=dashboard]').hidden&&!document.querySelector('[data-page=history]').hidden);await b.locator('#mgAllocSave').waitFor({state:'detached'});
 await a.selectOption('#pgGroup',H);await wait(a,'carregados');assert.equal(await a.locator('#pgRoleList button').count(),3);assert.ok(!await a.locator('#pgRoleList').textContent().then(x=>x.includes('Financeiro teste')));
 await a.selectOption('#pgGroup',G);await wait(a,'carregados');await a.click('#pgTabUsers');await a.selectOption('#pgUser',B);await a.selectOption('#pgAssignRole',profiles[0].id);await a.click('#pgAssign');await wait(a,'atribuído');await a.selectOption('#pgUser',C);await a.selectOption('#pgAssignRole',profiles[0].id);await a.click('#pgAssign');await wait(a,'atribuído');
 await a.click('#pgTabRoles');await a.locator('[data-pg-role="'+f.id+'"]').click();assert.ok(await a.locator('#pgDelete').isEnabled());await a.click('#pgDelete');await wait(a,'excluído');assert.equal(profiles.filter(x=>x.group_id===G).length,3);
 await a.setViewportSize({width:390,height:844});await a.click('#modernMenuToggle');assert.ok(await a.locator('#modernNavFilter').isVisible());await a.fill('#modernNavFilter','acessos');assert.ok(await a.locator('[data-page=access]').isVisible());await a.screenshot({path:'/tmp/mega72-menu-mobile.png'});await a.locator('[data-page=access]').click();assert.equal(await a.locator('#modernMenuToggle').getAttribute('aria-expanded'),'false');await wait(a,'carregados');assert.ok(await a.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));await a.screenshot({path:'/tmp/mega71-mobile.png'});await a.click('#pgTabUsers');assert.ok(await a.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));await a.selectOption('#pgUser',B);await a.click('#pgRevoke');await wait(a,'Acesso revogado');assert.equal(member(B,G),undefined);
 await a.click('#cloudLogout');assert.ok(await a.locator('#loginGate').isVisible());assert.equal(await a.locator('#pgRoleList').textContent(),'');assert.equal(await a.locator('#pgUserRows').textContent(),'');assert.deepEqual(errors,[]);
 await br.close();console.log('OK 7.1 desktop/celular: painel exclusivo, criação, edição, atribuição a dois membros, propagação, isolamento, exclusão sem uso, revogação e limpeza no logout.')
})().catch(e=>{console.error(e);process.exit(1)})
