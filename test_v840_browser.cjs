const {chromium}=require('playwright'),assert=require('node:assert/strict'),path=require('node:path'),release=require('./package.json').version;
(async()=>{
 const br=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,headless:true,args:['--no-sandbox']});
 const A='11111111-1111-4111-8111-111111111111',B='22222222-2222-4222-8222-222222222222',C='33333333-3333-4333-8333-333333333333',G='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',H='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
 const profileId=n=>'cccccccc-cccc-4ccc-8ccc-'+String(n).padStart(12,'0');
 const groups=[{id:G,name:'Mega dos Amigos (teste)',owner_id:A},{id:H,name:'Outro grupo (teste)',owner_id:C}];
 const profiles=groups.flatMap((g,i)=>[{id:profileId(1+3*i),group_id:g.id,name:'User',builtin_key:'user',permissions:[],menus:[],revision:1},{id:profileId(2+3*i),group_id:g.id,name:'Power User',builtin_key:'power',permissions:['receipt','ack'],menus:[],revision:1},{id:profileId(3+3*i),group_id:g.id,name:'Admin',builtin_key:'admin',permissions:['members','publish','finance','audit','receipt','ack'],menus:['generator','mygames'],revision:1}]);
 const members=[{group_id:G,user_id:A,nickname:'Dono',active:true,access_role:'viewer',permissions:[],menus:[]},{group_id:G,user_id:B,nickname:'Branco (teste)',active:true,permission_group_id:profiles[0].id,access_role:'viewer',permissions:[],menus:[]},{group_id:G,user_id:C,nickname:'Outro integrante',active:true,permission_group_id:profiles[0].id,access_role:'viewer',permissions:[],menus:[]},{group_id:H,user_id:C,nickname:'Dono C',active:true,access_role:'viewer',permissions:[],menus:[]}];
 const notices=[{id:profileId(901),user_id:A,group_id:G,kind:'receipt_submitted',pool_id:null,created_at:'2026-12-29T10:00:00Z',seen_at:null},{id:profileId(902),user_id:B,group_id:G,kind:'allocation_changed',pool_id:null,created_at:'2026-12-29T10:01:00Z',seen_at:null}];
 const access84=new Set(),backups84=[],secTime='2026-12-29T10:15:00Z';let secAvailable=true;
 const errors=[],own=(u,g)=>groups.some(x=>x.id===g&&x.owner_id===u),member=(u,g)=>members.find(x=>x.group_id===g&&x.user_id===u&&x.active);
 const apply=(m,r)=>{m.permission_group_id=r.id;m.access_role=r.permissions.length||r.menus.length?'administrator':'viewer';m.permissions=[...r.permissions];m.menus=[...r.menus]};
 const can=(u,g,k)=>own(u,g)||member(u,g)?.permissions.includes(k);
 const R='99999999-9999-4999-8999-999999999999',Q='77777777-7777-4777-8777-777777777777',P='dddddddd-dddd-4ddd-8ddd-dddddddddddd',N='eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',E='ffffffff-ffff-4fff-8fff-ffffffffffff';
 const pools=[{group_id:G,id:P,source_record_id:R,name:'Bolão teste',kind:'all',target:9999,games:[[1,2,3,4,5,6],[1,2,3,4,5,7,8]],reference_price_cents:null},{group_id:H,id:N,name:'Bolão de outro grupo',kind:'virada',target:2026,games:[[2,3,4,5,6,7]],reference_price_cents:600}];
 pools.push({group_id:G,id:Q,name:'Edição futura (teste)',kind:'virada',target:2199,games:[[1,2,3,4,5,6]],reference_price_cents:600});
 for(const p of pools)p.lab81_revision=1;const drafts=[];const NP='cccccccc-cccc-4ccc-8ccc-999999999999';
 const allocations=[{pool_id:P,user_id:A,shares:1,due_cents:5000},{pool_id:P,user_id:B,shares:2,due_cents:10000},{pool_id:Q,user_id:A,shares:3,due_cents:15000}];
 const payments=[{id:profileId(801),pool_id:P,user_id:A,status:'confirmed',amount_cents:5000,created_at:'2026-12-29T10:00:00Z'},{id:profileId(802),pool_id:P,user_id:B,status:'submitted',amount_cents:2000,created_at:'2026-12-29T10:01:00Z'}];
 const paymentPages=[];let paymentFault='';
 let allocationWrites=0;
 const awards=[],expenseRows=[],uploaded=[];let awardCalls=0,onlineCalls=0,onlineMismatch=false,migrationAvailable=true,memberMigration=true,memberDeletes=0;const two={user_id:B,nickname:'Branco (teste)',active:true,shares:2,due:10000,confirmed:5000,submitted:2000};
 const summary=(user,g,pool)=>{
  const arr=pools.filter(p=>p.group_id===g).map(p=>{const combinations=p.games.reduce((sum,g)=>sum+[1,7,28,84,210,462,924,1716,3003,5005,8008,12376,18564,27132,38760][g.length-6],0),expenses=expenseRows.filter(e=>e.pool_id===p.id&&!e.voided_at);return {...p,games:p.games.length,combinations,estimated_cost:p.reference_price_cents===null?null:combinations*p.reference_price_cents,shares:p.id===P?3:1,due:p.id===P?10000:3000,confirmed:p.id===P?5000:3000,submitted:p.id===P?2000:0,allocated_members:1,paid_members:p.id===P?0:1,expenses:expenses.reduce((n,e)=>n+e.amount_cents,0),expense_count:expenses.length,expense_proof_count:expenses.filter(e=>e.proof_state==='stored').length}});
  const second=arr.find(item=>item.id===Q),credits=payments.filter(r=>r.pool_id===Q&&r.status==='confirmed');
  if(second&&credits.length){
   const quota=allocations.find(r=>r.pool_id===Q);
   Object.assign(second,{due:quota.due_cents,shares:quota.shares,confirmed:credits.reduce((n,r)=>n+r.amount_cents,0),paid_members:0});
  }
  const sum=k=>arr.reduce((n,p)=>n+(p[k]||0),0);
  return {can_finance:own(user,g),group:{pools:arr.length,games:sum('games'),combinations:sum('combinations'),due:sum('due'),confirmed:sum('confirmed'),submitted:sum('submitted'),expenses:sum('expenses'),known_estimated_cost:sum('estimated_cost'),missing_price:arr.filter(p=>p.reference_price_cents==null).length,active_members:2},pools:arr,my:user===B&&pool===P?{shares:2,due:10000,confirmed:5000,submitted:2000}:null,expense_list:expenseRows.filter(e=>e.pool_id===pool&&!e.voided_at).map(({proof_path,proof_mime,...rest})=>rest),participants:own(user,g)&&pool===P?[two]:[]};
 };
 
 let recoverySent=0;let provider='gmail',configured=false,testsSent=0,credentialSaves=0,mailLogs=[],emailState='not_configured',inviteRows=[],deliveries={},sendCalls=0; const users=[{id:A,email:'dono@example.com',email_confirmed_at:'2026-01-01',is_admin:true,can_create:true,groups_count:1,owns_count:1},{id:B,email:'membro@example.com',email_confirmed_at:'2026-01-01',is_admin:false,can_create:false,groups_count:1,owns_count:0},{id:C,email:'outro@example.com',email_confirmed_at:'2026-01-01',is_admin:false,can_create:true,groups_count:2,owns_count:1}];let num=10;const central=[{contest:9999,draw_date:'2025-12-01',nums:[1,2,3,4,5,6],virada_year:null,rates:[100,200,10000],source:'caixa',revision:1,updated_at:'2025-12-02T00:00:00Z'}],logs=[];
 async function login(user,width=1440){
  const ctx=await br.newContext({viewport:{width,height:900},serviceWorkers:'block',offline:true});await ctx.route('https://wloiolanet.github.io/Mega/',route=>route.fulfill({path:path.resolve(__dirname,'index.html'),contentType:'text/html'}));await ctx.route('https://api.github.com/repos/WloiolaNet/Mega/actions/workflows/validate.yml/runs?**',async route=>{assert.equal(route.request().headers().authorization,undefined);return route.fulfill({status:200,headers:{'access-control-allow-origin':'*'},json:{workflow_runs:[{run_number:8,status:'completed',conclusion:'failure',updated_at:secTime}]}})});await ctx.route('https://servicebus2.caixa.gov.br/**',async route=>{
   onlineCalls++;
   assert.match(route.request().url(),/megasena\/9999$/);
   assert.equal(route.request().headers().authorization,undefined);
   return route.fulfill({status:200,headers:{'access-control-allow-origin':'*'},json:{numero:9999,tipoJogo:'MEGA_SENA',dataApuracao:'01/12/2025',listaDezenas:onlineMismatch?['01','02','03','04','05','09']:['01','02','03','04','05','06'],indicadorConcursoEspecial:0,listaRateioPremio:[{faixa:3,valorPremio:1},{faixa:2,valorPremio:2},{faixa:1,valorPremio:100}],valorEstimadoProximoConcurso:99999999999}});
  });await ctx.route('https://*.supabase.co/**',async route=>{
   const r=route.request(),url=new URL(r.url()),method=r.method(),headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,OPTIONS'};
   const ok=json=>route.fulfill({status:200,headers,json}),empty=()=>route.fulfill({status:204,headers}),bad=()=>route.fulfill({status:400,headers,json:{code:'P0001',message:'Acesso negado'}});
   if(method==='OPTIONS')return empty();
   if(url.pathname.startsWith('/rest/v1/rpc/lab84_')){
    const fn=url.pathname.split('lab84_')[1],d=r.postDataJSON();
    if(fn==='record_access'){access84.add(user);return ok(true)}
    if(user!==A||!secAvailable)return bad();
    if(fn==='health')return ok({checked_at:secTime,inventory:{accounts:3,groups:2,pools:3,allocations:4,payments:2,expenses:1,files:2},rls:[{name:'Pagamentos',ok:true},{name:'Auditoria',ok:true}],private_bucket:true,storage_rls:true,private_guards:true,backups:backups84,mail:{accepted:2,failed:1,uncertain:0,processing:0,last_accepted:secTime}});
    if(fn==='record_backup'){assert.ok(['database','storage','source','restore'].includes(d.p_kind));if(!backups84.some(x=>x.kind===d.p_kind))backups84.push({kind:d.p_kind,created_at:secTime});return ok(true)}
    if(fn==='history'){const items=d.p_kind==='access'?[...access84].map(u=>({created_at:secTime,account:u===A?'dono@example.com':'membro@example.com',action:'access'})):d.p_kind==='backup'?backups84.map(x=>({created_at:x.created_at,account:'dono@example.com',action:x.kind})):[{created_at:secTime,account:'dono@example.com',action:'acesso_grupos_suspenso',subject:'membro@example.com'}];return ok({total:items.length,items:items.slice(d.p_offset,d.p_offset+25)})}
    return bad();
   }
   if(url.pathname==='/functions/v1/send-group-invite'){assert.equal(user,A);const d=r.postDataJSON();if(d.kind==='status')return ok({status:configured?'configured':'not_configured',provider,gmail_editable:true,gmail_sender:'dono@example.com',gmail_source:credentialSaves?'platform':'none'});if(d.kind==='save_gmail'){assert.equal(d.password,'abcdefghijklmnop');credentialSaves++;configured=true;return ok({status:'saved'})}if(d.kind==='test'){testsSent++;mailLogs.push({created_at:'2026-12-29',kind:'test',recipient_mask:'d***@example.com',provider,status:'accepted'});return ok({status:'accepted'})}if(d.kind==='recovery'){assert.equal(d.target,B);recoverySent++;return ok({status:'accepted'})}if(d.kind==='pool'||d.kind==='receipt')return ok({status:'accepted'});sendCalls++;const code=d.code;if(emailState==='accepted')deliveries[code]='accepted';return ok({status:emailState})}
   if(url.pathname==='/rest/v1/lab81_drafts'){const g=url.searchParams.get('group_id')?.slice(3);return ok(can(user,g,'publish')?drafts.filter(d=>d.group_id===g&&!d.published_at&&!d.discarded_at):[])}
   if(url.pathname.startsWith('/rest/v1/rpc/lab81_')){
     const fn=url.pathname.split('lab81_')[1],d=r.postDataJSON(),g=d.p_group;if(!can(user,g,'publish'))return bad();
     if(fn==='save_draft'){let o=drafts.find(x=>x.id===d.p_id&&x.group_id===g);if(o&&o.revision!==d.p_revision)return bad();if(!o){assert.equal(d.p_revision,0);o={id:d.p_id,group_id:g,revision:0};drafts.push(o)}Object.assign(o,{name:d.p_name,kind:d.p_kind,target:d.p_target,games:d.p_games,reference_price_cents:d.p_price,source_record_id:d.p_source,revision:o.revision+1,updated_at:'2026-12-29T10:00:00Z'});return ok(o)}
     if(fn==='discard_draft'){const o=drafts.find(x=>x.id===d.p_id&&x.group_id===g);assert.ok(o);o.discarded_at='2026-12-29T12:00:00Z';return empty()}
     if(fn==='publish'){const o=drafts.find(x=>x.id===d.p_id&&x.group_id===g);assert.ok(o&&o.revision===d.p_revision);o.published_at='2026-12-29T12:00:00Z';pools.push({id:NP,group_id:g,name:o.name,kind:o.kind,target:o.target,games:o.games,reference_price_cents:o.reference_price_cents,lab81_revision:1});return ok(NP)}
     const p=pools.find(x=>x.id===d.p_pool&&x.group_id===g);assert.ok(p&&p.lab81_revision===d.p_revision);
     if(fn==='rename'){p.name=d.p_name;p.lab81_revision++;return empty()}
     if(fn==='transition'){assert.ok(own(user,g));if(d.p_action==='close'){p.lab81_closed_at='2026-12-29T12:00:00Z';p.lab81_result_contest=p.target;p.lab81_result_revision=1}else if(d.p_action==='archive')p.lab81_archived_at='2026-12-29T12:00:00Z';else if(d.p_action==='restore')p.lab81_archived_at=null;else if(d.p_action==='reopen')p.lab81_closed_at=null;p.lab81_revision++;return empty()}
     return bad()
   }
   if(url.pathname==='/rest/v1/rpc/lab86_inbox')return ok({items:[],total:0,unread:0});
   if(url.pathname.startsWith('/rest/v1/rpc/lab82_')){
    const fn=url.pathname.split('lab82_')[1],d=r.postDataJSON(),g=d.p_group;
    const mine=notices.filter(n=>n.user_id===user&&member(user,n.group_id));
    const scoped=mine.filter(n=>!g||n.group_id===g);
    const category=n=>n.kind==='result_published'?'results':n.kind==='member_joined'?'access':n.kind==='pool_published'?'pools':'finance';
    const view=n=>({...n,group_name:groups.find(x=>x.id===n.group_id)?.name,pool_name:pools.find(x=>x.id===n.pool_id)?.name,category:category(n)});
    if(fn==='inbox'){const filtered=scoped.filter(n=>(d.p_category==='all'||category(n)===d.p_category)&&(d.p_state==='all'||(d.p_state==='unread'?!n.seen_at:!!n.seen_at)));return ok({total:scoped.length,unread:scoped.filter(n=>!n.seen_at).length,all_unread:mine.filter(n=>!n.seen_at).length,filtered:filtered.length,items:filtered.slice(d.p_offset,d.p_offset+25).map(view),groups:groups.filter(x=>member(user,x.id)).map(x=>({id:x.id,name:x.name,audit:!!can(user,x.id,'audit'),finance:!!can(user,x.id,'finance'),reminders:!!can(user,x.id,'finance')}))});}
    if(fn==='mark_all'){let count=0;for(const n of scoped)if(!n.seen_at){n.seen_at='2026-12-29T11:00:00Z';count++;}return ok(count)}
    if(fn==='tracking'){if(!can(user,g,'audit')&&!can(user,g,'finance'))return bad();const ns=notices.filter(n=>n.group_id===g).map(n=>({...view(n),nickname:member(n.user_id,g)?.nickname}));return ok({total:ns.length,unread:ns.filter(n=>!n.seen_at).length,items:ns.slice(d.p_offset,d.p_offset+25)})}
    if(!can(user,g,'finance'))return bad();
    if(fn==='reminder_candidates')return ok([{user_id:B,nickname:'Branco (teste)',pool_id:P,pool_name:'Bolão teste',balance:8000,reminded:notices.some(n=>n.kind==='payment_reminder'&&n.user_id===B)}]);
    if(fn==='remind'){assert.equal(d.p_user,B);assert.equal(d.p_pool,P);notices.push({id:profileId(903),user_id:B,group_id:G,kind:'payment_reminder',pool_id:P,created_at:'2026-12-29T12:00:00Z',seen_at:null});return ok(true)}
    return bad();
   }
   if(url.pathname.endsWith('/lab800_inbox'))return ok(notices.filter(n=>n.user_id===user&&n.group_id===r.postDataJSON().p_group).map(({user_id,group_id,...rest})=>rest));
   if(url.pathname.endsWith('/lab800_seen')){const n=notices.find(n=>n.user_id===user&&n.id===r.postDataJSON().p_id);if(n)n.seen_at='2026-12-29T11:00:00Z';return ok(!!n)}
   if(url.pathname.endsWith('/lab774_account_history')){if(user!==A)return bad();return ok({last_sign_in_at:'2026-12-29T10:00:00Z',auth_log_available:true,events:[{created_at:'2026-12-29T10:00:00Z',action:'login'}],recovery:recoverySent?[{created_at:'2026-12-29T10:01:00Z',status:'accepted'}]:[]})}
   if(url.pathname.startsWith('/rest/v1/rpc/lab771_')){if(user!==A)return bad();const action=url.pathname.split('lab771_')[1];if(action==='config')return ok({provider,email:'dono@example.com'});if(action==='history')return ok(mailLogs);if(action==='set_provider'){provider=r.postDataJSON().p_provider;return empty()}}
   if(url.pathname.startsWith('/rest/v1/rpc/lab770_')){
    const action=url.pathname.split('lab770_')[1],d=r.postDataJSON();
    if(action==='is_admin')return ok(user===A);
    if(action==='allowed')return ok(true);
    if(action==='delivery_status')return ok(deliveries);
    if(user!==A)return bad();
    if(action==='directory'){const result=users.filter(u=>u.email.includes(d.p_search));return ok({users:result,total:result.length})}
    if(action==='groups')return ok({groups:groups.map(g=>({...g,owner_email:'dono@example.com',member_count:1})),total:groups.length});
    if(action==='memberships')return ok(members.filter(m=>m.user_id===d.p_user).map(m=>({...m,name:groups.find(g=>g.id===m.group_id).name,is_owner:own(m.user_id,m.group_id)})));
    if(action==='manage_member'){assert.equal(d.p_group,H);assert.equal(d.p_user,B);assert.equal(d.p_add,true);members.push({group_id:H,user_id:B,nickname:'Teste',active:true,access_role:'viewer'});return empty()}
    if(action==='audit_list')return ok([]);
   }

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
   if(url.pathname.startsWith('/rest/v1/rpc/lab83_')){
    const d=r.postDataJSON(),p=pools.find(p=>p.id===d.p_pool);
    if(!member(user,d.p_group)||d.p_pool&&p?.group_id!==d.p_group)return bad();
    if(url.pathname.endsWith('transparency')){
     const data=summary(user,d.p_group,d.p_pool);
     for(const pool of data.pools){pool.balance=pool.id===P?10000:Math.max(0,pool.due-pool.confirmed);pool.excess=pool.id===P?1000:0;pool.credited=pool.due-pool.balance;pool.unpaid_members=pool.balance?1:0;}
     data.group.balance=data.pools.reduce((n,p)=>n+p.balance,0);
     data.group.excess=data.pools.reduce((n,p)=>n+p.excess,0);
     return ok(data);
    }
    if(d.p_scope==='payments'&&!can(user,d.p_group,'finance'))return bad();
    const all=d.p_scope==='expenses'?expenseRows.filter(x=>x.pool_id===p.id&&!x.voided_at).map(x=>({record_date:x.expense_date,label:x.category,status:x.proof_state,amount_cents:x.amount_cents,description:x.description})):payments.filter(x=>x.pool_id===p.id&&(d.p_scope==='payments'||x.user_id===user)&&(d.p_status==='all'||x.status===d.p_status)).map(x=>({record_date:x.created_at.slice(0,10),label:d.p_scope==='mine'?'Você':member(x.user_id,d.p_group)?.nickname,status:x.status,amount_cents:x.amount_cents,description:'',reviewed_at:null}));
    const rows=all.filter(x=>(!d.p_from||x.record_date>=d.p_from)&&(!d.p_to||x.record_date<=d.p_to));
    return ok({total:rows.length,amount:rows.reduce((n,x)=>n+x.amount_cents,0),confirmed:rows.filter(x=>x.status==='confirmed').reduce((n,x)=>n+x.amount_cents,0),items:rows.slice(d.p_offset,d.p_offset+d.p_limit)});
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
   if(url.pathname.startsWith('/rest/v1/rpc/lab765_')){
    const a=url.pathname.split('lab765_')[1],b=r.postDataJSON(),g=groups.find(x=>x.id===b.p_group);
    if(!g||g.owner_id!==user)return bad();
    const state={id:g.id,name:g.name,archived_at:g.archived_at||null,can_archive:!g.archived_at,can_delete:!!g.archived_at,has_financial_history:false,counts:{lab7_members:members.filter(m=>m.group_id===g.id).length,lab7_pools:pools.filter(p=>p.group_id===g.id).length,games:2,lab7_allocations:0,lab7_payments:0,lab76_expenses:0,files:0,lab7_invites:0,financial_events:0}};
    if(a==='preview')return ok(state);
    if(a==='set_archive'){assert.deepEqual(b.p_expected,state);g.archived_at=b.p_archive?'2026-12-28T19:00:00Z':null;return empty()}
    if(a==='backup'){assert.ok(g.archived_at);return ok({group:state,lab7_pools:pools.filter(p=>p.group_id===g.id)})}
    if(a==='delete'){assert.ok(g.archived_at);assert.equal(b.p_name,g.name);assert.deepEqual(b.p_expected,state);groups.splice(groups.indexOf(g),1);for(let i=members.length-1;i>=0;i--)if(members[i].group_id===g.id)members.splice(i,1);return empty()}
    return bad()
   }
   if(url.pathname.startsWith('/rest/v1/rpc/lab7_')){
    const a=url.pathname.split('lab7_')[1],b=r.postDataJSON();
    if(a==='can_create_group')return ok(user===A);
    if(a==='claim_email_invites')return ok([]);if(a==='make_email_invite'){const code=profileId(999);inviteRows.push({code,group_id:b.p_group,invited_email:b.p_email,expires_at:'2099-01-01'});return ok(code)}
    if(a==='set_allocation'){const pool=pools.find(p=>p.id===b.p_pool);assert.ok(pool&&can(user,pool.group_id,'finance')&&member(b.p_user,pool.group_id));assert.equal(b.p_pool,P);assert.equal(b.p_user,C);assert.equal(b.p_shares,3);assert.equal(b.p_due_cents,15000);allocationWrites++;allocations.push({pool_id:b.p_pool,user_id:b.p_user,shares:b.p_shares,due_cents:b.p_due_cents});return empty()}
    if(a==='create_pool'||a==='publish_saved'){
     if(!can(user,b.p_group,'publish'))return bad();
     const existing=pools.find(p=>p.group_id===b.p_group&&b.p_record&&p.source_record_id===b.p_record);
     if(existing)return ok(existing.id);
     pools.push({id:Q,group_id:b.p_group,name:b.p_name,kind:b.p_kind,target:b.p_target,games:b.p_games,reference_price_cents:null,source_record_id:b.p_record||null});return ok(Q);
    }
    if(a==='save_permission_group'){if(!own(user,b.p_group))return bad();let p=profiles.find(x=>x.id===b.p_profile&&x.group_id===b.p_group);if(p){assert.equal(p.revision,b.p_revision);assert.equal(b.p_expected_members,members.filter(m=>m.active&&m.permission_group_id===p.id).length);Object.assign(p,{name:b.p_name,permissions:b.p_permissions,menus:b.p_menus,revision:p.revision+1});members.filter(m=>m.active&&m.permission_group_id===p.id).forEach(m=>apply(m,p));return ok(p.id)}p={id:profileId(num++),group_id:b.p_group,name:b.p_name,permissions:b.p_permissions,menus:b.p_menus,revision:1};profiles.push(p);return ok(p.id)}
    if(a==='assign_permission_group'){if(!own(user,b.p_group))return bad();const p=profiles.find(x=>x.group_id===b.p_group&&x.id===b.p_profile),m=member(b.p_user,b.p_group);assert.ok(p&&m);assert.equal(p.revision,b.p_revision);assert.equal(m.permission_group_id||null,b.p_expected_profile);apply(m,p);return empty()}
    if(a==='delete_permission_group'){if(!own(user,b.p_group))return bad();const i=profiles.findIndex(x=>x.group_id===b.p_group&&x.id===b.p_profile&&!x.builtin_key&&!members.some(m=>m.permission_group_id===x.id));assert.ok(i>=0);profiles.splice(i,1);return empty()}
    if(a==='member_delete_preview'){
     if(!memberMigration)return route.fulfill({status:404,headers,json:{code:'PGRST202',message:'Function not available'}});
     if(!own(user,b.p_group)||b.p_user===user)return bad();
     const m=members.find(x=>x.group_id===b.p_group&&x.user_id===b.p_user);
     if(!m)return bad();return ok({allowed:b.p_user!==B,joined_at:'2026-12-28T12:00:00Z',active:m.active});
    }
    if(a==='delete_member'){assert.ok(own(user,b.p_group));assert.notEqual(b.p_user,B);assert.notEqual(b.p_user,user);assert.equal(b.p_expected_joined_at,'2026-12-28T12:00:00Z');const i=members.findIndex(x=>x.group_id===b.p_group&&x.user_id===b.p_user);assert.ok(i>=0);members.splice(i,1);memberDeletes++;return empty();}
    if(a==='revoke_member'){assert.ok(own(user,b.p_group));const m=member(b.p_user,b.p_group);m.active=false;m.permission_group_id=null;m.permissions=[];m.menus=[];m.access_role='viewer';return empty()}
    return empty()
   }
   if(url.pathname.startsWith('/rest/v1/lab7_')){
    const t=url.pathname.split('lab7_')[1],g=url.searchParams.get('group_id')?.slice(3);
    if(t==='groups')return ok(groups.filter(x=>member(user,x.id)&&(!url.searchParams.has('owner_id')||x.owner_id===user)));
    if(t==='permission_groups')return ok(own(user,g)?profiles.filter(p=>p.group_id===g):[]);
    if(t==='members')return ok(member(user,g)?members.filter(m=>m.group_id===g&&(can(user,g,'members')||can(user,g,'finance')||can(user,g,'audit')||m.user_id===user)):[]);
    if(t==='pools')return ok(member(user,g)?pools.filter(p=>p.group_id===g):[]);
    if(t==='invites')return ok(inviteRows.filter(i=>i.group_id===g));
    if(t==='allocations'||t==='payments'){
     const pool=pools.find(p=>p.id===url.searchParams.get('pool_id')?.slice(3));
     if(!pool||!member(user,pool.group_id))return ok([]);
     const rows=(t==='allocations'?allocations:payments).filter(r=>r.pool_id===pool.id&&(can(user,pool.group_id,'finance')||r.user_id===user));
     const offset=Number(url.searchParams.get('offset')||0),limit=Math.min(1000,Number(url.searchParams.get('limit')||1000));
     if(t==='payments'){
      if(pool.id===Q&&user===A)paymentPages.push({offset,order:url.searchParams.get('order')});
      rows.sort((l,r)=>r.created_at.localeCompare(l.created_at)||r.id.localeCompare(l.id));
     }
     if(t==='payments'&&pool.id===Q&&user===A&&paymentFault){
      if(offset>0&&paymentFault==='network')return route.abort('internetdisconnected');
      const start=paymentFault==='repeat'?0:offset;
      const data=rows.slice(start,start+Math.min(limit,400));
      const total=rows.length+(offset&&paymentFault==='changed'?1:0);
      return route.fulfill({status:206,headers:{...headers,'access-control-expose-headers':'Content-Range',
        'content-range':start+'-'+(start+data.length-1)+'/'+total},json:data});
     }
     return ok(rows.slice(offset,offset+limit));
    }
    if(['events','pool_views'].includes(t))return ok([]);
   }
   return route.fulfill({status:404,headers});
  });
  const p=await ctx.newPage();p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>d.accept());await p.goto('https://wloiolanet.github.io/Mega/');await p.waitForFunction(()=>!document.querySelector('#cloudLogin').disabled);await p.fill('#cloudEmail',user===A?'dono@example.com':'membro@example.com');await p.fill('#cloudPassword','synthetic-test-only');await p.click('#cloudLogin');await p.waitForFunction(()=>document.querySelector('#mgGroupName').textContent==='Mega dos Amigos (teste)');return p
 }





 const a=await login(A),b=await login(B,390);
 for(const page of [a,b])await page.waitForFunction(()=>document.querySelector('#central').classList.contains('active')&&document.querySelector('#opsSync').textContent.includes('Atualizado'));
 assert.match(await a.locator('#opsWelcome').innerText(),/Mega dos Amigos/);
 assert.match(await a.locator('#opsMetrics').innerText(),/80,00/);
 assert.match(await a.locator('#opsNotices').innerText(),/Pagamentos em conferência/);
 assert.match(await a.locator('#opsWorkflow').innerText(),/2 jogo/);
 assert.equal(await a.locator('#opsUnread').innerText(),'1');assert.equal(await b.locator('#opsUnread').innerText(),'1');
 await b.locator('.ops-history summary').click();assert.match(await b.locator('#opsInbox').innerText(),/Cotas atribuídas/);assert.doesNotMatch(await b.locator('#opsInbox').innerText(),/Comprovante enviado/);
 await b.locator('#opsInbox [data-ops-seen]').click();await b.waitForFunction(()=>document.querySelector('#opsUnread').textContent==='0');assert.ok(notices[1].seen_at);assert.equal(notices[0].seen_at,null);await b.locator('.ops-history summary').click();

 assert.match(await b.locator('#opsMine').innerText(),/100,00/);
 assert.doesNotMatch(await b.locator('#opsNotices').innerText(),/Pagamentos em conferência/);
 assert.equal(await b.locator('#opsShortcuts [data-ops-pane=members]').count(),0);
 assert.equal(await b.locator('#opsMail').isVisible(),false);
 assert.equal(await b.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+2),true);
 await b.selectOption('#opsGroup',G);
 await b.waitForFunction(()=>document.querySelector('#opsSync').textContent.includes('Atualizado'));
 await b.selectOption('#opsPool',Q);
 await b.waitForFunction(()=>document.querySelector('#opsWorkflowSub').textContent.includes('Edição futura')&&document.querySelector('#opsSync').textContent.includes('Atualizado'));
 assert.match(await b.locator('#opsMine').innerText(),/Nenhuma cota atribuída/);
 assert.doesNotMatch(await b.locator('#opsMine').innerText(),/100,00/);
 if(process.env.MEGA_SCREENSHOTS){await a.screenshot({path:'/tmp/mega800-admin.png'});await b.screenshot({path:'/tmp/mega800-viewer.png'});}
 await a.locator('#opsShortcuts [data-ops-pane=finance]').click();
 await a.waitForSelector('#mgFinanceRoster',{state:'visible'});
 assert.match(await a.locator('#mgFinanceTotals').innerText(),/150,00/);
 // 8.7.5 — duas páginas com a mesma data. O pagamento de menor ID fica sozinho na segunda.
 const before=payments.length;
 for(let i=0;i<1001;i++)payments.push({id:profileId(1000+i),pool_id:Q,user_id:A,status:'confirmed',amount_cents:i?1:2,created_at:'2026-12-28T10:00:00Z'});
 await a.waitForFunction(()=>!mgBusy);
 await a.selectOption('#mgFinancePool',Q);
 await a.waitForFunction(id=>!mgBusy&&mgPoolId===id,Q);
 assert.deepEqual(paymentPages.map(x=>x.offset),[0,1000]);
 assert.ok(paymentPages.every(x=>x.order==='created_at.desc,id.desc'));
 const financeValue=async label=>(await a.locator('#mgFinanceTotals .mg-finance-kpi').filter({hasText:label}).locator('strong').innerText()).replace(/\s/g,'');
 assert.equal(await financeValue('Confirmado'),'R$10,02');
 assert.equal(await financeValue('Saldo a receber'),'R$139,98');
 // A seleção deve acompanhar a navegação entre abas, inclusive no resumo e na despesa.
 await a.click('#mgTabTransparency');await a.waitForFunction(()=>!mgBusy&&frData);
 assert.equal(await a.inputValue('#tpPool'),Q);
 assert.deepEqual(await a.evaluate(()=>[frQuery.p_pool,frData.total,frData.confirmed]),[Q,1001,1002]);
 const report=(await a.evaluate(()=>tpReportText())).replace(/\u00a0/g,' ');
 assert.equal(report.split('\n')[1],pools.find(p=>p.id===Q).name);
 assert.match(report,/Arrecadado confirmado: R\$ 10,02/);
 assert.match(report,/Saldo a arrecadar: R\$ 139,98/);
 await a.fill('#tpDescription','Despesa de teste da segunda edição');
 await a.fill('#tpAmount','6,00');await a.click('#tpExpenseSave');
 await a.waitForFunction(()=>!mgBusy);
 assert.equal(expenseRows.at(-1)?.pool_id,Q);
 await a.selectOption('#tpPool',P);await a.waitForFunction(id=>!mgBusy&&frQuery?.p_pool===id,P);
 await a.click('#mgTabFinance');await a.waitForFunction(()=>!mgBusy);
 assert.equal(await a.inputValue('#mgFinancePool'),P);
 assert.equal(await a.inputValue('#mgPool'),P);
 assert.equal(await financeValue('Confirmado'),'R$50,00');
 assert.equal(await financeValue('Saldo a receber'),'R$100,00');
 // Um erro em página intermediária, uma duplicação ou uma contagem alterada não pode produzir saldo parcial.
 for(const mode of ['network','repeat','changed']){
  paymentFault=mode;
  await a.selectOption('#mgFinancePool',Q);
  await a.waitForFunction(id=>!mgBusy&&mgPoolId===id,Q);
  assert.equal(await a.locator('#mgFinanceTotals').count(),0);
  assert.match(await a.innerText('#mgFinanceDetail'),/incompletos/);
  assert.equal(await a.evaluate(()=>mgPayments.length),0);
  assert.ok(await a.isEnabled('#mgRefreshFinance'));
 }
 // Se o servidor limitar a resposta a 400 registros, usar a contagem entregue no cabeçalho.
 paymentFault='small';paymentPages.length=0;
 await a.click('#mgRefreshFinance');await a.waitForFunction(()=>!mgBusy);
 assert.deepEqual(paymentPages.map(x=>x.offset),[0,400,800]);
 assert.equal(await financeValue('Confirmado'),'R$10,02');
 paymentFault='';await a.selectOption('#mgFinancePool',P);await a.waitForFunction(()=>!mgBusy);
 payments.splice(before);expenseRows.pop();
 console.log('OK 8.7.5 — 1.001 pagamentos, saldo, troca de bolão entre as abas, extrato, resumo e destino da despesa.');
 await a.locator('[data-page="central"]').click();await a.waitForFunction(()=>document.querySelector('#opsSync').textContent.includes('Atualizado'));
 await a.locator('[data-page="generator"]').click();await a.click('#generateBtn');await a.waitForFunction(()=>window.document.querySelector('#generationReport').textContent.includes('Combinações simples distintas'));
 await a.click('#gotoSave');await a.click('#saveBtn');await a.waitForSelector('#savedCriteriaExport',{state:'visible'});
 assert.match(await a.locator('#savedDetail').innerText(),/Critérios da geração arquivados/);
 const saved=await a.evaluate(()=>records[0]);assert.ok(saved.criteriaReport);assert.equal(saved.criteriaReport.games.length,saved.games.length);
 assert.ok(JSON.stringify(saved).length<100000);
 // 8.1 flows using the new mock database routes.
 await a.locator('[data-page="multigroup"]').click();await a.waitForFunction(()=>typeof wfAvailable!=='undefined'&&wfAvailable===true&&!mgBusy);
 await a.click('#mgTabPools');await a.click('#wfStart');await a.fill('#mgPoolName','Rascunho privado 8.1');await a.selectOption('#mgPoolKind','all');await a.fill('#mgPoolTarget','9999');await a.fill('#mgPoolGames','01 02 03 04 05 09');await a.fill('#mgPoolPrice','6,00');
 await a.click('#wfSaveDraft');await a.waitForFunction(()=>document.querySelector('#wfDraftList').textContent.includes('Rascunho privado 8.1')&&!mgBusy);assert.equal(drafts.length,1);assert.equal(pools.length,3);
 await b.locator('#opsShortcuts [data-ops-pane=pools]').click();await b.waitForFunction(()=>!mgBusy&&document.querySelector('#mgGroupPanel').hidden===false);
 assert.equal(await b.locator('#wfDraftCard').isVisible(),false);assert.equal(await b.locator('#mgTabPublish').isVisible(),false);assert.equal(await b.locator('#wfList').getByText('Rascunho privado 8.1').count(),0);
 await a.click('#wfDraftList [data-wf-edit]');await a.fill('#mgPoolName','Publicado 8.1');await a.click('#mgCreatePool');await a.waitForFunction(()=>mgPool()?.name==='Publicado 8.1'&&!mgBusy);assert.equal(pools.length,4);assert.equal(pools.find(p=>p.id===NP).reference_price_cents,600);
 await a.click('#wfDuplicate');assert.match(await a.locator('#mgPoolName').inputValue(),/cópia/);assert.match(await a.locator('#wfEditorNote').innerText(),/Cotas, pagamentos, comprovantes/);await a.click('#wfSaveDraft');await a.waitForFunction(()=>!mgBusy&&document.querySelector('#wfDraftList').textContent.includes('cópia'));assert.equal(drafts.length,2);await a.click('#wfDraftList [data-wf-discard]');await a.waitForFunction(()=>!mgBusy&&document.querySelector('#wfDraftList').textContent.includes('Nenhum rascunho'));
 await a.click('#mgTabPools');await a.click('[data-wf-transition=close]');await a.waitForFunction(()=>!!mgPool()?.lab81_closed_at&&!mgBusy);
 await a.click('#mgTabFinance');assert.equal(await a.locator('#mgAllocationForm').count(),0);assert.match(await a.locator('#mgFinanceDetail').innerText(),/Somente consulta/);
 await a.click('#mgTabPools');await a.click('[data-wf-transition=archive]');await a.waitForFunction(()=>!!mgPool()?.lab81_archived_at&&!mgBusy);
 await a.selectOption('#wfFilter','archived');assert.match(await a.locator('#wfList').innerText(),/Publicado 8.1/);
 await a.click('[data-wf-transition=restore]');await a.waitForFunction(()=>mgPool()?.lab81_archived_at===null&&!mgBusy);
 await a.click('[data-wf-transition=reopen]');await a.waitForFunction(()=>mgPool()?.lab81_closed_at===null&&!mgBusy);
 await b.click('#mgRefresh');await b.waitForFunction(()=>!mgBusy&&mgPools.some(p=>p.name==='Publicado 8.1'));await b.selectOption('#wfFilter','all');await b.fill('#wfSearch','Publicado 8.1');assert.match(await b.locator('#wfList').innerText(),/Publicado 8.1/);assert.equal(await b.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+2),true);
 if(process.env.MEGA_SCREENSHOTS){await a.selectOption('#wfFilter','all');await a.screenshot({path:'/tmp/mega810-admin.png'});await b.screenshot({path:'/tmp/mega810-viewer.png'});}

 // 8.2: group filters and private, per-user notices, admin reminder action, mobile.
 await a.locator('[data-page="notifications"]').click();
 await a.waitForFunction(()=>document.querySelector('#ntStatus').textContent.includes('Sincronizado')&&!ntBusy);
 assert.match(await a.locator('#ntList').innerText(),/Comprovante enviado/);assert.equal(await a.locator('#ntManagement').isVisible(),false);
 await a.selectOption('#ntGroup',G);await a.waitForFunction(()=>!ntBusy&&document.querySelector('#ntReminderPanel').hidden===false);
 assert.match(await a.locator('#ntTracking').innerText(),/Branco/);
 await a.click('#ntReminders [data-nt-remind]');await a.waitForFunction(()=>!ntBusy&&document.querySelector('#ntReminders').textContent.includes('Aviso registrado hoje'));
 assert.ok(notices.some(n=>n.kind==='payment_reminder'&&n.user_id===B));
 await b.evaluate(()=>setPage('notifications'));await b.waitForFunction(()=>!ntBusy&&document.querySelector('#ntStatus').textContent.includes('Sincronizado'));
 assert.match(await b.locator('#ntList').innerText(),/Lembrete de saldo pendente/);assert.doesNotMatch(await b.locator('#ntList').innerText(),/Comprovante enviado/);
 assert.equal(await b.locator('#ntGroup option').count(),2);
 await b.selectOption('#ntGroup',G);await b.waitForFunction(()=>!ntBusy&&ntData);
 assert.equal(await b.locator('#ntManagement').isVisible(),false);
 await b.selectOption('#ntState','unread');await b.waitForFunction(()=>!ntBusy&&ntData);
 assert.equal(await b.locator('#ntList .nt-item').count(),1);
 await b.click('#ntMarkAll');await b.waitForFunction(()=>!ntBusy&&ntData&&ntData.unread===0);
 assert.equal(notices[0].seen_at,null);
 await b.selectOption('#ntState','read');await b.waitForFunction(()=>!ntBusy&&ntData);
 assert.match(await b.locator('#ntList').innerText(),/Lembrete de saldo pendente/);
 assert.equal(await b.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+2),true);
 if(process.env.MEGA_SCREENSHOTS){await a.evaluate(()=>window.scrollTo(0,0));await b.evaluate(()=>window.scrollTo(0,0));await a.screenshot({path:'/tmp/mega820-admin.png',fullPage:true});await b.screenshot({path:'/tmp/mega820-viewer.png',fullPage:true});}
 await b.click('#ntList [data-nt-open="'+profileId(903)+'"]');await b.waitForFunction(pid=>!mgBusy&&mgPool()?.id===pid,P);
 assert.equal(await b.locator('#ntList .nt-item').count(),0);
 await a.click('#ntMarkAll');await a.waitForFunction(()=>!ntBusy&&ntData&&ntData.unread===0);

 // 8.3: report context, server data, filters, role scope, safe CSV and mobile layout.
 await a.locator('[data-page="multigroup"]').click();await a.waitForFunction(()=>!mgBusy);
 await a.click('#mgTabTransparency');await a.waitForFunction(()=>!mgBusy&&frData);
 await a.selectOption('#tpPool',P);await a.waitForFunction(pid=>!mgBusy&&frData&&tpPoolId===pid,P);
 assert.match(await a.locator('#frGroup').innerText(),/Conciliação por bolão/);
 assert.match(await a.locator('#tpPoolMetrics').innerText(),/Excedentes confirmados/);
 assert.equal(await a.locator('#frScope').inputValue(),'payments');
 assert.match(await a.locator('#frRows').innerText(),/Branco/);assert.match(await a.locator('#frRows').innerText(),/Dono/);
 await a.selectOption('#frState','confirmed');await a.click('#frApply');await a.waitForFunction(()=>!mgBusy&&frData&&frData.total===1);
 assert.doesNotMatch(await a.locator('#frRows').innerText(),/Branco/);
 await a.fill('#frFrom','2027-01-01');await a.click('#frApply');await a.waitForFunction(()=>!mgBusy&&frData&&frData.total===0);
 assert.match(await a.locator('#frRows').innerText(),/Nenhum registro/);
 await a.fill('#frFrom','');await a.click('#frApply');await a.waitForFunction(()=>!mgBusy&&frData&&frData.total===1);
 const [download]=await Promise.all([a.waitForEvent('download'),a.click('#frCSV')]);assert.equal(download.suggestedFilename(),'MegaSena-extrato-payments.csv');
 const contents=require('fs').readFileSync(await download.path(),'utf8');assert.match(contents,/Dono/);assert.doesNotMatch(contents,/Branco|receipt_path/);
 assert.equal(await a.evaluate(()=>frCSVCell('=1+1')),'"\'=1+1"');
 await a.evaluate(()=>window.print=()=>{});await a.click('#frPrint');await a.waitForFunction(()=>!mgBusy&&document.body.classList.contains('tp-printing'));assert.match(await a.locator('#tpPrintReport').textContent(),/Pagamentos do grupo/);await a.evaluate(()=>window.dispatchEvent(new Event('afterprint')));
 await a.selectOption('#frMemberStatus','review');assert.match(await a.locator('#tpParticipants').innerText(),/Em conferência/);
 await b.click('#mgTabTransparency');await b.waitForFunction(()=>!mgBusy&&frData);
 await b.selectOption('#tpPool',P);await b.waitForFunction(pid=>!mgBusy&&frData&&tpPoolId===pid,P);
 assert.equal(await b.locator('#frScope').inputValue(),'mine');assert.equal(await b.locator('#frScope option[value=payments]').isDisabled(),true);
 assert.match(await b.locator('#frRows').innerText(),/Você/);assert.doesNotMatch(await b.locator('#frRows').innerText(),/Dono/);
 assert.equal(await b.locator('#tpFinancePanel').isHidden(),true);
 assert.equal(await b.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+2),true);
 if(process.env.MEGA_SCREENSHOTS){await a.locator('#frCard').scrollIntoViewIfNeeded();await b.locator('#frCard').scrollIntoViewIfNeeded();await a.screenshot({path:'/tmp/mega830-admin.png'});await b.screenshot({path:'/tmp/mega830-viewer.png'});}
 await b.selectOption('#tpPool',Q);await b.waitForFunction(pid=>!mgBusy&&frData&&tpPoolId===pid,Q);assert.match(await b.locator('#frRows').innerText(),/Nenhum registro/);
 // 8.4: role-scoped menu, diagnostic, audit, manual external verification, no data leak.
 await a.locator('[data-page="security"]').click();await a.waitForFunction(()=>!!secData&&!document.getElementById('secWorkspace').hidden);
 assert.match(await a.locator('#secMetrics').innerText(),/Respondendo/);assert.equal(await a.locator('#secServices .sec-line').filter({hasText:'Versão do aplicativo'}).locator('.sec-mark').innerText(),release);assert.match(await a.locator('#secMetrics').innerText(),/0 \/ 4/);assert.equal(await a.locator('#secMetrics .sec-tile-warn').count(),1);assert.match(await a.locator('#secChecks').innerText(),/Privado/);await a.waitForFunction(()=>document.getElementById('secGithubStatus')?.innerText.includes('Falhou'));
 assert.equal(await b.locator('[data-page="security"]').isHidden(),true);
 await b.evaluate(()=>setPage('security'));assert.equal(await b.locator('#security').isVisible(),false);
 await a.click('[data-sec-tab="history"]');await a.waitForFunction(()=>document.getElementById('secHistoryRows').innerText.includes('dono@example.com'));
 await a.selectOption('#secHistoryKind','audit');await a.waitForFunction(()=>document.getElementById('secHistoryRows').innerText.includes('Suspensão'));
 await a.click('[data-sec-tab="backup"]');
 assert.match(await a.locator('#secBackupSummary').innerText(),/0 de 4 verificações declaradas/);
 assert.match(await a.locator('#secBackupSummary').innerText(),/Não significa que as cópias não existam/);
 assert.deepEqual(await a.locator('#secBackups .sec-mark').allTextContents(),['Pendente','Pendente','Pendente','Pendente']);
 if(process.env.MEGA_SCREENSHOTS){await a.locator('#secBackupSummary').scrollIntoViewIfNeeded();await a.screenshot({path:'/tmp/mega851-backup-desktop.png',fullPage:true});}
 await a.setViewportSize({width:390,height:844});assert.equal(await a.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+2),true);
 if(process.env.MEGA_SCREENSHOTS){await a.locator('#secBackupSummary').scrollIntoViewIfNeeded();await a.screenshot({path:'/tmp/mega851-backup-mobile.png',fullPage:true});}
 await a.setViewportSize({width:1440,height:900});

 await a.click('[data-sec-backup="database"]');
 await a.waitForFunction(()=>secData?.backups.length===1);assert.match(await a.locator('#secBackups').innerText(),/Última declaração/);
 assert.match(await a.locator('#secBackupSummary').innerText(),/1 de 4/);
 assert.deepEqual(await a.locator('#secBackups .sec-mark').allTextContents(),['Declarada','Pendente','Pendente','Pendente']);
 for(const [i,kind] of ['storage','source','restore'].entries()){
  await a.click('[data-sec-backup="'+kind+'"]'); await a.waitForFunction(n=>secData?.backups.length===n,i+2);
 }
 assert.match(await a.locator('#secBackupSummary').innerText(),/4 de 4/);
 assert.equal(await a.locator('#secBackupSummary.pending').count(),0);
 assert.equal(await a.locator('#secMetrics .sec-tile-warn').count(),0);
 await a.click('[data-sec-tab="diagnostic"]');const [secDownload]=await Promise.all([a.waitForEvent('download'),a.click('#secExport')]);
 const report84=JSON.parse(require('fs').readFileSync(await secDownload.path(),'utf8'));assert.equal(report84.version,release);assert.equal(secDownload.suggestedFilename(),'MegaSena-diagnostico-'+release+'.json');assert.equal(report84.backups.length,4);assert.equal(report84.inventory.files,2);assert.doesNotMatch(JSON.stringify(report84),/example.com|receipt_path|password/);
 await a.setViewportSize({width:390,height:844});assert.equal(await a.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+2),true);
 if(process.env.MEGA_SCREENSHOTS)await a.screenshot({path:'/tmp/mega840-mobile.png',fullPage:true});
 await a.setViewportSize({width:1440,height:900});if(process.env.MEGA_SCREENSHOTS)await a.screenshot({path:'/tmp/mega840-admin.png',fullPage:true});
 secAvailable=false;await a.click('#secRefresh');await a.waitForFunction(()=>document.getElementById('secStatus').textContent.includes('indisponível'));
 assert.equal(await a.locator('#secWorkspace').isHidden(),true);secAvailable=true;await a.click('#secRefresh');await a.waitForFunction(()=>!!secData);
 await a.evaluate(()=>setPage('central'));assert.equal(await a.evaluate(()=>secData),null);assert.equal(await a.locator('#secHistoryRows').innerText(),'');
 assert.deepEqual(errors,[]);
 console.log('8.5.1: versão sincronizada, declarações de backup 0–4, central privada, diagnóstico, eventos, backup declarado, indisponibilidade e mobile + regressões 8.0–8.3. OK');
 await br.close();
})().catch(e=>{console.error(e);process.exit(1)});
