'use strict';
// Read-only operational dashboard. All protected information is obtained through the same RLS/RPCs as the group workspace.
let opsPending=0,opsViewed=null,opsData=null,opsVersion=0,opsStamp=null,opsReady=false,opsError='',opsInbox=null;
const opsHTML=(id,html)=>{$(id).innerHTML=html};
const opsNum=n=>Number.isSafeInteger(Number(n))&&Number(n)>=0?Number(n):0;
const opsMoney=n=>mgMoney(Number(n)||0);
const opsActive=()=>$('central').classList.contains('active');
const opsButton=(pane,label,ico)=>'<button type="button" class="btn secondary" data-ops-pane="'+pane+'" data-icon="'+ico+'">'+esc(label)+'</button>';
const opsMetric=(label,value,detail,ico)=>'<div class="ops-metric"><div class="ops-metric-head"><span class="ops-icon" data-icon="'+ico+'"></span>'+esc(label)+'</div><strong>'+esc(value)+'</strong><small>'+esc(detail)+'</small></div>';
const opsMini=(label,val,negative=false)=>'<div class="ops-mini'+(negative?' negative':'')+'"><span>'+esc(label)+'</span><strong>'+esc(val)+'</strong></div>';
const opsEmpty=msg=>'<div class="empty">'+esc(msg)+'</div>';
function opsClear(){
 opsVersion++;opsPending=0;opsViewed=null;opsReady=false;opsData=null;opsStamp=null;opsError='';opsInbox=null;
 for(const id of ['opsMetrics','opsShortcuts','opsWorkflow','opsNotices','opsFinance','opsMine','opsPools','opsHealth','opsInbox'])$(id).replaceChildren();
 $('opsWelcome').textContent='Seu painel de operações';$('opsRole').textContent='Selecione um grupo autorizado.';
 $('opsWorkspace').hidden=true;$('opsEmpty').hidden=false;$('opsEmpty').textContent='Aguardando sincronização.';
 $('opsSync').textContent='Aguardando sincronização.';$('opsNoticeCount').textContent='—';$('opsUnread').textContent='—';$('opsExport').disabled=true;
 for(const id of ['opsGroup','opsPool']){$(id).replaceChildren(new Option('Selecione…',''));$(id).disabled=true}
 for(const id of ['opsMail','opsAccess','opsBackup','opsLifecycle'])$(id).hidden=true;
}
function opsHealth(){
 const isCloud=!!cloudSession,latest=fullRows.at(-1),s=opsReady?'Consulta concluída':opsError?'Consulta indisponível':'Não verificado';
 opsHTML('opsHealth',opsMini('Sessão',isCloud?'Conta conectada':'Modo local')+opsMini('Banco do grupo',s)+opsMini('Base central',resReady?'Sincronizada':'Não confirmada')+opsMini('Histórico integrado',latest?'Concurso '+latest.contest:'Indisponível')+opsMini('Conexão do navegador',navigator.onLine?'Online':'Offline')+opsMini('E-mail',mgPlatformAdmin?'Teste em Administração':'Gerenciado pela plataforma'));
 $('opsMail').hidden=!multiCanPage('platformadmin');$('opsAccess').hidden=!multiCanPage('access');$('opsBackup').hidden=!multiCanPage('mygames');$('opsLifecycle').hidden=!mgOwner();
}
function opsStep(label,desc,state,pane){
 const icon=state==='done'?'check-circle':state==='pending'?'clock':'info';
 return '<div class="ops-step"><div class="ops-step-icon '+state+'" data-icon="'+icon+'" aria-label="'+(state==='done'?'Concluído':state==='pending'?'Pendente':'Informativo')+'"></div><div class="ops-step-copy"><strong>'+esc(label)+'</strong><small>'+esc(desc)+'</small></div>'+(pane?opsButton(pane,'Abrir','arrow-right'):'')+'</div>';
}
function opsNotice(label,desc,pane,info=false){
 return '<div class="ops-notice"><div class="ops-step-icon '+(info?'done':'pending')+'" data-icon="'+(info?'check-circle':'bell')+'"></div><div class="ops-step-copy"><strong>'+esc(label)+'</strong><small>'+esc(desc)+'</small></div>'+(pane?opsButton(pane,'Consultar','arrow-right'):'')+'</div>';
}
function opsSafe(data){
 if(!data||!data.group||!Array.isArray(data.pools)||typeof data.can_finance!=='boolean')throw Error('Resposta do portal inválida.');
 for(const x of [data.group,...data.pools,...(data.my?[data.my]:[])]){
  for(const k of ['due','confirmed','submitted','expenses','balance','excess','credited'])if(x[k]!==undefined&&(!Number.isSafeInteger(Number(x[k]))||Number(x[k])<0))throw Error('Total financeiro inválido.');
 }
 return data;
}
const opsNoticeNames={pool_published:'Novo bolão publicado',allocation_changed:'Cotas atribuídas ou atualizadas',receipt_submitted:'Comprovante enviado para conferência',payment_reviewed:'Pagamento conferido: consulte a situação',member_joined:'Acesso ao grupo concedido',payment_confirmed:'Pagamento confirmado',payment_rejected:'Pagamento não confirmado',payment_reminder:'Lembrete de saldo pendente',result_published:'Resultado publicado',result_updated:'Resultado atualizado',pool_closed:'Bolão encerrado',pool_archived:'Bolão arquivado',pool_restored:'Bolão restaurado',pool_reopened:'Bolão reaberto'};
function opsRenderInbox(){
 $('opsUnread').textContent=opsInbox===null?'—':String(opsInbox.filter(n=>!n.seen_at).length);
 opsHTML('opsInbox',opsInbox===null?opsEmpty('Histórico indisponível nesta consulta. As pendências atuais continuam acima.'):opsInbox.length?opsInbox.map(n=>{
  const pool=mgPools.find(p=>p.id===n.pool_id),date=new Date(n.created_at),when=Number.isFinite(+date)?date.toLocaleString('pt-BR'):'';
  return '<div class="ops-notice"><div class="ops-step-icon '+(n.seen_at?'done':'pending')+'" data-icon="'+(n.seen_at?'check-circle':'bell')+'"></div><div class="ops-step-copy"><strong>'+esc(opsNoticeNames[n.kind])+'</strong><small>'+esc([pool?.name,when,n.seen_at?'Visualizada':'Nova'].filter(Boolean).join(' · '))+'</small></div>'+(!n.seen_at?'<button class="btn secondary" data-ops-seen="'+esc(n.id)+'">Marcar como lida</button>':'')+'</div>';
 }).join('')+'<p class="hint">Até 100 avisos recentes. Marcação individual, sincronizada entre dispositivos.</p>':opsEmpty('Nenhuma notificação armazenada desde a ativação.'));
}
function opsRender(loading=false){
 const group=mgGroup(),data=opsData,active=mgPools.filter(p=>!p.deleting_at),pool=active.find(p=>p.id===mgPoolId),p=data?.pools.find(x=>x.id===pool?.id),me=data?.my,g=data?.group,finance=!!data?.can_finance&&mgCan('finance'),manages=mgCan('members'),publishes=mgCan('publish')&&!mgArchived(),own=mgOwner();
 $('opsGroup').innerHTML=mgOptions(mgGroups,'Selecione um grupo',mgGroupId,x=>x.name+(x.archived_at?' · Arquivado':''));$('opsGroup').disabled=!mgGroups.length;
 $('opsPool').innerHTML=mgOptions(active,'Selecione um bolão',pool?.id||'',x=>x.name+' · '+x.games.length+' jogo(s)');$('opsPool').disabled=!active.length;
 $('opsWelcome').textContent=group?group.name:'Seu painel de operações';
 $('opsRole').textContent=group?(mgArchived()?'Grupo arquivado · somente consulta':own?'Proprietário do grupo':mgProfile()==='administrator'?'Acesso delegado · ações autorizadas':mgProfile()==='participant'?'Participante':'Visualizador · somente consulta')+' · '+mgGroups.length+' grupo(s) autorizado(s)':'Nenhum grupo autorizado';
 opsHealth();$('opsWorkspace').hidden=!group;$('opsEmpty').hidden=!!group;
 $('opsEmpty').textContent=mgCanCreate?'Nenhum grupo selecionado. Abra Meus grupos para criar ou consultar um grupo.':'Nenhum grupo disponível. Solicite um convite ao administrador.';
 if(!group){$('opsSync').textContent='Consulta concluída.';return}
 $('opsShortcuts').innerHTML=opsButton('pools','Meus bolões','ticket')+opsButton('finance','Cotas e pagamentos','wallet')+opsButton('transparency','Transparência','shield-check')+(manages&&!mgArchived()?opsButton('members','Integrantes','users-round'):'')+(publishes?opsButton('publish','Novo bolão','plus-circle'):'')+(mgCan('audit')?opsButton('audit','Auditoria','clipboard-list'):'');
 if(loading){
  $('opsSync').textContent='Atualizando resumo…';
  $('opsExport').disabled=true;
  $('opsWorkflowSub').textContent=pool?.name||'';
  $('opsUnread').textContent='—';$('opsNoticeCount').textContent='—';
  $('opsMetrics').replaceChildren();
  for(const id of ['opsWorkflow','opsNotices','opsFinance','opsMine','opsPools','opsInbox'])$(id).textContent='Carregando…';
  return;
 }
 opsRenderInbox();
 $('opsMetrics').innerHTML=opsMetric('Grupos autorizados',intFmt(mgGroups.length),'Conta atual','users-round')+opsMetric('Bolões publicados',intFmt(active.length),'Grupo selecionado','ticket')+opsMetric('Arrecadação confirmada',g?opsMoney(g.confirmed):'—','Conferência manual · grupo','wallet')+opsMetric(finance?'Em conferência no grupo':'Meu saldo neste bolão',g?(finance?opsMoney(g.submitted):me?opsMoney(Math.max(0,me.due-me.confirmed)):'Sem cotas'):'—',finance?'Valores ainda não confirmados':'Registro individual','clock');
 $('opsWorkflowSub').textContent=pool?pool.name+' · '+(pool.kind==='virada'?'Mega da Virada '+pool.target:'Concurso '+pool.target):'Selecione um bolão para acompanhar o fluxo.';
 const notices=[];
 if(manages&&opsPending)notices.push(opsNotice(opsPending+' convite(s) aguardando cadastro','Convites válidos ainda não utilizados.','members'));
 if(finance&&g&&Number(g.submitted)>0)notices.push(opsNotice('Pagamentos em conferência',opsMoney(g.submitted)+' registrados e ainda não confirmados no grupo.','finance'));
 if(finance&&p&&(p.balance??Math.max(0,p.due-p.confirmed))>0)notices.push(opsNotice('Saldo a receber neste bolão',opsMoney(p.balance??Math.max(0,p.due-p.confirmed))+' ainda não confirmado.','finance'));
 if(me&&me.due>me.confirmed)notices.push(opsNotice('Meu pagamento pendente',opsMoney(Math.max(0,me.due-me.confirmed))+' de saldo registrado.','finance'));
 if(me&&me.submitted>0)notices.push(opsNotice('Meu comprovante em conferência',opsMoney(me.submitted)+' aguardando conferência manual.','finance'));
 if(me&&me.due>0&&me.confirmed>=me.due)notices.push(opsNotice('Minhas cotas confirmadas','Valor atribuído integralmente confirmado.','finance',true));
 if(pool){
  const result=Lab5.targetResult(pool,fullRows,viradaRows),proofs=(data?.expense_list||[]).filter(e=>e.category==='aposta'&&e.proof_state==='stored').length;
  const bets=(data?.expense_list||[]).filter(e=>e.category==='aposta');
  const realProof=bets.some(e=>e.proof_state==='stored');
  if(opsViewed===false)notices.push(opsNotice('Bolão disponível para consulta','Abra a lista de jogos para registrar a visualização.','pools',true));
  if(result)notices.push(opsNotice('Resultado disponível na base','Consulte a conferência do concurso e os registros de premiação.','pools',true));
  if(finance&&p&&p.expense_count>p.expense_proof_count)notices.push(opsNotice('Despesas sem comprovante',String(p.expense_count-p.expense_proof_count)+' registro(s) sem arquivo privado armazenado.','transparency'));
  const steps=[opsStep('Criação e publicação',pool.games.length+' jogo(s) publicados no grupo.','done','pools'),
   opsStep(finance?'Cotas atribuídas':'Minhas cotas',p?(finance?p.shares>0?intFmt(p.shares)+' cotas atribuídas.':'Nenhuma cota atribuída.':me?intFmt(me.shares)+' cota(s) atribuída(s) à sua conta.':'Nenhuma cota atribuída à sua conta.'):'Dados financeiros indisponíveis.',p?(finance?p.shares>0:!!me)?'done':'pending':'info','finance'),
   opsStep('Conferência financeira',p?(finance?(p.due>0&&(p.balance??Math.max(0,p.due-p.confirmed))===0&&Number(p.submitted)===0?'Total atribuído confirmado.':opsMoney(p.confirmed)+' confirmado de '+opsMoney(p.due)+'.'):me?opsMoney(me.confirmed)+' confirmado de '+opsMoney(me.due)+'.':'Não há cotas atribuídas.'):'Não verificada.',p&&(finance?p.due>0&&(p.balance??Math.max(0,p.due-p.confirmed))===0&&Number(p.submitted)===0:me&&me.confirmed>=me.due)?'done':p?'pending':'info','finance'),
   opsStep('Comprovantes das despesas',data?(realProof||proofs?'Existe comprovante de aposta declarado.':p?.expense_proof_count?intFmt(p.expense_proof_count)+' comprovante(s) de despesas; confira a categoria.':'Nenhum comprovante de aposta registrado.'): 'Não verificado.',realProof||proofs?'done':data?'pending':'info','transparency'),
   opsStep('Conferência do resultado',result?'Resultado disponível na base.':'Aguardando resultado registrado.',result?'done':'pending','pools'),
   opsStep('Prestação de contas e encerramento','Confira despesas, pagamentos e premiações; arquivar o grupo preserva o histórico.','info','transparency')];
  opsHTML('opsWorkflow',steps.join(''));
 }else opsHTML('opsWorkflow',opsEmpty('Nenhum bolão selecionado.')+(publishes?opsButton('publish','Abrir criação de bolão','plus-circle'):''));
 $('opsNoticeCount').textContent=String(notices.length);opsHTML('opsNotices',notices.length?notices.join(''):opsEmpty(opsError?'Dados parciais. Atualize para consultar pendências.':'Nenhuma pendência identificada nos dados carregados.'));
 if(g){
  const progress=g.due>0?Math.max(0,Math.min(100,(g.credited??g.confirmed)/g.due*100)):0;
  opsHTML('opsFinance','<div class="ops-finance-grid">'+opsMini('Total atribuído',opsMoney(g.due))+opsMini('Confirmado',opsMoney(g.confirmed))+opsMini('Despesas declaradas',opsMoney(g.expenses))+opsMini('Saldo de caixa registrado',opsMoney(g.confirmed-g.expenses),g.confirmed<g.expenses)+'</div><div class="ops-progress" role="progressbar" aria-label="Progresso da arrecadação" aria-valuenow="'+Math.round(progress)+'" aria-valuemin="0" aria-valuemax="100"><span style="width:'+progress+'%"></span></div><p class="hint">'+(g.due>0?progress.toLocaleString('pt-BR',{maximumFractionDigits:1})+'% do total atribuído confirmado.':'Sem cotas atribuídas.')+'</p>');
 }else opsHTML('opsFinance',opsEmpty('Dados financeiros indisponíveis. Atualize o painel.'));
 opsHTML('opsMine',me?'<div class="ops-finance-grid">'+opsMini('Cotas',intFmt(me.shares))+opsMini('Atribuído',opsMoney(me.due))+opsMini('Confirmado',opsMoney(me.confirmed))+opsMini('Saldo',opsMoney(Math.max(0,me.due-me.confirmed)))+'</div>':opsEmpty(data&&pool?'Nenhuma cota atribuída à sua conta.':'Selecione um bolão e sincronize.'));
 opsHTML('opsPools',active.length?'<div class="ops-table"><table><thead><tr><th>Bolão</th><th>Jogos</th><th>Resultado</th><th>Ação</th></tr></thead><tbody>'+active.map(x=>'<tr><td><strong>'+esc(x.name)+'</strong><div class="hint">'+esc(x.kind==='virada'?'Mega da Virada '+x.target:'Concurso '+x.target)+'</div></td><td>'+x.games.length+'</td><td><span class="ops-chip '+(Lab5.targetResult(x,fullRows,viradaRows)?'':'wait')+'">'+(Lab5.targetResult(x,fullRows,viradaRows)?'Disponível':'Aguardando')+'</span></td><td><button class="btn secondary" data-ops-pool="'+esc(x.id)+'" data-icon="arrow-right">Abrir</button></td></tr>').join('')+'</tbody></table></div>':opsEmpty('Nenhum bolão publicado.'));
 $('opsExport').disabled=!g||!opsReady;
 $('opsSync').textContent=opsError||(!opsStamp?'Dados ainda não sincronizados.':'Atualizado às '+opsStamp.toLocaleTimeString('pt-BR'));
}
function opsFailure(s,error){
 if(s!==cloudSession||!opsActive())return;
 opsClear();
 const timedOut=error?.message?.includes('10 segundos');
 const noMember=error?.message?.startsWith('Vínculo ativo');
 opsError=timedOut?'Tempo de espera esgotado.':noMember?'Vínculo ativo não encontrado.':'Não foi possível abrir o grupo.';
 $('opsSync').textContent=opsError;
 $('opsEmpty').textContent=opsError+' '+(mgGroups.length?'Selecione outro grupo ou clique em Atualizar painel.':'Confira a conexão e clique em Atualizar painel.');
 if(mgGroups.length){
  $('opsGroup').innerHTML=mgOptions(mgGroups,'Selecione um grupo','',g=>g.name);
  $('opsGroup').disabled=false;
 }
 opsHealth();
}
async function opsLoad(s){
 const nonce=++opsVersion,group=mgGroupId,pool=mgPools.some(p=>p.id===mgPoolId&&!p.deleting_at)?mgPoolId:null;
 const current=()=>nonce===opsVersion&&cloudSession===s&&opsActive()&&group===mgGroupId&&
  pool===(mgPools.some(p=>p.id===mgPoolId&&!p.deleting_at)?mgPoolId:null);
 if(!current()||mgSuspended)return;
 opsReady=false;opsError='';opsData=null;opsStamp=null;opsInbox=null;opsPending=0;opsViewed=null;
 if(!group){opsRender();return}
 // O acesso ao grupo já foi conferido. Liberar o seletor e os atalhos antes das leituras auxiliares.
 opsRender(true);
 const params={p_group:mgId(group)};
 const [summary,inbox,invites,views]=await Promise.allSettled([
  tpSummaryRPC(s,{...params,p_pool:pool?mgId(pool):null}).then(opsSafe),
  mgFetch(s,'/rest/v1/rpc/lab800_inbox','POST',params),
  mgCan('members')&&!mgArchived()?mgFetch(s,'/rest/v1/lab7_invites?select=expires_at&group_id=eq.'+group+
    '&revoked_at=is.null&used_at=is.null&expires_at=gt.'+encodeURIComponent(new Date().toISOString())+'&limit=100'):[],
  pool?mgFetch(s,'/rest/v1/lab7_pool_views?select=user_id&pool_id=eq.'+pool+'&user_id=eq.'+mgId(mgMe())+'&limit=1'):[]
 ]);
 if(!current())return;
 if(summary.status==='fulfilled'){opsData=summary.value;opsStamp=new Date();opsReady=true}
 else opsError='Consulta financeira indisponível. Atualize o painel.';
 if(Array.isArray(inbox.value))opsInbox=inbox.value.filter(n=>n&&Object.hasOwn(opsNoticeNames,n.kind)&&/^[0-9a-f-]{36}$/i.test(n.id)).slice(0,100);
 if(Array.isArray(invites.value))opsPending=invites.value.filter(i=>i&&!i.revoked_at&&!i.used_at&&Date.parse(i.expires_at)>Date.now()).length;
 if(Array.isArray(views.value))opsViewed=views.value.some(v=>v.user_id===mgMe());
 if(!opsError&&(!opsInbox||!Array.isArray(invites.value)||opsViewed===null))opsError='Dados parciais. Atualize o painel.';
 opsRender();
}
function opsStart(s){
 const task=opsLoad(s),version=opsVersion;
 void task.catch(e=>{if(version===opsVersion)opsFailure(s,e)});
}
async function opsRefresh(s){
 opsClear();
 try{await mgLoadGroups(s,true);if(cloudSession===s&&!mgSuspended&&opsActive())opsStart(s)}
 catch(e){opsFailure(s,e)}
}
function opsOpen(){
 if(!cloudSession){opsClear();$('opsEmpty').textContent='Entre em sua conta para acessar os grupos.';opsHealth();return}
 if(mgBusy){mgQueuedRefresh=true;$('opsSync').textContent='Finalizando a operação anterior…';return}
 mgAct(opsRefresh);
}
function opsGo(pane){
 if(!cloudSession||mgBusy||!mgGroup())return;
 if(!mgUiAllowed(pane))return;
 mgUiRequest(pane);mgUiSelect(pane);setPage('multigroup');
}
$('opsRefresh').onclick=()=>{opsOpen();if(typeof alDashboardLoad==='function')void alDashboardLoad();};
$('opsGroup').onchange=()=>{
 const id=$('opsGroup').value;
 if(mgBusy||!mgGroups.some(g=>g.id===id)){$('opsGroup').value=mgGroupId;return}
 mgAct(async s=>{
  opsClear();mgGroupId=id;$('mgGroup').value=id;mgPoolId='';mgMembers=[];mgPools=[];mgUiReset();tpReset();
  try{await mgLoadGroup(s,true);if(opsActive())opsStart(s)}catch(e){opsFailure(s,e)}
 });
};
$('opsPool').onchange=()=>{
 const id=$('opsPool').value;
 if(mgBusy||!mgPools.some(p=>p.id===id&&!p.deleting_at)){$('opsPool').value=mgPoolId;return}
 mgAct(s=>{mgPoolId=id;$('mgPool').value=id;$('mgFinancePool').value=id;mgClearPoolDetails();opsStart(s)});
};
$('central').addEventListener('click',e=>{const target=e.target.closest('button');if(!target||target.disabled)return;if(target.dataset.opsSeen&&opsInbox?.some(n=>n.id===target.dataset.opsSeen&&!n.seen_at)){
  const id=target.dataset.opsSeen;target.disabled=true;mgAct(async s=>{try{const ok=await mgFetch(s,'/rest/v1/rpc/lab800_seen','POST',{p_id:id});if(!ok)throw Error('Aviso indisponível.');opsStart(s)}catch(e){if(cloudSession===s){target.disabled=false;$('opsSync').textContent='Não foi possível marcar o aviso. Atualize o painel.'}}});
 }else if(target.dataset.opsPane){opsGo(target.dataset.opsPane)}else if(target.dataset.opsPool&&mgPools.some(p=>p.id===target.dataset.opsPool&&!p.deleting_at)){mgPendingPool=target.dataset.opsPool;opsGo('pools')}});
$('opsMail').onclick=()=>{if(multiCanPage('platformadmin'))setPage('platformadmin')};
$('opsAccess').onclick=()=>{if(multiCanPage('access'))setPage('access')};
$('opsBackup').onclick=()=>{if(multiCanPage('mygames')){setPage('mygames');$('backupBtn').click()}};
$('opsLifecycle').onclick=()=>{if(mgOwner())opsGo('lifecycle')};
$('opsExport').onclick=()=>{if(!opsReady||!opsData?.group||!cloudSession||!mgGroup())return;const g=opsData.group;const rows=[['Indicador','Valor em centavos'],['Total atribuído',g.due],['Confirmado',g.confirmed],['Em conferência',g.submitted],['Saldo a receber',g.balance??Math.max(0,g.due-g.confirmed)],['Excedentes',g.excess??0],['Despesas declaradas',g.expenses],['Saldo de caixa registrado',g.confirmed-g.expenses]];download('megasena-resumo-financeiro.csv',rows.map(r=>r.join(';')).join('\n'))};
window.addEventListener('online',()=>{if(opsActive())opsHealth()});window.addEventListener('offline',()=>{if(opsActive())opsHealth()});
