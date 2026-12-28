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
 const P='dddddddd-dddd-4ddd-8ddd-dddddddddddd',N='eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',pools=[{group_id:G,id:P,name:'Bolão antigo',kind:'virada',target:2026,games:[[1,2,3,4,5,6]],created_at:'2026-12-27T10:00:00Z',deleting_at:null},{group_id:G,id:N,name:'Bolão novo',kind:'virada',target:2026,games:[[2,3,4,5,6,7]],created_at:'2026-12-28T10:00:00Z',deleting_at:null}];
 const pPath=G+'/'+P+'/'+B+'/11111111-1111-4111-8111-111111111111',nPath=G+'/'+N+'/'+B+'/22222222-2222-4222-8222-222222222222';
 const files=[pPath,nPath],deletionEvents=[];let failure=true,oldPayment=true;const stats=id=>({id,name:pools.find(p=>p.id===id).name,games:1,deleting:!!pools.find(p=>p.id===id).deleting_at,allocations:1,payments:1,confirmed:1,uploading:0,views:1,files:files.filter(f=>f.startsWith(G+'/'+id+'/')).length,revision:'mock'});
 
 let num=10;const central=[],logs=[];
 async function login(user,width=1440){
  const ctx=await br.newContext({viewport:{width,height:900}});await ctx.route('https://*.supabase.co/**',async route=>{
   const r=route.request(),url=new URL(r.url()),method=r.method(),headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,OPTIONS'};
   const ok=json=>route.fulfill({status:200,headers,json}),empty=()=>route.fulfill({status:204,headers}),bad=()=>route.fulfill({status:400,headers,json:{code:'P0001',message:'Acesso negado'}});
   if(method==='OPTIONS')return empty();
   if(url.pathname.includes('/auth/v1/token'))return ok({access_token:user,user:{id:user,email:user===A?'dono@example.com':'membro@example.com'}});
   if(url.pathname==='/auth/v1/logout')return empty();
   if(url.pathname==='/rest/v1/rpc/lab75_can_edit_results')return ok(user===A);
   if(url.pathname==='/rest/v1/lab75_results')return ok(central);
   if(url.pathname==='/rest/v1/lab75_result_audit')return ok(user===A?logs:[]);
   if(url.pathname==='/rest/v1/rpc/lab75_save_result'){
    if(user!==A)return bad();const d=r.postDataJSON();const old=central.find(x=>x.contest===d.p_contest);assert.equal(d.p_revision,old?.revision||0);
    const row={contest:d.p_contest,draw_date:d.p_date,nums:d.p_nums,virada_year:d.p_virada_year,rates:d.p_rates,source:d.p_source,revision:d.p_revision+1,updated_at:new Date().toISOString()};if(old)central.splice(central.indexOf(old),1);central.push(row);logs.unshift({contest:row.contest,revision:row.revision,previous:old,current_data:row,reason:d.p_reason||'Publicação inicial',created_at:row.updated_at});return ok(row);
   }
   if(url.pathname==='/storage/v1/object/lab7-pix-private'&&method==='DELETE'){assert.equal(user,A);const paths=r.postDataJSON().prefixes;assert.deepEqual(paths,[pPath]);if(failure){failure=false;return route.fulfill({status:503,headers,json:{message:'simulated outage'}});}files.splice(files.indexOf(pPath),1);return ok([]);}
   if(url.pathname.startsWith('/rest/v1/rpc/lab7_')){
    const a=url.pathname.split('lab7_')[1],b=r.postDataJSON();
    if(a.startsWith('pool_delete_')){
      const p=pools.find(p=>p.id===b.p_pool);if(!p||!own(user,p.group_id))return bad();
      if(a==='pool_delete_preview')return ok(stats(p.id));
      if(a==='pool_delete_begin'){assert.equal(b.p_confirmation,'EXCLUIR');assert.equal(b.p_pool,P);if(!p.deleting_at)assert.deepEqual(b.p_expected,stats(P));p.deleting_at='2026-12-28T19:00:00Z';return empty();}
      if(a==='pool_delete_files'){assert.ok(p.deleting_at);return ok(files.filter(f=>f.startsWith(G+'/'+P+'/')));}
      if(a==='pool_delete_finish'){assert.ok(p.deleting_at);assert.ok(!files.includes(pPath));pools.splice(pools.indexOf(p),1);oldPayment=false;deletionEvents.push(P);return empty();}
    }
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
    if(t==='pools')return ok(member(user,g)?pools.filter(p=>p.group_id===g&&(!p.deleting_at||own(user,g))):[]);
    if(['invites','events','allocations','payments','pool_views'].includes(t))return ok([]);
   }
   return route.fulfill({status:404,headers});
  });
  const p=await ctx.newPage();p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>d.accept());await p.goto('file://'+path.resolve(__dirname,'index.html'));await p.waitForFunction(()=>!document.querySelector('#cloudLogin').disabled);await p.fill('#cloudEmail',user===A?'dono@example.com':'membro@example.com');await p.fill('#cloudPassword','synthetic-test-only');await p.click('#cloudLogin');await p.waitForFunction(()=>document.querySelector('#mgGroupName').textContent==='Mega dos Amigos (teste)');return p
 }
 const wait=(p,txt)=>p.waitForFunction(t=>document.querySelector('#pgStatus').textContent.includes(t),txt);
 const a=await login(A),b=await login(B,390);



 await a.waitForFunction(()=>document.querySelector('#mgPoolDetail').textContent.includes('Bolão antigo'));
 assert.ok(await b.locator('#mgDeletePool').count()===0);
 await a.locator('#mgDeletePool').click();await a.locator('#mgDeleteDialog').waitFor({state:'visible'});
 assert.match(await a.locator('#mgDeletePoolName').innerText(),/Bolão antigo/);
 assert.ok(await a.locator('#mgDeleteConfirm').isDisabled());
 await a.fill('#mgDeleteText','ERRADO');assert.ok(await a.locator('#mgDeleteConfirm').isDisabled());
 await a.fill('#mgDeleteText','EXCLUIR');await a.screenshot({path:'/tmp/mega751-delete-desktop.png'});
 await a.click('#mgDeleteCancel');assert.equal(files.length,2);assert.equal(pools.length,2);
 await a.click('#mgDeletePool');await a.fill('#mgDeleteText','EXCLUIR');await a.click('#mgDeleteConfirm');
 await a.waitForFunction(()=>document.querySelector('#mgStatus').textContent.includes('Exclusão não concluída'));
 assert.equal(files.length,2);assert.ok(oldPayment);assert.ok(await a.locator('#mgDeletePool').innerText().then(t=>t.includes('Retomar')));
 await b.click('#mgRefreshPool');await b.waitForFunction(()=>document.querySelector('#mgPoolDetail').textContent.includes('Bolão novo'));
 assert.equal(await b.locator('#mgPool option').count(),2);
 await a.click('#mgDeletePool');await a.fill('#mgDeleteText','EXCLUIR');await a.setViewportSize({width:390,height:844});await a.screenshot({path:'/tmp/mega751-delete-mobile.png'});
 assert.ok(await a.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
 await a.click('#mgDeleteConfirm');await a.waitForFunction(()=>document.querySelector('#mgStatus').textContent.includes('Bolão excluído definitivamente'));
 assert.equal(pools.length,1);assert.equal(pools[0].id,N);assert.deepEqual(files,[nPath]);assert.equal(oldPayment,false);assert.deepEqual(deletionEvents,[P]);
 assert.equal(await a.locator('#mgPool').inputValue(),N);
 assert.deepEqual(errors,[]);await br.close();console.log('OK 7.5.1: confirmação por texto, cancelamento não destrutivo, falha/retomada do Storage, seleção do novo bolão e acesso do integrante.');
})().catch(e=>{console.error(e);process.exit(1)});
