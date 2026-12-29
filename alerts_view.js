'use strict';
// Os cinco modelos continuam compatíveis com a versão 8.6.0.
const alModels=Object.freeze({
 maintenance:['Manutenção programada','O aplicativo poderá ficar temporariamente indisponível durante uma manutenção. Salve seu trabalho e consulte a central para novas informações.'],
 restored:['Serviço restabelecido','O acesso ao aplicativo foi restabelecido. Caso ainda tenha dificuldades, contate o suporte.'],
 security:['Orientação de segurança','Revise a segurança da sua conta e não compartilhe senhas, códigos de acesso ou links privados.'],
 account_access:['Acesso à conta','Verifique se consegue acessar sua conta. Em caso de dificuldade, utilize a recuperação de senha ou contate o suporte.'],
 support:['Orientação de suporte','Caso encontre dificuldades no aplicativo, entre em contato com o administrador responsável. Não envie senhas ou dados bancários.']
});
const alScopes={all:'Todos os usuários',group:'Grupo específico',selected:'Usuários selecionados'};
const alStates={active:'Ativo',scheduled:'Agendado',expired:'Expirado',cancelled:'Cancelado'};
const alRpc=(s,fn,args)=>mgFetch(s,'/rest/v1/rpc/lab86_'+fn,'POST',args);
let alGen=0,alBusy=false,alDirOffset=0,alSelected=new Map(),alReviewed=null,alDirGen=0;
let alStarted=false,alSuggested=null,alContextId=null;
let alHistoryOffset=0,alHistorySeq=0,alHistoryData=null,alPanelSeq=0;
// O aviso flutuante deve funcionar até quando a Central estiver oculta.
document.body.append($('alSignal'));
let alMigrated=null,alPollSeq=0,alSignalId=null,alDismissed=new Set();
const alScope=()=>document.querySelector('input[name="alScope"]:checked').value;
const alAdminActive=()=>ntActive()&&mgPlatformAdmin;
const alActive=()=>alAdminActive()&&ntTab==='compose';
const alHistoryActive=()=>alAdminActive()&&(ntTab==='sent'||ntTab==='scheduled');
const alValid=(s,g)=>cloudSession===s&&alGen===g&&!mgSuspended;
const alLocalDate=d=>new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,16);
const alIsCustom=()=>$('alTemplate').value==='custom';
const alHasText=t=>/[^\s\u0085\u200B]/u.test(t);
function alStatus(t,error=false){
 $('alStatus').textContent=t;
 $('alStatus').classList.toggle('al-error',error);
}
function alInvalidate(){
 if(alReviewed||$('alStatus').classList.contains('al-error')||$('alStatus').textContent.includes('registrado para'))alStatus('Revise o comunicado antes de publicar.');
 alReviewed=null;
 $('alPublish').hidden=true;
 $('alReview').disabled=alBusy||(alIsCustom()&&alMigrated!==true);
 $('alReview').classList.remove('secondary');
}
function alCheckSetup(){
 const blocked=alIsCustom()&&(alMigrated===false||alMigrated==='offline');
 $('alSetup').hidden=!blocked;
 $('alSetup').textContent=blocked&&alMigrated==='offline'?'Não foi possível verificar o banco. Clique em Atualizar.':blocked?'O texto personalizado exige a atualização 8.6.1 do banco. Clique em Atualizar depois da instalação ou escolha um modelo pronto.':'';
 $('alReview').disabled=alBusy||(alIsCustom()&&alMigrated!==true);
 if(blocked&&alReviewed)alInvalidate();
}
function alRenderPreview(){
 const custom=alIsCustom(),important=$('alPriority').value==='important';
 const t=$('alTitle').value,b=$('alBody').value;
 const [title,body]=custom?[t.trim()||'Título do alerta',b.trim()||'Sua mensagem aparecerá aqui.']:alModels[$('alTemplate').value];
 $('alCustom').hidden=!custom;
 $('alCustomize').hidden=custom;
 $('alTitleCount').textContent=t.length+' / 100';
 $('alBodyCount').textContent=b.length+' / 1.000';
 $('alPreviewTitle').textContent=title;
 $('alPreviewBody').textContent=body;
 $('alPreview').classList.toggle('important',important);
 $('alBadge').textContent=important?'Importante':'Normal';
 $('alBadge').classList.toggle('al-important',important);
 alInvalidate();
 alCheckSetup();
}
function alUseText(title,body){
 if(($('alTitle').value||$('alBody').value)&&!confirm('Substituir o título e a mensagem que você escreveu?'))return;
 $('alTemplate').value='custom';
 $('alTitle').value=title;
 $('alBody').value=body;
 alRenderPreview();
 $('alTitle').focus();
}
// O filtro explícito da caixa tem precedência sobre o grupo do painel.
function alContextGroup(){
 const group=ntGroup()?ntGroups.find(g=>g.id===ntGroup()):mgGroup();
 return group&&isUUID(group.id)&&!group.archived_at&&!group.lifecycle_deleting?{id:group.id,label:group.name}:null;
}
function alTarget(){
 const scope=alScope(),group=scope==='group',count=alSelected.size;
 const name=scope==='all'?'Todos os usuários ativos':group?
  (count?[...alSelected.values()][0]:alSuggested?'Verificando grupo…':'Escolha um grupo'):
  (count===1?[...alSelected.values()][0]:count?intFmt(count)+' usuários selecionados':'Escolha os destinatários');
 $('alTargetLabel').textContent=group?'Grupo de destino':'Enviar para';
 $('alTargetName').textContent=name;
 $('alPreviewTarget').textContent=(group?'Grupo · ':'Para · ')+name;
 $('alTargetName').closest('.al-target').classList.toggle('al-broadcast',scope==='all');
}
function alSelection(){
 alTarget();
 const group=alScope()==='group';
 $('alSearch').placeholder=group?'Pesquisar por nome do grupo':'Pesquisar por e-mail';
 $('alClearSelection').hidden=!alSelected.size;
 $('alSelected').textContent=alSelected.size?(group?'Grupo selecionado · '+[...alSelected.values()][0]:alSelected.size+(alSelected.size===1?' conta selecionada · ':' contas selecionadas · ')+[...alSelected.values()].join(', ')):'Nenhum destinatário selecionado.';
 alInvalidate();
}
function alHideSignal(){
 $('alSignal').hidden=true;
 $('alSignalTitle').textContent='';
 alSignalId=null;
}
function alReset(changingPage=false){
 alGen++;alDirGen++;alPanelSeq++;alBusy=false;alDirOffset=0;alSelected.clear();alReviewed=null;alMigrated=null;alStarted=false;alSuggested=null;alContextId=null;
 $('ntComposePanel').hidden=$('ntHistoryPanel').hidden=true;
 alHistoryClear();
 if(!changingPage)alDismissed.clear();
 alHideSignal();
 $('alChoices').replaceChildren();
 for(const id of ['alDirPage','alSelected'])$(id).textContent='';
 for(const id of ['alDirPrev','alDirNext','alPublish'])$(id).disabled=true;
 $('alDashboard').hidden=true;$('alDashboardText').textContent='';
 $('alDirectory').hidden=true;$('alSearch').value='';document.querySelector('input[name=alScope][value=group]').checked=true;alTarget();
 $('alTitle').value=$('alBody').value='';
 $('alTemplate').value='custom';$('alPriority').value='normal';$('alStarts').value='';$('alEnds').value=alLocalDate(new Date(Date.now()+7*86400000));
 $('alZone').textContent='Horário deste dispositivo ('+Intl.DateTimeFormat().resolvedOptions().timeZone+'). Agende com até 90 dias de antecedência.';
 alRenderPreview();alStatus('Preencha e revise antes de publicar.');
}
function alPage(page){
 alReset(true);
 if(page==='central'&&cloudSession)void alDashboardLoad();
}
function alPanel(tab){
 if(!alAdminActive()){alReset(true);return;}
 alPanelSeq++;alDirGen++;alHistoryClear();
 const compose=tab==='compose'&&alActive();
 const history=tab===ntTab&&alHistoryActive();
 $('ntComposePanel').hidden=!compose;
 $('ntHistoryPanel').hidden=!history;
 // A seleção e o texto pertencem à sessão atual. Uma revisão não atravessa abas.
 if(!compose){
  if(alReviewed&&!alBusy)alInvalidate();
  $('alChoices').replaceChildren();
 }
 if(compose){
  const context=alContextGroup(),contextId=context?.id||null;
  const empty=alIsCustom()&&!$('alTitle').value&&!$('alBody').value&&!$('alStarts').value;
  if(empty&&(!alStarted||alContextId!==contextId)){
   alStarted=true;alSuggested=context;alContextId=contextId;
   alSelected.clear();alDirOffset=0;$('alSearch').value='';
   document.querySelector('input[name=alScope][value=group]').checked=true;
   alSelection();
  }
  $('alDirectory').hidden=alScope()==='all';
  void alDirectoryLoad();
  void alCheckMigration();
 }else if(history){
  const scheduled=tab==='scheduled';
  $('alHistTitle').textContent=scheduled?'Mensagens agendadas':'Mensagens enviadas';
  $('alHistHint').textContent=scheduled
   ?'Confira o início e a expiração dos avisos. Você pode cancelar um agendamento antes da publicação.'
   :'Veja quantos destinatários marcaram cada aviso como lido. O histórico inclui avisos expirados e cancelados.';
  void alHistoryLoad();
 }
}
function alRefreshPanel(){
 if(alActive()){
  void alCheckMigration();
  void alDirectoryLoad();
 }else if(alHistoryActive()){
  alHistoryClear();void alHistoryLoad();
 }
}
// A versão do banco é indicada na primeira página do histórico administrativo.
async function alCheckMigration(){
 if(!alActive())return;
 const s=cloudSession,g=alGen,seq=++alHistorySeq;
 try{
  const d=await alRpc(s,'history',{p_offset:0});
  if(!alValid(s,g)||!alActive()||seq!==alHistorySeq)return;
  alMigrated=d.custom_enabled===true;
 }catch(e){
  if(!alValid(s,g)||!alActive()||seq!==alHistorySeq)return;
  alMigrated='offline';
 }
 alCheckSetup();
}
async function alDirectoryLoad(){
 if(!alActive()||alScope()==='all')return;
 const s=cloudSession,g=alGen,dg=++alDirGen,scope=alScope();
 $('alChoices').innerHTML='<div class="empty">Consultando destinatários…</div>'; $('alDirPrev').disabled=$('alDirNext').disabled=true;
 try{
  const result=await alRpc(s,'directory',{p_kind:scope==='group'?'groups':'users',p_search:$('alSearch').value.trim(),p_offset:alDirOffset});
  if(!alValid(s,g)||dg!==alDirGen||!alActive()||alScope()!==scope)return;
  if(!Array.isArray(result.items))throw Error('Resposta inválida.');
  const rows=result.items.filter(x=>x&&isUUID(x.id)&&typeof x.label==='string');
  // Nomes podem se repetir. Aceite somente o ID confirmado no diretório de grupos ativos.
  if(scope==='group'&&alSuggested){
   const want=alSuggested;
   let match=rows.find(x=>x.id===want.id);
   if(!match&&(result.total>50||$('alSearch').value.trim()||alDirOffset)){
    let pos=0;
    do{
     const page=await alRpc(s,'directory',{p_kind:'groups',p_search:want.label,p_offset:pos});
     if(!alValid(s,g)||dg!==alDirGen||!alActive()||alScope()!==scope||alSuggested!==want)return;
     match=page.items.find(x=>x.id===want.id&&typeof x.label==='string');
     pos+=page.items.length;
     if(match||!page.items.length||pos>=page.total)break;
    }while(true);
   }
   alSuggested=null;
   if(match){
    alSelected.set(match.id,match.label);
    if(!rows.some(x=>x.id===match.id))rows.unshift(match);
   }
   alSelection();
   if(!match)alStatus('O grupo atual não está disponível para envio. Escolha outro grupo ativo.',true);
  }
  if(scope==='group'&&alSelected.size){
   const chosen=rows.find(x=>alSelected.has(x.id));
   if(chosen&&chosen.label!==alSelected.get(chosen.id)){alSelected.set(chosen.id,chosen.label);alSelection();}
   if(!chosen&&alDirOffset===0&&!$('alSearch').value.trim()&&result.total<=50){
    alSelected.clear();alSelection();alStatus('O grupo selecionado não está mais disponível. Escolha outro grupo.',true);
   }
   rows.sort((a,b)=>Number(alSelected.has(b.id))-Number(alSelected.has(a.id)));
  }
  $('alChoices').innerHTML=rows.length?rows.map(x=>'<label class="al-choice"><input type="'+(scope==='group'?'radio':'checkbox')+'" name="alChoice" value="'+esc(x.id)+'" '+(alSelected.has(x.id)?'checked':'')+'><span>'+esc(x.label)+'</span></label>').join(''):'<div class="empty">Nenhum destinatário neste filtro.</div>';
  $('alDirPage').textContent=(alDirOffset+result.items.length)+' de '+result.total;
  $('alDirPrev').disabled=alDirOffset===0;$('alDirNext').disabled=alDirOffset+50>=Number(result.total);
 }catch(e){
  if(!alValid(s,g)||dg!==alDirGen||!alActive())return;
  $('alChoices').innerHTML='<div class="empty">Não foi possível consultar os destinatários. Clique em Atualizar.</div>';
  if(alSuggested){$('alTargetName').textContent='Grupo não confirmado';$('alPreviewTarget').textContent='Grupo não confirmado';}
 }
}
function alPayload(){
 const scope=alScope(),users=scope==='selected'?[...alSelected.keys()].sort():[],group=scope==='group'?[...alSelected.keys()][0]||null:null;
 const text={};
 if(alIsCustom()){
  if(alMigrated!==true)throw Error('A versão 8.6.1 do banco ainda não foi confirmada. Clique em Atualizar.');
  const title=$('alTitle').value.trim(),body=$('alBody').value.trim();
  if(!alHasText(title)||title.length>100||/[\r\n\v\f\u0085\u2028\u2029]/.test(title))throw Error('Informe um título de até 100 caracteres em uma linha.');
  if(!alHasText(body)||body.length>1000)throw Error('Escreva a mensagem do alerta com até 1.000 caracteres.');
  text.p_title=title;text.p_body=body;
 }else text.p_template=$('alTemplate').value;
 if(scope==='group'&&!group)throw Error('Selecione um grupo ativo para enviar a mensagem.');
 if(scope==='selected'&&!users.length)throw Error('Selecione os destinatários.');
 const now=Date.now(),max=90*86400000,st=$('alStarts').value?new Date($('alStarts').value):null,et=new Date($('alEnds').value);
 if($('alStarts').validity.badInput||st&&(!Number.isFinite(st.getTime())||alLocalDate(st)!==$('alStarts').value.slice(0,16)||st.getTime()<now-120000||st.getTime()>now+max))throw Error('Informe um início válido nos próximos 90 dias ou deixe em branco para publicar agora.');
 if(!Number.isFinite(et.getTime())||alLocalDate(et)!==$('alEnds').value.slice(0,16)||et.getTime()<=Math.max(now,st?.getTime()||0))throw Error('Informe uma expiração posterior ao início e ao horário atual.');
 if(et.getTime()>(st?.getTime()||now)+max)throw Error('O comunicado pode durar no máximo 90 dias.');
 return {...text,p_priority:$('alPriority').value,p_scope:scope,p_group:group,p_users:users,p_starts:st?.toISOString()||null,p_ends:et.toISOString()};
}
const alTitleFor=p=>p.p_title??alModels[p.p_template][0];
const alAudience=(p,n)=>n+' destinatário'+(n===1?'':'s')+' · '+(p.p_scope==='group'?[...alSelected.values()][0]:alScopes[p.p_scope]);
async function alReview(){
 if(!alActive()||alBusy)return;const s=cloudSession,g=alGen,panel=alPanelSeq;alBusy=true;alInvalidate();
 try{
  const p=alPayload();
  alStatus('Conferindo destinatários…');
  const r=await alRpc(s,'preview',{p_scope:p.p_scope,p_group:p.p_group,p_users:p.p_users});
  if(!alValid(s,g)||!alActive()||panel!==alPanelSeq)return;
  if(JSON.stringify(alPayload())!==JSON.stringify(p)){alStatus('Configuração alterada. Revise novamente.');return;}
  const n=Number(r.count);
  if(!Number.isInteger(n)||n<=0||!/^([a-f0-9]{32})$/.test(r.fingerprint))throw Error('Nenhuma conta elegível.');
  alReviewed={p,fingerprint:r.fingerprint,count:n,id:crypto.randomUUID(),audience:alAudience(p,n)};
  $('alPublish').hidden=false;$('alPublish').disabled=false;
  $('alReview').classList.add('secondary');
  const timing=p.p_starts?mgDate(p.p_starts):'Agora';
  alStatus([alTitleFor(p)+' · '+(p.p_priority==='important'?'Importante':'Normal'),p.p_body??alModels[p.p_template][1],alAudience(p,n),timing+' · Expira em '+mgDate(p.p_ends)].join('\n'));
 }catch(e){if(alValid(s,g)&&alActive()&&panel===alPanelSeq)alStatus(e.message,true);}
 finally{if(alValid(s,g)){alBusy=false;if(panel!==alPanelSeq)alStatus('Revise o comunicado antes de publicar.');alCheckSetup();}}
}
async function alPublish(){
 if(!alActive()||alBusy||!alReviewed)return;const s=cloudSession,g=alGen,rev=alReviewed;
 try{if(JSON.stringify(alPayload())!==JSON.stringify(rev.p)){alInvalidate();return;}}catch(e){alInvalidate();alStatus(e.message,true);return;}
 const when=rev.p.p_starts?'em '+mgDate(rev.p.p_starts):'agora';
 if(!confirm('Publicar “'+alTitleFor(rev.p)+'” '+when+'?\n'+rev.audience+'\nO aviso será exibido somente no aplicativo.'))return;
 alBusy=true;$('alReview').disabled=$('alPublish').disabled=true;
 try{
  const id=await alRpc(s,rev.p.p_template?'publish':'publish_custom',{...rev.p,p_id:rev.id,p_fingerprint:rev.fingerprint});
  if(!alValid(s,g)||!alAdminActive())return;
  if(id!==rev.id)throw Error('Não foi possível confirmar a publicação.');
  const unchanged=alReviewed===rev;
  alInvalidate();
  if(unchanged&&rev.p.p_title){
   $('alTitle').value=$('alBody').value='';
   $('alPriority').value='normal';
   alRenderPreview();
   $('alStarts').value='';$('alEnds').value=alLocalDate(new Date(Date.now()+7*86400000));
   if(rev.p.p_scope!=='group'){document.querySelector('input[name=alScope][value=selected]').checked=true;alChangeScope();}
   alStarted=false;
  }
  alStatus('Comunicado “'+alTitleFor(rev.p)+'” registrado para '+rev.audience+(rev.p.p_starts?' · Início em '+mgDate(rev.p.p_starts):'')+'.');
  void ntRefreshTotals();
  if(alHistoryActive())alRefreshPanel();
 }catch(e){if(alValid(s,g)&&alAdminActive()){alInvalidate();alStatus('Publicação não confirmada. Consulte Enviadas e Agendadas antes de tentar novamente. '+e.message,true);if(alHistoryActive())alRefreshPanel();}}
 finally{if(alValid(s,g)){alBusy=false;alCheckSetup();}}
}
const alBadge=p=>'<span class="nt-badge'+(p==='important'?' al-important':'')+'">'+(p==='important'?'Importante':'Normal')+'</span>';
// Texto do administrador sempre passa por textContent ou esc, inclusive no histórico.
function alRows(d){
 if(!Array.isArray(d.items))throw Error('Resposta inválida.');
 return d.items.filter(x=>isUUID(x.id)&&(x.template==='custom'?
  typeof x.title==='string'&&typeof x.body==='string':Object.hasOwn(alModels,x.template)))
  .map(x=>({...x,copy:x.template==='custom'?[x.title,x.body]:alModels[x.template]}));
}
function alHistoryRow(x){
 const cancel=['active','scheduled'].includes(x.state)?'<button class="btn secondary" data-al-cancel="'+esc(x.id)+'" aria-label="Cancelar aviso '+esc(x.copy[0])+'">Cancelar</button>':'';
 const state=Object.hasOwn(alStates,x.state)?x.state:'';
 return '<tr><td><strong>'+esc(x.copy[0])+'</strong>'+alBadge(x.priority)+
  '<details><summary>Ver mensagem</summary><p class="al-message">'+esc(x.copy[1])+'</p></details></td>'+
  '<td data-label="Destinatários">'+esc(alScopes[x.scope]||'')+(x.group_name?'<p class="hint">'+esc(x.group_name)+'</p>':'')+'</td>'+
  '<td data-label="Período">'+esc(mgDate(x.starts_at))+'<p class="hint">Até '+esc(mgDate(x.ends_at))+'</p></td>'+
  '<td data-label="Leituras"><span class="al-reading">'+esc(x.seen)+' / '+esc(x.recipients)+'</span></td>'+
  '<td><span class="al-state '+state+'">'+esc(alStates[state]||'Indisponível')+'</span></td><td>'+cancel+'</td></tr>';
}
function alHistStatus(message='',error=false){
 $('alHistStatus').hidden=!message;
 $('alHistStatus').textContent=message;
 $('alHistStatus').classList.toggle('al-error',error);
}
function alHistoryClear(){
 alHistorySeq++;alHistoryOffset=0;alHistoryData=null;
 $('alHistory').replaceChildren();
 $('alHistoryNav').hidden=true;
 $('alHistPage').textContent='';
 alHistStatus();
}
function alHistoryRender(data){
 const pos=alHistoryOffset,rows=data.rows.slice(pos,pos+25);
 const hasNext=pos+25<data.rows.length;
 const more=!data.complete&&!hasNext;
 const empty=more?'Continue a busca para consultar avisos mais antigos.':
  ntTab==='scheduled'?'Nenhuma mensagem agendada.':'Nenhuma mensagem enviada.';
 $('alHistory').innerHTML=rows.length?'<div class="nt-table"><table><thead><tr><th>Comunicado</th><th>Destinatários</th><th>Período</th><th>Leituras</th><th>Situação</th><th>Ações</th></tr></thead><tbody>'+rows.map(alHistoryRow).join('')+'</tbody></table></div>':'<div class="empty">'+empty+'</div>';
 $('alHistPage').textContent=rows.length?(pos+1)+'–'+(pos+rows.length)+(data.complete?' de '+data.rows.length:''):'';
 $('alHistPrev').disabled=!pos;
 $('alHistNext').disabled=!hasNext&&!more;
 $('alHistNext').textContent=more?'Continuar busca':'Próxima';
 $('alHistoryNav').hidden=!pos&&!hasNext&&!more;
}
async function alHistoryLoad(){
 if(!alHistoryActive())return;
 const s=cloudSession,g=alGen,seq=++alHistorySeq,scheduled=ntTab==='scheduled';
 const valid=()=>alValid(s,g)&&alHistoryActive()&&seq===alHistorySeq;
 const data=alHistoryData??{offset:0,rows:[],ids:new Set(),complete:false};
 $('alHistPrev').disabled=$('alHistNext').disabled=true;
 $('alHistory').innerHTML='<div class="empty">Consultando histórico…</div>';
 try{
  // A RPC retorna páginas de 25 em ordem de criação, misturando os estados.
  // Busque uma página filtrada e a primeira linha da próxima. Limite cada
  // busca para não baixar todo o histórico quando poucos registros se aplicam.
  for(let batch=0;batch<6&&!data.complete&&data.rows.length<=alHistoryOffset+25;batch++){
   const d=await alRpc(s,'history',{p_offset:data.offset});
   if(!valid())return;
   const items=alRows(d);
   if(!Number.isSafeInteger(d.total)||d.total<0)throw Error('Histórico inválido.');
   for(const x of items){
    if(data.ids.has(x.id)||(x.state==='scheduled')!==scheduled)continue;
    data.ids.add(x.id);data.rows.push(x);
   }
   data.offset+=d.items.length;
   data.complete=!d.items.length||data.offset>=d.total;
  }
  if(!valid())return;
  alHistoryData=data;
  alHistoryRender(data);
 }catch(e){
  if(!valid())return;
  alHistoryClear();
  $('alHistory').innerHTML='<div class="empty">Histórico indisponível. Clique em Atualizar para tentar novamente.</div>';
 }
}
function alSource(x){
 if(x.scope==='group'&&isUUID(x.group_id)&&typeof x.group_name==='string'&&x.group_name.trim())return 'Comunicado · '+x.group_name;
 return x.scope==='all'?'Comunicado geral':x.scope==='selected'?'Comunicado direto':'Comunicado';
}
function alInboxRow(x){
 return '<article class="nt-item'+(!x.seen_at?' nt-unread':'')+'"><span class="ops-icon" data-icon="bell"></span>'+
  '<div><p class="nt-origin">'+esc(alSource(x))+' · <time>'+esc(mgDate(x.starts_at))+'</time></p><h3>'+esc(x.copy[0])+alBadge(x.priority)+ntBadge(x.seen_at)+'</h3><p class="al-message">'+esc(x.copy[1])+
  '</p><p class="hint">Disponível até '+esc(mgDate(x.ends_at))+'</p></div><div class="nt-item-actions">'+
  (!x.seen_at?'<button class="btn secondary" data-al-seen="'+esc(x.id)+'" data-icon="check-circle">Marcar como lida</button>':'')+'</div></article>';
}

async function alDashboardLoad(){
 if(!cloudSession||mgSuspended||!$('central').classList.contains('active'))return;
 const s=cloudSession,g=alGen,seq=++alPollSeq;
 try{
  const d=await alRpc(s,'inbox',{p_offset:0});
  if(!alValid(s,g)||seq!==alPollSeq)return;
  const first=alRows(d).find(x=>!x.seen_at);
  $('alDashboard').hidden=!Number(d.unread);
  $('alDashboardText').textContent=Number(d.unread)+(Number(d.unread)===1?' comunicado não lido':' comunicados não lidos')+(first?' · '+(first.scope==='group'&&first.group_name?first.group_name+' · ':'')+first.copy[0]:'');
 }catch(e){if(alValid(s,g)&&seq===alPollSeq)$('alDashboard').hidden=true;}
}
// Relógio do banco governa a visibilidade. Não há envio em segundo plano.
async function alPoll(){
 if(!cloudSession||mgSuspended||document.hidden||$('appShell').hidden){alHideSignal();return;}
 if(ntActive()){if(ntTab==='inbox')void ntPoll();return;}
 if($('central').classList.contains('active'))return alDashboardLoad();
 const s=cloudSession,g=alGen,seq=++alPollSeq;
 try{
  const d=await alRpc(s,'inbox',{p_offset:0});
  if(!alValid(s,g)||seq!==alPollSeq||document.hidden)return;
  const next=alRows(d).find(x=>x.template==='custom'&&!x.seen_at&&!alDismissed.has(x.id));
  if(!next){alHideSignal();return;}
  if(alSignalId===next.id)return;
  alSignalId=next.id;
  $('alSignalTitle').textContent=(next.scope==='group'&&next.group_name?next.group_name+' · ':'')+next.title;
  $('alSignal').classList.toggle('important',next.priority==='important');
  $('alSignal').hidden=false;
 }catch(e){if(alValid(s,g)&&seq===alPollSeq)alHideSignal();}
}
setInterval(()=>void alPoll(),60000);
document.addEventListener('visibilitychange',()=>void alPoll());
$('alSignalOpen').onclick=()=>setPage('notifications');
$('alDismiss').onclick=()=>{if(alSignalId)alDismissed.add(alSignalId);alHideSignal();};
$('alEditTarget').onclick=()=>{
 if(!alActive())return;
 const field=$('alRecipients');
 field.scrollIntoView({block:'start'});
 field.querySelector('input:checked').focus({preventScroll:true});
};
function alChangeScope(){
 alStarted=true;alContextId=alContextGroup()?.id||null;
 alSuggested=alScope()==='group'?alContextGroup():null;
 alDirGen++;alSelected.clear();alDirOffset=0;$('alDirectory').hidden=alScope()==='all';$('alSearch').value='';alSelection();void alDirectoryLoad();
}
for(const e of document.querySelectorAll('input[name=alScope]'))e.onchange=alChangeScope;
$('alTitle').oninput=$('alBody').oninput=alRenderPreview;
$('alExample').onclick=()=>alUseText('Lembrete de prazo','Pessoal, o prazo do nosso bolão termina amanhã. Confiram a data e o horário combinados com o grupo.');
$('alCustomize').onclick=()=>alUseText(...alModels[$('alTemplate').value]);
$('alSearch').onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();$('alFind').click();}};
$('alChoices').onchange=e=>{const b=e.target;if(!b.matches('input[name=alChoice]')||!alActive())return;if(alScope()==='group')alSelected.clear();if(b.checked){if(alSelected.size>=500){b.checked=false;alStatus('Selecione até 500 contas por vez.',true);return;}alSelected.set(b.value,b.nextElementSibling.textContent);}else alSelected.delete(b.value);alSelection();};
$('alClearSelection').onclick=()=>{alSuggested=null;alSelected.clear();alSelection();void alDirectoryLoad();};
$('alFind').onclick=()=>{alDirOffset=0;void alDirectoryLoad();};
$('alDirPrev').onclick=()=>{alDirOffset=Math.max(0,alDirOffset-50);void alDirectoryLoad();};
$('alDirNext').onclick=()=>{alDirOffset+=50;void alDirectoryLoad();};
$('alTemplate').onchange=$('alPriority').onchange=alRenderPreview;
$('alStarts').oninput=$('alEnds').oninput=alInvalidate;
$('alReview').onclick=()=>void alReview();$('alPublish').onclick=()=>void alPublish();
$('alHistPrev').onclick=()=>{
 if(!alHistoryActive()||!alHistoryData||alHistoryOffset===0)return;
 alHistoryOffset=Math.max(0,alHistoryOffset-25);
 alHistoryRender(alHistoryData);
};
$('alHistNext').onclick=()=>{
 if(!alHistoryActive()||!alHistoryData)return;
 if(alHistoryData.rows.length>alHistoryOffset+25)alHistoryOffset+=25;
 void alHistoryLoad();
};
$('alHistory').onclick=async e=>{
 const b=e.target.closest('[data-al-cancel]');
 if(!b||!alHistoryActive()||alBusy||!confirm('Cancelar este comunicado? O histórico será preservado.'))return;
 const s=cloudSession,g=alGen,tab=ntTab;
 b.disabled=true;alBusy=true;
 try{
  const ok=await alRpc(s,'cancel',{p_id:mgId(b.dataset.alCancel)});
  if(!alValid(s,g)||!alAdminActive())return;
  void ntRefreshTotals();
  if(alHistoryActive()){
   alRefreshPanel();
   if(tab===ntTab)alHistStatus(ok?(tab==='scheduled'?'Agendamento cancelado. Consulte o histórico em Enviadas.':'Comunicado cancelado.'):'Comunicado já indisponível.');
  }
 }catch(e){
  if(alValid(s,g)&&alHistoryActive()&&tab===ntTab){
   alHistStatus('Não foi possível confirmar o cancelamento. Atualize o histórico.',true);
   b.disabled=false;
  }
 }finally{
  if(alValid(s,g)){alBusy=false;alCheckSetup();}
 }
};
$('alDashboardOpen').onclick=()=>setPage('notifications');
