const {chromium}=require('playwright'),assert=require('node:assert/strict'),path=require('node:path');
(async()=>{
 const br=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,headless:true,args:['--no-sandbox']});
 const A='11111111-1111-4111-8111-111111111111',B='22222222-2222-4222-8222-222222222222',C='33333333-3333-4333-8333-333333333333',G='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',H='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
 const profileId=n=>'cccccccc-cccc-4ccc-8ccc-'+String(n).padStart(12,'0');
 const groups=[{id:G,name:'Mega dos Amigos (teste)',owner_id:A},{id:H,name:'Outro grupo (teste)',owner_id:C}];
 const profiles=groups.flatMap((g,i)=>[{id:profileId(1+3*i),group_id:g.id,name:'User',builtin_key:'user',permissions:[],menus:[],revision:1},{id:profileId(2+3*i),group_id:g.id,name:'Power User',builtin_key:'power',permissions:['receipt','ack'],menus:[],revision:1},{id:profileId(3+3*i),group_id:g.id,name:'Admin',builtin_key:'admin',permissions:['members','publish','finance','audit','receipt','ack'],menus:['generator','mygames'],revision:1}]);
 const members=[{group_id:G,user_id:A,nickname:'Dono',active:true,access_role:'viewer',permissions:[],menus:[]},{group_id:G,user_id:B,nickname:'Branco (teste)',active:true,permission_group_id:profiles[0].id,access_role:'viewer',permissions:[],menus:[]},{group_id:G,user_id:C,nickname:'Outro integrante',active:true,permission_group_id:profiles[0].id,access_role:'viewer',permissions:[],menus:[]},{group_id:H,user_id:C,nickname:'Dono C',active:true,access_role:'viewer',permissions:[],menus:[]}];
 const errors=[],own=(u,g)=>groups.some(x=>x.id===g&&x.owner_id===u),member=(u,g)=>members.find(x=>x.group_id===g&&x.user_id===u&&x.active);
 const apply=(m,r)=>{m.permission_group_id=r.id;m.access_role=r.permissions.length||r.menus.length?'administrator':'viewer';m.permissions=[...r.permissions];m.menus=[...r.menus]};
 const can=(u,g,k)=>own(u,g)||member(u,g)?.permissions.includes(k);
 const R='99999999-9999-4999-8999-999999999999',Q='77777777-7777-4777-8777-777777777777',P='dddddddd-dddd-4ddd-8ddd-dddddddddddd',N='eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',E='ffffffff-ffff-4fff-8fff-ffffffffffff';
 const pools=[{group_id:G,id:P,source_record_id:R,name:'Bolão teste',kind:'all',target:9999,games:[[1,2,3,4,5,6],[1,2,3,4,5,7,8]],reference_price_cents:null},{group_id:H,id:N,name:'Bolão de outro grupo',kind:'virada',target:2026,games:[[2,3,4,5,6,7]],reference_price_cents:600}];
 pools.push({group_id:G,id:Q,name:'Edição futura (teste)',kind:'virada',target:2199,games:[[1,2,3,4,5,6]],reference_price_cents:600});
 const awards=[],expenseRows=[],uploaded=[];let awardCalls=0,onlineCalls=0,onlineMismatch=false,migrationAvailable=true;const two={user_id:B,nickname:'Branco (teste)',active:true,shares:2,due:10000,confirmed:5000,submitted:2000};
 const summary=(user,g,pool)=>{
  const arr=pools.filter(p=>p.group_id===g).map(p=>{const combinations=p.games.reduce((sum,g)=>sum+[1,7,28,84,210,462,924,1716,3003,5005,8008,12376,18564,27132,38760][g.length-6],0),expenses=expenseRows.filter(e=>e.pool_id===p.id&&!e.voided_at);return {...p,games:p.games.length,combinations,estimated_cost:p.reference_price_cents===null?null:combinations*p.reference_price_cents,shares:p.id===P?3:1,due:p.id===P?10000:3000,confirmed:p.id===P?5000:3000,submitted:p.id===P?2000:0,allocated_members:1,paid_members:p.id===P?0:1,expenses:expenses.reduce((n,e)=>n+e.amount_cents,0),expense_count:expenses.length,expense_proof_count:expenses.filter(e=>e.proof_state==='stored').length}});
  const sum=k=>arr.reduce((n,p)=>n+(p[k]||0),0);
  return {can_finance:own(user,g),group:{pools:arr.length,games:sum('games'),combinations:sum('combinations'),due:sum('due'),confirmed:sum('confirmed'),submitted:sum('submitted'),expenses:sum('expenses'),known_estimated_cost:sum('estimated_cost'),missing_price:arr.filter(p=>p.reference_price_cents==null).length,active_members:2},pools:arr,my:user===B&&pool===P?{shares:2,due:10000,confirmed:5000,submitted:2000}:null,expense_list:expenseRows.filter(e=>e.pool_id===pool&&!e.voided_at).map(({proof_path,proof_mime,...rest})=>rest),participants:own(user,g)&&pool===P?[two]:[]};
 };
 
 let num=10;const central=[{contest:9999,draw_date:'2025-12-01',nums:[1,2,3,4,5,6],virada_year:null,rates:[100,200,10000],source:'caixa',revision:1,updated_at:'2025-12-02T00:00:00Z'}],logs=[];
 async function login(user,width=1440){
  const ctx=await br.newContext({viewport:{width,height:900}});await ctx.route('https://servicebus2.caixa.gov.br/**',async route=>{
   onlineCalls++;
   assert.match(route.request().url(),/megasena\/9999$/);
   assert.equal(route.request().headers().authorization,undefined);
   return route.fulfill({status:200,headers:{'access-control-allow-origin':'*'},json:{numero:9999,tipoJogo:'MEGA_SENA',dataApuracao:'01/12/2025',listaDezenas:onlineMismatch?['01','02','03','04','05','09']:['01','02','03','04','05','06'],indicadorConcursoEspecial:0,listaRateioPremio:[{faixa:3,valorPremio:1},{faixa:2,valorPremio:2},{faixa:1,valorPremio:100}],valorEstimadoProximoConcurso:99999999999}});
  });await ctx.route('https://*.supabase.co/**',async route=>{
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
   if(url.pathname.startsWith('/storage/v1/object/lab7-pix-private/')&&method==='POST'){assert.equal(user,A);uploaded.push(url.pathname);return ok({});}
   if(url.pathname.startsWith('/rest/v1/rpc/lab763_')){
    const action=url.pathname.split('lab763_')[1],d=r.postDataJSON(),p=pools.find(p=>p.id===d.p_pool);
    if(!p||!member(user,p.group_id))return bad();
    if(action==='award_summary'){
     if(!migrationAvailable)return route.fulfill({status:404,headers,json:{code:'PGRST202',message:'Function not available'}});
     const entries=awards.filter(e=>e.pool_id===p.id),received=entries.filter(e=>e.kind==='received').reduce((s,e)=>s+e.amount_cents,0),distributed=entries.filter(e=>e.kind==='distributed').reduce((s,e)=>s+e.amount_cents,0);
     const roster=[{user_id:A,nickname:'Dono',shares:1,due:Math.floor(received/3),paid:entries.filter(e=>e.user_id===A).reduce((s,e)=>s+e.amount_cents,0)},{user_id:B,nickname:'Branco',shares:2,due:Math.floor(received*2/3),paid:entries.filter(e=>e.user_id===B).reduce((s,e)=>s+e.amount_cents,0)}];
     return ok({account:received?{contest:9999,draw_date:'2025-12-01',result_revision:1}:null,received,distributed,total_shares:received?3:0,my:received?roster.find(x=>x.user_id===user):null,participants:user===A&&received?roster:[],entries:user===A?entries:entries.filter(e=>e.user_id===user),can_finance:user===A});
    }
    if(action==='create_entry'){assert.equal(user,A);awardCalls++;const id=awardCalls===1?E:'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';awards.push({id,pool_id:p.id,kind:d.p_kind,user_id:d.p_user,amount_cents:d.p_amount,entry_date:d.p_date,proof_state:'none'});return ok({id,path:null})}
    return bad();
   }
   if(url.pathname.startsWith('/rest/v1/rpc/lab76_')){
    const a=url.pathname.split('lab76_')[1],b=r.postDataJSON(),p=pools.find(p=>p.id===b.p_pool);
    if(a==='transparency'){if(!member(user,b.p_group)||b.p_pool&&p?.group_id!==b.p_group)return bad();return ok(summary(user,b.p_group,b.p_pool));}
    if(a==='expenses_private'){if(!p||!own(user,p.group_id))return bad();return ok(expenseRows.filter(e=>e.pool_id===p.id));}
    if(a==='set_price'){assert.ok(p&&own(user,p.group_id));p.reference_price_cents=b.p_cents;return empty();}
    if(a==='create_expense'){assert.ok(p&&own(user,p.group_id));const row={id:E,pool_id:b.p_pool,category:b.p_category,description:b.p_description,expense_date:b.p_date,amount_cents:b.p_amount,proof_state:b.p_mime?'uploading':'none',proof_mime:b.p_mime,proof_path:b.p_mime?G+'/'+P+'/expenses/'+E:null};expenseRows.push(row);return ok({id:E,path:row.proof_path});}
    if(a==='finalize_expense_proof'){assert.equal(user,A);assert.equal(b.p_expense,E);assert.ok(uploaded.length);expenseRows[0].proof_state='stored';return empty();}
    if(a==='void_expense'){assert.equal(user,A);expenseRows[0].voided_at='2026-12-28T19:00:00Z';expenseRows[0].void_reason=b.p_reason;return empty();}
    return bad();
   }
   if(url.pathname.startsWith('/rest/v1/rpc/lab7_')){
    const a=url.pathname.split('lab7_')[1],b=r.postDataJSON();
    if(a==='can_create_group')return ok(user===A);
    if(a==='claim_email_invites')return ok([]);
    if(a==='create_pool'||a==='publish_saved'){
     if(!can(user,b.p_group,'publish'))return bad();
     const existing=pools.find(p=>p.group_id===b.p_group&&b.p_record&&p.source_record_id===b.p_record);
     if(existing)return ok(existing.id);
     pools.push({id:Q,group_id:b.p_group,name:b.p_name,kind:b.p_kind,target:b.p_target,games:b.p_games,reference_price_cents:null,source_record_id:b.p_record||null});return ok(Q);
    }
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

 const a=await login(A),b=await login(B,390);
 await a.evaluate(({id})=>{records.push({id,name:'Bolão teste',kind:'all',target:9999,games:[[1,2,3,4,5,6],[1,2,3,4,5,7,8]],price:7.5})},{id:R});
 await a.click('#mgTabTransparency');await a.waitForFunction(()=>document.querySelector('#tpStatus').textContent.includes('Dados sincronizados'));if(await a.locator('#tpPool').inputValue()!==P)await a.selectOption('#tpPool',P);await a.waitForFunction(()=>document.querySelector('#awOfficial').textContent.includes('Apuração matemática'));
 await a.locator('.tp-heading').filter({hasText:'Rateio da premiação'}).locator('.mg-section-icon svg[data-ui-icon="calculator"]').waitFor({state:'visible'});
 assert.equal(await a.locator('.tp-heading').filter({hasText:'Rateio da premiação'}).locator('h3 svg').count(),0);
 assert.match(await a.locator('#awOfficial').innerText(),/Resultado oficial consultado online/);
 assert.match(await a.locator('#awOfficial').innerText(),/R\$\s*109,00/); // one sena 100 + two quinas 4 + five quadras 5
 assert.ok(!(await a.locator('#awOfficial').innerText()).includes('99999999999'));
 assert.equal(await a.locator('#awAmount').inputValue(),'');assert.equal(awardCalls,0);
 assert.match(await a.locator('#tpCostTable').innerText(),/Estimativa provisória/);assert.match(await a.locator('#tpCostTable').innerText(),/52,50/);
 assert.ok(await a.locator('#awAdmin').isVisible());
 await a.fill('#awAmount','100,01');await a.fill('#awDate','2025-12-02');await a.click('#awSave');await a.waitForFunction(()=>document.querySelector('#awStatus').textContent.includes('Movimentação efetiva registrada'));
 assert.equal(awardCalls,1);assert.equal(awards[0].amount_cents,10001);assert.match(await a.locator('#awLedger').innerText(),/100,01/);
 await a.selectOption('#awKind','distributed');await a.selectOption('#awMember',B);await a.fill('#awAmount','60,00');await a.fill('#awDate','2025-12-03');await a.click('#awSave');await a.waitForFunction(()=>document.querySelector('#awStatus').textContent.includes('Movimentação efetiva registrada'));
 assert.equal(awardCalls,2);assert.equal(awards[1].amount_cents,6000);
 await b.click('#mgTabTransparency');await b.waitForFunction(()=>document.querySelector('#tpStatus').textContent.includes('Dados sincronizados'));if(await b.locator('#tpPool').inputValue()!==P)await b.selectOption('#tpPool',P);await b.waitForFunction(()=>document.querySelector('#awMine').textContent.includes('66,67'));
 assert.ok(await b.locator('#awAdmin').isHidden());assert.match(await b.locator('#awMine').innerText(),/66,67/);assert.match(await b.locator('#awMine').innerText(),/6,67/);assert.match(await b.locator('#awEntries').innerText(),/60,00/);assert.equal(await b.locator('#awEntries').getByText('Prêmio recebido').count(),0);
 assert.ok(await b.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));
 const before=onlineCalls;
 await a.selectOption('#tpPool',Q);await a.waitForFunction(()=>document.querySelector('#awOfficial').textContent.includes('Aguardando a realização'));
 assert.equal(onlineCalls,before);assert.ok(await a.locator('#awAdmin').isHidden());
 await a.selectOption('#tpPool',P);await a.waitForFunction(()=>document.querySelector('#awOfficial').textContent.includes('Apuração matemática'));
 onlineMismatch=true;await a.click('#awRefresh');await a.waitForFunction(()=>document.querySelector('#awOfficial').textContent.includes('diverge'));
 assert.equal(await a.locator('#awOfficial').getByText('Apuração matemática').count(),0);
 onlineMismatch=false;migrationAvailable=false;await a.click('#awRefresh');await a.waitForFunction(()=>document.querySelector('#awOfficial').textContent.includes('Apuração matemática')&&document.querySelector('#awStatus').textContent.includes('migração 7.6.3'));
 assert.ok(await a.locator('#awAdmin').isHidden());assert.equal(awardCalls,2);
 await b.selectOption('#tpPool',Q);await b.waitForFunction(()=>document.querySelector('#awOfficial').textContent.includes('Aguardando a realização'));
 await b.locator('.tp-card').filter({hasText:'Rateio da premiação'}).screenshot({path:'/tmp/mega763-rateio.png'});
 assert.deepEqual(errors,[]);await br.close();console.log('OK 7.6.3: consulta exata, sem prêmio futuro, divergência, custo provisório, recebimento e distribuição declarados, cotas e acesso individual.');
})().catch(e=>{console.error(e);process.exit(1)});
