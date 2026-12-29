'use strict';
// Financial reports use only server-scoped, session-bound data. Never persist report data.
let frKey='',frData=null,frOffset=0,frQuery=null,frGeneration=0;
const frPageSize=25,frExportLimit=1000;
const frReady=()=>!!cloudSession&&tpSession===cloudSession&&tpGroupId===mgGroupId&&!!tpData&&Number.isSafeInteger(tpData.group?.balance);
const frScopeKey=()=>mgGroupId+'|'+tpPoolId+'|'+mgMe();
const frCanFinance=()=>frReady()&&tpFinance();
function frInvalidate(){
 frGeneration++;frData=null;frQuery=null;frOffset=0;
 $('frGroup').hidden=true;$('frGroupTable').replaceChildren();$('frCard').hidden=true;
 $('frRows').replaceChildren();$('frSummary').replaceChildren();$('frPage').textContent='';
 $('frStatus').textContent='Aguardando consulta.';for(const id of ['frCSV','frPrint','frPrev','frNext'])$(id).hidden=true;
}
function frReset(){
 frInvalidate();frKey='';
 $('frScope').value='mine';$('frState').value='all';$('frFrom').value='';$('frTo').value='';
 $('frMemberSearch').value='';$('frMemberStatus').value='all';
}
const frPoolState=id=>{const p=mgPools.find(q=>q.id===id);return !p?'Não carregado':p.lab81_archived_at?'Arquivado':p?.lab81_closed_at?'Encerrado':'Publicado'};
function frGroupRows(){return tpData.pools.map(p=>[p.name,frPoolState(p.id),p.games,p.shares,p.due,p.confirmed,p.balance,p.excess,p.expenses,p.confirmed-p.expenses])}
function frRenderGroup(){
 $('frGroup').hidden=false;
 const items=tpData.pools;
 $('frGroupTable').innerHTML=items.length?'<div class="tablewrap tp-table fr-group-table"><table><thead><tr><th>Bolão</th><th>Situação</th><th>Cotas</th><th>Atribuído</th><th>Confirmado</th><th>A receber</th><th>Excedente</th><th>Despesas</th><th>Caixa registrado</th></tr></thead><tbody>'+items.map(p=>'<tr><td><button type="button" class="btn secondary" data-fr-pool="'+esc(mgId(p.id))+'">'+esc(p.name)+'</button></td><td><span class="fr-badge">'+esc(frPoolState(p.id))+'</span></td><td>'+tpNum(p.shares)+'</td><td>'+tpFmt(p.due)+'</td><td>'+tpFmt(p.confirmed)+'</td><td class="'+(p.balance?'fr-amount-pending':'')+'">'+tpFmt(p.balance)+'</td><td>'+tpFmt(p.excess)+'</td><td>'+tpFmt(p.expenses)+'</td><td>'+tpFmt(p.confirmed-p.expenses)+'</td></tr>').join('')+'</tbody></table></div>':'<div class="empty">Nenhum bolão publicado neste grupo.</div>';
}
function frSyncScope(){
 const op=$('frScope').querySelector('option[value=payments]');op.hidden=op.disabled=!frCanFinance();
 if(!frCanFinance()&&$('frScope').value==='payments')$('frScope').value='mine';
 $('frStateField').hidden=$('frScope').value==='expenses';
 if($('frStateField').hidden)$('frState').value='all';
}
function frParams(){
 if(!frReady()||!tpActual())throw Error('Selecione um bolão sincronizado.');
 const scope=$('frScope').value,from=$('frFrom').value||null,to=$('frTo').value||null;
 if(!['mine','payments','expenses'].includes(scope)||scope==='payments'&&!frCanFinance())throw Error('Relatório não autorizado.');
 if(from&&to&&from>to)throw Error('A data inicial deve ser anterior ou igual à data final.');
 return {p_group:mgId(mgGroupId),p_pool:mgId(tpPoolId),p_scope:scope,p_from:from,p_to:to,p_status:scope==='expenses'?'all':$('frState').value};
}
const frScopeLabel=scope=>({mine:'Meus pagamentos',payments:'Pagamentos do grupo',expenses:'Despesas ativas'})[scope]||'Relatório';
const frRowLabel=(r,q)=>q.p_scope==='expenses'?tpCategoryLabel(r.label):r.label;
const frRowState=(r,q)=>q.p_scope==='expenses'?tpProofLabel(r.status):mgState(r.status);
const frRowClass=r=>({confirmed:'fr-paid',submitted:'fr-review',rejected:'fr-pending'})[r.status]||'';
function frTable(rows,q){
 const expense=q.p_scope==='expenses';
 return rows.length?'<div class="tablewrap tp-table fr-report-table fr-statement-table"><table><thead><tr><th>'+ (expense?'Data declarada':'Data do registro')+'</th><th>'+(expense?'Categoria / descrição':'Integrante')+'</th><th>'+(expense?'Comprovante':'Situação')+'</th>'+(!expense?'<th>Conferência</th>':'')+'<th>Valor</th></tr></thead><tbody>'+rows.map(r=>'<tr><td data-label="Data">'+esc(dateFmt(r.record_date))+'</td><td data-label="'+(expense?'Categoria':'Integrante')+'"><strong>'+esc(frRowLabel(r,q))+'</strong>'+(expense?'<div class="hint">'+esc(r.description)+'</div>':'')+'</td><td data-label="'+(expense?'Comprovante':'Situação')+'"><span class="fr-badge '+frRowClass(r)+'">'+esc(frRowState(r,q))+'</span></td>'+(!expense?'<td data-label="Conferência">'+esc(r.reviewed_at?new Date(r.reviewed_at).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo'}):'—')+'</td>':'')+'<td data-label="Valor">'+tpFmt(r.amount_cents)+'</td></tr>').join('')+'</tbody></table></div>':'<div class="empty">Nenhum registro corresponde aos filtros.</div>';
}
function frValidResponse(d){
 if(!d||!Number.isSafeInteger(d.total)||d.total<0||!Number.isSafeInteger(d.amount)||!Number.isSafeInteger(d.confirmed)||!Array.isArray(d.items)||d.items.some(r=>!Number.isSafeInteger(r.amount_cents)))throw Error('Resposta financeira inválida.');
 return d;
}
function frRenderStatement(d,q){
 $('frSummary').innerHTML=tpMetric('Registros do período',tpNum(d.total),'Todos os resultados dos filtros','file-text')+tpMetric(q.p_scope==='expenses'?'Despesas declaradas':'Total dos registros',tpFmt(d.amount),q.p_scope==='expenses'?'Despesas ativas':'Inclui situações selecionadas, não é arrecadação','wallet')+(q.p_scope!=='expenses'?tpMetric('Confirmado',tpFmt(d.confirmed),'Conferência manual','check-circle'):'');
 $('frRows').innerHTML=frTable(d.items,q);
 $('frStatus').textContent=q.p_scope==='expenses'?'Período pela data da despesa declarada.':'Período pela data de registro no aplicativo (horário de São Paulo), não pela data da transação bancária.';
 $('frPage').textContent=d.total?'Página '+(Math.floor(frOffset/frPageSize)+1)+' de '+Math.ceil(d.total/frPageSize):'0 registros';
 $('frPrev').hidden=frOffset===0;$('frNext').hidden=frOffset+frPageSize>=d.total;$('frCSV').hidden=$('frPrint').hidden=d.total===0;
}
async function frLoad(s,offset=0,query=null){
 const gen=++frGeneration;let q=query;
 frData=null;frQuery=null;frOffset=0;$('frSummary').replaceChildren();$('frRows').replaceChildren();$('frPage').textContent='';for(const id of ['frCSV','frPrint','frPrev','frNext'])$(id).hidden=true;
 $('frStatus').textContent='Consultando relatório...';
 try{
  q=q||frParams();
  const d=frValidResponse(await mgFetch(s,'/rest/v1/rpc/lab83_statement','POST',{...q,p_offset:offset,p_limit:frPageSize}));
  mgRequireSession(s);
  if(gen!==frGeneration||!frReady()||q.p_group!==mgGroupId||q.p_pool!==tpPoolId||q.p_scope==='payments'&&!frCanFinance())return;
  frData=d;frQuery=q;frOffset=offset;frRenderStatement(d,q);
 }catch(e){if(cloudSession===s&&gen===frGeneration)$('frStatus').textContent='Não foi possível consultar: '+e.message}
}
async function frActivate(s){
 if(!frReady()){ $('frGroup').hidden=$('frCard').hidden=true;tpStatus('Dados sincronizados. Instale a migração 8.3 para habilitar os novos relatórios e a conciliação individual.');return}
 frRenderGroup();if(!tpSelected()||!tpActual())return;
 if(frKey!==frScopeKey()){frKey=frScopeKey();$('frScope').value=frCanFinance()?'payments':'mine';$('frState').value='all';$('frFrom').value=$('frTo').value='';$('frMemberSearch').value='';$('frMemberStatus').value='all';}
 frSyncScope();$('frCard').hidden=false;frRenderRoster();await frLoad(s);
}
function frMemberState(m){return m.confirmed>m.due?'excess':m.confirmed>=m.due?'paid':m.submitted>0?'review':'pending'}
const frMemberLabel=s=>({excess:'Excedente',paid:'Quitado',review:'Em conferência',pending:'Pendente'})[s];
function frRenderRoster(){
 if(!tpFinance()){$('tpParticipants').replaceChildren();return}
 const a=tpData?.participants||[],search=$('frMemberSearch').value.trim().toLocaleLowerCase('pt-BR'),state=$('frMemberStatus').value;
 const shown=a.filter(m=>(!search||String(m.nickname).toLocaleLowerCase('pt-BR').includes(search))&&(state==='all'||frMemberState(m)===state));
 $('tpParticipants').innerHTML='<p class="hint">'+shown.length+' de '+a.length+' integrantes com cotas atribuídas.</p>'+(shown.length?'<div class="tablewrap tp-table fr-report-table"><table><thead><tr><th>Integrante</th><th>Cotas</th><th>Atribuído</th><th>Confirmado</th><th>Em conferência</th><th>Saldo</th><th>Situação</th></tr></thead><tbody>'+shown.map(m=>'<tr><td><strong>'+esc(m.nickname)+'</strong>'+(!m.active?' <small>(revogado)</small>':'')+'</td><td>'+tpNum(m.shares)+'</td><td>'+tpFmt(m.due)+'</td><td>'+tpFmt(m.confirmed)+'</td><td>'+tpFmt(m.submitted)+'</td><td>'+tpFmt(Math.max(0,m.due-m.confirmed))+'</td><td><span class="fr-badge fr-'+frMemberState(m)+'">'+frMemberLabel(frMemberState(m))+'</span>'+(m.confirmed>m.due?'<div class="hint">'+tpFmt(m.confirmed-m.due)+' excedente</div>':'')+'</td></tr>').join('')+'</tbody></table></div>':'<div class="empty">Nenhum integrante corresponde aos filtros.</div>');
}
// All text cells are protected against CSV spreadsheet formula injection; numeric values are typed explicitly.
function frCSVCell(v){let s=typeof v==='number'?String(v).replace('.',','):String(v??'');if(typeof v!=='number'&&/^[\s\uFEFF]*[=+\-@\t\r\n]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"'}
function frCSVText(rows){return '\uFEFF'+rows.map(r=>r.map(frCSVCell).join(';')).join('\r\n')}
function frSaveCSV(rows,name){
 const url=URL.createObjectURL(new Blob([frCSVText(rows)],{type:'text/csv;charset=utf-8;'}));
 const link=document.createElement('a');link.href=url;link.download=name;document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
const frReal=c=>Number(c)/100;
function frStatementCSV(d,q){
 const expense=q.p_scope==='expenses';
 return [[expense?'Data declarada':'Data do registro',expense?'Categoria':'Integrante',expense?'Descrição':'Data de conferência (SP)',expense?'Comprovante':'Situação','Valor (R$)'],...d.items.map(r=>[r.record_date,frRowLabel(r,q),expense?r.description:r.reviewed_at?new Date(r.reviewed_at).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo'}):'',frRowState(r,q),frReal(r.amount_cents)])];
}
function frCanExport(q){return frReady()&&tpPoolId===q.p_pool&&mgGroupId===q.p_group&&(q.p_scope!=='payments'||frCanFinance())}
async function frExport(s,format){
 const q=frQuery;if(!q||!frData||!frCanExport(q))throw Error('Atualize o relatório antes de exportar.');
 if(frData.total>frExportLimit)throw Error('Há mais de 1.000 registros. Refine o período ou situação para exportar.');
 if(!confirm('Exportar '+frScopeLabel(q.p_scope).toLowerCase()+'? O arquivo contém informações privadas do grupo. Guarde-o em local seguro.'))return;
 const gen=frGeneration,d=frValidResponse(await mgFetch(s,'/rest/v1/rpc/lab83_statement','POST',{...q,p_offset:0,p_limit:frExportLimit}));mgRequireSession(s);
 if(gen!==frGeneration||!frCanExport(q))throw Error('O contexto foi alterado. Atualize o relatório.');
 if(d.total>d.items.length)throw Error('O relatório excede 1.000 registros. Refine os filtros.');
 if(format==='csv'){frSaveCSV(frStatementCSV(d,q),'MegaSena-extrato-'+q.p_scope+'.csv');$('frStatus').textContent='CSV gerado ('+d.items.length+' registros).';return}
 let el=$('tpPrintReport');if(!el){el=document.createElement('div');el.id='tpPrintReport';document.body.append(el)}
 el.innerHTML='<h1>'+esc(frScopeLabel(q.p_scope))+'</h1><p>'+esc(mgGroup().name)+' · '+esc(tpSelected().name)+' · '+esc(new Date().toLocaleString('pt-BR'))+'</p><p>Período: '+esc(q.p_from||'início')+' até '+esc(q.p_to||'presente')+' · Situação: '+esc(q.p_status==='all'?'Todas':mgState(q.p_status))+'</p><p>'+d.total+' registros · Total dos registros: '+tpFmt(d.amount)+(q.p_scope==='expenses'?'':' · Confirmado: '+tpFmt(d.confirmed))+'</p>'+frTable(d.items,q)+'<p>Relatório privado. Valores declarados ou conferidos manualmente. Não representa extrato bancário.</p>';
 document.body.classList.add('tp-printing');window.print();
}
$('frGroupTable').onclick=e=>{const b=e.target.closest('[data-fr-pool]');if(!b||!frReady()||mgBusy)return;const id=b.dataset.frPool;if(!mgPools.some(p=>p.id===id&&!p.deleting_at))return;$('tpPool').value=id;$('tpPool').dispatchEvent(new Event('change'))};
$('frGroupCSV').onclick=()=>{if(!frReady()||!confirm('Exportar resumo agregado privado dos bolões deste grupo?'))return;frSaveCSV([['Bolão','Situação','Jogos','Cotas','Atribuído (R$)','Confirmado (R$)','A receber (R$)','Excedente (R$)','Despesas (R$)','Caixa registrado (R$)'],...frGroupRows().map(r=>r.map((v,i)=>i>=4?frReal(v):v))],'MegaSena-consolidacao.csv')};
$('frScope').onchange=()=>{frSyncScope();void tpAction(s=>frLoad(s))};$('frApply').onclick=()=>tpAction(s=>frLoad(s));
$('frPrev').onclick=()=>{if(frQuery&&frOffset>=frPageSize)void tpAction(s=>frLoad(s,Math.max(0,frOffset-frPageSize),frQuery))};
$('frNext').onclick=()=>{if(frQuery&&frData&&frOffset+frPageSize<frData.total)void tpAction(s=>frLoad(s,frOffset+frPageSize,frQuery))};
for(const field of ['frFrom','frTo','frState'])$(field).onchange=()=>{frGeneration++;frData=null;frQuery=null;$('frSummary').replaceChildren();$('frRows').replaceChildren();$('frPage').textContent='';for(const id of ['frCSV','frPrint','frPrev','frNext'])$(id).hidden=true;$('frStatus').textContent='Filtros alterados. Clique em Aplicar filtros.'};
$('frCSV').onclick=()=>tpAction(s=>frExport(s,'csv'));$('frPrint').onclick=()=>tpAction(s=>frExport(s,'print'));
$('frMemberSearch').oninput=$('frMemberStatus').onchange=frRenderRoster;
window.frInitialized=true;frReset();
