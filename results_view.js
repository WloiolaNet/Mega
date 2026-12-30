'use strict';
// Central results are an authenticated overlay, not a replacement for the complete local historical dataset.
let resRows=[],resCanEdit=false,resReady=false,resSession=null,resSyncPromise=null,resBusy=false,resFromLookup=null,resLoaded=null;
const resLocalTarget=Lab5.targetResult;
Lab5.targetResult=(record,full,virada)=>resRows.find(r=>record.kind==='virada'?r.year===record.target:r.contest===record.target)||resLocalTarget(record,full,virada);
const resIds=['resN1','resN2','resN3','resN4','resN5','resN6'];
const resRateIds=['resQuadra','resQuina','resSena'];
const resStatus=(t)=>status5('resStatus',t);
const resRPC=(s,name,body={})=>mgFetch(s,'/rest/v1/rpc/lab75_'+name,'POST',body);
const resDateLimit=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const resSourceLabel=r=>r.source==='caixa'?'Consulta à CAIXA (navegador)':'Cadastro manual';
function resNormalize(r){
 if(!r||!Number.isInteger(r.contest)||!Lab.valid(r.nums)||typeof r.draw_date!=='string'||!Array.isArray(r.rates)||r.rates.length!==3||!Number.isInteger(r.revision))throw Error('Registro central inválido.');
 const year=scheduledVirada({...r,date:r.draw_date})?viradaSchedule.year:r.virada_year;
 return {...r,date:r.draw_date,year,central:true,rates:r.rates.map(n=>n===null?null:Number(n))};
}
function resReset(){
 $('resForm').reset();resLoaded=null;resFromLookup=null;
 resFormState();
}
function resAuthRefresh(s){
 if(s===resSession)return;
 resSession=s;resRows=[];resReady=false;resCanEdit=false;resSyncPromise=null;resReset();resRenderHistory();$('resAudit').innerHTML='<div class="empty">Nenhum registro carregado.</div>';
 if(s)void resSync(s).then(()=>{if(cloudSession===s&&document.querySelector('.section.active')?.id==='dashboard')renderDashboard()});
}
async function resSync(s){
 if(!s||s!==cloudSession)return false;
 if(resSyncPromise)return resSyncPromise;
 const task=(async()=>{
  try{
   const allowed=await resRPC(s,'can_edit_results');mgRequireSession(s);
   resCanEdit=allowed===true;mgApplyMenus();
   const results=[];
   for(let offset=0;;offset+=500){
    const page=await mgFetch(s,'/rest/v1/lab75_results?select=contest,draw_date,nums,virada_year,rates,source,revision,updated_at&order=contest.asc&limit=500&offset='+offset);
    if(!Array.isArray(page))throw Error('Base central indisponível.');
    results.push(...page.map(resNormalize));if(page.length<500)break;
   }
   mgRequireSession(s);resRows=results;resReady=true;resRenderHistory();
   if(resCanEdit)await resLoadAudit(s).catch(()=>{$('resAudit').textContent='Histórico de alterações temporariamente indisponível.'});
   return true;
  }catch(e){if(cloudSession===s){resReady=false;resRenderHistory();resStatus('Não foi possível sincronizar a base central. Verifique a conexão.');}return false;}
 })();
 resSyncPromise=task;
 try{return await task}finally{if(resSyncPromise===task)resSyncPromise=null}
}
function resRenderHistory(){
 renderOverviewDraws();
 $('resCount').textContent=resReady?intFmt(resRows.length):'—';
 $('resHistory').innerHTML=resRows.length?'<div class="tablewrap"><table><thead><tr><th>Concurso / edição</th><th>Data</th><th>Dezenas</th><th>Origem</th><th>Revisão</th><th></th></tr></thead><tbody>'+[...resRows].reverse().map(r=>'<tr><td><strong>'+r.contest+'</strong><div class="hint">'+(r.year?'Mega da Virada '+r.year:'Mega-Sena')+'</div></td><td>'+dateFmt(r.date)+'</td><td><div class="balls">'+balls(r.nums)+'</div></td><td>'+esc(resSourceLabel(r))+'</td><td>'+r.revision+'</td><td><button type="button" class="btn secondary" data-res-edit="'+r.contest+'">Editar</button></td></tr>').join('')+'</tbody></table></div>':'<div class="empty">'+(resReady?'Nenhum resultado publicado na base central.':'Base central ainda não sincronizada.')+'</div>';
 $('resHistory').querySelectorAll('[data-res-edit]').forEach(b=>b.onclick=()=>{const r=resRows.find(x=>x.contest===Number(b.dataset.resEdit));if(!resCanEdit||!r)return;resFill(r);$('resFormCard').scrollIntoView({behavior:'smooth',block:'start'});});
}
async function resLoadAudit(s){
 const data=await mgFetch(s,'/rest/v1/lab75_result_audit?select=contest,revision,reason,previous,current_data,created_at&order=id.desc&limit=50');
 mgRequireSession(s);if(!Array.isArray(data))throw Error('Auditoria inválida.');
 $('resAudit').innerHTML=data.length?'<div class="tablewrap"><table><thead><tr><th>Concurso</th><th>Revisão</th><th>Data e hora</th><th>Motivo</th><th>Alterações</th></tr></thead><tbody>'+data.map(r=>'<tr><td>'+Number(r.contest)+'</td><td>'+Number(r.revision)+'</td><td>'+esc(mgDate(r.created_at))+'</td><td>'+esc(r.reason)+'</td><td><details><summary>Ver registro</summary><div class="hint">'+(r.previous?'Anterior: '+esc((r.previous.nums||[]).join(' · '))+' · '+esc(r.previous.draw_date||'')+'<br>':'')+'Publicado: '+esc((r.current_data?.nums||[]).join(' · '))+' · '+esc(r.current_data?.draw_date||'')+'</div></details></td></tr>').join('')+'</tbody></table></div>':'<div class="empty">Nenhuma alteração registrada.</div>';
}
function resPrize(value){
 const t=value.trim().replace(',','.');if(!t)return null;
 if(!/^\d{1,12}(?:\.\d{1,2})?$/.test(t))throw Error('Informe rateios sem separador de milhar, com até duas casas decimais.');
 const n=Math.round(Number(t)*100);if(!Number.isSafeInteger(n)||n>100000000000000)throw Error('Rateio fora do limite.');return n;
}
function resFormState(){
 $('resDate').max=resDateLimit();
 const special=$('resType').value==='virada';$('resEditionField').hidden=!special;$('resEdition').required=special;
 const nums=resIds.map(id=>Number($(id).value));const counts=nums.filter(n=>Number.isInteger(n)&&n>=1&&n<=60);
 $('resPreview').textContent=Lab.valid(nums)?'Dezenas válidas · '+nums.slice().sort((a,b)=>a-b).map(n=>String(n).padStart(2,'0')).join('  ·  '):new Set(counts).size!==counts.length?'Há dezenas repetidas.':'Dezenas preenchidas: '+counts.length+' de 6';
 $('resSource').textContent=resFromLookup?'Consulta à CAIXA (navegador)':resLoaded?.source==='caixa'?'Registro anterior consultado na CAIXA · nova edição manual':'Cadastro manual';
 const existing=resRows.find(r=>r.contest===Number($('resContest').value));
 $('resReasonField').hidden=!existing;$('resReason').required=!!existing;$('resRevision').hidden=!existing;$('resRevision').textContent=existing?'Revisão atual: '+existing.revision:'';
 $('resTitle').textContent=existing?'Corrigir resultado':'Cadastrar resultado';$('resPublish').textContent=existing?'Publicar correção':'Publicar resultado';
 if(typeof window.megaApplyIcons==='function')window.megaApplyIcons($('resForm'));
}
function resFill(r){
 $('resType').value=r.year?'virada':'regular';$('resEdition').value=r.year||'';$('resContest').value=r.contest;$('resDate').value=r.date;
 resIds.forEach((id,i)=>$(id).value=String(r.nums[i]).padStart(2,'0'));
 resRateIds.forEach((id,i)=>$(id).value=r.rates?.[i]===null||r.rates?.[i]===undefined?'':(Number(r.rates[i])/100).toFixed(2).replace('.',','));
 resLoaded=r.central?r:null;resFromLookup=null;$('resReason').value='';resFormState();
}
function resControls(busy){resBusy=busy;for(const id of ['resLookup','resPublish','resReset','resRefresh'])$(id).disabled=busy;}
function resAuthorized(){if(!cloudSession||!resCanEdit)throw Error('A conta não tem autorização para publicar resultados.');return cloudSession}
$('resForm').addEventListener('input',e=>{if(e.target.id!=='resReason'){resFromLookup=null;if(e.target.id==='resContest'&&resLoaded?.contest!==Number($('resContest').value))resLoaded=null;resFormState()}});
$('resForm').addEventListener('change',e=>{if(e.target.id!=='resReason')resFormState()});
$('resReset').onclick=()=>{resReset();resStatus('Formulário limpo.');};
$('resRefresh').onclick=async()=>{if(resBusy)return;resControls(true);try{const s=resAuthorized();resStatus(await resSync(s)?'Base central atualizada.':'Não foi possível atualizar a base central.');resFormState()}catch(e){resStatus(e.message)}finally{resControls(false)}};
$('resLookup').onclick=async()=>{
 if(resBusy)return;resControls(true);
 try{
  const s=resAuthorized(),raw=$('resContest').value,n=raw?mgPositive(raw,2147483647):null;
  const special=$('resType').value==='virada',year=$('resEdition').value;
  resStatus('Consultando a CAIXA...');const r=await official(n);mgRequireSession(s);
  const known=resRows.find(x=>x.contest===r.contest)||viradaRows.find(x=>x.contest===r.contest);
  const resolvedYear=scheduledVirada(r)?viradaSchedule.year:known?.year||(special&&year?Number(year):null);
  resFill({...r,year:resolvedYear});resLoaded=resRows.find(x=>x.contest===r.contest)||null;resFromLookup=r;resFormState();
  resStatus('Dados consultados. Confira a modalidade, o ano da edição e os valores antes de publicar.');
 }catch(e){resStatus('Consulta não concluída: '+e.message+'. Você pode cadastrar manualmente após conferir o resultado oficial.')}finally{resControls(false)}
};
$('resForm').onsubmit=async e=>{
 e.preventDefault();if(resBusy)return;resControls(true);
 try{
  const s=resAuthorized();if(!resReady)throw Error('Atualize a base central antes de publicar.');
  const contest=mgPositive($('resContest').value,2147483647),date=$('resDate').value,nums=resIds.map(id=>Number($(id).value)).sort((a,b)=>a-b),year=$('resType').value==='virada'?mgPositive($('resEdition').value,2200):null,rates=resRateIds.map(id=>resPrize($(id).value)),existing=resRows.find(r=>r.contest===contest);
  if(!Lab.valid(nums))throw Error('Informe seis dezenas diferentes, entre 01 e 60.');
  if(!date||date<'1996-03-11'||date>resDateLimit())throw Error('Informe a data real do sorteio, não uma data futura.');
  if(year!==null&&(year<2009||date<year+'-12-01'||date>(year+1)+'-01-07'))throw Error('A data não corresponde ao ano da edição da Mega da Virada.');
  const duplicate=resRows.find(r=>year!==null&&r.year===year&&r.contest!==contest);if(duplicate)throw Error('Esta edição já está associada ao concurso '+duplicate.contest+'.');
  if(existing&&(!resLoaded||resLoaded.contest!==contest||resLoaded.revision!==existing.revision))throw Error('Abra o resultado publicado pelo botão Editar para carregar a revisão atual antes de corrigir.');
  const reason=$('resReason').value.trim();if(existing&&reason.length<5)throw Error('Informe o motivo da correção com pelo menos 5 caracteres.');
  const local=fullRows.find(r=>r.contest===contest)||viradaRows.find(r=>r.contest===contest),knownSpecial=viradaRows.find(r=>r.contest===contest||year!==null&&r.year===year);
  if(knownSpecial&&(knownSpecial.contest!==contest||knownSpecial.year!==year))throw Error('Classificação incompatível com a edição da Virada já presente no histórico local.');
  const conflict=local&&(local.date!==date||Lab.key(local.nums)!==Lab.key(nums));
  const source=resFromLookup&&resFromLookup.contest===contest&&resFromLookup.date===date&&Lab.key(resFromLookup.nums)===Lab.key(nums)&&JSON.stringify(resFromLookup.rates)===JSON.stringify(rates)?'caixa':'manual';
  if(!confirm((existing?'Publicar CORREÇÃO':'Publicar resultado')+' para todos os grupos?\nConcurso '+contest+(year?' · Mega da Virada '+year:' · Mega-Sena')+'\nData: '+dateFmt(date)+'\nDezenas: '+nums.map(n=>String(n).padStart(2,'0')).join(' - ')+'\nOrigem: '+(source==='caixa'?'consulta à CAIXA':'manual')+(conflict?'\nATENÇÃO: diverge do histórico local. Confira antes de publicar.':'')+'\nConfirme somente se os dados correspondem ao resultado divulgado.')){resStatus('Publicação cancelada.');return;}
  const saved=await resRPC(s,'save_result',{p_contest:contest,p_date:date,p_nums:nums,p_virada_year:year,p_rates:rates,p_source:source,p_revision:resLoaded?.revision||0,p_reason:reason});mgRequireSession(s);
  const row=resNormalize(Array.isArray(saved)?saved[0]:saved);resRows=resRows.filter(r=>r.contest!==row.contest).concat(row).sort((a,b)=>a.contest-b.contest);
  resReset();resRenderHistory();const ok=await resSync(s);mgRequireSession(s);
  resStatus('Resultado do concurso '+contest+' publicado no banco.'+(ok?' A conferência já está disponível para os grupos.':' Atualize a base para visualizar a revisão.'));
  if(typeof renderSaved==='function')renderSaved();if(typeof renderDashboard==='function')renderDashboard();
 }catch(e){resStatus('Não foi possível publicar: '+e.message)}finally{resControls(false)}
};
function resPoolSummary(p,result){
 if(!result)return resReady?'':'<p class="hint res-status-warning">Base central indisponível; atualize o bolão para consultar resultados compartilhados.</p>';
 const totals=[4,5,6].map(k=>p.games.reduce((sum,g)=>{const h=g.filter(n=>result.nums.includes(n)).length;return sum+(h>=k&&g.length-h>=6-k?Lab.comb(h,k)*Lab.comb(g.length-h,6-k):0)},0));
 return '<div class="res-pool-summary"><strong>Resultado do concurso '+result.contest+' · '+dateFmt(result.date)+'</strong><div class="hint">'+(result.central?'Publicado na base central · '+esc(resSourceLabel(result)):'Histórico local'+(resReady?'':' · base central não sincronizada'))+'</div><div class="balls">'+balls(result.nums)+'</div><div class="res-hit-counts">'+totals.map((n,i)=>'<div><small>'+['Quadras','Quinas','Senas'][i]+'</small><strong>'+intFmt(n)+'</strong><small>'+(result.rates?.[i]!=null?'Rateio unitário: '+mgMoney(result.rates[i]):'Rateio não informado')+'</small></div>').join('')+'</div><p class="hint">Combinações simples coincidentes nos jogos cadastrados, inclusive repetições. Não comprova apostas registradas nem prêmio recebido.</p></div>';
}
resReset();
resAuthRefresh(cloudSession);
