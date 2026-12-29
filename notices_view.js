'use strict';
let ntGeneration=0,ntOffset=0,ntTrackOffset=0,ntData=null,ntBusy=false,ntGroups=[];
const ntActive=()=>!!cloudSession&&!mgSuspended&&$('notifications').classList.contains('active');
const ntRpc=(s,fn,args)=>mgFetch(s,'/rest/v1/rpc/lab82_'+fn,'POST',args);
const ntLabels=opsNoticeNames;
const ntIcons={pool_published:'ticket',allocation_changed:'wallet',receipt_submitted:'receipt',payment_reviewed:'receipt',payment_confirmed:'check-circle',payment_rejected:'receipt',payment_reminder:'wallet',result_published:'clipboard-check',result_updated:'refresh-cw',member_joined:'user-round',pool_closed:'lock',pool_archived:'folder-clock',pool_restored:'folder-open',pool_reopened:'refresh-cw'};
let ntTab='inbox',ntTotalsSeq=0,ntLastList='',ntWriting=false;
const ntPageSize=25;
const ntGroup=()=>$('ntGroup').value;
const ntValid=(s,gen)=>ntActive()&&ntTab==='inbox'&&cloudSession===s&&ntGeneration===gen;
const ntCount=n=>Number.isSafeInteger(+n)&&+n>0?+n:0;
const ntWhen=x=>Date.parse(x)||0;
function ntStatus(text,kind=''){
 $('ntStatus').textContent=text;
 $('ntStatus').className='hint'+(kind?' nt-'+kind:'');
}
function ntEmpty(t){return '<div class="empty">'+esc(t)+'</div>';}
function ntBadge(seen){return '<span class="nt-badge'+(seen?' nt-read':'')+'">'+(seen?'Lida':'Nova')+'</span>';}
function ntClearManagement(){
 $('ntManagement').hidden=$('ntTrackingPanel').hidden=$('ntReminderPanel').hidden=true;
 for(const id of ['ntTracking','ntReminders','ntTrackPage'])$(id).replaceChildren();
 $('ntTrackPrev').disabled=$('ntTrackNext').disabled=true;
}
function ntResetContents(){
 ntData=null;ntLastList='';ntClearManagement();
 for(const id of ['ntMetrics','ntList','ntPage','ntScope'])$(id).replaceChildren();
 for(const id of ['ntMarkAll','ntPrev','ntNext'])$(id).disabled=true;
 $('ntPager').hidden=true;
}
function ntWritingState(writing){
 ntWriting=writing;
 for(const id of ['ntState','ntCategory','ntGroup','ntRefresh','ntCompose','ntInbox','ntSent','ntScheduled'])$(id).disabled=writing;
}
function ntLeave(){
 ntGeneration++;ntTotalsSeq++;ntBusy=false;ntWritingState(false);ntTab='inbox';
 ntResetContents();ntGroups=[];ntOffset=ntTrackOffset=0;
 $('ntGroup').replaceChildren(new Option('Todos os meus grupos',''));
 $('ntCategory').value=$('ntState').value='all';
 for(const id of ['ntCompose','ntSent','ntScheduled','ntUnread','ntFilterTip','ntComposePanel','ntHistoryPanel'])$(id).hidden=true;
 $('ntUnread').textContent='';$('ntInboxPanel').hidden=false;
 ntStatus('');
}
function ntClear(){ntLeave();}
function ntOpen(){
 ntLeave();
 if(!ntActive())return;
 ntSyncRole();ntSwitch('inbox');
}
const ntPanels={inbox:'ntInbox',compose:'ntCompose',sent:'ntSent',scheduled:'ntScheduled'};
function ntSyncRole(){
 const manage=ntActive()&&mgPlatformAdmin;
 for(const id of ['ntCompose','ntSent','ntScheduled'])$(id).hidden=!manage;
 if(!manage&&ntTab!=='inbox'){
  alReset(true);
  if(ntActive())ntSwitch('inbox');else ntLeave();
 }
}
function ntSwitch(tab){
 if(!ntActive()||!Object.hasOwn(ntPanels,tab)||(tab!=='inbox'&&!mgPlatformAdmin))return;
 ntGeneration++;ntBusy=false;ntTab=tab;
 $('ntInboxPanel').hidden=tab!=='inbox';
 for(const [name,id] of Object.entries(ntPanels))$(id).setAttribute('aria-pressed',String(tab===name));
 alPanel(tab);
 if(tab==='inbox'){
  ntOffset=ntTrackOffset=0;
  void ntLoad();
 }else{
  ntResetContents();void ntRefreshTotals();
 }
}
function ntSetUnread(count){
 $('ntUnread').textContent=count?intFmt(count):'';
 $('ntUnread').hidden=!count;
 $('ntInbox').setAttribute('aria-label','Recebidas'+(count?' · '+intFmt(count)+' não lidas':''));
}
async function ntRefreshTotals(){
 if(!ntActive())return;
 if(ntTab==='inbox')return ntLoad();
 const s=cloudSession,seq=++ntTotalsSeq;
 try{
  const [a,n]=await Promise.all([alRpc(s,'inbox',{p_offset:0}),ntRpc(s,'inbox',{p_group:null,p_state:'all',p_category:'all',p_offset:0})]);
  if(ntActive()&&seq===ntTotalsSeq&&s===cloudSession)ntSetUnread(ntCount(n.unread)+ntCount(a.unread));
 }catch(e){if(ntActive()&&seq===ntTotalsSeq&&s===cloudSession)ntSetUnread(0);}
}
function ntMetrics(d){
 $('ntMetrics').innerHTML=[['Recebidas',d.total,'mail'],['Não lidas',d.unread,'bell'],['Lidas',d.total-d.unread,'check-circle']].map(([label,value,icon])=>
  '<div class="nt-metric"><span class="hint">'+label+'</span><strong>'+(d.partial?'—':intFmt(ntCount(value)))+'</strong><span class="ops-icon" data-icon="'+icon+'"></span></div>').join('');
 ntSetUnread(d.partial?0:d.all_unread);
}
function ntGroupRow(n){
 return '<article class="nt-item'+(!n.seen_at?' nt-unread':'')+'"><span class="ops-icon" data-icon="'+(ntIcons[n.kind]||'bell')+'"></span>'+
 '<div><p class="nt-origin">'+esc(n.group_name||'Aviso de grupo')+' · <time>'+esc(mgDate(n.created_at))+'</time></p><h3>'+esc(ntLabels[n.kind])+ntBadge(n.seen_at)+'</h3>'+
 (n.pool_name?'<p class="hint">'+esc(n.pool_name)+'</p>':'')+
 (n.seen_at?'<p class="hint">Marcada como lida em '+esc(mgDate(n.seen_at))+'</p>':'')+
 '</div><div class="nt-item-actions"><button class="btn secondary" data-nt-open="'+esc(n.id)+'" data-icon="arrow-right">'+(n.pool_id?'Abrir bolão':'Abrir grupo')+'</button>'+
 (!n.seen_at?'<button class="btn secondary" data-nt-seen="'+esc(n.id)+'" data-icon="check-circle">Marcar como lida</button>':'')+'</div></article>';
}
function ntRender(d){
 ntData=d;ntMetrics(d);
 const html=d.items.length?d.items.map(n=>n.origin==='alert'?alInboxRow(n):ntGroupRow(n)).join(''):
  ntEmpty(d.partial?'Nenhum aviso nas fontes disponíveis.':d.total?'Nenhuma notificação neste filtro.':'Nenhuma mensagem recebida até agora.');
 if(ntLastList!==html){$('ntList').innerHTML=html;ntLastList=html;}
 $('ntScope').textContent=(d.partial?'Resultado parcial · ':'')+intFmt(d.filtered)+(d.filtered===1?' mensagem':' mensagens');
 $('ntMarkAll').textContent=ntGroup()?'Marcar todas do grupo como lidas':'Marcar todas como lidas';
 $('ntMarkAll').disabled=d.partial||!d.unread;
 $('ntPrev').disabled=!ntOffset;$('ntNext').disabled=ntOffset+ntPageSize>=d.filtered;
 $('ntPager').hidden=d.filtered<=ntPageSize;
 $('ntPage').textContent=d.filtered?(ntOffset+1)+'–'+Math.min(ntOffset+ntPageSize,d.filtered)+' de '+intFmt(d.filtered):'';
}
function ntCheckCounts(d){
 if(!d||!Array.isArray(d.items)||![d.total,d.unread].every(n=>Number.isSafeInteger(+n)&&+n>=0)||+d.unread>+d.total)throw Error('Resposta inválida.');
}
// A RPC administrativa ordena por leitura e prioridade. Ordenar somente a primeira
// página ocultaria mensagens mais recentes. Obtemos só os comunicados ativos da conta.
async function ntReadAlerts(s,valid){
 const rows=new Map();let expected,unread,context=false,offset=0;
 do{
  const a=await alRpc(s,'inbox',{p_offset:offset});
  if(!valid())throw Error('Consulta substituída.');
  ntCheckCounts(a);
  if(!offset){expected=+a.total;unread=+a.unread;context=a.group_context===true;}
  if(+a.total!==expected||+a.unread!==unread||(!a.items.length&&offset<expected))throw Error('Comunicados alterados.');
  for(const row of alRows(a))rows.set(row.id,{...row,origin:'alert',ts:ntWhen(row.starts_at)});
  offset+=a.items.length;
 }while(offset<expected);
 if(rows.size!==expected)throw Error('Comunicados alterados.');
 return {items:[...rows.values()],total:expected,unread,context};
}
async function ntGroupPage(s,params,offset){
 const n=await ntRpc(s,'inbox',{...params,p_offset:offset});
 ntCheckCounts(n);
 if(!Array.isArray(n.groups)||!Number.isSafeInteger(+n.filtered)||+n.filtered<0)throw Error('Resposta inválida.');
 return n;
}
// Na página K, no máximo o número de comunicados filtrados desloca a janela
// de eventos. Consultamos apenas os blocos necessários e descartamos repetições.
async function ntMerge(s,valid,params,offset,alerts,first,onlyAlerts){
 const count=onlyAlerts?0:ntCount(first?.filtered);
 const skip=Math.floor(Math.max(0,offset-alerts.length)/ntPageSize)*ntPageSize;
 const rows=new Map();
 for(let i=skip;i<Math.min(count,offset+ntPageSize);i+=ntPageSize){
  const n=i===offset?first:await ntGroupPage(s,params,i);
  if(!valid())throw Error('Consulta substituída.');
  for(const x of n.items){
   if(x&&isUUID(x.id)&&isUUID(x.group_id)&&Object.hasOwn(ntLabels,x.kind))rows.set(x.id,{...x,origin:'group',ts:ntWhen(x.created_at)});
  }
 }
 const combined=[...rows.values(),...alerts];
 combined.sort((a,b)=>b.ts-a.ts||a.origin.localeCompare(b.origin)||a.id.localeCompare(b.id));
 return {items:combined.slice(offset-skip,offset-skip+ntPageSize),filtered:count+alerts.length};
}
async function ntLoad(quiet=false){
 if(!ntActive()||ntTab!=='inbox')return;
 const s=cloudSession,gen=++ntGeneration,group=ntGroup(),category=$('ntCategory').value,state=$('ntState').value,offset=ntOffset;
 const valid=()=>ntValid(s,gen);
 ntTotalsSeq++;ntBusy=true;
 if(!quiet){ntResetContents();ntStatus('Consultando notificações…');}
 $('ntFilterTip').hidden=true;
 const params={p_group:group||null,p_category:['events','alerts'].includes(category)?'all':category,p_state:state};
 try{
  const [groupResult,alertResult]=await Promise.allSettled([ntGroupPage(s,params,offset),ntReadAlerts(s,valid)]);
  if(!valid())return;
  const n=groupResult.value,a=alertResult.value;
  if(n){
   const groups=n.groups.filter(g=>g&&isUUID(g.id)&&typeof g.name==='string');
   if(JSON.stringify(ntGroups)!==JSON.stringify(groups)){
    ntGroups=groups;
    $('ntGroup').replaceChildren(new Option('Todos os meus grupos',''),...groups.map(g=>new Option(g.name,g.id)));
   }
   if(group&&!groups.some(g=>g.id===group)){ntOffset=ntTrackOffset=0;$('ntGroup').value='';return ntLoad();}
   $('ntGroup').value=group;
  }
  const scoped=(a?.items||[]).filter(x=>!group||(x.scope==='group'&&x.group_id===group));
  $('ntFilterTip').hidden=!group||!a||a.context;
  const alerts=(category==='all'||category==='alerts')?scoped.filter(x=>state==='all'||(state==='read')===!!x.seen_at):[];
  const merged=await ntMerge(s,valid,params,offset,alerts,n,category==='alerts');
  if(!valid())return;
  if(offset&&offset>=merged.filtered){ntOffset=Math.max(0,Math.floor((merged.filtered-1)/ntPageSize)*ntPageSize);return ntLoad();}
  const partial=!n||!a;
  ntRender({...merged,total:ntCount(n?.total)+scoped.length,unread:ntCount(n?.unread)+scoped.filter(x=>!x.seen_at).length,
   all_unread:ntCount(n?.all_unread??n?.unread)+ntCount(a?.unread),alerts:scoped,partial});
  if(partial)ntStatus((!n&&!a?'Não foi possível carregar as notificações.':!n?'Avisos de grupos indisponíveis.':'Comunicados indisponíveis.')+' Clique em Atualizar para tentar novamente.','warning');
  else ntStatus('Sincronizado com a sua conta.','synced');
  const g=n&&ntGroups.find(x=>x.id===group);
  if(!g||!(g.audit||g.finance)){ntClearManagement();return;}
  await ntManage(s,gen,group,g);
 }catch(e){
  if(valid()){ntResetContents();ntSetUnread(0);ntStatus('A consulta foi interrompida. Clique em Atualizar.','warning');}
 }finally{if(valid())ntBusy=false;}
}
async function ntManage(s,gen,group,g){
 ntClearManagement();
   $('ntManagement').hidden=false;$('ntTrackingPanel').hidden=false;$('ntTracking').innerHTML=ntEmpty('Consultando acompanhamento…');
   const track=ntRpc(s,'tracking',{p_group:group,p_offset:ntTrackOffset}).then(t=>{if(!ntValid(s,gen))return;ntRenderTracking(t);}).catch(()=>{if(ntValid(s,gen))$('ntTracking').innerHTML=ntEmpty('Acompanhamento indisponível ou permissão alterada.');});
   const reminders=g.reminders?ntRpc(s,'reminder_candidates',{p_group:group,p_pool:null}).then(r=>{if(ntValid(s,gen))ntRenderReminders(r);}).catch(()=>{if(ntValid(s,gen)){$('ntReminderPanel').hidden=false;$('ntReminders').innerHTML=ntEmpty('Lembretes indisponíveis ou permissão alterada.');}}):Promise.resolve();
   await Promise.all([track,reminders]);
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
function ntPoll(){
 if(ntBusy||ntWriting||!ntActive()||ntTab!=='inbox')return;
 return ntLoad(true);
}
async function ntAction(action,button){
 if(ntBusy||ntWriting||!ntActive()||ntTab!=='inbox')return;
 const s=cloudSession,gen=ntGeneration;ntBusy=true;ntWritingState(true);button.disabled=true;
 try{
  const message=await action(s);
  if(ntValid(s,gen)){
   await ntLoad();
   if(ntValid(s,gen+1)&&ntData&&!ntData.partial)ntStatus(message);
  }
 }catch(e){
  if(ntValid(s,gen)){
   await ntLoad();
   if(ntValid(s,gen+1))ntStatus('Não foi possível confirmar a operação completa. Confira as marcações antes de tentar novamente.','warning');
  }
 }finally{
  if(cloudSession===s)ntWritingState(false);
  if(ntValid(s,gen))ntBusy=false;
 }
}
for(const [name,id] of Object.entries(ntPanels))$(id).onclick=()=>{
 if(ntTab!==name&&!ntWriting&&!alBusy)ntSwitch(name);
};
$('ntRefresh').onclick=()=>{
 if(!ntActive()||ntWriting||alBusy)return;
 ntSyncRole();
 if(ntTab!=='inbox'){alRefreshPanel();void ntRefreshTotals();return;}
 ntOffset=ntTrackOffset=0;void ntLoad();
};
for(const id of ['ntGroup','ntCategory','ntState'])$(id).onchange=()=>{
 ntOffset=ntTrackOffset=0;void ntLoad();
};
$('ntPrev').onclick=()=>{ntOffset=Math.max(0,ntOffset-ntPageSize);void ntLoad();};
$('ntNext').onclick=()=>{ntOffset+=ntPageSize;void ntLoad();};
$('ntTrackPrev').onclick=()=>{ntTrackOffset=Math.max(0,ntTrackOffset-25);void ntLoad();};
$('ntTrackNext').onclick=()=>{ntTrackOffset+=25;void ntLoad();};
$('ntInboxPanel').addEventListener('click',e=>{
 if(ntWriting&&e.target.closest('button')){e.preventDefault();e.stopImmediatePropagation();}
},true);
$('ntMarkAll').onclick=()=>{
 const g=ntGroup(),d=ntData;
 if(ntBusy||!d||d.partial||!d.unread)return;
 const scope=g?'todos os avisos e comunicados deste grupo':'todos os avisos de grupos e os comunicados ativos da sua conta';
 if(!confirm('Marcar '+scope+' como lidos, inclusive os que estão fora do filtro?'))return;
 void ntAction(async s=>{
  const ids=d.alerts.filter(x=>!x.seen_at).map(x=>mgId(x.id));
  if(d.unread>ids.length)await ntRpc(s,'mark_all',{p_group:g||null});
  // lab86_seen é individual. Use a lista já conferida para evitar deslocar a paginação.
  for(let i=0;i<ids.length;i+=4){
   mgRequireSession(s);
   const batch=await Promise.allSettled(ids.slice(i,i+4).map(p_id=>alRpc(s,'seen',{p_id})));
   if(batch.some(x=>x.status==='rejected'||x.value===false))throw Error('Marcação parcial.');
  }
  return 'Marcações de leitura atualizadas.';
 },$('ntMarkAll'));
};
$('ntList').onclick=e=>{
 const b=e.target.closest('button');if(!b||b.disabled||ntBusy||!ntData)return;
 const n=ntData.items.find(x=>x.origin===(b.dataset.alSeen?'alert':'group')&&x.id===(b.dataset.ntOpen||b.dataset.ntSeen||b.dataset.alSeen));
 if(!n)return;
 if(b.dataset.ntOpen){
  mgPendingGroup=mgId(n.group_id);mgPendingPool=isUUID(n.pool_id)?n.pool_id:null;
  if(mgBusy)mgQueuedRefresh=true;setPage('multigroup');
 }else if(!n.seen_at)void ntAction(async s=>{
  const args={p_id:mgId(n.id)};
  const ok=await (n.origin==='alert'?alRpc(s,'seen',args):mgFetch(s,'/rest/v1/rpc/lab800_seen','POST',args));
  return ok===false?'Mensagem indisponível.':'Mensagem marcada como lida.';
 },b);
};
$('ntReminders').onclick=e=>{const b=e.target.closest('[data-nt-remind]');if(!b||b.disabled||ntBusy||!ntGroup()||!confirm('Registrar um lembrete interno para este integrante? Nenhum e-mail será enviado.'))return;const group=ntGroup(),pool=mgId(b.dataset.ntPool),user=mgId(b.dataset.ntRemind);void ntAction(async s=>{const ok=await ntRpc(s,'remind',{p_group:mgId(group),p_pool:pool,p_user:user});return ok?'Lembrete interno registrado.':'Lembrete já registrado ou saldo não elegível.';},b);};
$('opsOpenNotices').onclick=()=>setPage('notifications');
