'use strict';
// Portal data is ephemeral and scoped to the current authenticated group.
let tpGroupId='',tpPoolId='',tpData=null,tpPrivate=[],tpSession=null;
let tpDraftPool='',tpAmountDirty=false,tpDescDirty=false,tpPriceDirty=false,tpPriceOrigin='';
const tpRPC=(s,name,body)=>mgFetch(s,'/rest/v1/rpc/lab76_'+name,'POST',body);
async function tpSummaryRPC(s,args){
 try{return await mgFetch(s,'/rest/v1/rpc/lab83_transparency','POST',args)}
 catch(e){mgRequireSession(s);if(!String(e.message).includes('HTTP 404'))throw e;return tpRPC(s,'transparency',args)}
}
const tpStatus=t=>status5('tpStatus',t);
const tpFmt=c=>mgMoney(Number(c||0));
const tpNum=v=>intFmt(Number(v||0));
const tpSelected=()=>tpData?.pools?.find(x=>x.id===tpPoolId);
const tpActual=()=>mgPools.find(x=>x.id===tpPoolId&&!x.deleting_at);
const tpWritable=()=>tpFinance()&&!tpActual()?.lab81_closed_at;
const tpFinance=()=>!!tpData?.can_finance&&!!cloudSession&&mgCan('finance')&&!mgArchived();
const tpCategoryLabel=x=>({aposta:'Aposta registrada',taxa:'Taxa',outro:'Outra despesa'})[x]||'Despesa';
const tpProofLabel=x=>({stored:'Comprovante anexado (privado)',uploading:'Envio pendente',cancelled:'Envio cancelado',none:'Sem comprovante'})[x]||'Sem comprovante';
const tpInputMoney=c=>(Number(c)/100).toFixed(2).replace('.',',');
function tpPriceCandidate(value){try{return tpCents(value,100000)}catch(_){return null}}
function tpFindReference(actual){
 const record=records.find(r=>r.id===actual?.source_record_id&&r.kind===actual.kind&&Number(r.target)===Number(actual.target)&&gameText(r.games)===gameText(actual.games));
 const saved=record?tpPriceCandidate(String(record.price)):null;
 if(saved!==null)return {cents:saved,origin:'Preço da carteira original salva neste dispositivo'};
 const current=tpPriceCandidate($('unitPrice').value);
 return {cents:current,origin:current===null?'Informe um preço de referência':'Preço de referência atual do gerador (sugestão)'};
}
function tpClearExpenseDraft(){
 tpAmountDirty=false;tpDescDirty=false;
 $('tpCategory').value='aposta';$('tpAmount').value='';$('tpDescription').value='';$('tpFile').value='';$('tpExpenseDate').value=resDateLimit();tpFileChanged();
}
function tpDescribeEstimate(p){return p.games+' jogo(s) · '+tpNum(p.combinations)+' combinações simples da carteira';}
function tpUpdateExpenseDraft(force=false){
 const p=tpSelected(),can=tpWritable()&&!!p;const wrap=$('tpExpenseSuggestion');
 wrap.hidden=!can;if(!can)return;
 const aposta=$('tpCategory').value==='aposta',price=tpPriceCandidate($('tpPrice').value),estimate=price===null?null:price*p.combinations;
 const current=price!==null&&Number(p.reference_price_cents)===price;
 $('tpPriceSource').hidden=false;
 $('tpPriceSource').textContent=current?'Preço de referência salvo neste bolão.':(price===null?'Informe um preço de referência válido.':tpPriceOrigin+' · '+tpFmt(estimate)+' para a carteira inteira. Confirme e salve a referência.');
 const eligible=aposta&&estimate!==null&&Number.isSafeInteger(estimate)&&estimate>0&&estimate<=1000000000000&&p.expense_count===0;
 $('tpUseEstimate').hidden=!eligible;
 if(eligible){
  $('tpSuggestionTitle').textContent='Valor sugerido: '+tpFmt(estimate);
  $('tpSuggestionText').textContent=tpDescribeEstimate(p)+'. '+(current?'Referência salva.':'Referência ainda não salva; confira o preço.')+' Confirme o valor realmente pago antes de registrar.';
  if(force||!tpAmountDirty){$('tpAmount').value=tpInputMoney(estimate);tpAmountDirty=false}
  if(!tpDescDirty){$('tpDescription').value=tpDescribeEstimate(p);tpDescDirty=false}
 }else{
  $('tpSuggestionTitle').textContent='Valor efetivamente pago';
  $('tpSuggestionText').textContent=!aposta?'Informe o valor real desta categoria.':p.expense_count>0?'Já existem despesas registradas neste bolão. Informe apenas o valor da nova despesa para evitar duplicidade.':'Configure um preço de referência válido para obter a sugestão automática.';
  if(!tpAmountDirty)$('tpAmount').value='';
  if(!tpDescDirty)$('tpDescription').value='';
 }
}
function tpReset(){
 if(window.frInitialized)frReset();
 tpGroupId='';tpPoolId='';tpSession=null;tpData=null;tpPrivate=[];tpDraftPool='';tpPriceDirty=false;tpPriceOrigin='';
 if(!$('tpPane'))return;
 $('tpPool').innerHTML='<option value="">Selecione um bolão</option>';
 $('tpGroupMetrics').innerHTML='<div class="empty">Selecione o portal para consultar a prestação de contas.</div>';
 $('tpContent').hidden=true;$('tpFinancePanel').hidden=true;
 $('tpParticipants').replaceChildren();$('tpExpenseAdmin').replaceChildren();$('tpPrintReport')?.replaceChildren();document.body.classList.remove('tp-printing');
 for(const id of ['tpDescription','tpAmount','tpPrice','tpPrize','tpFile'])$(id).value='';
 tpClearExpenseDraft();if(window.awLedgerInitialized)awReset();$('tpExpenseDate').max=resDateLimit();$('tpExpenseSuggestion').hidden=true;$('tpPriceSource').hidden=true;tpStatus('Aguardando sincronização.');
}
function tpPopulate(){
 const active=mgPools.filter(p=>!p.deleting_at);
 if(!active.some(p=>p.id===tpPoolId))tpPoolId=active.some(p=>p.id===mgPoolId)?mgPoolId:active[0]?.id||'';
 $('tpPool').innerHTML=mgOptions(active,'Selecione um bolão',tpPoolId,p=>p.name+' · '+p.games.length+' jogo(s)'+(p.created_at?' · '+mgDate(p.created_at):''));
}
async function tpGroupLoaded(s){
 if(tpGroupId!==mgGroupId||tpSession!==s){tpReset();tpGroupId=mgGroupId;tpSession=s}
 tpPopulate();
 if($('mgTabTransparency').getAttribute('aria-selected')==='true')await tpLoad(s);
}
function tpMetric(label,val,detail='',ico='wallet',negative=false){return '<div class="tp-metric'+(negative?' tp-negative':'')+'"><span class="tp-metric-label"><span data-icon="'+esc(ico)+'" aria-hidden="true"></span>'+esc(label)+'</span><strong>'+esc(val)+'</strong>'+(detail?'<small>'+esc(detail)+'</small>':'')+'</div>'}
function tpMetricGroup(g){return tpMetric('Arrecadado confirmado',tpFmt(g.confirmed),'Conferência manual','wallet')+tpMetric('Total atribuído',tpFmt(g.due),'Cotas atribuídas','users-round')+tpMetric('Saldo a arrecadar',tpFmt(g.balance??Math.max(0,g.due-g.confirmed)),tpFmt(g.submitted)+' em conferência','clock')+tpMetric('Custo estimado',g.missing_price?'Parcial · '+tpFmt(g.known_estimated_cost):tpFmt(g.known_estimated_cost),g.missing_price?g.missing_price+' bolão(ões) sem referência':'Combinações nominais','calculator')+tpMetric('Despesas declaradas',tpFmt(g.expenses),'Registros ativos','receipt')+tpMetric('Saldo de caixa registrado',tpFmt(g.confirmed-g.expenses),g.pools+' bolão(ões) · '+tpNum(g.games)+' jogos','chart-bar',g.confirmed<g.expenses)+(g.excess>0?tpMetric('Excedentes confirmados',tpFmt(g.excess),'Não compensam pendências de outros integrantes','wallet'): '')}
function tpMetricPool(p){return tpMetric('Arrecadado confirmado',tpFmt(p.confirmed),'Pagamentos conferidos manualmente','wallet')+tpMetric('Total atribuído',tpFmt(p.due),tpNum(p.shares)+' cotas atribuídas','users-round')+tpMetric('Saldo a arrecadar',tpFmt(p.balance??Math.max(0,p.due-p.confirmed)),tpFmt(p.submitted)+' em conferência','clock')+tpMetric('Custo estimado',p.estimated_cost===null?'Não configurado':tpFmt(p.estimated_cost),tpNum(p.combinations)+' combinações nominais','calculator')+tpMetric('Despesas declaradas',tpFmt(p.expenses),tpNum(p.expense_proof_count)+' com comprovante de '+tpNum(p.expense_count),'receipt')+tpMetric('Saldo de caixa registrado',tpFmt(p.confirmed-p.expenses),'Arrecadação confirmada menos despesas','chart-bar',p.confirmed<p.expenses)+(p.excess>0?tpMetric('Excedentes confirmados',tpFmt(p.excess),'Separados do saldo a arrecadar','wallet'): '')}
function tpCostHTML(p,actual,print=false,previewPrice=null){
 const price=previewPrice??p.reference_price_cents,provisional=previewPrice!==null&&previewPrice!==p.reference_price_cents;
 if(!actual||!Lab5.safeGames(actual.games))return '<div class="empty">Jogos indisponíveis.</div>';
 const rows=actual.games.map((g,i)=>'<tr><td>'+String(i+1)+'</td><td>'+(print?esc(g.map(n=>String(n).padStart(2,'0')).join(' · ')):'<div class="balls">'+balls(g)+'</div>')+'</td><td>'+g.length+'</td><td>'+tpNum(Lab.comb(g.length,6))+'</td><td>'+(price==null?'—':tpFmt(Lab.comb(g.length,6)*price))+'</td></tr>').join('');
 return (price==null?'<div class="tp-no-price">Preço da aposta simples ainda não configurado. A gestão financeira deve informar o preço de referência.</div>':(provisional?'<div class="tp-no-price">Estimativa provisória pela referência de '+tpFmt(price)+' por combinação simples. Confirme e salve para os demais integrantes.</div>':'<p class="hint">Referência: '+tpFmt(price)+' por combinação simples. A despesa real é registrada separadamente.</p>'))+'<div class="tablewrap tp-table tp-cost-table"><table><thead><tr><th>Jogo</th><th>Dezenas</th><th>Qtd.</th><th>Combinações</th><th>Custo estimado</th></tr></thead><tbody>'+rows+'</tbody><tfoot><tr><td colspan="3">Total · '+actual.games.length+' jogos</td><td>'+tpNum(p.combinations)+'</td><td>'+(price==null?'—':tpFmt(price*p.combinations))+'</td></tr></tfoot></table></div>';
}
function tpExpensesHTML(p){
 const a=tpData.expense_list||[];
 return (p.expense_count>a.length?'<p class="hint">Exibindo as últimas '+a.length+' despesas. O total inclui todos os registros ativos.</p>':'')+(a.length?'<div class="tablewrap tp-table"><table><thead><tr><th>Data</th><th>Categoria / descrição</th><th>Comprovante</th><th>Valor registrado</th></tr></thead><tbody>'+a.map(e=>'<tr><td>'+esc(dateFmt(e.expense_date))+'</td><td><strong>'+esc(tpCategoryLabel(e.category))+'</strong><div class="hint">'+esc(e.description)+'</div></td><td><span class="tp-proof-tag">'+esc(tpProofLabel(e.proof_state))+'</span></td><td>'+tpFmt(e.amount_cents)+'</td></tr>').join('')+'</tbody><tfoot><tr><td colspan="3">Total das despesas ativas</td><td>'+tpFmt(p.expenses)+'</td></tr></tfoot></table></div>':'<div class="empty">Nenhuma despesa registrada neste bolão.</div>');
}
function tpRender(){
 const g=tpData.group,p=tpSelected(),actual=tpActual();
 $('tpRole').textContent=mgOwner()?'Proprietário · acesso completo':tpFinance()?'Administrador financeiro':mgProfile()==='administrator'?'Administrador · funções autorizadas':mgProfile()==='participant'?'Participante · acesso privado':'Visualizador · somente consulta';
 $('tpGroupMetrics').innerHTML=tpMetricGroup(g);$('tpContent').hidden=!p||!actual;
 $('tpFinancePanel').hidden=!tpFinance();$('tpPriceArea').hidden=!tpWritable();$('tpManageExpenses').hidden=!tpWritable();
 $('tpParticipants').replaceChildren();$('tpExpenseAdmin').replaceChildren();$('tpPrintReport')?.replaceChildren();document.body.classList.remove('tp-printing');
 if(!p||!actual){tpStatus('Selecione um bolão para consultar o detalhamento.');return}
 $('tpPoolTitle').textContent=p.name;$('tpPoolSub').textContent=(p.kind==='virada'?'Mega da Virada '+p.target:'Concurso '+p.target)+' · '+p.games+' jogo(s) · '+tpNum(p.combinations)+' combinações simples';
 $('tpPoolMetrics').innerHTML=tpMetricPool(p);
 const progress=p.due>0?Math.max(0,Math.min(100,100*(p.credited??p.confirmed)/p.due)):0;
 $('tpProgress').innerHTML='<div class="tp-progress"><div class="tp-progress-head"><span>Progresso da arrecadação</span><strong>'+(p.due>0?progress.toLocaleString('pt-BR',{maximumFractionDigits:1})+'%':'Sem cotas atribuídas')+'</strong></div><div class="tp-progress-track"><span style="width:'+progress+'%"></span></div><p class="hint">'+p.paid_members+' de '+p.allocated_members+' integrantes com o valor atribuído integralmente confirmado.</p></div>';
 const different=tpDraftPool!==p.id;
 if(different){tpDraftPool=p.id;tpClearExpenseDraft();tpPriceDirty=false;$('tpPriceSource').hidden=true;}
 if(tpFinance()){
  if(!tpPriceDirty){const draft=p.reference_price_cents!=null?{cents:p.reference_price_cents,origin:'Referência salva'}:tpFindReference(actual);$('tpPrice').value=draft.cents===null?'':tpInputMoney(draft.cents);tpPriceOrigin=draft.origin}
  tpUpdateExpenseDraft();
 }else{$('tpPriceSource').hidden=true;$('tpExpenseSuggestion').hidden=true}
 const gap=p.estimated_cost===null?null:p.estimated_cost-p.confirmed;
 $('tpBudgetNotice').hidden=gap===null||gap<=0;
 if(gap!==null&&gap>0)$('tpBudgetNotice').textContent='A arrecadação confirmada é '+tpFmt(gap)+' menor que o custo estimado da carteira completa. Este cálculo não comprova despesa.';

 $('tpCostTable').innerHTML=tpCostHTML(p,actual,false,tpWritable()?tpPriceCandidate($('tpPrice').value):null);$('tpExpenseTable').innerHTML=tpExpensesHTML(p);
 const me=tpData.my;$('tpMine').innerHTML=me?'<div class="tp-mine-grid">'+tpMetric('Minhas cotas',tpNum(me.shares),'','ticket')+tpMetric('Valor atribuído',tpFmt(me.due),'','wallet')+tpMetric('Confirmado',tpFmt(me.confirmed),'','check-circle')+tpMetric('Saldo',tpFmt(Math.max(0,me.due-me.confirmed)),tpFmt(me.submitted)+' em conferência','clock')+'</div>':'<div class="empty">Nenhuma cota atribuída à sua conta neste bolão.</div>';
 if(tpFinance()){
  const a=tpData.participants||[];
  $('tpParticipants').innerHTML=a.length?'<div class="tablewrap tp-table"><table><thead><tr><th>Integrante</th><th>Cotas</th><th>Atribuído</th><th>Confirmado</th><th>Em conferência</th><th>Saldo</th></tr></thead><tbody>'+a.map(m=>'<tr><td><strong>'+esc(m.nickname)+'</strong>'+(!m.active?' <span class="hint">(acesso revogado)</span>':'')+'</td><td>'+tpNum(m.shares)+'</td><td>'+tpFmt(m.due)+'</td><td>'+tpFmt(m.confirmed)+'</td><td>'+tpFmt(m.submitted)+'</td><td>'+tpFmt(Math.max(0,m.due-m.confirmed))+'</td></tr>').join('')+'</tbody></table></div>':'<div class="empty">Nenhuma cota atribuída neste bolão.</div>';
  if(window.frInitialized)frRenderRoster();
  tpRenderAdmin();

 }
 tpSplit();tpStatus('Dados sincronizados com o banco do grupo.');
}
async function tpLoad(s){
 const group=mgGroupId,pool=tpPoolId;mgRequireSession(s);
 if(!group)return;
 if(window.frInitialized)frInvalidate();
 tpData=null;tpPrivate=[];$('tpContent').hidden=true;$('tpParticipants').replaceChildren();$('tpExpenseAdmin').replaceChildren();$('tpPrintReport')?.replaceChildren();document.body.classList.remove('tp-printing');$('tpGroupMetrics').innerHTML='<div class="empty">Sincronizando...</div>';
 tpStatus('Consultando prestação de contas...');
 try{
  const data=await tpSummaryRPC(s,{p_group:mgId(group),p_pool:pool?mgId(pool):null});mgRequireSession(s);
  if(mgGroupId!==group||tpPoolId!==pool)return;
  if(!data||typeof data.can_finance!=='boolean'||!data.group||!Array.isArray(data.pools)||!Array.isArray(data.expense_list)||!Array.isArray(data.participants))throw Error('Resposta do portal inválida.');
  tpData=data;
  if(tpFinance()&&pool){
   const priv=await tpRPC(s,'expenses_private',{p_pool:pool});mgRequireSession(s);if(mgGroupId!==group||tpPoolId!==pool)return;
   if(!Array.isArray(priv))throw Error('Registros financeiros indisponíveis.');tpPrivate=priv;
  }
  tpRender();if(window.frInitialized)await frActivate(s);if(window.awLedgerInitialized)void awLoad(s);
 }catch(e){if(cloudSession===s&&mgGroupId===group&&tpPoolId===pool){if(window.frInitialized)frInvalidate();
 tpData=null;tpPrivate=[];$('tpContent').hidden=true;$('tpGroupMetrics').innerHTML='<div class="empty">Não foi possível consultar a prestação de contas.</div>';tpStatus(e.message)}}
}
function tpAction(fn){return mgAct(async s=>{try{await fn(s)}catch(e){if(cloudSession===s)tpStatus(e.message)}})}
function tpCheckFinance(){if(!tpWritable()||!tpActual())throw Error('Operação financeira não autorizada. Atualize o portal.');return tpPoolId}
function tpCents(v,max=1000000000000){const t=String(v).trim().replace(',','.');if(!/^\d{1,12}(?:\.\d{1,2})?$/.test(t))throw Error('Informe um valor em reais, sem separador de milhar, com até duas casas decimais.');const n=Math.round(Number(t)*100);if(!Number.isSafeInteger(n)||n<1||n>max)throw Error('Valor fora do limite.');return n}
function tpFileChanged(){const f=$('tpFile').files[0];$('tpFileName').textContent=f?f.name+' · '+Math.ceil(f.size/1024)+' KB':'PDF, JPG ou PNG · até 5 MB · acesso financeiro privado';$('tpClearFile').hidden=!f}
function tpPath(path,id){const expect=mgId(mgGroupId)+'/'+mgId(tpPoolId)+'/expenses/'+mgId(id);if(path!==expect)throw Error('Caminho de comprovante inválido.');return expect.split('/').map(encodeURIComponent).join('/')}
async function tpUpload(s,id,path,f){await mgValidateFile(f);mgRequireSession(s);await mgFetch(s,'/storage/v1/object/'+mgBucket+'/'+tpPath(path,id),'POST',f,f.type,true);await tpRPC(s,'finalize_expense_proof',{p_expense:mgId(id)})}
function tpRenderAdmin(){
 const arr=tpPrivate;
 $('tpExpenseAdmin').innerHTML=arr.length?'<div class="tp-expense-admin-list"><h3>Gerenciar despesas e arquivos privados</h3>'+arr.map(e=>{
  const id=mgId(e.id);let controls='';
  if(e.proof_state==='stored')controls+='<button class="btn secondary" data-tp-download="'+id+'" data-icon="download">Baixar comprovante</button>';
  if(tpWritable()&&!e.voided_at&&['none','uploading'].includes(e.proof_state)){
   controls+='<label class="hint" for="tpRetry-'+id+'">'+(e.proof_state==='uploading'?'Retomar envio':'Anexar comprovante')+'</label><input type="file" id="tpRetry-'+id+'" accept="'+(e.proof_mime?esc(e.proof_mime):'application/pdf,image/jpeg,image/png')+'"><button class="btn secondary" data-tp-upload="'+id+'" data-icon="upload">Enviar</button>';
   if(e.proof_state==='uploading')controls+='<button class="btn secondary" data-tp-finalize="'+id+'">Confirmar arquivo já enviado</button><button class="btn secondary" data-tp-cancel="'+id+'">Cancelar envio</button>';
  }
  if(tpWritable()&&!e.voided_at&&e.proof_state!=='uploading')controls+='<button class="btn secondary mg-danger-outline" data-tp-void="'+id+'" data-icon="x">Anular despesa</button>';
  return '<div class="tp-expense-admin-item"><div class="tp-expense-admin-head"><div><strong>'+esc(e.description)+'</strong><div class="hint">'+esc(dateFmt(e.expense_date))+' · '+tpFmt(e.amount_cents)+'</div></div><span class="tp-proof-tag">'+esc(e.voided_at?'Anulada':tpProofLabel(e.proof_state))+'</span></div>'+(e.voided_at?'<p class="hint">Motivo: '+esc(e.void_reason||'—')+'</p>':'')+'<div class="tp-actions">'+controls+'</div></div>'
 }).join('')+'</div>':'';
}
function tpGet(id,write=true){if(write)tpCheckFinance();else if(!tpFinance()||!tpActual())throw Error('Acesso financeiro não autorizado.');const e=tpPrivate.find(r=>r.id===id);if(!e)throw Error('Despesa não encontrada.');return e}
$('tpExpenseAdmin').addEventListener('click',e=>{
 const b=e.target.closest('button');if(!b)return;
 const action=['download','upload','finalize','cancel','void'].find(k=>b.dataset['tp'+k[0].toUpperCase()+k.slice(1)]);
 if(!action)return;const id=b.dataset['tp'+action[0].toUpperCase()+action.slice(1)];
 void tpAction(async s=>{
  const row=tpGet(id,action!=='download');
  if(action==='download'){
   const blob=await mgFetch(s,'/storage/v1/object/authenticated/'+mgBucket+'/'+tpPath(row.proof_path,id),'GET',undefined,'application/json',true);mgRequireSession(s);const f=new Blob([blob],{type:row.proof_mime});await mgValidateFile(f,row.proof_mime);const url=URL.createObjectURL(f),a=document.createElement('a');a.href=url;a.download='comprovante-despesa-'+id+'.'+({'application/pdf':'pdf','image/jpeg':'jpg','image/png':'png'}[row.proof_mime]);a.click();setTimeout(()=>URL.revokeObjectURL(url),1500);return;
  }
  if(action==='upload'){
   const f=$('tpRetry-'+id).files[0];await mgValidateFile(f,row.proof_mime||undefined);
   const path=row.proof_state==='none'?await tpRPC(s,'prepare_expense_proof',{p_expense:id,p_mime:f.type}):row.proof_path;
   try{await tpUpload(s,id,path,f)}catch(error){await tpLoad(s);throw Error('Registro preservado. Retome o envio ou confirme o arquivo já enviado. '+error.message)}
  }
  if(action==='finalize')await tpRPC(s,'finalize_expense_proof',{p_expense:id});
  if(action==='cancel'&&confirm('Cancelar o envio? O registro da despesa permanece.'))await tpRPC(s,'cancel_expense_proof',{p_expense:id});
  if(action==='void'){const reason=prompt('Informe o motivo da anulação (mínimo de 5 caracteres). A despesa deixará de compor o total, mas o histórico permanecerá.');if(reason===null)return;if(reason.trim().length<5)throw Error('Informe um motivo válido.');if(!confirm('Anular a despesa selecionada? Isso não estorna valores.'))return;await tpRPC(s,'void_expense',{p_expense:id,p_reason:reason.trim()})}
  await tpLoad(s);
 });
});
$('tpPriceSave').onclick=()=>tpAction(async s=>{const p=tpCheckFinance(),c=tpCents($('tpPrice').value,100000);await tpRPC(s,'set_price',{p_pool:p,p_cents:c});tpPriceDirty=false;await mgLoadGroup(s);tpStatus('Preço de referência salvo.')});
$('tpPrice').oninput=()=>{tpPriceDirty=true;tpPriceOrigin='Preço informado manualmente';tpUpdateExpenseDraft();if(tpSelected()&&tpActual()&&tpWritable())$('tpCostTable').innerHTML=tpCostHTML(tpSelected(),tpActual(),false,tpPriceCandidate($('tpPrice').value))};
$('tpCategory').onchange=()=>tpUpdateExpenseDraft();
$('tpAmount').oninput=()=>{tpAmountDirty=true};
$('tpDescription').oninput=()=>{tpDescDirty=true};
$('tpUseEstimate').onclick=()=>tpUpdateExpenseDraft(true);
$('tpFile').onchange=tpFileChanged;$('tpClearFile').onclick=()=>{$('tpFile').value='';tpFileChanged()};
$('tpExpenseSave').onclick=()=>tpAction(async s=>{
 const p=tpCheckFinance(),amount=tpCents($('tpAmount').value),description=$('tpDescription').value.trim(),date=$('tpExpenseDate').value,category=$('tpCategory').value,f=$('tpFile').files[0];
 if(!description||description.length>160||!date||date>resDateLimit())throw Error('Preencha a descrição e a data real da despesa.');
 if(f)await mgValidateFile(f);
 if(!confirm('Confirma que '+tpFmt(amount)+' foi efetivamente pago em '+tpActual().name+'? A estimativa da carteira não é comprovação de gasto. A descrição e o valor serão visíveis aos integrantes; o arquivo fica privado.'))return;
 const r=await tpRPC(s,'create_expense',{p_pool:p,p_category:category,p_description:description,p_date:date,p_amount:amount,p_mime:f?.type||null});
 mgRequireSession(s);const id=mgId(r.id);tpClearExpenseDraft();
 if(f){try{await tpUpload(s,id,r.path,f)}catch(e){await tpLoad(s);throw Error('Despesa registrada, mas o envio do comprovante ficou pendente. Retome o envio em Gerenciar despesas. '+e.message)}}
 await tpLoad(s);tpStatus('Despesa registrada no banco.');
});
function tpSplit(){
 const p=tpSelected(),me=tpData?.my,raw=$('tpPrize').value;let text='Informe um valor para calcular.';
 if(raw&&p){try{const c=BigInt(tpCents(raw,Number.MAX_SAFE_INTEGER)),shares=BigInt(p.shares||0);if(shares<1n)text='Nenhuma cota atribuída para dividir o valor.';else{const per=c/shares,rest=c%shares,m=BigInt(me?.shares||0),mine=c*m/shares;text='<strong>'+tpFmt(Number(per))+'</strong> por cota (arredondado para baixo).'+(m>0n?'<br>Estimativa aritmética da sua participação: <strong>'+tpFmt(Number(mine))+'</strong>.':'')+'<br>Saldo de centavos na divisão por cota: '+tpFmt(Number(rest))+'. A divisão real exige conferência das cotas e regras do bolão.'}}catch(error){text=esc(error.message)}}
 $('tpSplit').innerHTML=text;
}
$('tpPrize').oninput=tpSplit;
$('tpPool').onchange=()=>{tpPoolId=$('tpPool').value;$('tpPrize').value='';tpDraftPool='';tpPriceDirty=false;tpClearExpenseDraft();void tpAction(s=>tpLoad(s))};
$('tpRefresh').onclick=()=>tpAction(async s=>{await mgLoadGroup(s)});
document.addEventListener('mega-group-pane',e=>{if(e.detail==='transparency'&&cloudSession&&mgGroupId){tpPopulate();void tpAction(s=>tpLoad(s))}});
function tpReportText(){
 const p=tpSelected();if(!p||!tpActual()||!mgGroup())throw Error('Selecione um bolão sincronizado.');
 return 'Portal da Transparência · '+mgGroup().name+'\n'+p.name+'\nJogos: '+tpNum(p.games)+' · combinações: '+tpNum(p.combinations)+'\nArrecadado confirmado: '+tpFmt(p.confirmed)+'\nTotal atribuído: '+tpFmt(p.due)+'\nSaldo a arrecadar: '+tpFmt(p.balance??Math.max(0,p.due-p.confirmed))+(p.excess>0?'\nExcedentes: '+tpFmt(p.excess):'')+'\nEm conferência: '+tpFmt(p.submitted)+'\nCusto estimado: '+(p.estimated_cost===null?'Não configurado':tpFmt(p.estimated_cost))+'\nDespesas declaradas: '+tpFmt(p.expenses)+'\nSaldo de caixa registrado: '+tpFmt(p.confirmed-p.expenses)+(window.awLedgerInitialized?awPublicSummaryText():'')+'\nValores declarados, sem validação bancária.\nhttps://wloiolanet.github.io/Mega/#grupo='+mgId(mgGroupId)+'&bolao='+mgId(p.id);
}
$('tpCopy').onclick=async()=>{try{if(!confirm('Copiar resumo financeiro agregado? Compartilhe somente com integrantes autorizados.'))return;await navigator.clipboard.writeText(tpReportText());tpStatus('Resumo copiado.')}catch(e){tpStatus('Não foi possível copiar o resumo: '+e.message)}};
$('tpWhatsApp').onclick=()=>{try{if(!confirm('Abrir o WhatsApp com o resumo agregado? Envie somente ao seu grupo autorizado.'))return;window.open('https://wa.me/?text='+encodeURIComponent(tpReportText()),'_blank','noopener,noreferrer')}catch(e){tpStatus(e.message)}};
$('tpPrint').onclick=()=>{try{
 const p=tpSelected(),a=tpActual();if(!p||!a||!mgGroup())throw Error('Selecione um bolão sincronizado.');
 let el=$('tpPrintReport');if(!el){el=document.createElement('div');el.id='tpPrintReport';document.body.append(el)}
 el.innerHTML='<h1>Portal da Transparência</h1><p>'+esc(mgGroup().name)+' · '+esc(p.name)+' · '+esc(new Date().toLocaleString('pt-BR'))+'</p><h2>Resumo financeiro do bolão</h2><div class="tp-metrics">'+tpMetricPool(p)+'</div><h2>Custo estimado dos jogos</h2>'+tpCostHTML(p,a,true)+'<h2>Despesas registradas</h2>'+tpExpensesHTML(p)+(window.awLedgerInitialized?awPublicSummaryHTML():'')+'<p>Valores declarados ou conferidos manualmente. Não é comprovante bancário ou de aposta. Relatório agregado, sem dados financeiros individuais.</p>';
 document.body.classList.add('tp-printing');window.print();
 }catch(e){tpStatus(e.message)}};
window.addEventListener('afterprint',()=>{document.body.classList.remove('tp-printing');$('tpPrintReport')?.replaceChildren()});
tpReset();
