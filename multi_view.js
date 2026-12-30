'use strict';
// No cloud group records, receipt bytes, invitation codes or credentials are persisted locally.
let mgPlatformAdmin=false,mgSuspended=false,mgDelivery={},mgReceiptUrl=null,mgCanCreate=false,mgViewRows=[],mgPendingRecord=null,mgSourceRecord=null,mgPendingGroup=null,mgPendingPool=null,mgPendingCode=null,mgQueuedRefresh=false,mgSession=null,mgBusy=false,mgGroups=[],mgMembers=[],mgPools=[],mgAlloc=[],mgPayments=[],mgInvites=[],mgGroupId='',mgPoolId='';
const mgBucket='lab7-pix-private',mgStatus=t=>status5('mgStatus',t),mgMoney=c=>money(Number(c)/100);
const mgGroup=()=>mgGroups.find(g=>g.id===mgGroupId);
const mgPool=()=>mgPools.find(p=>p.id===mgPoolId);
const mgArchived=()=>!!mgGroup()?.archived_at;
const mgOwner=()=>!!cloudSession&&!!mgGroup()&&mgGroup().owner_id===cloudSession.user.id;
const mgActionLabels={members:'Convidar e revogar integrantes comuns',publish:'Publicar bolões e carteiras',finance:'Gerenciar cotas e conferir comprovantes privados',audit:'Consultar visualizações e auditoria',receipt:'Enviar próprio comprovante Pix',ack:'Confirmar ciência'};
const mgMenuLabels={overview:'Visão geral',dashboard:'Painel de desempenho',intelligence:'Inteligência estatística',generator:'Gerar palpites',conference:'Conferência',mygames:'Meus palpites',budget:'Cobertura e orçamento',expert:'Laboratório de cobertura',models:'Laboratório de modelos',groups:'Bolões locais / legados',backtest:'Teste retrospectivo',simulation:'Monte Carlo',history:'Base histórica',settings:'Configurações'};
const mgPerson=()=>mgMembers.find(m=>m.user_id===mgMe()&&m.group_id===mgGroupId&&m.active);
const mgProfile=()=>mgOwner()?'owner':mgPerson()?.access_role||'viewer';
const mgCan=a=>mgOwner()||mgProfile()==='administrator'&&mgPerson()?.permissions?.includes(a)||mgProfile()==='participant'&&['receipt','ack'].includes(a);
function multiCanPage(page){
 if(page==='platformadmin'||page==='security')return !!cloudSession&&mgPlatformAdmin&&!mgSuspended;
 if(mgSuspended)return page==='multigroup';
 if(page==='notifications')return !!cloudSession;
 if(page==='officialresults')return !!cloudSession&&typeof resCanEdit!=='undefined'&&resCanEdit;
 if(page==='access')return !!cloudSession&&mgGroups.some(g=>g.owner_id===mgMe()&&!g.archived_at);
 if(!cloudSession)return true;
 if(page==='multigroup'||page==='central')return true;
 if(mgOwner()||mgCanCreate&&!mgGroupId)return true;
 return mgProfile()==='administrator'&&!!mgPerson()?.menus?.includes(page);
}
function mgApplyMenus(){
 if(typeof ntSyncRole==='function'&&$('notifications').classList.contains('active'))ntSyncRole();
 for(const b of document.querySelectorAll('.nav button[data-page]'))b.hidden=!multiCanPage(b.dataset.page);
 for(const o of $('mobilePage').options){o.hidden=!multiCanPage(o.value);o.disabled=o.hidden}
 const current=document.querySelector('.section.active')?.id;
 if(current&&!multiCanPage(current))setPage('multigroup');
 const controls=document.querySelector('.data-controls');if(controls)controls.hidden=!!cloudSession&&!multiCanPage('overview');
 mgBindSaved();
}
function mgBindSaved(){
 for(const b of document.querySelectorAll('[data-mg-publish-record]')){
 b.hidden=!(cloudSession&&!mgArchived()&&mgCan('publish'));
 b.onclick=()=>{if(!cloudSession||mgArchived()||!mgCan('publish'))return;mgPendingRecord=b.dataset.mgPublishRecord;setPage('multigroup')};
 }
}
function mgFillSaved(id){
 if(typeof wfResetEditor==='function')wfResetEditor(false);
 const r=records.find(x=>x.id===id);
 if(!r||!Lab5.safeGames(r.games)||!isUUID(r.id))throw Error('Carteira salva indisponível.');
 $('mgSavedPortfolio').value=r.id;$('mgPoolName').value=r.name;$('mgPoolKind').value=r.kind;$('mgPoolTarget').value=r.target;$('mgPoolGames').value=gameText(r.games);mgSourceRecord=r.id;mgFillPoolPrice(r.price);
 $('mgPublishPanel').open=true;if(typeof mgUiSelect==='function')mgUiSelect('publish');
}
function mgFillPoolPrice(price){
 const cents=tpPriceCandidate(String(price??''));
 $('mgPoolPrice').value=cents===null?'':tpInputMoney(cents);mgPoolPricePreview();
}
function mgPoolPricePreview(){
 const c=tpPriceCandidate($('mgPoolPrice').value);let message='Informe o preço para calcular o custo estimado.';
 if(c!==null)try{const games=parseGamesText($('mgPoolGames').value);const n=games.reduce((a,g)=>a+Lab.comb(g.length,6),0);message=games.length+' jogos · '+intFmt(n)+' combinações · custo estimado: '+mgMoney(n*c)+'. Não é despesa registrada.'}catch(_){message='Preencha os jogos para calcular o custo estimado.'}
 $('mgPoolPriceHint').textContent=message;
}
function mgSavedOptions(){
 $('mgSavedPortfolio').innerHTML='<option value="">Selecione uma carteira</option>'+records.filter(r=>isUUID(r.id)&&Lab5.safeGames(r.games)).map(r=>'<option value="'+esc(r.id)+'">'+esc(r.name)+' · '+r.games.length+' jogo(s)</option>').join('');
 if(mgSourceRecord)$('mgSavedPortfolio').value=mgSourceRecord;
}
function mgRoleLabel(m){return m.user_id===mgGroup()?.owner_id?'Proprietário':!m.active?'Revogado':({viewer:'Visualizador',participant:'Participante',administrator:'Administrador delegado'})[m.access_role]||'Visualizador'}
const mgMe=()=>cloudSession?.user.id;
const mgId=x=>{if(!isUUID(x))throw Error('Identificador inválido.');return x};
const mgName=(id)=>mgMembers.find(m=>m.user_id===id)?.nickname||(id===mgMe()?'Você':'Integrante');
const mgState=s=>({uploading:'Envio incompleto',submitted:'Aguardando conferência',confirmed:'Confirmado manualmente',rejected:'Recusado',cancelled:'Envio cancelado'})[s]||'Desconhecido';
const mgDate=v=>v?new Date(v).toLocaleString('pt-BR'):'—';
function mgRequireSession(session){if(!session||cloudSession!==session)throw Error('Sessão alterada. Entre novamente.')}
function mgClear(){
 if(typeof alReset==='function')alReset();
 if(typeof secSessionClear==='function')secSessionClear();
 if(typeof ntClear==='function')ntClear();if(typeof opsClear==='function')opsClear();if(typeof wfClear==='function')wfClear();
 mgCloseReceipt();if(typeof tpReset==='function')tpReset();if(typeof mgCloseDelete==='function')mgCloseDelete();if(typeof pgClear==='function')pgClear();
 if(typeof lcReset==='function')lcReset();$('mgPaneLifecycle').hidden=true;$('mgArchivedBadge').hidden=true;
 mgPlatformAdmin=false;mgSuspended=false;mgDelivery={};if(typeof paClear==='function')paClear();
 mgCanCreate=false;mgViewRows=[];mgSourceRecord=null;mgPendingRecord=null;mgGroups=[];mgMembers=[];mgPools=[];mgAlloc=[];mgPayments=[];mgInvites=[];mgGroupId='';mgPoolId='';
 mgResetInvitePanel();
 for(const id of ['mgMembers','mgPoolDetail','mgFinanceDetail','mgAuditList','mgMemberNotice'])$(id).replaceChildren();$('mgMemberFilter').value='all';
 $('mgGroup').innerHTML='<option value="">Selecione um grupo</option>';$('mgPool').innerHTML='<option value="">Selecione um bolão</option>';$('mgFinancePool').innerHTML=$('mgPool').innerHTML;
 $('mgGroupPanel').hidden=true;$('mgOwnerPanel').hidden=true;$('mgCreateCard').hidden=true;$('mgJoinCard').hidden=true;$('mgAccessPanel').hidden=true;$('mgManageMembers').hidden=true;$('mgPublishPanel').hidden=true;$('mgAuditPanel').hidden=true;$('mgGroupName').textContent='Grupo';$('mgRole').textContent='';$('mgMemberCount').textContent='';$('mgPoolCount').textContent='0';$('mgGameCount').textContent='0';if(typeof mgUiReset==='function')mgUiReset();
 for(const id of ['mgNewName','mgNewNick','mgJoinNick','mgInviteEmail','mgInviteName','mgPoolName','mgPoolTarget','mgPoolGames','mgPoolPrice'])$(id).value='';
}
function refreshMultiAuth(){
 const changed=cloudSession!==mgSession;
 if(changed){if(mgSession&&!cloudSession){$('mgInviteCode').value='';mgPendingCode=null;mgPendingGroup=null;mgPendingPool=null;mgQueuedRefresh=false;}mgSession=cloudSession;mgClear();mgStatus(cloudSession?'Conta conectada. Selecione ou crie um grupo.':'Entre para acessar seus grupos privados.')}
 $('mgAuth').hidden=!!cloudSession;$('mgArea').hidden=!cloudSession;
 if(changed){if(typeof resAuthRefresh==='function')resAuthRefresh(cloudSession);// Escolher o destino antes de aplicar o redirecionamento de menus sem permissões.
  if(cloudSession)setPage(mgPendingCode||mgPendingGroup?'multigroup':'central');
  mgApplyMenus()}
}
function onMultiPage(page){if(typeof alPage==='function')alPage(page);if(page!=='security'&&typeof secClear==='function')secClear();if(page!=='notifications'&&typeof ntLeave==='function')ntLeave();if(page!=='platformadmin'&&typeof paClearGmail==='function')paClearGmail();if(page!=='multigroup'){mgCloseReceipt();if(typeof mgCloseDelete==='function')mgCloseDelete();}if(page==='multigroup'){refreshMultiAuth();if(cloudSession&&!mgBusy)mgAct(mgLoadGroups);else if(cloudSession&&mgBusy)mgQueuedRefresh=true}else if(page==='notifications'&&typeof ntOpen==='function')ntOpen();else if(page==='central'&&typeof opsOpen==='function')opsOpen();else if(page==='platformadmin'&&typeof paOpen==='function')paOpen();else if(page==='security'&&typeof secLoad==='function')void secLoad();else if(page==='access'&&typeof pgOpen==='function')pgOpen();else if(page==='officialresults'&&typeof resSync==='function'&&cloudSession){resStatus('Sincronizando base central...');void resSync(cloudSession).then(ok=>{if(cloudSession&&resCanEdit){resStatus(ok?'Base central atualizada.':'Base central indisponível.');resFormState()}})}}
$('mgLogin').onclick=goCloudLogin;
$('mgLogout').onclick=()=>{$('cloudLogout').click()};
// Limites só para as leituras e o ingresso por convite. Nunca repetir uma escrita por falha na rede.
const mgSyncRPC=new Set(['lab770_allowed','lab770_is_admin','lab7_can_create_group','lab7_claim_email_invites','lab7_join',
 'lab770_delivery_status','lab872_invite_progress','lab872_prepare_resend','lab75_can_edit_results',
 'lab82_inbox','lab82_tracking','lab82_reminder_candidates','lab86_inbox','lab86_directory','lab86_history','lab86_preview',
 'lab83_transparency','lab83_statement','lab76_expenses_private','lab76_transparency','lab800_inbox','lab765_preview']);
async function mgFetch(session,path,method='GET',body,contentType='application/json',binary=false,page=null){
 const bound=(method==='GET'&&path.startsWith('/rest/v1/'))||
  (path.startsWith('/rest/v1/rpc/')&&mgSyncRPC.has(path.split('/').pop()));
 if(!bound)return mgRequest(session,path,method,body,contentType,binary);
 const controller=new AbortController();
 const timer=setTimeout(()=>controller.abort(),10000);
 try{return await mgRequest(session,path,method,body,contentType,binary,controller.signal,page)}
 catch(e){
  mgRequireSession(session);
  if(controller.signal.aborted)throw Error('A conexão demorou mais de 10 segundos. Atualize para consultar novamente.');
  throw e;
 }finally{clearTimeout(timer)}
}
async function mgRequest(session,path,method,body,contentType,binary,signal,page){
 mgRequireSession(session);const cfg=cloudConfig;if(!cfg)throw Error('Servidor não configurado.');
 const headers={apikey:cfg.key,Authorization:'Bearer '+session.access_token,'Content-Type':contentType};
 if(page)headers.Prefer='count=exact';
 if(path.startsWith('/storage/v1/object/')&&method==='POST')headers['x-upsert']='false';
 const response=await fetch(cfg.url+path,{method,headers,signal,body:body===undefined?undefined:(contentType==='application/json'&&!binary?JSON.stringify(body):body),credentials:'omit',cache:'no-store',referrerPolicy:'no-referrer'});
 mgRequireSession(session);
 if(!response.ok){
  if(response.status===401&&!path.startsWith('/functions/v1/')){endCloudSession('Sessão expirada. Entre novamente.');throw Error('Sessão expirada. Entre novamente.')}
  let message='Não foi possível concluir a operação (HTTP '+response.status+').';
  if(path.startsWith('/rest/v1/rpc/')){try{const detail=await response.json();if(detail.code==='P0001'&&typeof detail.message==='string')message=detail.message.slice(0,300)}catch(_){}}
  throw Error(message);
 }
 if(page){
  const range=response.headers.get('Content-Range')?.match(/\/(\d+)$/);
  if(range)page.total=Number(range[1]);
 }
 if(binary&&method==='GET')return response.blob();
 const t=await response.text();mgRequireSession(session);return t?JSON.parse(t):null;
}
const mgRpc=(s,fn,body)=>mgFetch(s,'/rest/v1/rpc/lab7_'+fn,'POST',body);
const mgList=async(s,table,query='')=>{
 const a=await mgFetch(s,'/rest/v1/lab7_'+table+'?select=*'+query);
 if(!Array.isArray(a))throw Error('Resposta do banco inválida.');return a;
};
// Uma página incompleta ou repetida nunca deve virar um total financeiro.
async function mgPoolRows(s,table,pool){
 const payments=table==='payments',key=payments?'id':'user_id';
 const order=payments?'created_at.desc,id.desc':'user_id.asc';
 const path='/rest/v1/lab7_'+table+'?select=*&pool_id=eq.'+mgId(pool)+'&order='+order+'&limit=1000&offset=';
 const rows=[],seen=new Set();
 let expected=null;
 const failure='Os registros do bolão mudaram ou estão incompletos. Atualize para conferir os totais.';
 for(;;){
  const page={};
  const batch=await mgFetch(s,path+rows.length,'GET',undefined,'application/json',false,page);
  mgRequireSession(s);
  if(mgPoolId!==pool||!Array.isArray(batch))throw Error(failure);
  if(page.total!=null){
   if(expected!==null&&page.total!==expected)throw Error(failure);
   expected=page.total;
  }
  for(const row of batch){
   const id=row?.[key];
   if(!id||seen.has(id)||(row.pool_id&&row.pool_id!==pool))throw Error(failure);
   seen.add(id);rows.push(row);
  }
  if(expected===null){if(batch.length<1000)return rows}
  else if(rows.length===expected)return rows;
  else if(!batch.length||rows.length>expected)throw Error(failure);
 }
}
function mgAct(action){
 if(mgBusy)return Promise.resolve();
 if(!cloudSession){goCloudLogin();return Promise.resolve()}
 const session=cloudSession;mgBusy=true;const disabled=[...$('mgArea').querySelectorAll('button,select')].filter(b=>b.id!=='mgLogout').map(b=>[b,b.disabled]);disabled.forEach(([b])=>b.disabled=true);
 return Promise.resolve().then(()=>{mgRequireSession(session);mgStatus('Consultando o banco...');return action(session)}).catch(e=>{if(cloudSession===session)mgStatus(e.message)}).finally(()=>{for(const [b,was] of disabled)if(b.isConnected)b.disabled=was;mgBusy=false;if(typeof lcCheck==='function')lcCheck();if(typeof mgReceiptRefreshControls==='function')mgReceiptRefreshControls();if(cloudSession&&($('multigroup').classList.contains('active')||$('central').classList.contains('active'))&&(cloudSession!==session||mgQueuedRefresh)){mgQueuedRefresh=false;if($('central').classList.contains('active'))opsOpen();else mgAct(mgLoadGroups)}});
}
function mgOptions(values,placeholder,selected,fn){return '<option value="">'+esc(placeholder)+'</option>'+values.map(v=>'<option value="'+esc(mgId(v.id))+'"'+(v.id===selected?' selected':'')+'>'+esc(fn(v))+'</option>').join('')}
function mgBind(id,action){const b=$(id);if(b)b.onclick=()=>mgAct(action)}
function mgReadText(id,max){const t=$(id).value.trim();if(!t||t.length>max)throw Error('Preencha o campo '+($(id).labels?.[0]?.textContent||'obrigatório')+'.');return t}
function mgCents(input){const s=String(input).trim().replace(',','.');if(!/^\d{1,7}(?:\.\d{1,2})?$/.test(s))throw Error('Informe um valor em reais com até duas casas decimais.');const c=Math.round(Number(s)*100);if(c<1||c>100000000)throw Error('Valor fora do limite permitido.');return c}
function mgPositive(value,max){const n=Number(value);if(!Number.isSafeInteger(n)||n<1||n>max)throw Error('Informe um número inteiro válido.');return n}
function mgLoading(text,dashboard){
 mgStatus(text);
 if(dashboard&&$('central').classList.contains('active')){
  $('opsSync').textContent=text;$('opsEmpty').textContent='Abrindo seus grupos…';
 }
}
async function mgLoadGroups(s,dashboard=false){
 mgLoading('Verificando acesso…',dashboard);
 $('mgGroupPanel').hidden=true;
 const [admin,allowed,creator]=await Promise.all([
  mgFetch(s,'/rest/v1/rpc/lab770_is_admin','POST',{}).catch(()=>false),
  mgFetch(s,'/rest/v1/rpc/lab770_allowed','POST',{}),
  mgRpc(s,'can_create_group',{}).catch(()=>false)
 ]);
 mgRequireSession(s);
 mgPlatformAdmin=admin===true;mgSuspended=allowed===false;mgCanCreate=creator===true;
 if(mgSuspended){
  mgClear();mgSuspended=true;mgApplyMenus();
  mgStatus('Acesso aos grupos suspenso pela administração. Entre em contato com o administrador.');return;
 }
 if(typeof secRecordAccess==='function')secRecordAccess(s);
 mgLoading('Verificando convites de entrada…',dashboard);
 let claimed=[],notice='';
 try{const accepted=await mgRpc(s,'claim_email_invites',{});mgRequireSession(s);if(Array.isArray(accepted)&&accepted.every(isUUID)){claimed=accepted;if(claimed.length){mgGroupId=claimed[0];mgPoolId='';notice='Convite por e-mail aceito. Grupo aberto automaticamente.'}}else throw Error('Resposta de convites inválida.')}
 catch(e){mgRequireSession(s);notice='Não foi possível verificar convites automáticos. '+e.message}
 // Legacy link: accept after login only if the user opened a valid invitation.
 if(mgPendingCode){const code=mgPendingCode;mgPendingCode=null;
  try{const nickname=String(s.user?.user_metadata?.display_name||s.user?.user_metadata?.name||s.user?.email?.split('@')[0]||'Integrante').slice(0,80);const gid=mgId(await mgRpc(s,'join',{p_code:code,p_nickname:nickname}));mgRequireSession(s);mgGroupId=gid;mgPoolId='';$('mgInviteCode').value='';notice='Convite aceito. Grupo aberto automaticamente.'}
  catch(e){mgRequireSession(s);notice='Convite não aceito: '+e.message+'. Confira a conta conectada ou solicite um novo convite.'}
 }
 mgLoading('Consultando seus grupos…',dashboard);
 const groups=await mgList(s,'groups','&order=created_at.desc&limit=500');mgRequireSession(s);mgGroups=groups;
 if(mgPendingGroup){if(groups.some(g=>g.id===mgPendingGroup)){mgGroupId=mgPendingGroup;mgPoolId=''}else{mgPendingPool=null;notice='O grupo do link não está autorizado para esta conta.'}mgPendingGroup=null}
 if(!groups.some(g=>g.id===mgGroupId))mgGroupId=groups.find(g=>!g.archived_at)?.id||groups[0]?.id||'';
 $('mgCreateCard').hidden=!mgCanCreate;$('mgJoinCard').hidden=groups.length>0&&!mgPendingCode;$('mgEntryCards').hidden=$('mgCreateCard').hidden&&$('mgJoinCard').hidden;if(!groups.length){$('mgCreateCard').open=!$('mgCreateCard').hidden;$('mgJoinCard').open=!$('mgJoinCard').hidden;}
 mgApplyMenus();
 $('mgGroup').innerHTML=mgOptions(groups,'Selecione um grupo',mgGroupId,g=>g.name+(g.archived_at?' · Arquivado':'')+(g.owner_id===mgMe()?' · Administrador':''));
 if(mgGroupId)await mgLoadGroup(s,dashboard);else{mgResetInvitePanel();mgMembers=[];mgPools=[];mgPoolId='';mgClearPoolDetails();$('mgGroupPanel').hidden=true;mgStatus(mgCanCreate?'Nenhum grupo autorizado. Crie um grupo ou solicite convite ao seu e-mail.':'Nenhum grupo autorizado. Solicite um convite ao seu e-mail.')}if(notice)mgStatus(notice)
}
let mgLoadVersion=0;
async function mgLoadGroup(s,dashboard=false){
 const version=++mgLoadVersion;
 mgRequireSession(s);
 const g=mgGroup();
 mgResetInvitePanel();
 if(typeof wfScope==='function')wfScope(g?.id||'');
 mgClearPoolDetails();
 if(!g){$('mgGroupPanel').hidden=true;mgStatus('Selecione um grupo.');return}
 mgLoading('Carregando integrantes e bolões…',dashboard);
 $('mgGroupPanel').hidden=true;
 const q='&group_id=eq.'+mgId(g.id);
 const [members,pools]=await Promise.all([mgList(s,'members',q+'&order=joined_at.asc&limit=1000'),mgList(s,'pools',q+'&order=created_at.desc&limit=500')]);mgRequireSession(s);
 if(mgGroupId!==g.id||version!==mgLoadVersion)return;
 if(!members.some(m=>m.group_id===g.id&&m.user_id===mgMe()&&m.active)){
  // Uma lista desatualizada não deve iniciar outra carga recursiva do mesmo grupo.
  mgGroups=mgGroups.filter(item=>item.id!==g.id);mgGroupId='';mgPoolId='';mgMembers=[];mgPools=[];
  $('mgGroup').innerHTML=mgOptions(mgGroups,'Selecione um grupo','',item=>item.name);
  mgUiReset();mgApplyMenus();
  throw Error('Vínculo ativo não encontrado. Atualize os grupos ou selecione outro grupo.');
 }
 mgMembers=members;mgPools=pools;

 mgApplyMenus();
 $('mgGroupPanel').hidden=dashboard;$('mgGroupName').textContent=g.name;$('mgRole').textContent=mgArchived()?'Grupo arquivado · somente consulta':mgOwner()?'Proprietário · controle completo deste grupo':mgProfile()==='administrator'?'Administrador delegado · funções autorizadas':mgProfile()==='participant'?'Participante · consulta, ciência e próprio comprovante':'Visualizador · somente consulta';
 $('mgMemberCount').textContent=mgCan('members')||mgCan('audit')||mgCan('finance')?members.filter(m=>m.active).length+' integrantes ativos':'Acesso autorizado';
 $('mgArchivedBadge').hidden=!mgArchived();$('mgPaneLifecycle').hidden=!mgOwner();if(typeof lcReset==='function')lcReset();
 $('mgOwnerPanel').hidden=mgArchived()||!(mgOwner()||mgCan('members')||mgCan('publish'));
 $('mgManageMembers').hidden=!mgCan('members');$('mgAccessPanel').hidden=!mgOwner();$('mgPublishPanel').hidden=!mgCan('publish');$('mgPoolPriceArea').hidden=!(mgCan('publish')&&mgCan('finance'));$('mgAuditPanel').hidden=!mgCan('audit');$('mgPoolCount').textContent=String(pools.filter(p=>!p.deleting_at).length);$('mgGameCount').textContent=String(pools.filter(p=>!p.deleting_at).reduce((n,p)=>n+(Array.isArray(p.games)?p.games.length:0),0));if(typeof mgUiRefresh==='function')mgUiRefresh();
 $('mgMembers').replaceChildren();$('mgAuditList').replaceChildren();
 if(mgPendingPool){if(typeof mgUiSelect==='function')mgUiSelect('pools');if(pools.some(p=>p.id===mgPendingPool))mgPoolId=mgPendingPool;mgPendingPool=null}
 if(!pools.some(p=>p.id===mgPoolId))mgPoolId=pools.find(p=>!p.deleting_at)?.id||pools[0]?.id||'';
 $('mgPool').innerHTML=mgOptions(pools,'Selecione um bolão',mgPoolId,p=>p.name+' · '+(Array.isArray(p.games)?p.games.length:0)+' jogo(s)'+(p.deleting_at?' · EXCLUSÃO PENDENTE':p.lab81_archived_at?' · Arquivado':p.lab81_closed_at?' · Encerrado':p.created_at?' · '+mgDate(p.created_at):''));
 $('mgFinancePool').innerHTML=$('mgPool').innerHTML;
 mgSyncPoolSelectors();
 // O Dashboard usa o resumo autorizado. O detalhamento pertence à tela Meus grupos.
 if(dashboard){mgStatus('Grupo selecionado.');return}
 if(mgCan('members')){
  mgRenderMembers();
  if(!mgArchived())mgStartInvites(s,g.id);
 }
 if(!mgArchived()&&mgCan('publish')){mgSavedOptions();if(mgPendingRecord){const rec=mgPendingRecord;mgPendingRecord=null;mgFillSaved(rec)}}else{mgSourceRecord=null;mgPendingRecord=null;for(const id of ['mgPoolName','mgPoolTarget','mgPoolGames','mgPoolPrice'])$(id).value=''}
 if(mgCan('audit')){
  const current=()=>cloudSession===s&&mgGroupId===g.id&&version===mgLoadVersion&&mgCan('audit');
  $('mgAuditList').textContent='Consultando histórico…';
  void mgList(s,'events',q+'&order=created_at.desc&limit=100').then(events=>{
   if(current())mgRenderAudit(events);
  }).catch(()=>{if(current())$('mgAuditList').textContent='Histórico indisponível. Atualize o grupo para tentar novamente.'});
 }
 await Promise.all([mgLoadPool(s),typeof wfLoad==='function'?wfLoad(s):null]);
 mgRequireSession(s);if(version!==mgLoadVersion||mgGroupId!==g.id)return;
 if($('mgTabTransparency').getAttribute('aria-selected')==='true')await tpLoad(s);
 if(typeof lcLoaded==='function')await lcLoaded(s);
}
function mgInviteURL(code){return 'https://wloiolanet.github.io/Mega/#convite='+encodeURIComponent(mgId(code))}
async function mgSendInvite(s,code){
 let result;try{result=await mgFetch(s,'/functions/v1/send-group-invite','POST',{code:mgId(code)})}catch(e){mgRequireSession(s);return 'Convite registrado; serviço de e-mail indisponível. Copie o link ou envie pelo WhatsApp.'}
 return result?.status==='accepted'?'Convite aceito pelo serviço de e-mail. A entrega na caixa de entrada ainda não é confirmada.':result?.status==='not_configured'?'Convite cadastrado; serviço de e-mail ainda não configurado. Copie o link ou use WhatsApp.':result?.status==='uncertain'?'Envio sem confirmação. Confira com o destinatário ou compartilhe o link individual.': 'Convite registrado; e-mail não confirmado. Verifique a configuração ou tente novamente mais tarde.';
}
// Convite de grupo e confirmação da conta são operações independentes.
// Os dados de autenticação só ficam no painel em memória durante esta sessão.
let mgInviteVersion=0;
function mgResetInvitePanel(){
 mgInviteVersion++;
 mgInvites=[];mgDelivery={};
 for(const id of ['mgInviteList','mgInviteDone','mgInviteStatus','mgInviteCount','mgInviteHistoryCount'])$(id).replaceChildren();
 $('mgInviteStatus').hidden=true;$('mgInviteHistory').hidden=true;$('mgInviteHistory').open=false;$('mgInviteHint').hidden=true;
}
function mgInviteNote(message,kind='info'){
 const box=$('mgInviteStatus');box.hidden=!message;box.textContent=message;box.dataset.kind=kind;
}
function mgInviteAdmin(){
 return mgPlatformAdmin&&mgCan('members')&&!mgSuspended&&!mgArchived();
}
function mgCheckInviteScope(s,group){
 mgRequireSession(s);
 if(!group||group!==mgGroupId||mgArchived()||!mgCan('members')||mgSuspended)throw Error('Selecione o grupo novamente.');
}
async function mgReadInvites(s,group,version){
 mgCheckInviteScope(s,group);
 const params={p_group:mgId(group)};
 const filter='&group_id=eq.'+group+'&revoked_at=is.null&limit=100';
 const [pending,history]=await Promise.all([
  mgList(s,'invites',filter+'&used_at=is.null&expires_at=gt.'+encodeURIComponent(new Date().toISOString())+'&order=created_at.desc,code.asc'),
  mgInviteAdmin()?mgList(s,'invites',filter+'&used_at=not.is.null&invited_email=not.is.null&order=used_at.desc,code.asc'):[]
 ]);
 const historyRows=history.filter(i=>i?.used_at);
 const completed=new Set(historyRows.map(i=>i.code));
 const rows=[...pending.filter(i=>i&&!i.used_at&&!completed.has(i.code)),...historyRows];
 mgCheckInviteScope(s,group);
 if(version!==mgInviteVersion)return null;
 const invites=rows.filter(i=>i&&isUUID(i.code)&&(!i.group_id||i.group_id===group));
 const inspect=mgInviteAdmin()&&invites.some(i=>i.invited_email&&!i.revoked_at);
 const [delivery,progress]=await Promise.all([
  mgFetch(s,'/rest/v1/rpc/lab770_delivery_status','POST',params).catch(()=>null),
  inspect?mgFetch(s,'/rest/v1/rpc/lab872_invite_progress','POST',params).catch(()=>null):[]
 ]);
 mgCheckInviteScope(s,group);
 const tracking=mgInviteAdmin()&&Array.isArray(progress)?new Map(progress.filter(r=>r&&isUUID(r.code)).map(r=>[r.code,r])):new Map();
 return {group,invites,delivery:delivery||{},tracking,unavailable:inspect&&!Array.isArray(progress)};
}
function mgInviteTime(value){
 return value&&Number.isFinite(Date.parse(value))?esc(mgDate(value)):'';
}
function mgInviteStep(label,value,state,time){
 const when=mgInviteTime(time);
 return '<li class="mi-step mi-'+state+'"><span class="mi-step-name">'+label+'</span><strong>'+value+'</strong>'+(when?'<time>'+when+'</time>':'')+'</li>';
}
function mgInviteProgress(i,r){
 const status=mgDelivery[i.code], sent=!!r.invite_sent_at||status==='accepted';
 const delivery=({accepted:'Aceito pelo provedor',processing:'Em processamento',failed:'Falha no envio',uncertain:'Sem confirmação'})[status]||(sent?'Aceito pelo provedor':'Sem registro');
 const hasAccount=!!r.account_created_at,verified=!!r.email_confirmed_at,joined=!!r.joined_at;
 const step=mgInviteStep;
 const steps=[
  step('Convite por e-mail',delivery,status==='failed'?'error':sent?'ok':'wait',r.invite_sent_at),
  step('Conta',hasAccount?'Criada':'Aguardando cadastro',hasAccount?'ok':'wait',r.account_created_at),
  step('E-mail de confirmação',r.confirmation_sent_at?'Enviado':hasAccount?'Sem registro':'Aguardando cadastro',r.confirmation_sent_at?'ok':'wait',r.confirmation_sent_at),
  step('Endereço de e-mail',verified?'Confirmado':hasAccount?'Pendente':'Aguardando cadastro',verified?'ok':'wait',r.email_confirmed_at),
  step('Entrada no grupo',joined?'Participante ativo':verified?'Aguardando entrada':'Pendente',joined?'ok':'wait',r.joined_at)
 ];
 const first=r.first_access_at?'Primeiro acesso registrado no aplicativo em '+mgInviteTime(r.first_access_at):'Primeiro acesso ao aplicativo ainda sem registro.';
 return '<ol class="mi-steps" aria-label="Progresso do convite">'+steps.join('')+'</ol><p class="hint mi-first">'+first+'</p>';
}
function mgResendHint(r){
 if(!r?.account_created_at||r.email_confirmed_at||r.joined_at)return '';
 const sent=Date.parse(r.confirmation_sent_at);
 if(!Number.isFinite(sent))return 'Não há registro de envio da confirmação. Confira o endereço cadastrado e verifique o envio no serviço de autenticação.';
 const elapsed=Date.now()-sent;
 if(elapsed>=0&&elapsed<60000)return 'Aguarde um minuto após o último envio e atualize os convites.';
 return 'O reenvio está indisponível para esta conta. Atualize os convites e confira a situação do cadastro.';
}
function mgPendingInvite(i,r){
 const code=mgId(i.code),email=i.invited_email;
 const basic=({accepted:'Aceito pelo serviço de e-mail',processing:'Envio em processamento',failed:'Falha no envio',uncertain:'Envio sem confirmação'})[mgDelivery[code]]||'Envio não confirmado';
 const resend=r?.can_resend===true&&!!r.account_created_at&&Number.isFinite(Date.parse(r.confirmation_sent_at))&&!r.email_confirmed_at&&!r.joined_at;
 const hint=resend?'':mgResendHint(r);
 const summary=!r?'':r.email_confirmed_at?'Aguardando entrada':r.account_created_at?'Aguardando confirmação':'Aguardando cadastro';
 return '<div class="mg-item mi-card"><div class="mi-title"><strong>'+(email?'Convite para '+esc(email):'Convite individual por link')+'</strong>'+
  (summary?'<span class="mi-badge">'+summary+'</span>':'')+'</div>'+
  '<p class="hint mi-expiry">Expira em '+mgInviteTime(i.expires_at)+(email&&!r?' · '+esc(basic):'')+'</p>'+
  (r?mgInviteProgress(i,r):'')+
  (email&&!r&&mgInviteAdmin()?'<p class="hint mi-warning">Acompanhamento do cadastro indisponível. Atualize os convites.</p>':'')+
  '<input readonly aria-label="Link de convite" value="'+esc(mgInviteURL(code))+'"><div class="controls">'+
  (resend?'<button type="button" class="btn" data-icon="mail" data-mg-confirm-resend="'+code+'">Reenviar e-mail de confirmação</button>':'')+
  '<button class="btn secondary" data-mg-copy="'+code+'">Copiar link</button><button class="btn secondary" data-mg-share="'+code+'">WhatsApp</button>'+
  (email&&!['accepted','uncertain','processing'].includes(mgDelivery[code])&&!r?.invite_sent_at&&!mgArchived()?'<button class="btn secondary" data-mg-send-email="'+code+'">Enviar e-mail do convite</button>':'')+
  '<button class="btn secondary" data-mg-invrevoke="'+code+'">Revogar</button></div>'+
  (hint?'<p class="hint mi-warning">'+esc(hint)+'</p>':'')+
  '<p class="mi-feedback" role="status" aria-live="polite" hidden></p></div>';
}
function mgStartInvites(s,group){
 mgInviteNote('Consultando convites…');
 const task=mgRefreshInvites(s,group),version=mgInviteVersion;
 void task.catch(()=>{
  if(s===cloudSession&&group===mgGroupId&&version===mgInviteVersion){
   mgInviteNote('Não foi possível consultar os convites. Clique em Atualizar convites.','error');
  }
 });
}
async function mgRefreshInvites(s,group){
 mgCheckInviteScope(s,group);
 const version=++mgInviteVersion;
 const next=await mgReadInvites(s,group,version);
 mgCheckInviteScope(s,group);
 if(!next||version!==mgInviteVersion)throw Error('A consulta foi substituída.');
 mgRenderInvites(next);
 return next;
}
mgBind('mgInviteRefresh',async s=>{
 const group=mgGroupId;
 mgInviteNote('Atualizando convites…');
 try{
  const next=await mgRefreshInvites(s,group);
  if(!next.unavailable)mgInviteNote('Convites atualizados.');mgStatus('Consulta de convites concluída.');
 }catch(e){
  if(s===cloudSession&&group===mgGroupId){
   mgResetInvitePanel();mgInviteNote('Não foi possível atualizar. Consulte os convites novamente.','error');
  }
  throw e;
 }
});
function mgInviteFeedback(code,kind,message){
 const el=$('mgInviteList').querySelector('[data-mg-copy="'+mgId(code)+'"]')?.closest('.mi-card')?.querySelector('.mi-feedback');
 if(!el){mgInviteNote(message,kind);return}
 el.hidden=false;el.dataset.kind=kind;el.textContent=message;
}
async function mgResendConfirmation(s,group,invite,previous){
 const code=mgId(invite.code);
 const canAct=()=>s===cloudSession&&group===mgGroupId&&mgInviteAdmin();
 if(!canAct()||!invite.invited_email||previous?.can_resend!==true||!Number.isFinite(Date.parse(previous.confirmation_sent_at))||previous.email_confirmed_at||previous.joined_at)return;
 if(!confirm('Reenviar o e-mail de confirmação da conta para '+invite.invited_email+'?\n\nO convite de '+mgGroup().name+' continua o mesmo.')){mgStatus('Reenvio cancelado.');return}
 let requested=false,accepted=false,details='';
 try{
  const email=await mgFetch(s,'/rest/v1/rpc/lab872_prepare_resend','POST',{p_group:mgId(group),p_code:code});
  if(!canAct())return;
  if(!email||typeof email!=='string'||email!==invite.invited_email)throw Error('Destinatário indisponível. Atualize o convite.');
  requested=true;
  await cloudRequest('/auth/v1/resend?redirect_to='+encodeURIComponent('https://wloiolanet.github.io/Mega/'),'POST',{type:'signup',email},false);
  accepted=true;
 }catch(e){
  if(!canAct())return;
  details=requested?(e instanceof TypeError?'Sem resposta do serviço. Verifique o horário do envio antes de tentar novamente.':e.message):'Reenvio não autorizado ou indisponível. '+e.message;
 }
 if(!canAct())return;
 let now;
 try{now=(await mgRefreshInvites(s,group)).tracking.get(code)}catch(_){/* A consulta falhou. Não repetir o envio. */}
 if(!canAct())return;
 const recorded=now?.confirmation_sent_at&&(!previous.confirmation_sent_at||Date.parse(now.confirmation_sent_at)>Date.parse(previous.confirmation_sent_at));
 const message=now?.email_confirmed_at?'O e-mail desta conta já foi confirmado.':
  accepted?(recorded?'Novo envio de confirmação registrado. Peça ao participante que confira o e-mail e o spam.':'Solicitação recebida. Atualize os convites para verificar o novo horário de envio.'):
  'Não foi possível confirmar o reenvio. '+details;
 mgInviteFeedback(code,accepted||now?.email_confirmed_at?'info':'error',message);mgStatus(message);
}
function mgRenderInvites({group,invites,delivery,tracking,unavailable}){
 if(group!==mgGroupId||!mgCan('members')||mgArchived())return;
 mgInvites=invites;mgDelivery=delivery;
 const live=invites.filter(i=>!i.used_at&&!i.revoked_at&&Date.parse(i.expires_at)>Date.now());
 const progress=i=>mgInviteAdmin()&&i.invited_email?tracking.get(i.code):null;
 $('mgInviteCount').textContent=String(live.length);
 $('mgInviteHint').hidden=!mgInviteAdmin();
 mgInviteNote(unavailable?'A consulta de cadastros falhou. Os convites continuam disponíveis.':'',unavailable?'error':'info');
 $('mgInviteList').innerHTML=live.length?live.map(i=>mgPendingInvite(i,progress(i))).join(''):'<p class="hint">Nenhum convite pendente.</p>';
 const done=invites.filter(i=>i.used_at&&!i.revoked_at&&progress(i)?.joined_at);
 $('mgInviteHistory').hidden=!done.length;
 $('mgInviteHistoryCount').textContent='('+done.length+')';
 $('mgInviteDone').innerHTML=done.map(i=>'<div class="mg-item mi-card"><strong>'+esc(i.invited_email)+'</strong>'+mgInviteProgress(i,progress(i))+'</div>').join('');
 for(const b of $('mgInviteList').querySelectorAll('[data-mg-confirm-resend]')){
  const invite=live.find(i=>i.code===b.dataset.mgConfirmResend);
  b.onclick=()=>mgAct(s=>mgResendConfirmation(s,group,invite,progress(invite)));
 }
 $('mgInviteList').querySelectorAll('[data-mg-copy]').forEach(b=>b.onclick=async()=>{try{await navigator.clipboard.writeText(mgInviteURL(b.dataset.mgCopy));mgStatus('Link copiado. Envie apenas à pessoa convidada.')}catch(_){mgStatus('Selecione e copie o link no campo do convite.')}});
 $('mgInviteList').querySelectorAll('[data-mg-share]').forEach(b=>b.onclick=()=>window.open('https://wa.me/?text='+encodeURIComponent('Convite individual para '+mgGroup().name+' no MegaSena Lab: '+mgInviteURL(b.dataset.mgShare)),'_blank','noopener,noreferrer'));
 $('mgInviteList').querySelectorAll('[data-mg-send-email]').forEach(b=>b.onclick=()=>mgAct(async s=>{const note=await mgSendInvite(s,b.dataset.mgSendEmail);await mgLoadGroup(s);mgStatus(note)}));
 $('mgInviteList').querySelectorAll('[data-mg-invrevoke]').forEach(b=>b.onclick=()=>mgAct(async s=>{if(!confirm('Revogar este convite?'))return;await mgRpc(s,'revoke_invite',{p_code:mgId(b.dataset.mgInvrevoke)});await mgLoadGroup(s);mgStatus('Convite revogado.')}));

}
// Deletion is distinct from revoking access; authorization and dependency checks are server-side.
async function mgDeleteMember(s,group,user,nickname,notify){
 const args={p_group:mgId(group),p_user:mgId(user)};
 let preview;
 try{preview=await mgRpc(s,'member_delete_preview',args)}catch(e){
  if(e.message.includes('HTTP 404'))throw Error('Exclusão ainda não habilitada no banco. Aplique a migração 7.6.4; revogar acesso continua disponível.');
  throw e;
 }
 if(!preview||typeof preview.allowed!=='boolean'||typeof preview.joined_at!=='string')throw Error('Resposta da verificação inválida.');
 if(!preview.allowed){notify('Não é possível excluir '+nickname+': existem cotas, pagamentos, visualizações ou histórico de premiação. Revogue o acesso para preservar esses registros.');return false}
 if(!confirm('Excluir '+nickname+' somente deste grupo? A conta de login, os outros grupos e os registros de auditoria serão preservados. Para voltar, será necessário novo convite.')){notify('Exclusão cancelada.');return false}
 await mgRpc(s,'delete_member',{...args,p_expected_joined_at:preview.joined_at});
 return true;
}
function mgRenderMembers(){
 const filter=$('mgMemberFilter').value,visible=mgMembers.filter(m=>filter==='all'||(filter==='active'?m.active:!m.active));
 const canRevoke=m=>m.active&&m.user_id!==mgGroup()?.owner_id&&m.user_id!==mgMe()&&(mgOwner()||m.access_role!=='administrator');
 const canDelete=m=>mgOwner()&&m.user_id!==mgGroup()?.owner_id&&m.user_id!==mgMe();
 $('mgMembers').innerHTML=visible.length?'<div class="tablewrap"><table><thead><tr><th>Integrante</th><th>Acesso</th><th>Ações</th></tr></thead><tbody>'+visible.map(m=>'<tr><td><div class="mg-person"><span class="mg-person-avatar" aria-hidden="true">'+esc((m.nickname||'?').trim().slice(0,1).toUpperCase())+'</span><strong>'+esc(m.nickname)+'</strong></div></td><td><span class="mg-role-chip '+(!m.active?'mg-role-revoked':m.user_id===mgGroup().owner_id?'mg-role-owner':'')+'">'+mgRoleLabel(m)+'</span></td><td><div class="mg-member-actions">'+(canRevoke(m)?'<button class="btn secondary" data-mg-revoke="'+mgId(m.user_id)+'">Revogar acesso</button>':'')+(canDelete(m)?'<button type="button" class="btn secondary mg-danger-outline" data-icon="trash-2" data-mg-delete-member="'+mgId(m.user_id)+'">Excluir do grupo</button>':'')+(!canRevoke(m)&&!canDelete(m)?'—':'')+'</div></td></tr>').join('')+'</tbody></table></div>':'<div class="empty">Nenhum integrante nesta situação.</div>';
 const notify=t=>{$('mgMemberNotice').textContent=t;mgStatus(t)};
 $('mgMembers').querySelectorAll('[data-mg-revoke]').forEach(b=>b.onclick=()=>mgAct(async s=>{if(!confirm('Revogar o acesso deste integrante? Os registros de cotas e pagamentos serão preservados.'))return;try{await mgRpc(s,'revoke_member',{p_group:mgId(mgGroupId),p_user:mgId(b.dataset.mgRevoke)});await mgLoadGroup(s);notify('Acesso revogado. O integrante continua no histórico.')}catch(e){notify(e.message)}}));
 $('mgMembers').querySelectorAll('[data-mg-delete-member]').forEach(b=>b.onclick=()=>mgAct(async s=>{
  const m=mgMembers.find(x=>x.user_id===b.dataset.mgDeleteMember);if(!m||!canDelete(m))return;
  try{if(await mgDeleteMember(s,mgGroupId,m.user_id,m.nickname,notify)){await mgLoadGroup(s);notify(m.nickname+' foi excluído somente deste grupo.')}}catch(e){notify(e.message)}
 }));
}
$('mgMemberFilter').onchange=()=>{if(mgCan('members')&&mgGroup()){ $('mgMemberNotice').textContent='';mgRenderMembers()}};
function mgClearPoolDetails(){
 mgAlloc=[];mgPayments=[];mgViewRows=[];
 for(const id of ['mgPoolDetail','mgFinanceDetail'])$(id).innerHTML='<div class="empty" role="status">Aguardando dados do bolão.</div>';
}
async function mgLoadPool(s){
 mgCloseReceipt();mgClearPoolDetails();
 const p=mgPool();if(!p){for(const id of ['mgPoolDetail','mgFinanceDetail'])$(id).innerHTML='<div class="empty">Nenhum bolão selecionado.</div>';mgStatus('Grupo carregado.');return}
 if(p.deleting_at){
  mgAlloc=[];mgPayments=[];mgViewRows=[];
  $('mgPoolDetail').innerHTML='<div class="mg-delete-pending"><span data-icon="alert-triangle"></span><div><h3>'+esc(p.name)+'</h3><p>Exclusão iniciada. O bolão está indisponível para os integrantes. Retome a remoção dos arquivos e registros restantes.</p></div>'+(mgOwner()?'<button class="btn mg-danger" id="mgDeletePool" data-icon="trash-2">Retomar exclusão</button>':'')+'</div>';
  $('mgFinanceDetail').innerHTML='<div class="empty">Bolão com exclusão pendente. Registros indisponíveis.</div>';
  mgBind('mgDeletePool',s=>mgOpenDelete(s,p));
mgStatus('Exclusão pendente.');return;
 }
 let data;
 try{
  data=await Promise.all([mgPoolRows(s,'allocations',p.id),mgPoolRows(s,'payments',p.id),mgPoolRows(s,'pool_views',p.id),typeof resSync==='function'?resSync(s):null]);
 }catch(e){
  if(cloudSession===s&&mgPoolId===p.id){
   for(const id of ['mgPoolDetail','mgFinanceDetail'])$(id).textContent='Dados do bolão incompletos. Atualize para consultar novamente.';
  }
  throw e;
 }
 mgRequireSession(s);if(mgPoolId!==p.id)return;
 const [alloc,payments,views]=data;
 mgAlloc=mgCan('finance')?alloc:alloc.filter(a=>a.user_id===mgMe());mgPayments=mgCan('finance')?payments:payments.filter(p=>p.user_id===mgMe());mgViewRows=views;
 mgRenderPool(p);if(typeof wfRenderDirectory==='function')wfRenderDirectory();mgStatus('Bolão e registros autorizados carregados.');
}
function mgPaySum(user,status='confirmed'){return mgPayments.filter(p=>p.user_id===user&&p.status===status).reduce((a,x)=>a+Number(x.amount_cents),0)}
function mgUploadField(id,submitId,accept='application/pdf,image/jpeg,image/png',amountId='',userId=''){
 const formats=accept==='application/pdf'?'PDF':accept==='image/jpeg'?'JPG':accept==='image/png'?'PNG':'PDF, JPG ou PNG';
 const safeId=esc(id),safeSubmit=esc(submitId);
 return '<div class="mg-upload" data-mg-upload data-submit="'+safeSubmit+'" data-amount="'+esc(amountId)+'" data-user="'+esc(userId)+'" data-valid="false">'+
 '<input class="mg-upload-native" id="'+safeId+'" type="file" accept="'+esc(accept)+'" aria-label="Comprovante bancário" tabindex="-1">'+
 '<button type="button" class="mg-dropzone" data-mg-pick aria-describedby="'+safeId+'-formats '+safeId+'-status"><span class="mg-upload-symbol" data-icon="file-up" aria-hidden="true"></span><strong data-mg-pick-text>Anexar comprovante bancário</strong><span class="mg-drop-instruction">Clique ou arraste um arquivo aqui</span><span id="'+safeId+'-formats" class="mg-drop-formats">'+formats+' · até 5 MB</span></button>'+
 '<div class="mg-file-selected" data-mg-selected hidden><span class="mg-file-symbol" data-icon="file-check" aria-hidden="true"></span><div class="mg-file-description"><strong data-mg-filename></strong><span data-mg-filesize></span></div><button class="mg-file-clear" type="button" data-icon="x" data-mg-clear aria-label="Remover arquivo selecionado" title="Remover arquivo selecionado"></button></div>'+
 '<p id="'+safeId+'-status" class="mg-file-status" data-mg-file-status role="status" aria-live="polite" hidden></p></div>';
}
function mgPayContext(pool,member=''){
 return '<div class="mg-pay-context"><span>Bolão</span><strong>'+esc(pool.name)+'</strong></div>'+(member?'<div class="mg-pay-context"><span>Participante</span><strong>'+esc(member)+'</strong></div>':'');
}
function mgPayMethod(){return '<div class="mg-pay-context mg-pay-method"><span>Forma de pagamento</span><strong>PIX</strong></div>';}
function mgPayPrivacy(){return '<p class="mg-pay-privacy"><span data-icon="lock" aria-hidden="true"></span>Arquivo privado vinculado ao pagamento</p>';}
// Situação individual: apenas dados de cotas e pagamentos autorizados por RLS.
function mgPaymentStatus(a,uid){
 const own=mgPayments.filter(x=>x.user_id===uid),paid=own.filter(x=>x.status==='confirmed').reduce((v,x)=>v+Number(x.amount_cents),0),pending=own.filter(x=>x.status==='submitted').reduce((v,x)=>v+Number(x.amount_cents),0);
 const due=a?Number(a.due_cents):null,balance=a?Math.max(0,due-paid):null;
 const latest=own.find(x=>['rejected','confirmed','submitted'].includes(x.status));
 if(!a)return {label:'Sem cota atribuída',tone:'neutral',icon:'info',detail:'Aguarde o administrador atribuir suas cotas. Não há valor a pagar registrado.',due,paid,pending,balance};
 if(balance===0)return {label:'Pagamento confirmado',tone:'success',icon:'check-circle',detail:'Saldo zerado por conferência manual.',due,paid,pending,balance};
 if(own.some(x=>x.status==='uploading'))return {label:'Envio incompleto',tone:'warning',icon:'upload',detail:'O comprovante ainda não foi finalizado.',due,paid,pending,balance};
 if(own.some(x=>x.status==='submitted'))return {label:'Em conferência',tone:'warning',icon:'clock',detail:'O comprovante aguarda conferência do administrador.',due,paid,pending,balance};
 if(latest?.status==='rejected')return {label:'Comprovante recusado',tone:'danger',icon:'circle-alert',detail:'Consulte a situação do comprovante abaixo.',due,paid,pending,balance};
 return {label:paid>0?'Pagamento parcial':'Pagamento pendente',tone:'danger',icon:'circle-alert',detail:'Existe saldo em aberto para suas cotas.',due,paid,pending,balance};
}
function mgPaymentChip(st){
 return '<span class="mg-pay-status-chip '+st.tone+'" data-icon="'+st.icon+'">'+esc(st.label)+'</span>';
}
function mgMyPaymentBanner(){
 const a=mgAlloc.find(x=>x.user_id===mgMe()),st=mgPaymentStatus(a,mgMe());
 return '<section class="mg-pay-summary '+st.tone+'" aria-label="Minha situação financeira"><div class="mg-pay-summary-head"><div><h3><span data-icon="wallet" aria-hidden="true"></span> Minha situação financeira</h3><p class="hint">'+esc(st.detail)+'</p></div>'+mgPaymentChip(st)+'</div>'+(a?'<div class="mg-pay-summary-grid">'+[['Minhas cotas',String(a.shares)],['Valor atribuído',mgMoney(st.due)],['Confirmado',mgMoney(st.paid)],['Em conferência',mgMoney(st.pending)],['Saldo em aberto',mgMoney(st.balance)]].map(([k,v])=>'<div><span>'+esc(k)+'</span><strong>'+esc(v)+'</strong></div>').join('')+'</div>':'')+'</section>';
}
function mgRenderPool(p){
 if(!Lab5.safeGames(p.games))throw Error('Jogos do bolão inválidos.');
 const locked=mgArchived()||!!p.lab81_closed_at;
 const result=Lab5.targetResult({kind:p.kind,target:p.target},fullRows,viradaRows);
 let html='<div class="mg-pool-heading"><div><h3>'+esc(p.name)+'</h3><p class="hint">'+esc(p.kind==='virada'?'Mega da Virada '+p.target:'Concurso '+p.target)+' · '+p.games.length+' jogo(s)</p></div><span class="mg-result-chip '+(result?'mg-result-ready':'')+'" data-icon="'+(result?'check-circle':'clock')+'">'+(result?'Resultado disponível':'Aguardando resultado')+'</span></div>';
 if(mgOwner()&&!locked)html+='<div class="mg-pool-management"><div><strong>Gerenciamento do bolão</strong><p class="hint">Ação exclusiva do proprietário. A exclusão remove somente os registros deste bolão.</p></div><button type="button" class="btn mg-danger-outline" id="mgDeletePool" data-icon="trash-2">Excluir bolão</button></div>';
 if(typeof wfPoolControls==='function')html+=wfPoolControls(p,result);
 html+=mgMyPaymentBanner()+'<div class="controls mg-finance-link"><button id="mgOpenFinance" type="button" class="btn secondary" data-icon="wallet">Cotas e pagamentos</button></div>';
 if(typeof resPoolSummary==='function')html+=resPoolSummary(p,result);
 html+='<details id="mgGamesDetails" class="mg-details"><summary>Visualizar jogos e acertos</summary><div class="tablewrap"><table><thead><tr><th>Jogo</th><th>Dezenas</th><th>Acertos</th></tr></thead><tbody>'+p.games.map((g,i)=>{const c=result?g.filter(n=>result.nums.includes(n)):[];return '<tr><td>'+(i+1)+'</td><td><div class="balls">'+balls(g,c)+'</div></td><td>'+(result?c.length+'/6':'—')+'</td></tr>'}).join('')+'</tbody></table></div></details>';
 html+='<div id="mgTracking"></div>';
 if(mgCan('publish'))html+='<div class="controls"><button id="mgSharePool" class="btn secondary">Compartilhar link no WhatsApp</button></div>';
 if(mgCan('publish')&&!locked){const recipients=mgMembers.filter(m=>m.active&&m.user_id!==mgMe());html+='<details class="mg-details"><summary><span data-icon="mail" aria-hidden="true"></span> Notificar integrantes por e-mail</summary><p class="hint">Aviso de publicação sem revelar jogos, pagamentos ou comprovantes. Selecione um integrante ativo; apenas contas com e-mail confirmado podem receber.</p><div class="controls"><div class="field"><label for="mgMailRecipient">Destinatário</label><select id="mgMailRecipient"><option value="">Selecione</option>'+recipients.map(m=>'<option value="'+mgId(m.user_id)+'">'+esc(m.nickname)+'</option>').join('')+'</select></div><button id="mgMailPool" class="btn secondary" data-icon="send">Enviar aviso</button></div></details>'}
 const poolHtml=html;
 const me=mgAlloc.find(a=>a.user_id===mgMe()),owner=mgCan('finance');
 html='<div class="mg-pool-heading"><div><h3>'+esc(p.name)+'</h3><p class="hint">'+esc(p.kind==='virada'?'Mega da Virada '+p.target:'Concurso '+p.target)+' · '+p.games.length+' jogo(s)</p></div><span class="mg-finance-private" data-icon="lock">'+(owner?'Gestão financeira':'Meus registros')+'</span></div>';
 if(owner){
  const total=mgAlloc.reduce((n,a)=>n+Number(a.due_cents),0),shares=mgAlloc.reduce((n,a)=>n+Number(a.shares),0);
  const paid=mgPayments.filter(x=>x.status==='confirmed').reduce((n,a)=>n+Number(a.amount_cents),0),pending=mgPayments.filter(x=>x.status==='submitted'),balance=mgAlloc.reduce((n,a)=>n+mgPaymentStatus(a,a.user_id).balance,0);
  const stats=[['ticket','Total de cotas',String(shares)],['wallet','Valor atribuído',mgMoney(total)],['check-circle','Confirmado',mgMoney(paid)],['clock','Em conferência',mgMoney(pending.reduce((n,p)=>n+Number(p.amount_cents),0))],['circle-alert','Saldo a receber',mgMoney(balance)]];
  html+='<div class="mg-finance-kpis" id="mgFinanceTotals">'+stats.map(([icon,k,v])=>'<div class="mg-finance-kpi"><span data-icon="'+icon+'">'+esc(k)+'</span><strong>'+esc(v)+'</strong></div>').join('')+'</div>';
  const rows=[...mgAlloc.map(a=>({a,uid:a.user_id})),...mgMembers.filter(m=>m.active&&!mgAlloc.some(a=>a.user_id===m.user_id)).map(m=>({a:null,uid:m.user_id}))];
  html+='<section class="mg-finance-roster"><div class="mg-section-heading"><span class="mg-section-icon" data-icon="users-round" aria-hidden="true"></span><div><h3>Cotas por integrante</h3><p class="hint">'+rows.length+' integrante(s) · '+mgAlloc.length+' com cotas atribuídas</p></div></div><div class="mg-finance-filters"><div class="field"><label for="mgFinanceSearch">Localizar integrante</label><input id="mgFinanceSearch" type="search" placeholder="Buscar pelo nome"></div><div class="field"><label for="mgFinanceFilter">Situação</label><select id="mgFinanceFilter"><option value="all">Todas</option><option value="none">Sem cotas</option><option value="open">Saldo em aberto</option><option value="review">Em conferência</option><option value="paid">Confirmado</option></select></div></div><div class="tablewrap"><table id="mgFinanceRoster"><thead><tr><th>Participante</th><th>Cotas</th><th>Valor atribuído</th><th>Confirmado</th><th>Em conferência</th><th>Saldo</th><th>Situação</th>'+(locked?'':'<th>Ação</th>')+'</tr></thead><tbody>'+rows.map(({a,uid})=>{const st=mgPaymentStatus(a,uid),active=mgMembers.some(m=>m.user_id===uid&&m.active);return '<tr data-mg-finance-row data-name="'+esc(mgName(uid))+'" data-state="'+(!a?'none':st.balance===0?'paid':'open')+'" data-review="'+(st.pending>0?'yes':'no')+'"><td><strong>'+esc(mgName(uid))+'</strong></td><td>'+(a?a.shares:'—')+'</td><td>'+(a?mgMoney(st.due):'—')+'</td><td>'+mgMoney(st.paid)+'</td><td>'+mgMoney(st.pending)+'</td><td>'+(a?mgMoney(st.balance):'—')+'</td><td>'+mgPaymentChip(st)+'</td>'+(locked?'':'<td>'+(active?'<button class="btn secondary mg-finance-edit" type="button" data-mg-edit-allocation="'+mgId(uid)+'" data-icon="'+(a?'pencil':'plus')+'">'+(a?'Editar':'Atribuir')+'</button>':'—')+'</td>')+'</tr>'}).join('')+'</tbody></table></div><p id="mgFinanceNoMatch" class="hint" hidden>Nenhum integrante corresponde aos filtros.</p></section>';
  if(!locked)html+='<details class="mg-details" id="mgAllocationForm" open><summary data-icon="ticket">Atribuir ou editar cotas</summary><div class="controls"><div class="field"><label for="mgAllocUser">Integrante</label><select id="mgAllocUser"><option value="">Selecione</option>'+mgMembers.filter(m=>m.active).map(m=>'<option value="'+mgId(m.user_id)+'">'+esc(m.nickname)+'</option>').join('')+'</select></div><div class="field"><label for="mgAllocShares">Quantidade de cotas</label><input id="mgAllocShares" type="number" min="1" max="100000" value="1"></div><div class="field"><label for="mgAllocDue">Valor total das cotas (R$)</label><input id="mgAllocDue" inputmode="decimal" placeholder="50,00"></div><button id="mgAllocSave" class="btn" data-icon="save">Salvar cotas</button></div><p class="hint">Selecione um integrante para carregar suas cotas existentes. Não altere cotas após registrar pagamento.</p></details>';
  const eligible=mgAlloc.filter(a=>mgMembers.some(m=>m.user_id===a.user_id&&m.active)&&Number(a.due_cents)>mgPaySum(a.user_id)&&!mgPayments.some(x=>x.user_id===a.user_id&&['uploading','submitted'].includes(x.status)));
  html+='<details class="mg-details" open><summary>Anexar comprovante de um integrante</summary><p class="hint">Anexe somente um comprovante bancário de Pix já realizado. O registro identifica quem está enviando e ficará pendente de conferência; não movimenta dinheiro.</p>';
  if(eligible.length)html+='<div class="mg-payform mg-receipt-form"><div class="mg-pay-layout"><div class="mg-pay-information">'+mgPayContext(p)+'<div class="field"><label for="mgAdminPayUser">Participante com saldo</label><select id="mgAdminPayUser"><option value="">Selecione o integrante</option>'+eligible.map(a=>'<option value="'+mgId(a.user_id)+'">'+esc(mgName(a.user_id))+' · saldo '+mgMoney(Number(a.due_cents)-mgPaySum(a.user_id))+'</option>').join('')+'</select></div><div class="mg-pay-values"><div class="field"><label for="mgAdminPayAmount">Valor pago (R$)</label><input id="mgAdminPayAmount" inputmode="decimal" placeholder="0,00"></div>'+mgPayMethod()+'</div><p id="mgAdminPayBalance" class="hint">Selecione o integrante após atribuir as cotas.</p></div><div class="mg-pay-attachment"><div class="mg-field-title">Comprovante bancário</div>'+mgUploadField('mgAdminPayFile','mgAdminPaySubmit','application/pdf,image/jpeg,image/png','mgAdminPayAmount','mgAdminPayUser')+mgPayPrivacy()+'</div></div><div class="mg-pay-submit"><span class="hint">O registro ficará pendente de conferência.</span><button id="mgAdminPaySubmit" class="btn" data-icon="upload" disabled>Anexar comprovante</button></div></div>';
  else html+='<p class="notice">Nenhum integrante com cota ativa, saldo em aberto e sem pagamento pendente. Atribua cotas acima ou confira os envios existentes.</p>';
  html+='</details>';
 }
 const myPay=mgPayments.filter(pay=>pay.user_id===mgMe()),myPending=myPay.find(pay=>pay.status==='uploading'||pay.status==='submitted');
 html+=mgMyPaymentBanner();
 if(me){const paid=mgPaySum(mgMe()),balance=Number(me.due_cents)-paid;
  if(!locked&&mgCan('receipt')&&balance>0&&!myPending)html+='<div class="mg-payform mg-receipt-form"><h3>Registrar Pix já realizado</h3><p class="hint">Envie somente o comprovante do seu próprio pagamento. Visível a você e ao administrador do grupo. Não é cobrança, transferência ou validação bancária.</p><div class="mg-pay-layout"><div class="mg-pay-information">'+mgPayContext(p,mgName(mgMe()))+'<div class="mg-pay-values"><div class="field"><label for="mgPayAmount">Valor pago (R$)</label><input id="mgPayAmount" inputmode="decimal" value="'+esc((balance/100).toFixed(2).replace('.',','))+'"></div>'+mgPayMethod()+'</div></div><div class="mg-pay-attachment"><div class="mg-field-title">Comprovante bancário</div>'+mgUploadField('mgPayFile','mgPaySubmit','application/pdf,image/jpeg,image/png','mgPayAmount')+mgPayPrivacy()+'</div></div><div class="mg-pay-submit"><span class="hint">O registro ficará pendente de conferência.</span><button id="mgPaySubmit" class="btn" data-icon="upload" disabled>Enviar comprovante</button></div></div>';
  else if(myPending)html+='<p class="notice">'+esc(mgState(myPending.status))+'. Acompanhe o registro abaixo; somente um envio em aberto por bolão.</p>';
  else html+='<p class="notice">'+(locked?'Bolão em modo somente consulta.':balance<=0?'Saldo zerado pela conferência manual do administrador.':'Seu perfil permite somente consultar os registros.')+'</p>';
 }
 if(locked)html+='<p class="notice">Somente consulta: registros e comprovantes preservados.</p>';
 html+='<h3>'+(owner?'Pagamentos e conferência':'Meus comprovantes')+'</h3>';
 html+=mgPayments.length?mgPayments.map(pay=>{
  const own=pay.user_id===mgMe(),id=mgId(pay.id);
  let buttons='';
  if(!locked&&pay.status==='uploading'&&(owner||own&&mgCan('receipt')))buttons='<div class="mg-retry-form"><div class="mg-field-title">Retomar envio do comprovante</div>'+mgUploadField('file-'+id,'mgRetry-'+id,pay.mime)+mgPayPrivacy()+'<div class="controls mg-retry-actions"><button class="btn" id="mgRetry-'+id+'" data-mg-retry="'+id+'" data-icon="upload" disabled>Enviar arquivo</button><button class="btn secondary" data-mg-finalize="'+id+'">Confirmar arquivo já enviado</button><button class="btn secondary" data-mg-cancel="'+id+'">Cancelar envio</button></div></div>';
  if(['submitted','confirmed','rejected'].includes(pay.status))buttons+='<div class="controls"><button class="btn secondary" data-mg-preview="'+id+'">Visualizar comprovante</button><button class="btn secondary" data-mg-download="'+id+'">Baixar arquivo original</button></div>';
  if(!locked&&owner&&pay.status==='submitted')buttons+='<div class="controls"><div class="field"><label for="note-'+id+'">Observação da conferência</label><input id="note-'+id+'" maxlength="300" placeholder="Opcional"></div><button class="btn" data-mg-confirm="'+id+'">Confirmar manualmente</button><button class="btn secondary" data-mg-reject="'+id+'">Recusar</button></div>';
  if(!locked&&owner&&['submitted','confirmed','rejected'].includes(pay.status)&&pay.submitted_at)buttons+='<div class="controls"><button type="button" class="btn secondary" data-icon="mail" data-mg-mail-receipt="'+id+'">Avisar recebimento por e-mail</button></div>';
  const actorLabel=uid=>uid?(uid===mgMe()?'Você':mgMembers.find(m=>m.user_id===uid)?.nickname||(uid===pay.user_id?mgName(uid):'Conta autorizada')):'Não registrado';
  const provenance=[['Registro criado por',actorLabel(pay.created_by||pay.user_id)],['Arquivo enviado por',pay.uploaded_by?actorLabel(pay.uploaded_by):'Não registrado'],['Envio finalizado por',pay.submitted_by?actorLabel(pay.submitted_by):'—'],['Conferido por',pay.reviewed_by?actorLabel(pay.reviewed_by):'—']];
  const receiptMeta='<div class="mg-receipt-meta">'+provenance.map(([label,value])=>'<div>'+esc(label)+'<strong>'+esc(value)+'</strong></div>').join('')+(pay.receipt_size_bytes?'<div>Tamanho<strong>'+esc((Number(pay.receipt_size_bytes)/1024).toFixed(1).replace('.',',')+' KB')+'</strong></div>':'')+(pay.reviewed_at?'<div>Data da conferência<strong>'+esc(mgDate(pay.reviewed_at))+'</strong></div>':'')+'</div>';
  return '<div class="mg-item"><div class="card-head"><div><strong>'+esc(mgName(pay.user_id))+' · '+mgMoney(pay.amount_cents)+'</strong><p class="hint">Pix · '+esc(mgDate(pay.submitted_at||pay.created_at))+'</p></div><span class="pro-tag '+(pay.status==='confirmed'?'':'tag-warning')+'">'+esc(mgState(pay.status))+'</span></div>'+receiptMeta+(pay.review_note?'<p class="hint">'+esc(pay.review_note)+'</p>':'')+buttons+'</div>';
 }).join(''):'<p class="hint">Nenhum pagamento registrado.</p>';
 $('mgPoolDetail').innerHTML=poolHtml;
 $('mgFinanceDetail').innerHTML=html;
 if(typeof wfBindPool==='function')wfBindPool(p);
 $('mgOpenFinance').onclick=()=>mgUiSelect('finance');
 if($('mgFinanceSearch')){
  const filter=()=>{const q=$('mgFinanceSearch').value.trim().toLocaleLowerCase('pt-BR'),state=$('mgFinanceFilter').value;let count=0;for(const r of $('mgFinanceRoster').querySelectorAll('[data-mg-finance-row]')){r.hidden=!(r.dataset.name.toLocaleLowerCase('pt-BR').includes(q)&&(state==='all'||(state==='review'?r.dataset.review==='yes':r.dataset.state===state)));if(!r.hidden)count++}$('mgFinanceNoMatch').hidden=count!==0};
  $('mgFinanceSearch').oninput=filter;$('mgFinanceFilter').onchange=filter;filter();
  for(const b of $('mgFinanceRoster').querySelectorAll('[data-mg-edit-allocation]'))b.onclick=()=>{const form=$('mgAllocationForm'),select=$('mgAllocUser');if(!form||!select)return;form.open=true;select.value=b.dataset.mgEditAllocation;select.onchange();select.focus();form.scrollIntoView({block:'nearest',behavior:'smooth'})};
 }
 if(locked){
  $('mgAllocSave')?.closest('.controls')?.setAttribute('hidden','');
  $('mgAdminPaySubmit')?.closest('details')?.setAttribute('hidden','');
  if(!$('mgAdminPaySubmit')){for(const d of $('mgFinanceDetail').querySelectorAll('details'))if(d.querySelector('summary')?.textContent.includes('Anexar comprovante de um integrante'))d.hidden=true}
 }
 if(typeof mgReceiptInit==='function')mgReceiptInit($('mgFinanceDetail'));
 mgRenderTracking(p);
 mgBind('mgDeletePool',s=>mgOpenDelete(s,p));
 mgBind('mgMailPool',async s=>{const uid=$('mgMailRecipient').value;if(!uid||!mgMembers.some(m=>m.active&&m.user_id===uid))throw Error('Selecione um integrante ativo.');if(!confirm('Enviar aviso de publicação para '+mgName(uid)+'?'))return;await mgSendNotice(s,{kind:'pool',target:mgId(p.id),user:mgId(uid)})});
 $('mgFinanceDetail').querySelectorAll('[data-mg-mail-receipt]').forEach(b=>b.onclick=()=>mgAct(async s=>{if(!confirm('Enviar aviso de recebimento somente ao titular deste comprovante?'))return;await mgSendNotice(s,{kind:'receipt',target:mgId(b.dataset.mgMailReceipt)})}));

 $('mgGamesDetails').ontoggle=()=>{if($('mgGamesDetails')?.open&&mgPoolId===p.id)mgMarkViewed(p,false)};
 if($('mgSharePool'))$('mgSharePool').onclick=()=>window.open('https://wa.me/?text='+encodeURIComponent('Bolão privado no MegaSena Lab: '+p.name+'\nhttps://wloiolanet.github.io/Mega/#grupo='+mgId(p.group_id)+'&bolao='+mgId(p.id)),'_blank','noopener,noreferrer');

 mgBind('mgAllocSave',async s=>{const user=mgId($('mgAllocUser').value);const shares=mgPositive($('mgAllocShares').value,100000),due=mgCents($('mgAllocDue').value);await mgRpc(s,'set_allocation',{p_pool:mgId(mgPoolId),p_user:user,p_shares:shares,p_due_cents:due});await mgLoadPool(s);mgStatus('Cotas gravadas no banco.')});
 if($('mgAllocUser'))$('mgAllocUser').onchange=()=>{const a=mgAlloc.find(x=>x.user_id===$('mgAllocUser').value);if(a){$('mgAllocShares').value=a.shares;$('mgAllocDue').value=(Number(a.due_cents)/100).toFixed(2).replace('.',',')}else{$('mgAllocShares').value=1;$('mgAllocDue').value=''}};
 if($('mgAdminPayUser'))$('mgAdminPayUser').onchange=()=>{const a=mgAlloc.find(x=>x.user_id===$('mgAdminPayUser').value);const balance=a?Number(a.due_cents)-mgPaySum(a.user_id):0;$('mgAdminPayAmount').value=a?(balance/100).toFixed(2).replace('.',','):'';$('mgAdminPayBalance').textContent=a?'Saldo em aberto de '+mgName(a.user_id)+': '+mgMoney(balance):'Selecione o integrante após atribuir as cotas.';if(typeof mgReceiptRefreshControls==='function')mgReceiptRefreshControls()};
 mgBind('mgAdminPaySubmit',async s=>{
  if(!mgCan('finance'))throw Error('Operação não autorizada.');
  const user=mgId($('mgAdminPayUser').value),file=$('mgAdminPayFile').files[0],amount=mgCents($('mgAdminPayAmount').value),a=mgAlloc.find(x=>x.user_id===user);
  if(!a||amount>Number(a.due_cents)-mgPaySum(user))throw Error('Valor maior que o saldo do integrante.');
  await mgValidateFile(file);if(!confirm('Anexar comprovante de Pix já realizado, no valor de '+mgMoney(amount)+', para '+mgName(user)+' no grupo '+mgGroup().name+'? O pagamento ficará pendente de conferência.'))return;
  const id=mgId(await mgRpc(s,'begin_payment_for',{p_pool:mgId(mgPoolId),p_user:user,p_amount:amount,p_mime:file.type}));
  const path=mgId(mgGroupId)+'/'+mgId(mgPoolId)+'/'+user+'/'+id;
  try{await mgUpload(s,id,path,file);await mgLoadPool(s);mgStatus('Comprovante anexado para o integrante. Aguardando conferência.')}catch(e){if(cloudSession===s){await mgLoadPool(s);mgStatus('Registro criado, envio não confirmado. Use Retomar envio ou Confirmar arquivo já enviado. '+e.message)}}
 });
 mgBind('mgPaySubmit',async s=>{
  const file=$('mgPayFile').files[0],amount=mgCents($('mgPayAmount').value);
  await mgValidateFile(file);if(!confirm('Registrar '+mgMoney(amount)+' como Pix já realizado e enviar este comprovante privado ao administrador do grupo?'))return;
  const id=mgId(await mgRpc(s,'begin_payment',{p_pool:mgId(mgPoolId),p_amount:amount,p_mime:file.type}));
  const path=mgId(mgGroupId)+'/'+mgId(mgPoolId)+'/'+mgId(mgMe())+'/'+id;
  try{await mgUpload(s,id,path,file);await mgLoadPool(s);mgStatus('Comprovante enviado. Aguardando conferência do administrador.')}catch(e){if(cloudSession===s){await mgLoadPool(s);mgStatus('Registro criado, envio não confirmado. Use Retomar envio ou Confirmar arquivo já enviado. '+e.message)}}
 });
 $('mgFinanceDetail').querySelectorAll('[data-mg-retry]').forEach(b=>b.onclick=()=>mgAct(async s=>{const p=mgPayments.find(x=>x.id===b.dataset.mgRetry),file=$('file-'+p.id).files[0];await mgValidateFile(file,p.mime);await mgUpload(s,p.id,p.receipt_path,file);await mgLoadPool(s);mgStatus('Comprovante enviado para conferência.')}));
 $('mgFinanceDetail').querySelectorAll('[data-mg-finalize]').forEach(b=>b.onclick=()=>mgAct(async s=>{await mgRpc(s,'submit_payment',{p_payment:mgId(b.dataset.mgFinalize)});await mgLoadPool(s);mgStatus('Comprovante recebido. Aguardando conferência.')}));
 $('mgFinanceDetail').querySelectorAll('[data-mg-cancel]').forEach(b=>b.onclick=()=>mgAct(async s=>{if(!confirm('Cancelar tentativa de envio? O registro ficará no histórico, sem confirmar pagamento.'))return;await mgRpc(s,'cancel_upload',{p_payment:mgId(b.dataset.mgCancel)});await mgLoadPool(s);mgStatus('Envio cancelado.')}));
 $('mgFinanceDetail').querySelectorAll('[data-mg-preview]').forEach(b=>b.onclick=()=>mgAct(async s=>{const p=mgPayments.find(x=>x.id===b.dataset.mgPreview);await mgPreview(s,p);mgStatus('Comprovante obtido pelo acesso autorizado.')}));
 $('mgFinanceDetail').querySelectorAll('[data-mg-download]').forEach(b=>b.onclick=()=>mgAct(async s=>{const p=mgPayments.find(x=>x.id===b.dataset.mgDownload);await mgDownload(s,p);mgStatus('Comprovante obtido pelo acesso autorizado.')}));
 for(const accept of [true,false])$('mgFinanceDetail').querySelectorAll(accept?'[data-mg-confirm]':'[data-mg-reject]').forEach(b=>b.onclick=()=>mgAct(async s=>{const id=mgId(accept?b.dataset.mgConfirm:b.dataset.mgReject);if(!confirm(accept?'Você conferiu o comprovante e o crédito na conta recebedora? Registrar confirmação manual?':'Registrar recusa manual deste comprovante?'))return;await mgRpc(s,'review_payment',{p_payment:id,p_accept:accept,p_note:$('note-'+id).value.trim().slice(0,300)});await mgLoadPool(s);mgStatus(accept?'Pagamento confirmado manualmente.':'Pagamento recusado manualmente.')}));
}
function mgRenderAudit(events){
 const labels={bolao_renomeado:'Bolão renomeado',bolao_encerrado:'Bolão encerrado',bolao_arquivado:'Bolão arquivado',bolao_restaurado:'Bolão restaurado',bolao_reaberto:'Bolão reaberto',integrante_excluido:'Integrante excluído do grupo',preco_referencia_alterado:'Preço de referência alterado',despesa_registrada:'Despesa registrada',comprovante_despesa_anexado:'Comprovante de despesa anexado',envio_despesa_cancelado:'Envio de despesa cancelado',despesa_anulada:'Despesa anulada',bolao_exclusao_iniciada:'Exclusão do bolão iniciada',bolao_excluido:'Bolão excluído definitivamente',integrante_adicionado:'Integrante adicionado',acesso_revogado:'Acesso revogado',acesso_reativado:'Acesso reativado',perfil_alterado:'Perfil alterado',grupo_permissao_criado:'Grupo de permissões criado',grupo_permissao_alterado:'Grupo de permissões alterado',grupo_permissao_atribuido:'Grupo de permissões atribuído',grupo_permissao_excluido:'Grupo de permissões excluído',convite_criado:'Convite criado',convite_revogado:'Convite revogado',convite_aceito:'Convite aceito',bolao_publicado:'Bolão publicado',cotas_atualizadas:'Cotas atualizadas',registro_pix_criado:'Registro Pix criado',pix_submitted:'Comprovante enviado',pix_confirmed:'Pagamento conferido',pix_rejected:'Comprovante recusado',pix_cancelled:'Envio cancelado',bolao_visualizado:'Bolão visualizado',ciencia_confirmada:'Ciência confirmada'};
 $('mgAuditList').innerHTML=events.length?'<div class="tablewrap"><table><thead><tr><th>Data e hora</th><th>Ação</th><th>Conta</th></tr></thead><tbody>'+events.map(e=>'<tr><td>'+esc(mgDate(e.created_at))+'</td><td>'+esc(labels[e.action]||e.action)+'</td><td>'+esc(e.actor_id?mgName(e.actor_id):'Sistema')+'</td></tr>').join('')+'</tbody></table></div>':'<p class="hint">Nenhuma operação registrada desde o início da auditoria.</p>';
}
function mgRenderTracking(p){
 const el=$('mgTracking');if(!el)return;
 const own=mgViewRows.find(v=>v.user_id===mgMe());
 let html='<p class="hint">'+(mgArchived()?'Grupo arquivado: novas visualizações não são registradas.':'A abertura da lista de jogos é registrada com a data e hora para acompanhamento pelo administrador autorizado. Isso não comprova leitura integral.')+'</p>';
 if(!mgArchived()&&mgCan('ack'))html+='<div class="controls"><span class="pro-tag">'+(own?.ack_at?'Ciência confirmada em '+esc(mgDate(own.ack_at)):own?'Visualizado em '+esc(mgDate(own.first_seen_at)):'Abra a lista de jogos')+'</span><button id="mgAck" class="btn secondary" '+(!own||own.ack_at?'disabled':'')+'>Confirmar ciência</button></div>';
 if(mgCan('audit')){
  const active=mgMembers.filter(m=>m.active),seen=active.filter(m=>mgViewRows.some(v=>v.user_id===m.user_id)).length,acked=active.filter(m=>mgViewRows.some(v=>v.user_id===m.user_id&&v.ack_at)).length;
  html+='<details class="mg-details" open><summary>Visualizações do bolão</summary><div class="mg-statrow">'+[['Integrantes ativos',active.length],['Visualizaram',seen],['Pendentes',active.length-seen],['Ciência confirmada',acked]].map(([k,v])=>'<div class="theory-tile"><span>'+esc(k)+'</span><strong>'+v+'</strong></div>').join('')+'</div><div class="mg-progress"><span style="width:'+(active.length?100*seen/active.length:0)+'%"></span></div><div class="tablewrap"><table><thead><tr><th>Integrante</th><th>Primeira abertura</th><th>Última abertura</th><th>Ciência</th></tr></thead><tbody>'+active.map(m=>{const v=mgViewRows.find(x=>x.user_id===m.user_id);return '<tr><td>'+esc(m.nickname)+'</td><td>'+esc(v?mgDate(v.first_seen_at):'Pendente')+'</td><td>'+esc(v?mgDate(v.last_seen_at):'—')+'</td><td>'+esc(v?.ack_at?mgDate(v.ack_at):'—')+'</td></tr>'}).join('')+'</tbody></table></div><p class="hint">Contagem desde a atualização 7.0.3; aberturas anteriores não foram registradas.</p></details>';
 }
 el.innerHTML=html;
 if($('mgAck'))$('mgAck').onclick=()=>mgMarkViewed(p,true);
}
async function mgMarkViewed(p,ack){
 const session=cloudSession;if(!session||mgArchived()||mgPoolId!==p.id)return;
 if(ack&&!confirm('Confirmar que você tomou ciência deste bolão?'))return;
 try{await mgRpc(session,'mark_view',{p_pool:mgId(p.id),p_ack:ack});if(cloudSession!==session||mgPoolId!==p.id)return;mgViewRows=await mgPoolRows(session,'pool_views',p.id);if(cloudSession!==session||mgPoolId!==p.id)return;mgRenderTracking(p);mgStatus(ack?'Ciência confirmada.':'Visualização registrada.')}
 catch(e){if(cloudSession===session&&mgPoolId===p.id)mgStatus('Não foi possível registrar a visualização: '+e.message)}
}
async function mgValidateFile(file,mime){
 if(!file||!['application/pdf','image/jpeg','image/png'].includes(file.type)||file.size<1||file.size>5242880||mime&&file.type!==mime)throw Error('Selecione um PDF, JPG ou PNG válido de até 5 MB, no mesmo formato do registro.');
 const a=new Uint8Array(await file.slice(0,8).arrayBuffer()),ok=file.type==='application/pdf'?a[0]===37&&a[1]===80&&a[2]===68&&a[3]===70&&a[4]===45:file.type==='image/jpeg'?a[0]===255&&a[1]===216&&a[2]===255:a[0]===137&&a[1]===80&&a[2]===78&&a[3]===71&&a[4]===13&&a[5]===10&&a[6]===26&&a[7]===10;
 if(!ok)throw Error('O conteúdo não corresponde ao formato informado.');
}
function mgObjectPath(path){const parts=String(path).split('/');if(parts.length!==4||parts.some(x=>!isUUID(x)))throw Error('Caminho de comprovante inválido.');return parts.map(encodeURIComponent).join('/')}
async function mgUpload(s,id,path,file){mgRequireSession(s);mgStatus('Enviando comprovante privado...');await mgFetch(s,'/storage/v1/object/'+mgBucket+'/'+mgObjectPath(path),'POST',file,file.type,true);await mgRpc(s,'submit_payment',{p_payment:mgId(id)})}
async function mgGetReceipt(s,p){
 if(!p||!['submitted','confirmed','rejected'].includes(p.status)||!['application/pdf','image/jpeg','image/png'].includes(p.mime))throw Error('Comprovante indisponível.');
 const response=await mgFetch(s,'/storage/v1/object/authenticated/'+mgBucket+'/'+mgObjectPath(p.receipt_path),'GET',undefined,'application/json',true);
 mgRequireSession(s);const blob=new Blob([response],{type:p.mime});await mgValidateFile(blob,p.mime);mgRequireSession(s);return blob;
}
function mgReceiptFilename(p){return 'comprovante-pix-'+mgId(p.id)+'.'+({'application/pdf':'pdf','image/jpeg':'jpg','image/png':'png'}[p.mime])}
function mgReleaseReceipt(){
 if(mgReceiptUrl){URL.revokeObjectURL(mgReceiptUrl);mgReceiptUrl=null}
 $('mgReceiptPreview').replaceChildren();$('mgReceiptInfo').textContent='';for(const id of ['mgReceiptDownload','mgReceiptOpen'])$(id).removeAttribute('href');$('mgReceiptOpen').hidden=true;
}
function mgCloseReceipt(){const dlg=$('mgReceiptDialog');if(dlg?.open)dlg.close();if(dlg)mgReleaseReceipt()}
$('mgReceiptClose').onclick=mgCloseReceipt;
$('mgReceiptDialog').addEventListener('close',()=>{if(!$('mgReceiptDialog').open)mgReleaseReceipt()});
async function mgPreview(s,p){
 const blob=await mgGetReceipt(s,p);mgRequireSession(s);
 if(mgPoolId!==p.pool_id)throw Error('Bolão alterado.');mgCloseReceipt();
 mgReceiptUrl=URL.createObjectURL(blob);$('mgReceiptInfo').textContent=mgName(p.user_id)+' · '+mgMoney(p.amount_cents)+' · '+mgDate(p.submitted_at||p.created_at);
 const a=$('mgReceiptDownload');a.href=mgReceiptUrl;a.download=mgReceiptFilename(p);
 if(p.mime==='application/pdf'){
  const hint=document.createElement('p');hint.textContent='Arquivo PDF privado. Abra no visualizador nativo do navegador ou baixe o original.';$('mgReceiptPreview').append(hint);$('mgReceiptOpen').href=mgReceiptUrl;$('mgReceiptOpen').hidden=false;
 }else{
  const img=document.createElement('img');img.alt='Comprovante bancário anexado';img.src=mgReceiptUrl;$('mgReceiptPreview').append(img);
 }
 $('mgReceiptDialog').showModal();
}
async function mgDownload(s,p){
 const blob=await mgGetReceipt(s,p);mgRequireSession(s);const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=mgReceiptFilename(p);a.click();setTimeout(()=>URL.revokeObjectURL(url),1500);
}
mgBind('mgRefresh',mgLoadGroups);
$('mgGroup').onchange=()=>{mgResetInvitePanel();mgCloseReceipt();mgGroupId=$('mgGroup').value;mgPoolId='';$('mgMemberNotice').textContent='';$('mgMemberFilter').value='all';if(typeof tpReset==='function')tpReset();mgMembers=[];if(typeof mgUiReset==='function')mgUiReset();$('mgGroupPanel').hidden=true;mgApplyMenus();mgAct(mgLoadGroup)};
function mgSyncPoolSelectors(){
 $('mgPool').value=$('mgFinancePool').value=mgPoolId;
 tpPopulate();
}
function mgSelectPool(id){
 if(mgBusy||(id&&!mgPools.some(p=>p.id===id))){
  $('mgPool').value=$('mgFinancePool').value=mgPoolId;
  $('tpPool').value=tpPoolId;
  return;
 }
 mgCloseReceipt();mgPoolId=id;mgClearPoolDetails();mgSyncPoolSelectors();
 mgAct(async s=>{
  const portal=$('mgTabTransparency').getAttribute('aria-selected')==='true';
  // Só liberar os seletores quando as duas abas terminarem, inclusive em caso de erro.
  const tasks=[mgLoadPool(s)];if(portal)tasks.push(tpLoad(s));
  const results=await Promise.allSettled(tasks);
  const failed=results.find(result=>result.status==='rejected');
  if(failed)throw failed.reason;
 });
}
$('mgPool').onchange=()=>mgSelectPool($('mgPool').value);
$('mgFinancePool').onchange=()=>mgSelectPool($('mgFinancePool').value);
mgBind('mgRefreshPool',mgLoadGroup);
mgBind('mgRefreshFinance',mgLoadGroup);
 $('mgOpenAccess').onclick=()=>{if(mgOwner()&&!mgArchived()){if(typeof pgGroupId!=='undefined')pgGroupId=mgGroupId;setPage('access')}};
 $('mgImportSaved').onclick=()=>{try{if(!mgCan('publish'))throw Error('Publicação não autorizada.');mgFillSaved($('mgSavedPortfolio').value);mgStatus('Carteira salva carregada. Confirme o grupo de destino e publique.')}catch(e){mgStatus(e.message)}};
 for(const id of ['mgPoolName','mgPoolKind','mgPoolTarget','mgPoolGames'])$(id).addEventListener('input',()=>{mgSourceRecord=null;mgPoolPricePreview()});
 $('mgPoolPrice').oninput=mgPoolPricePreview;

mgBind('mgCreate',async s=>{const name=mgReadText('mgNewName',100),nick=mgReadText('mgNewNick',80);mgGroupId=mgId(await mgRpc(s,'create_group',{p_name:name,p_nickname:nick}));$('mgNewName').value='';$('mgNewNick').value='';await mgLoadGroups(s);$('mgCreateCard').open=false;if(typeof mgUiSelect==='function')mgUiSelect('members');mgStatus('Grupo privado criado. Você é o administrador.')});
mgBind('mgJoin',async s=>{const code=mgId($('mgInviteCode').value.trim()),nick=mgReadText('mgJoinNick',80);mgGroupId=mgId(await mgRpc(s,'join',{p_code:code,p_nickname:nick}));mgPendingCode=null;$('mgInviteCode').value='';$('mgJoinNick').value='';await mgLoadGroups(s);mgStatus('Convite aceito. Grupo autorizado.')});
mgBind('mgMakeEmailInvite',async s=>{
 const email=$('mgInviteEmail').value.trim().toLowerCase(),nick=$('mgInviteName').value.trim();
 if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||email.length>254||nick.length>80)throw Error('Informe um e-mail válido e nome de até 80 caracteres.');
 if(!confirm('Autorizar '+email+' a participar deste grupo após confirmar e entrar com a conta?'))return;
 const code=mgId(await mgRpc(s,'make_email_invite',{p_group:mgId(mgGroupId),p_email:email,p_nickname:nick}));
 $('mgInviteEmail').value='';$('mgInviteName').value='';const note=await mgSendInvite(s,code);await mgLoadGroup(s);mgStatus(note);
});
mgBind('mgMakeInvite',async s=>{await mgRpc(s,'make_invite',{p_group:mgId(mgGroupId)});await mgLoadGroup(s);mgStatus('Convite individual criado.')});
$('mgUseGames').onclick=()=>{mgSourceRecord=null;if(!games.length){mgStatus('Gere uma carteira primeiro.');return}$('mgPoolGames').value=gameText(games);$('mgPoolKind').value=activeBase;$('mgPoolTarget').value=activeBase==='virada'?nextViradaYear():(fullRows.at(-1)?.contest||0)+1;mgFillPoolPrice(gameContext?.price??$('unitPrice').value);mgStatus('Palpites copiados. Confirme o concurso e publique.')};
mgBind('mgCreatePool',async s=>{
 if(typeof wfPublish==='function'&&wfAvailable!==false)return wfPublish(s);
 const name=mgReadText('mgPoolName',100),kind=$('mgPoolKind').value,target=mgPositive($('mgPoolTarget').value,100000),games=parseGamesText($('mgPoolGames').value);
 const payload={p_group:mgId(mgGroupId),p_name:name,p_kind:kind,p_target:target,p_games:games};
 if(!mgCan('publish'))throw Error('Publicação não autorizada.');
 const raw=$('mgPoolPrice').value.trim(),price=mgCan('finance')&&raw?tpCents(raw,100000):null;
 if(!confirm('Grupo de destino: '+mgGroup().name+' · '+games.length+' jogo(s).'+(price!==null?' Referência: '+mgMoney(price)+' por combinação simples.':'')+' Confirmar publicação?'))return;
 mgPoolId=mgId(await mgRpc(s,mgSourceRecord?'publish_saved':'create_pool',mgSourceRecord?{...payload,p_record:mgId(mgSourceRecord)}:payload));mgRequireSession(s);
 let priceNote='';
 if(price!==null){
  try{
   const found=await mgList(s,'pools','&group_id=eq.'+payload.p_group+'&id=eq.'+mgPoolId+'&limit=1');mgRequireSession(s);
   const pool=found.find(x=>x.id===mgPoolId&&x.group_id===payload.p_group);
   if(!pool)throw Error('Bolão não localizado para salvar a referência.');
   if(pool.reference_price_cents==null){await tpRPC(s,'set_price',{p_pool:mgPoolId,p_cents:price});mgRequireSession(s);priceNote=' Preço de referência salvo.'}
   else priceNote=' O preço de referência já cadastrado foi preservado.';
  }catch(e){mgRequireSession(s);priceNote=' O bolão foi publicado, mas a referência não foi salva. Confira em Transparência.'}
 }
 mgSourceRecord=null;$('mgPoolName').value='';$('mgPoolGames').value='';$('mgPoolPrice').value='';mgPoolPricePreview();
 await mgLoadGroup(s);if(typeof mgUiSelect==='function')mgUiSelect('pools');
 mgStatus('Bolão privado publicado e selecionado. Cotas e pagamentos são vinculados ao bolão selecionado.'+priceNote)
});
$('cloudSignup').onclick=async()=>{
 if(!cloudConfig||cloudSession||authBusy||recoveryActive)return;
 const email=$('cloudEmail').value.trim(),password=$('cloudPassword').value;
 if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||password.length<8){status5('cloudStatus','Informe um e-mail válido e uma senha de pelo menos 8 caracteres.');return}
 authBusy=true;cloudButtons();
 try{
  await cloudRequest('/auth/v1/signup?redirect_to='+encodeURIComponent('https://wloiolanet.github.io/Mega/'),'POST',{email,password},false);
  status5('cloudStatus','Solicitação recebida. Se for uma conta nova, confira o e-mail de confirmação. Se já tiver cadastro, use Entrar ou Esqueci minha senha. Cadastrar novamente não altera sua senha.');
 }catch(e){status5('cloudStatus',e.message)}
 finally{authBusy=false;$('cloudPassword').value='';resetPasswordVisibility();cloudButtons()}
};
$('cloudRecover').onclick=async()=>{
 if(!cloudConfig||cloudSession||authBusy||recoveryActive)return;
 const email=$('cloudEmail').value.trim();
 if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)){status5('cloudStatus','Informe o e-mail cadastrado para recuperar a senha.');return}
 authBusy=true;cloudButtons();
 try{await cloudRequest('/auth/v1/recover?redirect_to='+encodeURIComponent('https://wloiolanet.github.io/Mega/'),'POST',{email},false);status5('cloudStatus','Se a conta existir e o envio estiver disponível, você receberá um link para redefinir a senha. Verifique também o spam.')}
 catch(e){status5('cloudStatus',e.message)}
 finally{authBusy=false;$('cloudPassword').value='';resetPasswordVisibility();cloudButtons()}
};
// Recovery credentials remain in memory only, never become a group/portfolio session.
let recoveryToken=null,recoveryVerified=false;
const recoveryMsg=t=>status5('recoveryStatus',t);
function closeRecovery(message){
 recoveryToken=null;recoveryVerified=false;recoveryActive=false;authBusy=false;
 $('recoveryPassword').value='';$('recoveryConfirm').value='';$('recoverySave').disabled=true;$('recoveryPanel').hidden=true;
 cloudButtons();status5('cloudStatus',message);
}
async function recoveryRequest(path,method='GET',body){
 if(!recoveryToken||!cloudConfig)throw Error('Link de recuperação indisponível. Solicite outro.');
 const r=await fetch(cloudConfig.url+'/auth/v1/'+path,{method,headers:{apikey:cloudConfig.key,Authorization:'Bearer '+recoveryToken,'Content-Type':'application/json'},body:body===undefined?undefined:JSON.stringify(body),credentials:'omit',cache:'no-store',referrerPolicy:'no-referrer'});
 if(!r.ok){let e;try{e=await r.json()}catch(_){}throw Error(authErrorText(e?.error_code||e?.code,r.status,'reset'))}
 const text=await r.text();return text?JSON.parse(text):null;
}
async function openRecovery(token){
 recoveryToken=token;recoveryVerified=false;recoveryActive=true;authBusy=true;authLocalMode=false;cloudSession=null;cloudButtons();setPage('settings');$('recoveryPanel').hidden=false;
 $('recoveryAccount').textContent='Validando link de recuperação...';$('recoverySave').disabled=true;$('recoveryCancel').disabled=true;
 status5('cloudStatus','Redefinição de senha: use os campos abaixo.');recoveryMsg('Validando link...');
 try{const u=await recoveryRequest('user');if(!u?.id)throw Error('Link inválido. Solicite outro.');recoveryVerified=true;$('recoveryAccount').textContent='Redefina a senha da conta '+(u.email||'confirmada')+'.';recoveryMsg('Escolha uma nova senha e confirme.');$('recoverySave').disabled=false}
 catch(e){closeRecovery(e.message)}
 finally{authBusy=false;$('recoveryCancel').disabled=false;cloudButtons()}
}
$('recoveryCancel').onclick=()=>{if(!authBusy)closeRecovery('Recuperação cancelada. Solicite novo link se necessário.')};
$('recoverySave').onclick=async()=>{
 if(authBusy||!recoveryVerified||!recoveryToken)return;
 const pw=$('recoveryPassword').value;if(pw.length<8||pw!==$('recoveryConfirm').value){recoveryMsg('Informe uma senha exclusiva de pelo menos 8 caracteres e confirme os dois campos iguais.');return}
 authBusy=true;$('recoverySave').disabled=true;$('recoveryCancel').disabled=true;
 try{await recoveryRequest('user','PUT',{password:pw});try{await recoveryRequest('logout?scope=local','POST')}catch(_){}closeRecovery('Senha redefinida com sucesso. Entre com seu e-mail e a NOVA senha.')}
 catch(e){recoveryMsg(e.message);$('recoverySave').disabled=false}
 finally{authBusy=false;$('recoveryPassword').value='';$('recoveryConfirm').value='';$('recoveryCancel').disabled=false;cloudButtons()}
};
function checkInviteOrRecovery(){
 const hash=location.hash.slice(1);if(!hash)return;
 if(hash.startsWith('convite=')){try{const code=decodeURIComponent(hash.slice(8));if(isUUID(code)){mgPendingCode=code;$('mgInviteCode').value=code;if(mgBusy)mgQueuedRefresh=true;setPage('multigroup');if(!cloudSession){mgStatus('Convite recebido. Entre ou crie sua conta para abrir o grupo automaticamente.');status5('cloudStatus','Convite recebido. Entre ou crie sua conta para abrir o grupo automaticamente.')}}}catch(_){}history.replaceState(null,'',location.pathname+location.search)}
 else if(hash.startsWith('grupo=')){const params=new URLSearchParams(hash);if(isUUID(params.get('grupo'))&&isUUID(params.get('bolao'))){mgPendingGroup=params.get('grupo');mgPendingPool=params.get('bolao');if(mgBusy)mgQueuedRefresh=true;setPage('multigroup');if(!cloudSession){mgStatus('Entre com a conta autorizada para consultar o bolão privado.');status5('cloudStatus','Entre com a conta autorizada para consultar o bolão privado.')}}history.replaceState(null,'',location.pathname+location.search)}
 else if(/(?:access_token|refresh_token|error_code|token_type)=/.test(hash)){
  const params=new URLSearchParams(hash),type=params.get('type'),token=params.get('access_token'),error=params.get('error_code');
  history.replaceState(null,'',location.pathname+location.search);
  // Only accept a recovery callback on the official origin or local test HTML. Never forward it to custom servers.
  proInit.then(()=>{setPage('settings');if(error){status5('cloudStatus',authErrorText(error,400,'reset'));return}
   if(type==='recovery'&&token&&token.length<8192&&/^[A-Za-z0-9_.-]+$/.test(token)&&cloudConfig?.url===JSON.parse($('deploymentCloud').textContent||'null')?.url){openRecovery(token);return}
   status5('cloudStatus','Retorno da confirmação de e-mail. Entre com seu e-mail e senha. Se o acesso não funcionar, use Esqueci minha senha.');
  });
 }
}
window.addEventListener("hashchange",checkInviteOrRecovery);checkInviteOrRecovery();
proInit.then(()=>{if(!cloudSession&&(mgPendingCode||mgPendingGroup))status5('cloudStatus',mgPendingCode?'Convite recebido. Entre ou crie sua conta para abrir o grupo automaticamente.':'Entre com a conta autorizada para consultar o bolão privado.')});
refreshMultiAuth();

async function mgSendNotice(s,body){let d=await mgFetch(s,'/functions/v1/send-group-invite','POST',body);mgStatus(({accepted:'Aviso aceito pelo provedor de e-mail; a entrega na caixa de entrada não é confirmada.',not_configured:'Provedor ainda não configurado.',rate_limited:'Limite temporário de envios. Aguarde antes de repetir.',uncertain:'Envio sem confirmação. Confira com o destinatário.',unavailable:'Envio indisponível. Confira a permissão e o e-mail confirmado.'})[d?.status]||'Não foi possível enviar o aviso. Consulte a administração.')}
