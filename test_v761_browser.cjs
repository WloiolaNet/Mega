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

 const a=await login(A);
 await a.evaluate(()=>setPage('generator'));
 await a.selectOption('#baseType','virada');await a.fill('#count','10');await a.selectOption('#gameSize','10');await a.click('#generateBtn');
 assert.equal(await a.locator('#hcPortfolio [data-hc-game]').count(),10);
 assert.match(await a.locator('#hcPortfolio').innerText(),/Exibindo 1–10 de 10 jogos/);
 const summary=await a.evaluate(()=>hcSummary.map(x=>({g:x.g,counts:x.counts,max:x.max,best:x.best.contest,common:x.common})));
 const expected=await a.evaluate(()=>games.map(g=>{const detail=Lab.compare(g,chosen()),counts=Array(7).fill(0);detail.forEach(r=>counts[r.hits]++);return {g,counts,max:detail[0].hits,best:detail[0].contest,common:detail[0].common}}));
 assert.deepEqual(summary,expected);
 await a.locator('[data-hc-select="9"]').click();assert.equal(await a.locator('#checkGameSelect').inputValue(),'9');
 assert.equal(await a.locator('#checkNumbers').inputValue(),summary[9].g.map(n=>String(n).padStart(2,'0')).join(' '));assert.match(await a.locator('#checkResult').innerText(),/Jogo 10/);
 await a.selectOption('#checkGameSelect','2');assert.match(await a.locator('#checkResult').innerText(),/Jogo 03/);
 await a.fill('#checkNumbers','01 02 03 04 05 06');await a.click('#checkBtn');assert.equal(await a.locator('#checkGameSelect').inputValue(),'manual');assert.match(await a.locator('#checkResult').innerText(),/Palpite manual/);
 await a.locator('#historicalCheck').screenshot({path:'/tmp/mega761-desktop.png'});
 await a.setViewportSize({width:390,height:844});assert.ok(await a.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));await a.locator('#historicalCheck').screenshot({path:'/tmp/mega761-mobile.png'});
 await a.setViewportSize({width:1440,height:900});await a.fill('#count','25');await a.selectOption('#gameSize','6');await a.click('#generateBtn');assert.equal(await a.locator('#hcPortfolio [data-hc-game]').count(),20);
 await a.click('#hcNext');assert.equal(await a.locator('#hcPortfolio [data-hc-game]').count(),5);await a.locator('[data-hc-select="24"]').click();assert.match(await a.locator('#checkResult').innerText(),/Jogo 25/);
 await a.selectOption('#window','5');assert.match(await a.locator('#hcPortfolio').innerText(),/Gere uma carteira/);assert.equal(await a.locator('#checkNumbers').inputValue(),'');
 await a.selectOption('#baseType','all');await a.fill('#count','200');await a.click('#generateBtn');assert.match(await a.locator('#hcPortfolio').innerText(),/Exibindo 1–20 de 200 jogos/);
 assert.equal(await a.evaluate(()=>hcSummary.length),200);
 assert.deepEqual(errors,[]);await br.close();console.log('OK 7.6.1: dez jogos completos, detalhe correto, manual, paginação, limpeza, 200 jogos e layout celular.')
})().catch(e=>{console.error(e);process.exit(1)});
