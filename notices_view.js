'use strict';
let ntGeneration=0,ntOffset=0,ntTrackOffset=0,ntData=null,ntBusy=false,ntGroups=[];
const ntActive=()=>!!cloudSession&&!mgSuspended&&$('notifications').classList.contains('active');
const ntStatus=t=>$('ntStatus').textContent=t;
const ntRpc=(s,fn,args)=>mgFetch(s,'/rest/v1/rpc/lab82_'+fn,'POST',args);
const ntLabels=opsNoticeNames;
const ntIcons={pool_published:'ticket',allocation_changed:'wallet',receipt_submitted:'receipt',payment_reviewed:'receipt',payment_confirmed:'check-circle',payment_rejected:'receipt',payment_reminder:'wallet',result_published:'clipboard-check',result_updated:'refresh-cw',member_joined:'user-round',pool_closed:'lock',pool_archived:'folder-clock',pool_restored:'folder-open',pool_reopened:'refresh-cw'};
const ntCount=n=>Math.max(0,Number(n)||0);
const ntGroup=()=>$('ntGroup').value;
const ntValid=(s,gen)=>ntActive()&&cloudSession===s&&ntGeneration===gen;
function ntResetContents(){
 ntData=null;$('ntMetrics').replaceChildren();$('ntList').replaceChildren();$('ntTracking').replaceChildren();$('ntReminders').replaceChildren();
 $('ntManagement').hidden=true;$('ntTrackingPanel').hidden=true;$('ntReminderPanel').hidden=true;
 for(const id of ['ntMarkAll','ntPrev','ntNext','ntTrackPrev','ntTrackNext'])$(id).disabled=true;
 for(const id of ['ntScope','ntPage','ntTrackPage'])$(id).textContent='';
}
function ntLeave(){ntGeneration++;ntBusy=false;ntResetContents();ntGroups=[];$('ntGroup').innerHTML='<option value="">Todos os meus grupos</option>';}
function ntClear(){ntLeave();ntOffset=ntTrackOffset=0;$('ntCategory').value='all';$('ntState').value='all';ntStatus('Aguardando consulta.');}
function ntOpen(){ntOffset=ntTrackOffset=0;void ntLoad();}
function ntEmpty(t){return '<div class="empty">'+esc(t)+'</div>';}
function ntBadge(seen){return '<span class="nt-badge'+(seen?' nt-read':'')+'">'+(seen?'Lida':'Nova')+'</span>';}
function ntMetrics(d){
 $('ntMetrics').innerHTML=[['Total de avisos',d.total,'mail'],['Não lidas',d.unread,'bell'],['Lidas',Math.max(0,ntCount(d.total)-ntCount(d.unread)),'check-circle']].map(([label,value,icon])=>'<div class="nt-metric"><span class="hint">'+label+'</span><strong>'+intFmt(ntCount(value))+'</strong><span class="ops-icon" data-icon="'+icon+'"></span></div>').join('');
}
function ntRender(d){
 ntData=d;ntMetrics(d);
 const items=Array.isArray(d.items)?d.items.filter(n=>n&&isUUID(n.id)&&isUUID(n.group_id)&&Object.hasOwn(ntLabels,n.kind)):[];
 $('ntList').innerHTML=items.length?items.map(n=>'<article class="nt-item'+(!n.seen_at?' nt-unread':'')+'"><span class="ops-icon" data-icon="'+(ntIcons[n.kind]||'bell')+'"></span><div><h3>'+esc(ntLabels[n.kind])+ntBadge(n.seen_at)+'</h3><p class="hint">'+esc([n.group_name,n.pool_name,mgDate(n.created_at)].filter(Boolean).join(' · '))+'</p>'+(n.seen_at?'<p class="hint">Marcada como lida: '+esc(mgDate(n.seen_at))+'</p>':'')+'</div><div class="nt-item-actions"><button class="btn secondary" data-nt-open="'+esc(n.id)+'" data-icon="arrow-right">'+(n.pool_id?'Abrir bolão':'Abrir grupo')+'</button>'+(!n.seen_at?'<button class="btn secondary" data-nt-seen="'+esc(n.id)+'" data-icon="check-circle">Marcar como lida</button>':'')+'</div></article>').join(''):ntEmpty('Nenhuma notificação neste filtro.');
 const selected=ntGroups.find(g=>g.id===ntGroup());
 $('ntScope').textContent=(selected?selected.name:'Todos os grupos')+' · '+intFmt(ntCount(d.filtered))+' resultado(s) · '+intFmt(ntCount(d.all_unread))+' não lidas no total';
 $('ntMarkAll').textContent=selected?'Marcar todas deste grupo como lidas':'Marcar todas dos meus grupos como lidas';
 $('ntMarkAll').disabled=!ntCount(d.unread);
 $('ntPrev').disabled=ntOffset===0;$('ntNext').disabled=ntOffset+25>=ntCount(d.filtered);
 $('ntPage').textContent=ntCount(d.filtered)?(ntOffset+1)+'–'+Math.min(ntOffset+25,ntCount(d.filtered))+' de '+intFmt(ntCount(d.filtered)):'0 avisos';
}
async function ntLoad(){
 if(!ntActive())return;const s=cloudSession,gen=++ntGeneration,group=ntGroup(),category=$('ntCategory').value,state=$('ntState').value;
 ntBusy=true;ntResetContents();ntStatus('Consultando notificações…');
 try{
  let d=await ntRpc(s,'inbox',{p_group:group||null,p_category:category,p_state:state,p_offset:ntOffset});
  if(!ntValid(s,gen))return;
  if(!d||!Array.isArray(d.groups)||!Array.isArray(d.items))throw Error('Resposta inválida.');
  ntGroups=d.groups.filter(g=>g&&isUUID(g.id)&&typeof g.name==='string');
  $('ntGroup').innerHTML='<option value="">Todos os meus grupos</option>'+ntGroups.map(g=>'<option value="'+esc(g.id)+'">'+esc(g.name)+'</option>').join('');
  if(group&&!ntGroups.some(g=>g.id===group)){ntOffset=ntTrackOffset=0;void ntLoad();return;}
  $('ntGroup').value=group;
  if(ntOffset&&ntCount(d.filtered)<=ntOffset){ntOffset=Math.max(0,Math.floor((ntCount(d.filtered)-1)/25)*25);void ntLoad();return;}
  ntRender(d);ntStatus('Sincronizado com o banco do grupo. Avisos internos, sem envio de e-mail.');
  const g=ntGroups.find(x=>x.id===group);
  if(g&&(g.audit||g.finance)){
   $('ntManagement').hidden=false;$('ntTrackingPanel').hidden=false;$('ntTracking').innerHTML=ntEmpty('Consultando acompanhamento…');
   const track=ntRpc(s,'tracking',{p_group:group,p_offset:ntTrackOffset}).then(t=>{if(!ntValid(s,gen))return;ntRenderTracking(t);}).catch(()=>{if(ntValid(s,gen))$('ntTracking').innerHTML=ntEmpty('Acompanhamento indisponível ou permissão alterada.');});
   const reminders=g.reminders?ntRpc(s,'reminder_candidates',{p_group:group,p_pool:null}).then(r=>{if(ntValid(s,gen))ntRenderReminders(r);}).catch(()=>{if(ntValid(s,gen)){$('ntReminderPanel').hidden=false;$('ntReminders').innerHTML=ntEmpty('Lembretes indisponíveis ou permissão alterada.');}}):Promise.resolve();
   await Promise.all([track,reminders]);
  }
 }catch(e){if(ntValid(s,gen)){ntResetContents();ntStatus('Não foi possível carregar a central. Verifique a conexão ou a instalação da migração 8.2.');}}
 finally{if(ntValid(s,gen))ntBusy=false;}
}
function ntRenderTracking(t){
 if(!t||!Array.isArray(t.items))throw Error('Resposta inválida.');
 $('ntTracking').innerHTML='<p class="hint">'+intFmt(ntCount(t.total))+' avisos autorizados · '+intFmt(ntCount(t.unread))+' não lidos</p>'+(t.items.length?'<div class="nt-table"><table><thead><tr><th>Integrante</th><th>Aviso / bolão</th><th>Data</th><th>Situação</th></tr></thead><tbody>'+t.items.map(n=>'<tr><td>'+esc(n.nickname||'Integrante')+'</td><td>'+esc(ntLabels[n.kind]||'Aviso')+'<div class="hint">'+esc(n.pool_name||'')+'</div></td><td>'+esc(mgDate(n.created_at))+'</td><td>'+ntBadge(n.seen_at)+(n.seen_at?'<div class="hint">'+esc(mgDate(n.seen_at))+'</div>':'')+'</td></tr>').join('')+'</tbody></table></div>':ntEmpty('Nenhum aviso autorizado.'));
 $('ntTrackPrev').disabled=ntTrackOffset===0;$('ntTrackNext').disabled=ntTrackOffset+25>=ntCount(t.total);$('ntTrackPage').textContent=ntCount(t.total)?(ntTrackOffset+1)+'–'+Math.min(ntTrackOffset+25,ntCount(t.total))+' de '+ntCount(t.total):'0 avisos';
}
function ntRenderReminders(r){
 if(!Array.isArray(r))throw Error('Resposta inválida.');$('ntReminderPanel').hidden=false;
 const rows=r.filter(x=>x&&isUUID(x.pool_id)&&isUUID(x.user_id));
 $('ntReminders').innerHTML=rows.length?'<div class="nt-table"><table><thead><tr><th>Integrante</th><th>Bolão</th><th>Saldo pendente</th><th>Ação</th></tr></thead><tbody>'+rows.map(x=>'<tr><td>'+esc(x.nickname||'Integrante')+'</td><td>'+esc(x.pool_name||'Bolão')+'</td><td>'+esc(mgMoney(x.balance))+'</td><td>'+(x.reminded?'<span class="nt-badge">Aviso registrado hoje</span>':'<button class="btn secondary" data-nt-remind="'+esc(x.user_id)+'" data-nt-pool="'+esc(x.pool_id)+'" data-icon="bell">Enviar lembrete interno</button>')+'</td></tr>').join('')+'</tbody></table></div>':ntEmpty('Nenhum saldo elegível para lembrete.');
}
async function ntAction(action,button){
 if(ntBusy||!ntActive())return;const s=cloudSession,gen=ntGeneration;ntBusy=true;button.disabled=true;
 try{const message=await action(s);if(ntValid(s,gen)){await ntLoad();if(ntActive()&&cloudSession===s&&ntGeneration===gen+1)ntStatus(message);}}
 catch(e){if(ntValid(s,gen)){ntStatus('Não foi possível concluir. Atualize a central e tente novamente.');button.disabled=false;}}
 finally{if(ntValid(s,gen))ntBusy=false;}
}
$('ntRefresh').onclick=()=>{if(typeof alInboxLoad==='function')void alInboxLoad();ntOffset=ntTrackOffset=0;void ntLoad();};
for(const id of ['ntGroup','ntCategory','ntState'])$(id).onchange=()=>{ntOffset=ntTrackOffset=0;void ntLoad();};
$('ntPrev').onclick=()=>{ntOffset=Math.max(0,ntOffset-25);void ntLoad();};
$('ntNext').onclick=()=>{ntOffset+=25;void ntLoad();};
$('ntTrackPrev').onclick=()=>{ntTrackOffset=Math.max(0,ntTrackOffset-25);void ntLoad();};
$('ntTrackNext').onclick=()=>{ntTrackOffset+=25;void ntLoad();};
$('ntMarkAll').onclick=()=>{const g=ntGroup();if(ntBusy||!ntData||!confirm('Marcar todos os avisos '+(g?'deste grupo':'dos seus grupos')+' como lidos, inclusive os que não estão no filtro?'))return;void ntAction(async s=>{const n=await ntRpc(s,'mark_all',{p_group:g||null});return ntCount(n)+' aviso(s) marcado(s) como lido(s).';},$('ntMarkAll'));};
$('ntList').onclick=e=>{const b=e.target.closest('button');if(!b||b.disabled||ntBusy||!ntData)return;
 const n=ntData.items.find(x=>x.id===(b.dataset.ntOpen||b.dataset.ntSeen));if(!n)return;
 if(b.dataset.ntOpen){mgPendingGroup=mgId(n.group_id);mgPendingPool=isUUID(n.pool_id)?n.pool_id:null;if(mgBusy)mgQueuedRefresh=true;setPage('multigroup');}
 else if(b.dataset.ntSeen)void ntAction(async s=>{const ok=await mgFetch(s,'/rest/v1/rpc/lab800_seen','POST',{p_id:mgId(n.id)});return ok?'Aviso marcado como lido.':'Aviso indisponível.';},b);
};
$('ntReminders').onclick=e=>{const b=e.target.closest('[data-nt-remind]');if(!b||b.disabled||ntBusy||!ntGroup()||!confirm('Registrar um lembrete interno para este integrante? Nenhum e-mail será enviado.'))return;const group=ntGroup(),pool=mgId(b.dataset.ntPool),user=mgId(b.dataset.ntRemind);void ntAction(async s=>{const ok=await ntRpc(s,'remind',{p_group:mgId(group),p_pool:pool,p_user:user});return ok?'Lembrete interno registrado.':'Lembrete já registrado ou saldo não elegível.';},b);};
$('opsOpenNotices').onclick=()=>setPage('notifications');
