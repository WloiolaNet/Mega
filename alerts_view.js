'use strict';
// Fixed administrative templates; the server accepts only their identifiers.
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
let alGen=0,alBusy=false,alDirOffset=0,alHistoryOffset=0,alInboxOffset=0,alSelected=new Map(),alReviewed=null,alDirGen=0;
const alScope=()=>document.querySelector('input[name="alScope"]:checked').value;
const alActive=()=>!!cloudSession&&mgPlatformAdmin&&!mgSuspended&&$('alertsadmin').classList.contains('active');
const alValid=(s,g)=>cloudSession===s&&alGen===g&&!mgSuspended;
const alStatus=t=>$('alStatus').textContent=t;
const alLocalDate=d=>new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,16);
function alInvalidate(){alReviewed=null;$('alPublish').hidden=true;$('alReview').disabled=alBusy;}
function alRenderPreview(){const m=alModels[$('alTemplate').value];$('alPreviewTitle').textContent=m[0];$('alPreviewBody').textContent=m[1];$('alPreviewTitle').classList.toggle('al-important',$('alPriority').value==='important');alInvalidate();}
function alSelection(){const group=alScope()==='group';$('alSelected').textContent=alSelected.size?(group?'Grupo: '+[...alSelected.values()][0]:alSelected.size+' conta(s) selecionada(s) · '+[...alSelected.values()].join(', ')):'Nenhum destinatário selecionado.';alInvalidate();}
function alReset(){
 alGen++;alDirGen++;alBusy=false;alDirOffset=alHistoryOffset=alInboxOffset=0;alSelected.clear();alReviewed=null;
 for(const id of ['alChoices','alHistory','alInboxList'])$(id).replaceChildren();
 for(const id of ['alDirPage','alHistPage','alInboxPage','alSelected'])$(id).textContent='';
 for(const id of ['alDirPrev','alDirNext','alHistPrev','alHistNext','alInboxPrev','alInboxNext','alPublish'])$(id).disabled=true;
 $('alDashboard').hidden=true;$('alDashboardText').textContent='';$('alInboxCount').textContent='Avisos da administração destinados à sua conta.';
 $('alDirectory').hidden=true;$('alSearch').value='';document.querySelector('input[name=alScope][value=selected]').checked=true;
 $('alTemplate').value='maintenance';$('alPriority').value='normal';$('alStarts').value='';$('alEnds').value=alLocalDate(new Date(Date.now()+7*86400000));
 alRenderPreview();alStatus('Preencha e revise antes de publicar.');
}
function alPage(page){
 alReset();
 if(page==='alertsadmin'&&alActive()){$('alDirectory').hidden=false;alSelection();void alDirectoryLoad();void alHistoryLoad();}
 if(page==='notifications'&&cloudSession)void alInboxLoad();
 if(page==='central'&&cloudSession)void alDashboardLoad();
}
async function alDirectoryLoad(){
 if(!alActive()||alScope()==='all')return;
 const s=cloudSession,g=alGen,dg=++alDirGen,scope=alScope();
 $('alChoices').innerHTML='<div class="empty">Consultando destinatários…</div>'; $('alDirPrev').disabled=$('alDirNext').disabled=true;
 try{
  const result=await alRpc(s,'directory',{p_kind:scope==='group'?'groups':'users',p_search:$('alSearch').value.trim(),p_offset:alDirOffset});
  if(!alValid(s,g)||dg!==alDirGen||!alActive()||alScope()!==scope)return;
  if(!Array.isArray(result.items))throw Error('Resposta inválida.');
  $('alChoices').innerHTML=result.items.length?result.items.filter(x=>isUUID(x.id)&&typeof x.label==='string').map(x=>'<label class="al-choice"><input type="'+(scope==='group'?'radio':'checkbox')+'" name="alChoice" value="'+esc(x.id)+'" '+(alSelected.has(x.id)?'checked':'')+'><span>'+esc(x.label)+'</span></label>').join(''):'<div class="empty">Nenhum destinatário neste filtro.</div>';
  $('alDirPage').textContent=(alDirOffset+result.items.length)+' de '+result.total;
  $('alDirPrev').disabled=alDirOffset===0;$('alDirNext').disabled=alDirOffset+50>=Number(result.total);
 }catch(e){if(alValid(s,g)&&dg===alDirGen&&alActive())$('alChoices').innerHTML='<div class="empty">Diretório indisponível. Verifique a migração 8.6.</div>';}
}
function alPayload(){
 const scope=alScope(),users=scope==='selected'?[...alSelected.keys()].sort():[],group=scope==='group'?[...alSelected.keys()][0]||null:null;
 if(scope==='group'&&!group||scope==='selected'&&!users.length)throw Error('Selecione os destinatários.');
 const st=$('alStarts').value?new Date($('alStarts').value):null,et=new Date($('alEnds').value);
 if(!Number.isFinite(et.getTime())||st&&!Number.isFinite(st.getTime())||et.getTime()<=Math.max(Date.now(),st?.getTime()||0))throw Error('Informe uma expiração posterior ao início.');
 return {p_template:$('alTemplate').value,p_priority:$('alPriority').value,p_scope:scope,p_group:group,p_users:users,p_starts:st?.toISOString()||null,p_ends:et.toISOString()};
}
async function alReview(){
 if(!alActive()||alBusy)return;const s=cloudSession,g=alGen;alBusy=true;alInvalidate();
 try{
  const p=alPayload();
  const r=await alRpc(s,'preview',{p_scope:p.p_scope,p_group:p.p_group,p_users:p.p_users});
  if(!alValid(s,g)||!alActive())return;
  if(JSON.stringify(alPayload())!==JSON.stringify(p)){alStatus('Configuração alterada. Revise novamente.');return;}
  if(!Number.isInteger(Number(r.count))||Number(r.count)<=0||!/^([a-f0-9]{32})$/.test(r.fingerprint))throw Error('Nenhuma conta elegível.');
  alReviewed={p,fingerprint:r.fingerprint,count:Number(r.count),id:crypto.randomUUID()};
  $('alPublish').hidden=false;$('alPublish').disabled=false;
  alStatus('Revise: '+alModels[p.p_template][0]+' · '+r.count+' destinatário(s) · '+(p.p_starts?mgDate(p.p_starts):'Disponível imediatamente')+' · expira em '+mgDate(p.p_ends)+'. Confirme para publicar.');
 }catch(e){if(alValid(s,g)&&alActive())alStatus('Não foi possível revisar: '+e.message);}
 finally{if(alValid(s,g)){alBusy=false;$('alReview').disabled=false;}}
}
async function alPublish(){
 if(!alActive()||alBusy||!alReviewed)return;const s=cloudSession,g=alGen,rev=alReviewed;
 try{if(JSON.stringify(alPayload())!==JSON.stringify(rev.p)){alInvalidate();return;}}catch(e){alInvalidate();alStatus(e.message);return;}
 if(!confirm('Confirmar este comunicado interno para '+rev.count+' destinatário(s)? Nenhum e-mail será enviado.'))return;
 alBusy=true;$('alReview').disabled=$('alPublish').disabled=true;
 try{
  const id=await alRpc(s,'publish',{...rev.p,p_id:rev.id,p_fingerprint:rev.fingerprint});
  if(!alValid(s,g)||!alActive())return;
  if(id!==rev.id)throw Error('Não foi possível confirmar a publicação.');
  alInvalidate();alStatus('Comunicado registrado para '+rev.count+' destinatário(s).');alHistoryOffset=0;await alHistoryLoad();
 }catch(e){if(alValid(s,g)&&alActive()){alStatus('Publicação não confirmada. Consulte o histórico antes de tentar novamente. '+e.message);alInvalidate();await alHistoryLoad();}}
 finally{if(alValid(s,g)){alBusy=false;$('alReview').disabled=false;}}
}
const alBadge=p=>'<span class="nt-badge'+(p==='important'?' al-important':'')+'">'+(p==='important'?'Importante':'Normal')+'</span>';
async function alHistoryLoad(){
 if(!alActive())return;const s=cloudSession,g=alGen,offset=alHistoryOffset;$('alHistPrev').disabled=$('alHistNext').disabled=true;
 try{
  const d=await alRpc(s,'history',{p_offset:offset});if(!alValid(s,g)||!alActive()||offset!==alHistoryOffset)return;
  $('alHistory').innerHTML=d.items.length?'<div class="nt-table"><table><thead><tr><th>Comunicado</th><th>Destinatários</th><th>Período</th><th>Leituras</th><th>Situação</th><th>Ações</th></tr></thead><tbody>'+d.items.filter(x=>isUUID(x.id)&&Object.hasOwn(alModels,x.template)).map(x=>'<tr><td><strong>'+esc(alModels[x.template][0])+'</strong>'+alBadge(x.priority)+'</td><td>'+esc(alScopes[x.scope]||'')+(x.group_name?'<p class="hint">'+esc(x.group_name)+'</p>':'')+'</td><td>'+esc(mgDate(x.starts_at))+'<p class="hint">Até '+esc(mgDate(x.ends_at))+'</p></td><td>'+esc(x.seen)+' / '+esc(x.recipients)+'</td><td>'+esc(alStates[x.state]||'')+'</td><td>'+(['active','scheduled'].includes(x.state)?'<button class="btn secondary" data-al-cancel="'+esc(x.id)+'">Cancelar</button>':'—')+'</td></tr>').join('')+'</tbody></table></div>':'<div class="empty">Nenhum comunicado registrado.</div>';
  $('alHistPage').textContent=(offset+d.items.length)+' de '+d.total;$('alHistPrev').disabled=!offset;$('alHistNext').disabled=offset+25>=Number(d.total);
 }catch(e){if(alValid(s,g)&&alActive())$('alHistory').innerHTML='<div class="empty">Histórico indisponível. Verifique a instalação da migração 8.6.</div>';}
}
async function alInboxLoad(){
 if(!cloudSession||mgSuspended||!$('notifications').classList.contains('active'))return;
 const s=cloudSession,g=alGen,offset=alInboxOffset;$('alInboxPrev').disabled=$('alInboxNext').disabled=true;
 try{
  const d=await alRpc(s,'inbox',{p_offset:offset});if(!alValid(s,g)||offset!==alInboxOffset)return;
  $('alInboxCount').textContent=d.unread+' não lido(s) · '+d.total+' comunicado(s) ativos';
  $('alInboxList').innerHTML=d.items.length?d.items.filter(x=>isUUID(x.id)&&Object.hasOwn(alModels,x.template)).map(x=>'<article class="nt-item'+(!x.seen_at?' nt-unread':'')+'"><span class="ops-icon" data-icon="bell"></span><div><h3>'+esc(alModels[x.template][0])+alBadge(x.priority)+ntBadge(x.seen_at)+'</h3><p>'+esc(alModels[x.template][1])+'</p><p class="hint">Disponível até '+esc(mgDate(x.ends_at))+'</p></div><div class="nt-item-actions">'+(!x.seen_at?'<button class="btn secondary" data-al-seen="'+esc(x.id)+'" data-icon="check-circle">Marcar como lido</button>':'')+'</div></article>').join(''):'<div class="empty">Nenhum comunicado administrativo ativo.</div>';
  $('alInboxPage').textContent=(offset+d.items.length)+' de '+d.total;$('alInboxPrev').disabled=!offset;$('alInboxNext').disabled=offset+25>=Number(d.total);
 }catch(e){if(alValid(s,g))$('alInboxList').innerHTML='<div class="empty">Comunicados indisponíveis. Tente atualizar.</div>';}
}
async function alDashboardLoad(){
 if(!cloudSession||mgSuspended||!$('central').classList.contains('active'))return;
 const s=cloudSession,g=alGen;
 try{const d=await alRpc(s,'inbox',{p_offset:0});if(!alValid(s,g)||!$('central').classList.contains('active'))return;
 $('alDashboard').hidden=!Number(d.unread);$('alDashboardText').textContent=Number(d.unread)+' comunicado(s) administrativo(s) não lido(s).';
 }catch(e){if(alValid(s,g))$('alDashboard').hidden=true;}
}
for(const e of document.querySelectorAll('input[name=alScope]'))e.onchange=()=>{alDirGen++;alSelected.clear();alDirOffset=0;$('alDirectory').hidden=alScope()==='all';$('alSearch').value='';alSelection();void alDirectoryLoad();};
$('alChoices').onchange=e=>{const b=e.target;if(!b.matches('input[name=alChoice]')||!alActive())return;if(alScope()==='group')alSelected.clear();if(b.checked){if(alSelected.size>=500){b.checked=false;return;}alSelected.set(b.value,b.nextElementSibling.textContent);}else alSelected.delete(b.value);alSelection();};
$('alClearSelection').onclick=()=>{alSelected.clear();alSelection();void alDirectoryLoad();};
$('alFind').onclick=()=>{alDirOffset=0;void alDirectoryLoad();};
$('alDirPrev').onclick=()=>{alDirOffset=Math.max(0,alDirOffset-50);void alDirectoryLoad();};
$('alDirNext').onclick=()=>{alDirOffset+=50;void alDirectoryLoad();};
$('alTemplate').onchange=$('alPriority').onchange=alRenderPreview;
$('alStarts').oninput=$('alEnds').oninput=alInvalidate;
$('alReview').onclick=()=>void alReview();$('alPublish').onclick=()=>void alPublish();
$('alRefresh').onclick=()=>{alHistoryOffset=0;void alHistoryLoad();if(alScope()!=='all')void alDirectoryLoad();};
$('alHistPrev').onclick=()=>{alHistoryOffset=Math.max(0,alHistoryOffset-25);void alHistoryLoad();};$('alHistNext').onclick=()=>{alHistoryOffset+=25;void alHistoryLoad();};
$('alHistory').onclick=async e=>{const b=e.target.closest('[data-al-cancel]');if(!b||!alActive()||alBusy||!confirm('Cancelar este comunicado? O histórico será preservado.'))return;
 const s=cloudSession,g=alGen;b.disabled=true;try{const ok=await alRpc(s,'cancel',{p_id:mgId(b.dataset.alCancel)});if(alValid(s,g)){alStatus(ok?'Comunicado cancelado.':'Comunicado já indisponível.');await alHistoryLoad();}}catch(e){if(alValid(s,g)){alStatus('Não foi possível cancelar.');b.disabled=false;}}};
$('alInboxRefresh').onclick=()=>{alInboxOffset=0;void alInboxLoad();};
$('alInboxPrev').onclick=()=>{alInboxOffset=Math.max(0,alInboxOffset-25);void alInboxLoad();};$('alInboxNext').onclick=()=>{alInboxOffset+=25;void alInboxLoad();};
$('alInboxList').onclick=async e=>{const b=e.target.closest('[data-al-seen]');if(!b||!cloudSession||mgSuspended)return;
 const s=cloudSession,g=alGen;b.disabled=true;try{await alRpc(s,'seen',{p_id:mgId(b.dataset.alSeen)});if(alValid(s,g))await alInboxLoad();}catch(e){if(alValid(s,g))b.disabled=false;}};
$('alDashboardOpen').onclick=()=>setPage('notifications');
