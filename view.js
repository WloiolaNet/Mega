'use strict';
const $=id=>document.getElementById(id), N=Lab.NUMS;
const original=Lab.parseCSV($('initialData').textContent);
let viradaRows=original,fullRows=[],activeBase='virada',rows=original,games=[],gameContext=null;
const baseLabel=()=>activeBase==='all'?'Mega-Sena · todos os concursos':'Mega da Virada';
const itemLabel=x=>activeBase==='all'?'Concurso '+x.contest:'Edição '+x.year;
const periodLabel=r=>activeBase==='all'?'Concursos '+r[0].contest+'–'+r.at(-1).contest:r[0].year+'–'+r.at(-1).year;
const modes={random:'Aleatório uniforme',frequent:'Frequência histórica',rare:'Menor frequência histórica',balanced:'Distribuição equilibrada'};
const help={random:'Seleciona dezenas distintas com pesos iguais, na quantidade escolhida.',frequent:'Usa peso 1 + ocorrências no período; todas as dezenas continuam disponíveis.',rare:'Usa peso 1 + (frequência máxima − frequência da dezena); não significa que esteja “atrasada”.',balanced:'Seleciona uniformemente e mantém aproximadamente 1/3 a 2/3 de dezenas pares e pelo menos quatro faixas de 10 dezenas.'};
const dateFmt=s=>s.split('-').reverse().join('/');
const fmt=Lab.fmt, pct=n=>n.toLocaleString('pt-BR',{maximumFractionDigits:2});
const balls=(a,common=[])=>a.map(n=>'<span class="ball'+(common.includes(n)?' common':'')+'">'+fmt(n)+'</span>').join('');
const chosen=()=> $('window').value==='all'?rows:rows.slice(-Number($('window').value));
const metric=(label,value,hint)=>{const key=String(label).toLowerCase(),icon=/probabilidade|chance|acertos/.test(key)?'target':/aguardando|atraso/.test(key)?'clock':/carteira|jogos/.test(key)?'bookmark':/concurso|ediç|sorteio/.test(key)?'database':/frequente|ocorrência|dezena/.test(key)?'chart-bar':'chart-line';return '<div class="card metric" data-icon="'+icon+'"><small>'+label+'</small><strong>'+value+'</strong><div class="hint">'+hint+'</div></div>'};
const msg=(el,m)=>{el.innerHTML='';const d=document.createElement('div');d.className='notice';d.textContent=m;el.append(d)};
function bar(label,n,max){return '<div class="barrow"><strong>'+label+'</strong><div class="track"><div class="fill" style="width:'+((max?n/max:0)*100)+'%"></div></div><span class="value">'+n+'</span></div>'}
let historyPage=0;
function renderHistory(){
 const r=chosen(),q=$('historySearch').value.trim(),filtered=r.filter(x=>!q||String(x.contest).includes(q)||String(x.year).includes(q)).slice().reverse(),per=100;
 historyPage=Math.max(0,Math.min(historyPage,Math.max(0,Math.ceil(filtered.length/per)-1)));
 $('historyLabel').textContent=rows.length+' registros na base · '+r.length+' no período · '+filtered.length+' encontrados';
 $('historyRows').innerHTML=filtered.slice(historyPage*per,(historyPage+1)*per).map(x=>{
  const prior=rows[rows.indexOf(x)-1],adj=prior&&(activeBase==='virada'?prior.year===x.year-1:prior.contest===x.contest-1),common=adj?x.nums.filter(n=>prior.nums.includes(n)):[],s=Lab.stats(x.nums);
  return '<tr><td><strong>'+x.year+'</strong></td><td>'+x.contest+'</td><td>'+dateFmt(x.date)+'</td><td><div class="balls history-repeated">'+balls(x.nums,common)+'</div></td><td>'+s.even+' / '+(6-s.even)+'</td><td>'+s.sum+'</td><td>'+(adj?(common.length?'<strong>'+common.length+'</strong> · '+common.map(fmt).join(', '):'Nenhuma'):'— (anterior indisponível)')+'</td></tr>';
 }).join('');
 $('historyPage').textContent='Página '+(historyPage+1)+' de '+Math.max(1,Math.ceil(filtered.length/per));$('historyPrev').disabled=historyPage===0;$('historyNext').disabled=(historyPage+1)*per>=filtered.length;
}
// Edição e data do sorteio são independentes. Não criar resultados a partir do calendário.
// https://caixanoticias.caixa.gov.br/Paginas/Not%C3%ADcias/2026/11-NOVEMBRO/Premio-da-Mega-da-Virada-2026-deve-ultrapassar-R-1-bilhao.aspx
const viradaSchedule=Object.freeze({
 year:2026,contest:3100,drawAt:'2027-01-01T11:00:00-03:00',estimate:'Mais de R$ 1 bilhão'
});
const viradaDrawTime=Date.parse(viradaSchedule.drawAt);
const scheduledVirada=r=>r.contest===viradaSchedule.contest&&r.date>=viradaSchedule.year+'-12-31'&&r.date<=(viradaSchedule.year+1)+'-01-07';
let viradaTimer=null;
function refreshViradaClock(){
 clearTimeout(viradaTimer);viradaTimer=null;
 if($('viradaUpcoming').hidden)return;
 const ms=viradaDrawTime-Date.now(),waiting=ms<=0;
 if($('viradaCountdown').hidden!==waiting||$('viradaWaiting').hidden===waiting){
  $('viradaPhase').textContent=waiting?'Horário programado':'Próximo sorteio';
  $('viradaCountdown').hidden=waiting;
  $('viradaWaiting').hidden=!waiting;
 }
 if(waiting)return;
 const seconds=Math.ceil(ms/1000);
 const values=[Math.floor(seconds/86400),Math.floor(seconds/3600)%24,Math.floor(seconds/60)%60,seconds%60];
 ['viradaDays','viradaHours','viradaMinutes','viradaSeconds'].forEach((id,i)=>{
  const field=$(id),value=String(values[i]).padStart(2,'0');
  if(field.textContent!==value){
   field.textContent=value;
   if(i<2)field.nextElementSibling.textContent=(i?'hora':'dia')+(values[i]===1?'':'s');
  }
 });
 if(!document.hidden&&!$('appShell').hidden&&$('overview').classList.contains('active')){
  viradaTimer=setTimeout(refreshViradaClock,ms%1000||1000);
 }
}
const viradaVisibility=new MutationObserver(refreshViradaClock);
viradaVisibility.observe($('overview'),{attributes:true,attributeFilter:['class']});
viradaVisibility.observe($('appShell'),{attributes:true,attributeFilter:['hidden']});
document.addEventListener('visibilitychange',refreshViradaClock);
window.addEventListener('pageshow',refreshViradaClock);
function renderOverviewDraws(){
 const special=activeBase==='virada',local=rows.at(-1);
 let latest=local,source='';
 // As bases da tela de análise continuam intactas. A base central só está disponível após o login.
 if(special){
  const general=fullRows.find(scheduledVirada);
  if(general&&local.year<viradaSchedule.year){
   latest={...general,year:viradaSchedule.year};source='Histórico geral';
  }
  const central=typeof resRows==='undefined'?[]:resRows;
  for(const row of central){
   const year=scheduledVirada(row)?viradaSchedule.year:row.year;
   if(!Number.isInteger(year)||year<latest.year||!Lab.valid(row.nums))continue;
   latest={...row,year};source='Base central';
  }
 }
 const upcoming=special&&latest.year<viradaSchedule.year;
 $('overviewDraws').classList.toggle('has-upcoming',upcoming);
 $('viradaUpcoming').hidden=!upcoming;
 if(upcoming){
  const {year,contest,drawAt,estimate}=viradaSchedule;
  $('viradaUpcomingTitle').textContent='Mega da Virada '+year;
  $('viradaSchedule').textContent='Concurso '+contest+' · '+dateFmt(drawAt.slice(0,10))+' às '+drawAt.slice(11,13)+'h (Brasília)';
  $('viradaPrize').textContent=estimate;
 }
 refreshViradaClock();
 $('latestLabel').textContent=special?'Último resultado':'Último resultado da base';
 $('latestTitle').textContent=special?'Mega da Virada '+latest.year:'Mega-Sena · '+latest.contest;
 $('latestDate').textContent='Concurso '+latest.contest+' · '+dateFmt(latest.date);
 $('latestBalls').innerHTML=balls(latest.nums);
 const reference=latest.year!==local.year?' · Estatísticas até '+local.year:'';
 $('latestOrigin').textContent=source?source+reference:'Resultado registrado na base histórica';
}
function render(){
  const r=chosen(),f=Lab.freq(r), top=N.slice().sort((a,b)=>f[b]-f[a]||a-b), max=f[top[0]],never=N.filter(n=>!f[n]);
  renderOverviewDraws();
  $('metrics').innerHTML=metric(activeBase==='all'?'Concursos no período':'Edições no período',r.length,periodLabel(r))+metric('Dezenas registradas',r.length*6,'6 por edição')+metric('Mais frequente',fmt(top[0]),max+' ocorrência(s)'+(top.filter(n=>f[n]===max).length>1?' · há empate':''))+metric('Ainda não apareceram',never.length,'No período selecionado');
  const palette=['#edf2ee','#c9e2cf','#9bd0ad','#6ab88e','#32936a','#086446'];
  $('heatmap').innerHTML=N.map(n=>{const i=max?Math.round(f[n]/max*5):0;return '<div class="heat" style="background:'+palette[i]+';color:'+(i>=4?'white':'#174c34')+'" title="Dezena '+fmt(n)+': '+f[n]+' ocorrências">'+fmt(n)+'<small>'+f[n]+'x</small></div>'}).join('');
  $('topFreq').innerHTML=top.slice(0,10).map(n=>bar(fmt(n),f[n],max)).join('');
  $('never').textContent='Sem ocorrência: '+(never.length?never.map(fmt).join(', '):'nenhuma');
  const ps=Lab.pairs(r).filter(x=>x[1]>1).slice(0,10);
  $('pairs').innerHTML=ps.length?ps.map(([p,c])=>'<div class="pair"><strong>'+p+'</strong><span class="tag">'+c+'x</span></div>').join(''):'<div class="hint">Nenhum par recorrente neste período.</div>';
  const parity=Array(7).fill(0);r.forEach(x=>parity[Lab.stats(x.nums).even]++);
  $('parity').innerHTML=parity.map((c,i)=>'<div style="display:grid;grid-template-columns:100px 1fr 25px;gap:8px;align-items:center;margin:7px 0;font-size:12px"><span>'+i+'P / '+(6-i)+'Í</span><div class="track"><div class="fill" style="width:'+c/r.length*100+'%"></div></div><span>'+c+'</span></div>').join('');
  const recent=r.slice(-5),previous=r.slice(0,-5), fr=Lab.freq(recent),fp=Lab.freq(previous);
  $('recentCompare').innerHTML=previous.length?N.slice().sort((a,b)=>Math.abs(fr[b]/recent.length-fp[b]/previous.length)-Math.abs(fr[a]/recent.length-fp[a]/previous.length)||a-b).map(n=>{
    const x=fr[n]/recent.length*100,y=fp[n]/previous.length*100, d=x-y;
    return '<tr><td><strong>'+fmt(n)+'</strong></td><td>'+fr[n]+'/'+recent.length+' · '+pct(x)+'%</td><td>'+fp[n]+'/'+previous.length+' · '+pct(y)+'%</td><td><span class="tag '+(d<0?'gray':'')+'">'+(d>0?'+':'')+pct(d)+'</span></td></tr>'
  }).join(''):'<tr><td colspan="4">Selecione mais de 5 edições para comparar com o período anterior.</td></tr>';
  const a=$('yearA').value,b=$('yearB').value,options=[...r].reverse().map(x=>'<option value="'+x.contest+'">'+itemLabel(x)+' · '+dateFmt(x.date)+'</option>').join('');
  $('yearA').innerHTML=options;$('yearB').innerHTML=options;
  $('yearA').value=r.some(x=>String(x.contest)===a)?a:r.at(-1).contest;
  $('yearB').value=r.some(x=>String(x.contest)===b)?b:r[Math.max(0,r.length-2)].contest;
  renderComparison();renderPoolPreview();
  $('historyTitle').textContent=activeBase==='all'?'Resultados da Mega-Sena':'Resultados da Mega da Virada';
  historyPage=0;renderHistory();
  renderIntel();criteriaChanged();
}
function renderComparison(){
  const a=rows.find(x=>String(x.contest)===$('yearA').value),b=rows.find(x=>String(x.contest)===$('yearB').value);
  if(!a||!b)return;
  const common=a.nums.filter(n=>b.nums.includes(n));
  $('compResult').innerHTML='<div class="compare-cards">'+[a,b].map(x=>'<div class="compare-card"><strong>'+itemLabel(x)+'</strong><div class="balls" style="margin-top:9px">'+balls(x.nums,common)+'</div><div class="hint" style="margin-top:7px">Soma '+Lab.stats(x.nums).sum+' · '+Lab.stats(x.nums).even+' pares</div></div>').join('')+'</div><div class="score-big">'+common.length+' de 6</div><div class="hint">'+(common.length?'Dezenas em comum: '+common.map(fmt).join(', '):'Nenhuma dezena em comum.')+'</div>';
}
let optimization=null,optToken=0;
function clearGenerated(){
  resetOptimization();games=[];gameContext=null;clearCriteriaReport();$('gameSummary').textContent='Aguardando geração.';$('games').innerHTML='<div class="empty">Escolha o método e clique em Gerar palpites.</div>';$('exportBtn').disabled=true;resetHistoricalCheck();$('btResults').innerHTML='<div class="empty">Execute o teste para visualizar a comparação.</div>';resetSimulation();
}
const money=n=>n.toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
const headers=size=>Array.from({length:size},(_,i)=>'d'+(i+1)).join(';');
function chosenSize(){return Number($('gameSize').value)}
function renderSizeSummary(){
 const size=chosenSize(),price=Number($('unitPrice').value),count=Number($('count').value);
 const validPrice=Number.isFinite(price)&&price>=.01&&price<=100000;
 const validCount=Number.isInteger(count)&&count>=1&&count<=200;
 if(!Number.isInteger(size)||size<6||size>20)return;
 const c=Lab.comb(size,6);
 $('evenLabel').textContent=Math.ceil(size/3)+' a '+Math.floor(2*size/3)+' dezenas pares';
 $('sizeSummary').innerHTML='<div class="theory-tile"><span>Combinações simples / jogo</span><strong>'+intFmt(c)+'</strong></div><div class="theory-tile"><span>Chance de sena por jogo</span><strong>1 em '+intFmt(Math.round(Lab.T/c))+'</strong></div><div class="theory-tile"><span>Custo estimado ('+(validCount?count:'—')+' jogos)</span><strong>'+(validPrice&&validCount?money(c*count*price):'—')+'</strong><div class="hint">'+(validPrice?money(c*price)+' por jogo':'Preço inválido')+'</div></div>';
}
function renderPoolPreview(){
 const history=chosen(),observed=Lab.universe(history,true),active=$('observedOnly').checked?observed:Lab.universe(history,false);
 const excluded=observed.excluded;
 $('poolPreview').innerHTML='<div class="pool-stats"><div><span>Disponíveis no gerador</span><strong>'+active.eligible.length+'/60</strong></div><div><span>Sem ocorrências</span><strong>'+excluded.length+'</strong></div><div><span>Sorteios totalmente dentro do universo ativo</span><strong>'+percent(active.poolDrawProbability,2)+'</strong></div></div><div class="hint">'+($('observedOnly').checked?'Excluídas neste período:':'Sem ocorrência neste período (filtro desligado):')+'</div><div class="pool-excluded">'+(excluded.length?balls(excluded):'<span class="hint">Nenhuma</span>')+'</div><div class="pool-warning">'+($('observedOnly').checked?'As seis dezenas sorteadas estariam dentro deste universo em '+percent(active.poolDrawProbability,2)+' dos sorteios uniformes. Se uma dezena excluída sair, nenhum jogo desta carteira acertará a sena.':'As 60 dezenas permanecem disponíveis. Ativar o filtro não aumenta a chance de um jogo individual com o mesmo número de dezenas.')+'</div>';
 const sim=Lab.universe(history,$('simObservedOnly').checked);
 $('simPoolHint').textContent='Universo das carteiras: '+sim.eligible.length+' dezenas. Os sorteios fictícios continuam sempre usando todas as 60 dezenas.';
}
function generatorSettings(){
  const r=chosen(),mode=$('mode').value,size=chosenSize(),price=Number($('unitPrice').value),observedOnly=$('observedOnly').checked;
  if(!Number.isFinite(price)||price<.01||price>100000)throw Error('Informe um preço de referência válido.');
  const options={mode,size,observedOnly,count:Number($('count').value),even:$('evenFilter').checked,bands:$('bandFilter').checked,exclude:$('excludeFilter').checked,maxLast:Number($('maxLast').value||6)};
  return {r,mode,size,price,observedOnly,options};
}
let criteriaAudit=null,criteriaTestToken=0,criteriaPreviewData=null;
const criteriaFormula={random:'Peso 1 para todas as elegíveis',frequent:'Peso = 1 + ocorrências',rare:'Peso = 1 + maior frequência absoluta − ocorrências',balanced:'Peso 1; filtros de equilíbrio'};
function criteriaRules(o){
 const lo=Math.ceil(o.size/3),hi=Math.floor(o.size*2/3),balanced=o.mode==='balanced';
 return [[o.observedOnly?'Somente dezenas observadas':'Todas as 60 dezenas',true],
  [lo+' a '+hi+' pares'+(balanced?' · regra do método':''),!!o.even||balanced],
  ['Mínimo 4 faixas de 10'+(balanced?' · regra do método':''),!!o.bands||balanced],
  ['Máximo de repetidas do último: '+(o.maxLast===6?'sem limite':o.maxLast),o.maxLast<6],
  ['Excluir resultados completos do histórico',!!o.exclude],
  ['Jogos distintos',true]];
}
function rulesHTML(o){return '<div class="criteria-rules"><h3>Regras da carteira</h3><div class="criteria-rule-list">'+criteriaRules(o).map(([label,on])=>'<span class="criteria-rule'+(on?'':' inactive')+'">'+(on?'✓ ':'— ')+label+'</span>').join('')+'</div></div>';}
function criterionTile(label,value,sub=''){return '<div class="criteria-tile"><span>'+label+'</span><strong>'+value+'</strong><small>'+sub+'</small></div>';}
function invalidateCriteriaTest(message='Configuração atualizada. Execute a comparação novamente.'){
 criteriaTestToken++;$('criteriaTest').disabled=false;$('criteriaCancel').disabled=true;
 $('criteriaTestResults').innerHTML='<div class="empty">'+message+'</div>';
}
function renderGenerationCriteria(){
 try{
  const cfg=generatorSettings(),o=cfg.options,c=Lab.generationCriteria(cfg.r,o);
  criteriaPreviewData={cfg,c};
  $('criteriaPreview').innerHTML='<div class="criteria-kpis">'+criterionTile('Base e período',baseLabel(),periodLabel(cfg.r)+' · '+intFmt(cfg.r.length)+' registros')+criterionTile('Método selecionado',modes[o.mode],criteriaFormula[o.mode])+criterionTile('Universo disponível',c.allowed.length+' / 60',(60-c.allowed.length)+' excluídas pelo filtro')+'</div>'+rulesHTML(o);
  $('criteriaExport').disabled=false;renderCriteriaTable();
 }catch(e){criteriaPreviewData=null;$('criteriaExport').disabled=true;$('criteriaRows').innerHTML='';msg($('criteriaPreview'),e.message)}
 renderGenerationReport();
}
function renderCriteriaTable(){
 if(!criteriaPreviewData)return;
 const {cfg,c}=criteriaPreviewData,mode=cfg.mode,filter=$('criteriaFilter').value||'all',order=$('criteriaSort').value||'number';
 const entries=c.entries.filter(x=>filter==='eligible'?x.eligible:filter==='excluded'?!x.eligible:true);
 if(order==='weight')entries.sort((a,b)=>b.weight-a.weight||a.number-b.number);
 if(order==='frequency')entries.sort((a,b)=>b.count-a.count||a.number-b.number);
 const max=Math.max(1,...c.entries.map(x=>x.weight));
 $('criteriaRows').innerHTML=entries.length?entries.map(x=>'<tr data-criteria-number="'+x.number+'"'+(!x.eligible?' class="criteria-excluded"':'')+'><td><strong>'+fmt(x.number)+'</strong></td><td data-active-weight="'+x.weight+'">'+(x.eligible?'<div class="criteria-weight-content"><strong>'+x.weight+'</strong><span class="criteria-weight-track" aria-hidden="true"><i style="width:'+100*x.weight/max+'%"></i></span></div>':'<span class="tag gray">Excluída</span>')+'</td><td>'+x.count+'</td><td>'+percent(x.frequency,2)+'</td>'+Object.keys(modes).map(k=>'<td'+(k===mode?' class="criteria-active-col"':'')+'>'+x.weights[k]+'</td>').join('')+'</tr>').join(''):'<tr><td colspan="8">Nenhuma dezena corresponde a esse filtro.</td></tr>';
}
function exportCriteriaWeights(){
 if(!criteriaPreviewData)return;
 const {cfg,c}=criteriaPreviewData,head='dezena;ocorrencias;frequencia_observada;peso_aleatorio;peso_frequente;peso_menos_frequente;peso_equilibrado;peso_ativo;elegivel;metodo;base;concurso_inicial;concurso_final';
 const data=c.entries.map(x=>[fmt(x.number),x.count,String(x.frequency).replace('.',','),x.weights.random,x.weights.frequent,x.weights.rare,x.weights.balanced,x.weight,x.eligible?'sim':'nao',modes[cfg.mode],baseLabel(),cfg.r[0].contest,cfg.r.at(-1).contest].join(';'));
 download('criterios_geracao.csv',[head,...data,''].join(String.fromCharCode(10)));
}
function clearCriteriaReport(){
 criteriaAudit=null;renderGenerationReport();
}
function captureCriteriaAudit(cfg,provenance){
 const c=Lab.generationCriteria(cfg.r,cfg.options),uses=Array(61).fill(0);
 games.forEach(g=>g.forEach(n=>uses[n]++));
 // Historical summary is already calculated against this same selected dataset.
 criteriaAudit={version:'__APP_VERSION__',created:new Date().toISOString(),base:gameContext.scope,period:periodLabel(cfg.r),
  records:cfg.r.length,firstContest:cfg.r[0].contest,lastContest:cfg.r.at(-1).contest,
  settings:{...cfg.options,price:cfg.price},provenance,
  coverage:{nominal:games.length*gameContext.simple,unique:gameContext.covered,duplicates:games.length*gameContext.simple-gameContext.covered,probabilitySena:gameContext.covered/Lab.T,costEstimate:games.length*gameContext.simple*cfg.price},
  historicalRecords:cfg.r.map(x=>({contest:x.contest,year:x.year,date:x.date,numbers:[...x.nums]})),
  weights:c.entries.map(x=>({...x,usedInGames:uses[x.number]})),
  games:hcSummary.map(x=>({index:x.i+1,numbers:[...x.g],maxHistorical:x.max,bestContest:x.best?.contest??null,counts:[...x.counts],last:x.last})),
  note:'Pesos de amostragem não são probabilidades de sorteio. Coincidências na própria base são descritivas; relatório não comprova aposta. Geração convencional sem semente registrada.'};
 renderGenerationReport();
}
function renderGenerationReport(){
 $('criteriaReportExport').disabled=!criteriaAudit;
 if(!criteriaAudit){$('generationReport').innerHTML='<div class="empty">Gere uma carteira para consultar seu relatório.</div>';return}
 const a=criteriaAudit,o=a.settings,v=a.coverage,p=a.provenance,h=a.games,nominal=v.nominal;
 const method=modes[o.mode],type=p.kind==='evolutionary'?'Busca evolutiva':p.kind==='optimized'?'Busca por cobertura':'Geração convencional';
 let differs=false;try{const cfg=generatorSettings();differs=Object.keys(cfg.options).some(k=>cfg.options[k]!==o[k])||cfg.price!==o.price||cfg.r[0].contest!==a.firstContest||cfg.r.at(-1).contest!==a.lastContest||baseLabel()!==a.base;}catch(_){differs=true}
 const source=type+(p.seed!==undefined&&p.seed!==null?' · semente '+p.seed:' · sem semente registrada')+(p.objective?' · objetivo '+p.objective:'');
 const maxHist=Math.max(...h.map(x=>x.maxHistorical)),count4=h.filter(x=>x.maxHistorical>=4).length;
 const numberRows=h.map(x=>'<tr><td><strong>'+fmt(x.index)+'</strong></td><td><div class="balls">'+balls(x.numbers)+'</div></td><td>'+x.maxHistorical+'/6</td><td>'+x.counts.slice(4).join(' / ')+'</td><td>'+x.last+'/6</td></tr>').join('');
 const used=a.weights.filter(x=>x.usedInGames>0).length;
 $('generationReport').innerHTML=(differs?'<div class="notice">A configuração atual foi alterada. O relatório abaixo continua vinculado à carteira anterior; gere outra para atualizar.</div>':'')+
 '<p class="criteria-report-summary"><strong>'+method+'</strong> · '+a.base+' · '+a.period+' · '+a.records+' registros<br>'+source+' · '+h.length+' jogos de '+o.size+' dezenas</p>'+
 '<div class="criteria-kpis">'+criterionTile('Combinações simples distintas',intFmt(v.unique),intFmt(nominal)+' nominais · '+intFmt(v.duplicates)+' repetidas')+criterionTile('Chance matemática de sena',percent(v.probabilitySena,8),'Hipótese de sorteio uniforme')+criterionTile('Custo estimado',money(v.costEstimate),money(o.price)+' por combinação simples')+'</div>'+rulesHTML(o)+
 '<div class="criteria-kpis">'+criterionTile('Dezenas usadas',used+' / 60','Distribuição real na carteira')+criterionTile('Maior coincidência histórica',maxHist+'/6','Na mesma base de geração')+criterionTile('Jogos com 4+ acertos históricos',count4+' / '+h.length,'Não é validação fora da amostra')+'</div>'+
 '<div class="criteria-report-list"><h3>Conferência por jogo no período original</h3><div class="tablewrap"><table><thead><tr><th>Jogo</th><th>Dezenas</th><th>Maior acerto</th><th>4 / 5 / 6 ocorrências</th><th>Último</th></tr></thead><tbody>'+numberRows+'</tbody></table></div></div><details class="criteria-report-weights"><summary>Pesos e utilização das 60 dezenas na carteira</summary><div class="tablewrap criteria-table"><table><thead><tr><th>Dezena</th><th>Ocorrências</th><th>Peso utilizado</th><th>Jogos com a dezena</th></tr></thead><tbody>'+a.weights.map(x=>'<tr><td>'+fmt(x.number)+'</td><td>'+x.count+'</td><td>'+(x.eligible?x.weight:'Excluída')+'</td><td>'+x.usedInGames+'</td></tr>').join('')+'</tbody></table></div></details><p class="hint">O relatório JSON inclui as 60 dezenas, pesos, quantidade de jogos em que cada uma aparece, filtros, dados de cobertura e resultados por jogo. Os pesos não explicam individualmente cada seleção aleatória. Na otimização, o objetivo seleciona entre carteiras ou candidatos.</p>';
}
function exportCriteriaReport(){
 if(!criteriaAudit)return;
 const blob=new Blob([JSON.stringify(criteriaAudit,null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='relatorio_criterios_carteira.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1500);
}
function runCriteriaTest(){
 invalidateCriteriaTest('Preparando o teste cronológico…');const token=criteriaTestToken;
 try{
  const cfg=generatorSettings();if(!Number.isInteger(cfg.options.count)||cfg.options.count<1||cfg.options.count>200)throw Error('Escolha entre 1 e 200 jogos.');const count=Math.min(20,cfg.options.count),job=Lab.createCriteriaBacktest(cfg.r,{...cfg.options,count,seed:2026,window:20,maxTests:30});
  $('criteriaTest').disabled=true;$('criteriaCancel').disabled=false;
  function tick(){
   if(token!==criteriaTestToken)return;
   try{
    const p=job.step();$('criteriaTestResults').textContent='Concursos processados: '+p.done+' / '+p.total;
    if(!p.complete){setTimeout(tick,0);return}
    const d=job.result(),n=d.targets.length;
    const omit=d.skipped.length?'<p class="hint">'+d.skipped.length+' alvo(s) omitidos para os quatro métodos por incompatibilidade de filtros ou por não completar a amostragem.</p>':'';
    const reasons=d.skipped.length?'<details><summary>Concursos omitidos</summary><ul>'+d.skipped.map(x=>'<li>'+x.contest+' — '+x.reason+'</li>').join('')+'</ul></details>':'';
    $('criteriaTestResults').innerHTML=n?'<div class="intel-reading-copy"><strong>'+n+' concursos testados em comum</strong><p>'+d.count+' jogos de '+d.size+' dezenas por método em cada concurso · '+intFmt(n*d.count)+' conferências por método · alvos '+d.targets[0].contest+' a '+d.targets.at(-1).contest+'. Cada método usou somente registros anteriores. A comparação é descritiva, não comprova previsão.</p></div><div class="tablewrap criteria-result-table"><table><thead><tr><th>Método</th><th>Melhor acerto 4</th><th>Melhor acerto 5</th><th>Melhor acerto 6</th><th>Concursos 4+</th><th>% dos alvos</th></tr></thead><tbody>'+d.models.map(m=>{const good=m.best.slice(4).reduce((a,b)=>a+b,0);return '<tr><td>'+modes[m.mode]+'</td><td>'+m.best[4]+'</td><td>'+m.best[5]+'</td><td>'+m.best[6]+'</td><td>'+good+'/'+n+'</td><td>'+percent(good/n,2)+'</td></tr>'}).join('')+'</tbody></table></div><p class="hint">Cada concurso conta uma vez pelo maior acerto entre os jogos daquele método. Não simula premiação ou lucro.</p>'+omit+reasons:'<div class="notice">Nenhum alvo pôde ser testado em comum. Os filtros e a amostra limitaram a geração.</div>'+omit+reasons;
    $('criteriaTest').disabled=false;$('criteriaCancel').disabled=true;
   }catch(e){invalidateCriteriaTest(e.message)}
  }
  setTimeout(tick,0);
 }catch(e){invalidateCriteriaTest(e.message)}
}
function criteriaChanged(){invalidateCriteriaTest();renderGenerationCriteria();}
function displayGames(portfolio,settings,optimized=false,provenance={kind:optimized?'optimized':'conventional'}){
    const {r,mode,size,price,observedOnly}=settings;
    games=portfolio;
    const covered=Lab.coveredCombinations(games),simple=Lab.comb(size,6);
    gameContext={mode,size,price,covered,simple,observedOnly,optimized,universe:Lab.universe(r,observedOnly),rows:r,first:r[0].year,last:r.at(-1).year,scope:baseLabel(),firstContest:r[0].contest,lastContest:r.at(-1).contest};
    $('gameSummary').textContent=games.length+' jogos de '+size+' dezenas · '+modes[mode]+(optimized?' · carteira selecionada por cobertura':'')+' · universo de '+gameContext.universe.eligible.length+' dezenas · '+(observedOnly?'filtro ligado':'filtro desligado')+' · '+gameContext.scope+' · concursos '+gameContext.firstContest+'–'+gameContext.lastContest+' · '+intFmt(covered)+' combinações simples distintas cobertas ('+intFmt(games.length*simple-covered)+' repetidas entre jogos) · chance exata de sena da carteira: '+percent(covered/Lab.T,8)+' · custo estimado: '+money(games.length*simple*price);
    $('games').innerHTML=games.map((g,i)=>{
      const s=Lab.stats(g),maxHist=r.reduce((v,x)=>Math.max(v,Lab.hits(g,x.nums)),0),common=g.filter(n=>r.at(-1).nums.includes(n));
      return '<div class="game'+(g.length>8?' wide':'')+'"><span class="game-index">'+String(i+1).padStart(2,'0')+'</span><div class="balls">'+balls(g,common)+'</div><div class="details"><span>'+s.even+'P / '+(g.length-s.even)+'Í</span><span>Soma '+s.sum+'</span><span>'+s.bands+' faixas</span><span class="tag">Máx. histórico '+maxHist+'/6</span><span>Último: '+common.length+'/6</span></div></div>';
    }).join('');
    $('exportBtn').disabled=false;showHistoricalPortfolio();captureCriteriaAudit(settings,provenance);
}
function gen(){
  resetOptimization();
  try{const cfg=generatorSettings();displayGames(Lab.generate(cfg.r,cfg.options),cfg)}
  catch(e){clearGenerated();msg($('games'),e.message)}
}
function resetOptimization(){
  optToken++;optimization=null;
  $('optimizeBtn').disabled=false;$('generateBtn').disabled=false;$('optCancel').disabled=true;$('optProgressWrap').hidden=true;
  $('optResultCard').hidden=true;$('optExportBaseline').disabled=true;$('optExportSummary').disabled=true;$('optResults').innerHTML='';
}
function optimizePortfolio(){
  resetOptimization();
  const token=optToken;
  $('optimizeBtn').disabled=true;$('generateBtn').disabled=true;$('optCancel').disabled=false;$('optProgressWrap').hidden=false;
  $('optProgress').value=0;$('optPercent').textContent='0%';$('optStatus').textContent='Preparando carteira de referência...';
  games=[];gameContext=null;clearCriteriaReport();$('exportBtn').disabled=true;resetHistoricalCheck();
  $('gameSummary').textContent='Otimização em andamento.';$('games').innerHTML='<div class="empty">Calculando cobertura matemática...</div>';
  function failed(e){resetOptimization();$('gameSummary').textContent='Não concluída.';msg($('games'),e.message)}
  try{
    const cfg=generatorSettings(),seed=$('optAutoSeed').checked?freshSeed('optSeed'):Number($('optSeed').value),effort=Number($('optEffort').value);
    if(!$('optSeed').value.trim())throw Error('Informe uma semente.');
    const objective=$('optObjective').value||'sena';
    const job=typeof Lab5==='undefined'?Lab.createOptimizer(cfg.r,{...cfg.options,seed,effort}):Lab5.createOptimizer(cfg.r,{...cfg.options,seed,effort,objective});
    function tick(){
      if(token!==optToken)return;
      try{
        const p=job.step(3),n=Math.floor(p.done/p.total*100);
        $('optProgress').value=n;$('optPercent').textContent=n+'%';$('optStatus').textContent=p.done+' / '+p.total+' jogos · '+intFmt(p.examined)+' candidatos avaliados';
        if(!p.complete){setTimeout(tick,0);return}
        optimization={...job.result(),settings:cfg};
        $('optimizeBtn').disabled=false;$('generateBtn').disabled=false;$('optCancel').disabled=true;
        $('optStatus').textContent='Comparação concluída · '+intFmt(optimization.examined)+' candidatos avaliados';
        displayGames(optimization.games,cfg,true,{kind:'optimized',seed:optimization.seed,objective:optimization.objective||'sena',effort:optimization.effort,examined:optimization.examined,keptBaseline:optimization.keptBaseline,before:optimization.before,after:optimization.after});renderOptimization(optimization);
      }catch(e){failed(e)}
    }
    setTimeout(tick,0);
  }catch(e){failed(e)}
}
function renderOptimization(o){
  const b=o.before,a=o.after,delta=a.covered-b.covered,reduction=b.repeated-a.repeated;
  const opts=o.settings.options,objective=o.objective||'sena';
  $('optMeta').textContent=o.count+' jogos · '+o.size+' dezenas · '+intFmt(o.nominal)+' combinações nominais · '+modes[opts.mode]+' · semente '+o.seed+' · '+intFmt(o.examined)+' candidatos avaliados · objetivo '+(typeof Lab5==='undefined'?objective:Lab5.objectives[objective]);
  const kpi=(heading,value,detail)=>'<div class="opt-kpi"><span>'+heading+'</span><strong>'+value+'</strong><p>'+detail+'</p></div>';
  const bar=(label,m)=>'<div class="opt-coverage-row"><span>'+label+'</span><div class="track"><div class="fill" style="width:'+100*m.efficiency+'%"></div></div><strong>'+percent(m.efficiency,2)+'</strong></div>';
  const row=(label,x,y)=>'<tr><td>'+label+'</td><td>'+x+'</td><td><strong>'+y+'</strong></td></tr>';
  $('optResults').innerHTML='<div class="opt-kpis">'+kpi('Combinações únicas adicionais',(delta>=0?'+':'')+intFmt(delta),'Mesma quantidade de jogos')+kpi('Repetições eliminadas (saldo)',intFmt(reduction),b.repeated?percent(reduction/b.repeated,2)+' das repetições iniciais':'Nenhuma repetição na referência')+kpi('Custo total estimado',money(o.nominal*o.settings.price),'Igual nas duas carteiras')+'</div>'+
    '<h3>Eficiência de cobertura</h3><div class="opt-legend"><span><i></i>Combinações únicas</span><span><i></i>Repetições</span></div><div class="opt-coverage">'+bar('Referência',b)+bar('Selecionada',a)+'</div><div class="tablewrap"><table><thead><tr><th>Indicador</th><th>Referência</th><th>Carteira selecionada</th></tr></thead><tbody>'+
    row('Combinações simples nominais',intFmt(b.total),intFmt(a.total))+row('Combinações simples distintas',intFmt(b.covered),intFmt(a.covered))+row('Repetições exatas',intFmt(b.repeated),intFmt(a.repeated))+row('Dezenas diferentes usadas',b.coverage+'/60',a.coverage+'/60')+row('Sobreposição média entre jogos',o.count>1?pct(b.meanOverlap):'—',o.count>1?pct(a.meanOverlap):'—')+row('Sobreposição máxima',o.count>1?b.maxOverlap:'—',o.count>1?a.maxOverlap:'—')+row('Chance matemática da sena na carteira',percent(b.exactSena,8),percent(a.exactSena,8))+(b.c4!==undefined?row('Grupos únicos de 4',intFmt(b.c4),intFmt(a.c4))+row('Grupos únicos de 5',intFmt(b.c5),intFmt(a.c5)):'')+'</tbody></table></div>'+
    '<div class="notice">'+(o.keptBaseline?'A referência foi mantida pelo objetivo escolhido.':objective==='sena'?(delta?'A carteira selecionada cobriu mais combinações simples sem mudar o custo.':'As duas carteiras possuem a mesma cobertura; a selecionada não tem maior sobreposição média.'):'Comparação segundo o objetivo escolhido. Grupos de 4 e 5 são medidas auxiliares; não representam diretamente a chance de prêmio.')+' O limite superior teórico é '+intFmt(o.upperBound)+' combinações distintas, mas pode ser inatingível com os filtros. A busca não prevê o sorteio nem garante o ótimo global.</div>';
  $('optResultCard').hidden=false;$('optExportBaseline').disabled=false;$('optExportSummary').disabled=false;
}
function exportPortfolio(portfolio,filename,ctx,role,seed=''){
  download(filename,'jogo;'+headers(ctx.size)+';metodo;edicao_inicial;edicao_final;max_acertos_historico;equivalentes_simples;custo_estimado;excluir_nunca_sorteadas;universo_dezenas;tipo_carteira;semente_otimizacao;base;concurso_inicial;concurso_final'+String.fromCharCode(10)+portfolio.map((g,i)=>[i+1,...g.map(fmt),modes[ctx.mode],ctx.first,ctx.last,Lab.compare(g,ctx.rows)[0].hits,ctx.simple,(ctx.simple*ctx.price).toFixed(2).replace('.',','),ctx.observedOnly?'sim':'nao',ctx.universe.eligible.length,role,seed,ctx.scope,ctx.firstContest,ctx.lastContest].join(';')).join(String.fromCharCode(10))+String.fromCharCode(10));
}
function exportOptSummary(){
  if(!optimization)return;
  const o=optimization,head='carteira;semente;jogos;dezenas_por_jogo;metodo;filtro_historico;combinacoes_nominais;combinacoes_unicas;repeticoes;eficiencia;dezenas_usadas;sobreposicao_media;sobreposicao_maxima;chance_sena;custo_estimado;objetivo;grupos_4;grupos_5';
  const line=(name,m)=>[name,o.seed,o.count,o.size,modes[o.settings.mode],o.settings.observedOnly?'sim':'nao',m.total,m.covered,m.repeated,String(m.efficiency).replace('.',','),m.coverage,String(m.meanOverlap).replace('.',','),m.maxOverlap,String(m.exactSena).replace('.',','),(o.nominal*o.settings.price).toFixed(2).replace('.',','),o.objective||'sena',m.c4??'',m.c5??''].join(';');
  download('comparativo_cobertura.csv',[head,line('referencia',o.before),line('selecionada',o.after),''].join(String.fromCharCode(10)));
}
// One summary row per generated game, independent of the individual comparison.
let hcSummary=[],hcPage=0;
function resetHistoricalCheck(){
 hcSummary=[];hcPage=0;
 $('hcPortfolio').innerHTML='<div class="empty">Gere uma carteira para visualizar a conferência de todos os palpites.</div>';
 $('checkGameSelect').innerHTML='<option value="manual">Digitar manualmente</option>';
 $('checkGameSelect').value='manual';$('checkNumbers').value='';$('checkResult').innerHTML='';
}
function showHistoricalPortfolio(){
 const history=gameContext?.rows||chosen(),latest=history.at(-1);hcPage=0;
 hcSummary=games.map((g,i)=>{
  const counts=Array(7).fill(0);let max=-1,best=null,common=[];
  for(const r of history){
   const matched=r.nums.filter(n=>g.includes(n)),n=matched.length;counts[n]++;
   if(n>max||(n===max&&r.contest>best.contest)){max=n;best=r;common=matched}
  }
  return {i,g,max:Math.max(0,max),best,common,counts,last:latest?Lab.hits(g,latest.nums):0};
 });
 $('checkGameSelect').innerHTML='<option value="manual">Digitar manualmente</option>'+games.map((g,i)=>'<option value="'+i+'">Jogo '+String(i+1).padStart(2,'0')+' · '+g.length+' dezenas</option>').join('');
 drawHistoricalPortfolio();selectHistoricalGame('0');
}
function drawHistoricalPortfolio(){
 const total=hcSummary.length,per=20,pages=Math.max(1,Math.ceil(total/per));
 hcPage=Math.max(0,Math.min(hcPage,pages-1));
 const r=gameContext?.rows||chosen(),max=hcSummary.reduce((v,x)=>Math.max(v,x.max),0),matched=hcSummary.filter(x=>x.max>=4).length;
 const out=hcSummary.slice(hcPage*per,(hcPage+1)*per);
 $('hcPortfolio').innerHTML='<div class="hc-metrics"><div class="hc-metric"><span>Jogos conferidos</span><strong>'+total+'</strong></div><div class="hc-metric"><span>Concursos analisados por jogo</span><strong>'+intFmt(r.length)+'</strong></div><div class="hc-metric"><span>Maior coincidência histórica</span><strong>'+max+'/6</strong></div><div class="hc-metric"><span>Jogos com 4 ou mais acertos históricos</span><strong>'+matched+'</strong></div></div>'+
 '<div class="hc-table-header"><h3>Todos os palpites</h3><span class="hint">Exibindo '+(hcPage*per+1)+'–'+(hcPage*per+out.length)+' de '+total+' jogos'+(pages>1?' · página '+(hcPage+1)+' de '+pages:'')+'</span></div>'+
 '<div class="tablewrap hc-table"><table><thead><tr><th>Jogo</th><th>Dezenas do palpite</th><th>Máx. acertos</th><th>Concurso (melhor)</th><th>Dezenas coincidentes</th><th>Último</th><th>4 / 5 / 6 acertos¹</th><th>Detalhes</th></tr></thead><tbody>'+
 out.map(x=>'<tr data-hc-game="'+x.i+'"><td><strong>'+String(x.i+1).padStart(2,'0')+'</strong></td><td><div class="balls">'+balls(x.g)+'</div></td><td><span class="tag '+(x.max>=4?'amber':'')+'">'+x.max+'/6</span></td><td>'+(x.best?x.best.contest+'<div class="hint">'+dateFmt(x.best.date)+'</div>':'—')+'</td><td><div class="balls">'+(x.common.length?balls(x.common,x.common):'—')+'</div></td><td>'+x.last+'/6</td><td>'+x.counts.slice(4).map(intFmt).join(' / ')+'</td><td><button type="button" class="btn secondary hc-open" data-hc-select="'+x.i+'" aria-label="Detalhar jogo '+String(x.i+1).padStart(2,'0')+'">Ver</button></td></tr>').join('')+
 '</tbody></table></div><p class="hint">¹ Número de concursos com exatamente 4, 5 ou 6 dezenas coincidentes. Em caso de empate no melhor resultado, é exibido o concurso mais recente.</p>'+
 (pages>1?'<div class="mini-nav"><button type="button" id="hcPrev" class="btn secondary">Anterior</button><button type="button" id="hcNext" class="btn secondary">Próxima</button></div>':'');
 const prev=$('hcPrev'),next=$('hcNext');if(pages>1&&prev&&next){prev.disabled=hcPage===0;next.disabled=hcPage===pages-1;prev.onclick=()=>{hcPage--;drawHistoricalPortfolio()};next.onclick=()=>{hcPage++;drawHistoricalPortfolio()}}
}
function selectHistoricalGame(value){
 const i=Number(value);
 if(value==='manual'||!Number.isInteger(i)||i<0||i>=games.length){$('checkGameSelect').value='manual';$('checkNumbers').value='';$('checkResult').innerHTML='';return}
 $('checkGameSelect').value=String(i);$('checkNumbers').value=games[i].map(fmt).join(' ');check();
}
function check(){
  const parts=$('checkNumbers').value.trim().split(/[\s,;\-]+/).filter(Boolean);
  const a=parts.map(Number).sort((a,b)=>a-b);
  if(parts.some(p=>!/^\d{1,2}$/.test(p))||!Lab.validGame(a)){msg($('checkResult'),'Digite de 6 a 20 dezenas distintas, de 01 a 60.');return;}
  const result=Lab.compare(a,chosen());
  const per=100; let page=0;
  const selected=$('checkGameSelect').value,idx=Number(selected),label=selected!=='manual'&&games[idx]&&games[idx].join(',')===a.join(',')?'Jogo '+String(idx+1).padStart(2,'0'):'Palpite manual';
  function draw(){const out=result.slice(page*per,(page+1)*per);$('checkResult').innerHTML='<p class="hint">'+label+' · '+result.length+' concursos comparados · página '+(page+1)+' de '+Math.max(1,Math.ceil(result.length/per))+'</p><div class="tablewrap"><table><thead><tr><th>Concurso</th><th>Acertos</th><th>Dezenas coincidentes</th></tr></thead><tbody>'+out.map(r=>'<tr><td>'+r.contest+'</td><td><span class="tag '+(r.hits>=4?'amber':'')+'">'+r.hits+'/6</span></td><td>'+(r.common.length?balls(r.common,r.common):'—')+'</td></tr>').join('')+'</tbody></table></div><div class="mini-nav"><button id="singlePrev" class="btn secondary">Anterior</button><button id="singleNext" class="btn secondary">Próxima</button></div>';
    const prev=$('singlePrev'),next=$('singleNext');if(prev&&next){prev.disabled=page===0;next.disabled=(page+1)*per>=result.length;prev.onclick=()=>{page--;draw()};next.onclick=()=>{page++;draw()}}
  }draw();
}
function backtest(){
  try{
    const count=Number($('btCount').value),mode=$('btMode').value,size=Number($('btSize').value);
    // O período global limita as edições disponíveis para treino e teste.
    const data=Lab.backtest(chosen(),{mode,count,size,observedOnly:$('btObservedOnly').checked,window:Number($('btWindow').value),maxTests:100});
    const omit=(data.limited?'<div class="notice">Para manter a interface responsiva, foram escolhidos até os 100 concursos mais recentes como alvos de teste, com treino anterior a cada alvo.</div>':'')+(data.skipped.length?'<div class="notice"><strong>'+data.skipped.length+' edição(ões) omitida(s)</strong> porque a janela de treino não permitiu a configuração: '+data.skipped.map(x=>x.contest+' ('+x.eligible+' dezenas)').join(', ')+'. As duas estratégias foram comparadas somente nas edições restantes.</div>':'');
    const max=Math.max(...data.method,...data.random,1), avg=a=>a.reduce((s,n,i)=>s+n*i,0)/data.total, atLeast4=a=>a.slice(4).reduce((s,n)=>s+n,0);
    $('btResults').innerHTML=omit+'<div class="grid4">'+metric('Edições testadas',data.results.length,'Após 2 edições de treino')+metric('Jogos por estratégia',data.total,size+' dezenas por jogo')+metric('Acertos médios · método',pct(avg(data.method)),'Por jogo')+metric('Acertos médios · aleatório',pct(avg(data.random)),'Por jogo')+'</div><div class="grid2"><div class="card"><h2>Distribuição de acertos</h2><div class="chart-legend"><span><i></i>'+modes[mode]+'</span><span><i></i>Aleatório</span></div>'+data.method.map((n,i)=>'<div class="doublebar"><strong>'+i+' acerto'+(i===1?'':'s')+'</strong><div><div class="track"><div class="fill" style="width:'+100*n/max+'%"></div></div><div class="track"><div class="fill random" style="width:'+100*data.random[i]/max+'%"></div></div><div class="values">'+n+' método · '+data.random[i]+' aleatório</div></div></div>').join('')+'</div><div class="card"><h2>Jogos contendo 4, 5 ou 6 dezenas sorteadas</h2><p class="hint">Contagem de jogos ampliados, não de prêmios individuais.</p><div class="tablewrap"><table><thead><tr><th>Acertos</th><th>Método</th><th>Aleatório</th></tr></thead><tbody>'+[4,5,6].map(i=>'<tr><td>'+i+'</td><td>'+data.method[i]+'</td><td>'+data.random[i]+'</td></tr>').join('')+'<tr><td><strong>4 ou mais</strong></td><td>'+atLeast4(data.method)+'</td><td>'+atLeast4(data.random)+'</td></tr></tbody></table></div><p class="hint">Mesmo quando um método supera o outro nesta amostra, isso não comprova vantagem futura.</p></div></div><div class="card"><h2>Resultado por edição de teste</h2><div class="tablewrap"><table><thead><tr><th>Concurso testado</th><th>Edições de treino</th><th>Dezenas disponíveis</th><th>Média método</th><th>Média aleatório</th><th>4+ método</th><th>4+ aleatório</th></tr></thead><tbody>'+data.results.map(r=>'<tr><td>'+r.contest+'</td><td>'+r.training+'</td><td>'+r.eligible+'</td><td>'+pct(r.method.reduce((s,n,i)=>s+n*i,0)/count)+'</td><td>'+pct(r.random.reduce((s,n,i)=>s+n*i,0)/count)+'</td><td>'+atLeast4(r.method)+'</td><td>'+atLeast4(r.random)+'</td></tr>').join('')+'</tbody></table></div></div>';
  }catch(e){msg($('btResults'),e.message)}
}
function download(filename,content){const blob=new Blob(['\uFEFF',content],{type:'text/csv;charset=utf-8'}), url=URL.createObjectURL(blob), a=document.createElement('a');a.href=url;a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(url),1500)}
const pages={central:'Dashboard',notifications:'Notificações',overview:'Visão geral',intelligence:'Inteligência estatística',generator:'Gerar palpites',backtest:'Teste retrospectivo',simulation:'Monte Carlo',history:'Base histórica',conference:'Conferência de palpites',mygames:'Meus palpites',budget:'Cobertura e orçamento',settings:'Configurações',dashboard:'Painel de desempenho',expert:'Laboratório de cobertura',models:'Laboratório de modelos',groups:'Bolões locais / legados',multigroup:'Meus grupos',access:'Administração de acessos',platformadmin:'Administração da plataforma',security:'Segurança e monitoramento',officialresults:'Resultados oficiais'};
function setPage(page){
 if(page==='alertsadmin')page='notifications';
 if(typeof multiCanPage==='function'&&!multiCanPage(page))page='multigroup';document.querySelectorAll('.nav button').forEach(x=>x.classList.toggle('active',x.dataset.page===page));document.querySelectorAll('.section').forEach(s=>s.classList.toggle('active',s.id===page));$('pageTitle').textContent=pages[page];$('mobilePage').value=page;if(typeof onExpertPage==='function')onExpertPage(page);if(typeof onMultiPage==='function')onMultiPage(page);window.scrollTo(0,0)}
document.querySelectorAll('.nav button').forEach(b=>b.onclick=()=>setPage(b.dataset.page));
$('mobilePage').onchange=()=>setPage($('mobilePage').value);
function activateBase(name){
 if(name==='all'&&!fullRows.length){$('baseType').value='virada';setPage('history');$('allStatus').textContent='Importe o histórico completo da CAIXA para ativar esta base.';return}
 activeBase=name;rows=name==='all'?fullRows:viradaRows;$('baseType').value=name;render();clearGenerated();
}
$('baseType').onchange=()=>activateBase($('baseType').value);
$('historyPrev').onclick=()=>{historyPage--;renderHistory()};$('historyNext').onclick=()=>{historyPage++;renderHistory()};$('historySearch').oninput=()=>{historyPage=0;renderHistory()};
$('window').onchange=()=>{render();clearGenerated()};
$('yearA').onchange=$('yearB').onchange=renderComparison;
$('mode').onchange=()=>{$('modeHelp').textContent=help[$('mode').value];criteriaChanged()};
$('generateBtn').onclick=gen;$('checkBtn').onclick=check;$('btBtn').onclick=backtest;
$('checkGameSelect').onchange=()=>selectHistoricalGame($('checkGameSelect').value);
$('checkNumbers').oninput=()=>{$('checkGameSelect').value='manual';$('checkResult').innerHTML=''};
$('hcPortfolio').onclick=e=>{const button=e.target.closest('[data-hc-select]');if(!button)return;selectHistoricalGame(button.dataset.hcSelect);$('checkGameSelect').scrollIntoView({block:'center',behavior:'smooth'});$('checkGameSelect').focus({preventScroll:true})};
$('exportBtn').onclick=()=>{if(gameContext)exportPortfolio(games,'palpites_megasena.csv',gameContext,gameContext.optimized?'selecionada':'convencional',optimization?optimization.seed:'')};
$('optimizeBtn').onclick=optimizePortfolio;
$('optCancel').onclick=()=>{resetOptimization();$('gameSummary').textContent='Otimização cancelada.';$('games').innerHTML='<div class="empty">Otimização cancelada. Nenhuma carteira parcial foi exibida.</div>'};
$('optExportBaseline').onclick=()=>{if(optimization&&gameContext)exportPortfolio(optimization.baseline,'carteira_referencia.csv',gameContext,'referencia',optimization.seed)};
$('optExportSummary').onclick=exportOptSummary;
$('exportHistory').onclick=()=>download(activeBase==='all'?'megasena_completa.csv':'mega_da_virada.csv',activeBase==='all'?Lab4.generalCSV(rows):Lab.toCSV(rows));
$('importFile').onchange=async()=>{const file=$('importFile').files[0];if(!file)return;try{const loaded=Lab.parseCSV(await file.text());if(fullRows.length&&Lab4.integrity(fullRows,loaded).mismatches.length)throw Error('A edição diverge do histórico geral. Confira o resultado oficial antes de importar.');viradaRows=loaded;activateBase('virada');$('dataStatus').textContent=loaded.length+' edições importadas. Exporte uma cópia para backup.';if(typeof proSaveBase==='function')proSaveBase()}catch(e){$('dataStatus').textContent='Importação recusada: '+e.message}finally{$('importFile').value=''}};
$('resetBase').onclick=()=>{viradaRows=original;activateBase('virada');$('dataStatus').textContent='Base original restaurada.';if(typeof proSaveBase==='function')proSaveBase()};

const intFmt=n=>n.toLocaleString('pt-BR');
function freshSeed(id){const n=typeof crypto!=='undefined'&&crypto.getRandomValues?crypto.getRandomValues(new Uint32Array(1))[0]:Math.floor(Math.random()*4294967296);$(id).value=String(n);return n}
const percent=(p,d=4)=>(p*100).toLocaleString('pt-BR',{minimumFractionDigits:0,maximumFractionDigits:d})+'%';
const methodNames=['Aleatório','Frequentes','Menos frequentes','Equilibrado'];
let simToken=0,simData=null;
function renderTheory(){
  const size=Number($('simSize').value);$('theorySize').textContent=size;const p=Lab.exactDistribution(size);
  $('theorySummary').innerHTML=[4,5,6].map(k=>'<div class="theory-tile"><span>'+['','','','','4 dezenas sorteadas','5 dezenas sorteadas','Sena · 6 acertos'][k]+'</span><strong>1 em '+intFmt(Math.round(1/p[k]))+'</strong><div class="hint">'+percent(p[k],8)+'</div></div>').join('');
  $('theoryRows').innerHTML=p.map((v,k)=>'<tr><td>'+k+'</td><td>'+percent(v,9)+'</td><td>'+pct(1/v)+'</td></tr>').join('');
}
function resetSimulation(){
  simToken++;simData=null;
  $('simStart').disabled=false;$('simCancel').disabled=true;$('simProgressWrap').hidden=true;
  $('simResults').innerHTML='<div class="empty">Configure a experiência e execute a simulação.</div>';
}
function runSimulation(){
  const token=++simToken;simData=null;
  $('simStart').disabled=true;$('simCancel').disabled=false;$('simProgressWrap').hidden=false;$('simProgress').value=0;$('simPercent').textContent='0%';$('simStatus').textContent='Preparando carteiras...';
  $('simResults').innerHTML='<div class="empty">Aguarde enquanto os sorteios fictícios são processados.</div>';
  try{
    const cfg={draws:Number($('simDraws').value),count:Number($('simCount').value),size:Number($('simSize').value),observedOnly:$('simObservedOnly').checked,seed:$('simAutoSeed').checked?freshSeed('simSeed'):Number($('simSeed').value)};
    if($('simSeed').value.trim()==='')throw Error('Informe uma semente.');
    const experiment=Lab.createSimulation(chosen(),cfg);
    const tick=()=>{
      if(token!==simToken)return;
      try{
        const p=experiment.step(2000),n=Math.floor(p.done/p.total*100);
        $('simProgress').value=n;$('simPercent').textContent=n+'%';
        $('simStatus').textContent=intFmt(p.done)+' de '+intFmt(p.total)+' sorteios processados';
        if(!p.complete){setTimeout(tick,0);return;}
        simData=experiment.result();$('simStart').disabled=false;$('simCancel').disabled=true;
        $('simStatus').textContent='Simulação concluída · '+intFmt(p.total)+' sorteios';
        renderSimulation(simData);
      }catch(e){$('simStart').disabled=false;$('simCancel').disabled=true;$('simProgressWrap').hidden=true;msg($('simResults'),e.message)}
    };
    setTimeout(tick,0);
  }catch(e){$('simStart').disabled=false;$('simCancel').disabled=true;$('simProgressWrap').hidden=true;msg($('simResults'),e.message)}
}
// One row per fixed portfolio; a "hit" is an exact number of drawn dozens in a game.
function renderSimulation(data){
  const n=data.draws, tickets=n*data.count, expected=data.theoretical;
  const rateScale=Math.min(1,Math.max(0.001,...data.strategies.map(s=>s.interval4[1]))*1.08);
  const label=i=>'<span class="method-label"><i class="sim-dot m'+i+'"></i>'+methodNames[i]+'</span>';
  const rate=s=>percent(s.atLeast4/n,3);
  const simNum=v=>v.toLocaleString('pt-BR',{maximumFractionDigits:Math.abs(v)<.01?5:2});
  const expectedCount=k=>simNum(expected[k]*tickets);
  const signed=v=>(v>0?'+':'')+simNum(v);
  const pFmt=p=>p<.0001?'&lt; 0,0001':p.toLocaleString('pt-BR',{minimumFractionDigits:4,maximumFractionDigits:4});
  const exactName=k=>k===0?'Nenhuma':k===1?'1 dezena':k===6?'6 dezenas · sena':k+' dezenas';
  const sample=data.strategies[0], sampleHits=sample.ticketHits.slice(4).reduce((a,b)=>a+b,0);
  const significant=data.comparisons4.filter(c=>c.adjusted<.05).length;
  const methodCards=data.strategies.map((s,i)=>
    '<article class="sim-method-card"><h3>'+label(i)+'</h3><div class="sim-rate-number">'+rate(s)+'</div><div class="hint">'+intFmt(s.atLeast4)+' de '+intFmt(n)+' sorteios com 4+ acertos</div>'+
    '<div class="sim-hit-counts">'+[4,5,6].map(k=>'<div><span>'+k+' acertos</span><strong>'+intFmt(s.ticketHits[k])+'</strong></div>').join('')+'</div>'+
    '<div class="sim-method-foot"><span>Jogos com 4+ acertos</span><strong>'+intFmt(s.ticketHits.slice(4).reduce((a,b)=>a+b,0))+' / '+intFmt(tickets)+'</strong></div></article>'
  ).join('');
  const chart=data.strategies.map((s,i)=>{
    const r=s.atLeast4/n,lo=s.interval4[0],hi=s.interval4[1];
    return '<div class="sim-rate-row"><span class="label">'+label(i)+'</span><div class="sim-axis"><i class="ci" style="left:'+lo/rateScale*100+'%;width:'+(hi-lo)/rateScale*100+'%"></i><i class="point m'+i+'" style="left:'+r/rateScale*100+'%"></i></div><strong>'+rate(s)+'<small>'+percent(lo,3)+' – '+percent(hi,3)+'</small></strong></div>'
  }).join('');
  const comparisons=data.comparisons4.map((c,i)=>{
    const detected=c.adjusted<.05;
    return '<tr><td>'+label(i+1)+'</td><td>'+intFmt(c.onlyMethod)+'</td><td>'+intFmt(c.onlyRandom)+'</td><td>'+signed(c.difference*100)+' p.p.</td><td>'+pFmt(c.adjusted)+'</td><td><span class="tag '+(detected?'amber':'gray')+'">'+(detected?'Diferença detectada':'Sem evidência de diferença')+'</span></td></tr>';
  }).join('');
  const con=significant===0?'Nesta execução, nenhuma das três comparações detectou diferença estatisticamente significativa na taxa de sorteios com 4+ acertos. Isso não prova igualdade entre as carteiras.':intFmt(significant)+' de 3 comparações detectaram diferença na taxa de sorteios com 4+ acertos, para estas carteiras fixas. Isso não demonstra vantagem geral do método.';
  $('simResults').innerHTML=
    '<div class="grid4">'+metric('Sorteios simulados',intFmt(n),'Mesmos sorteios por método')+metric('Jogos / método',intFmt(data.count),data.size+' dezenas por jogo')+metric('Conferências por método',intFmt(tickets),'Sorteios × jogos')+metric('Conferências totais',intFmt(tickets*4),'4 métodos simultâneos')+'</div>'+
    '<div class="card sim-analysis"><div class="card-head"><div><h2>Interpretação dos resultados</h2><p class="sim-result-meta">Período '+data.period.join('–')+' · concursos '+data.contestPeriod.join('–')+' · semente '+data.seed+' · quatro carteiras fixas · universo de '+data.universe.eligible.length+' dezenas</p></div><div class="sim-export-actions"><button class="btn secondary" id="simExport">Exportar resultados</button><button class="btn secondary" id="simExportGames">Exportar carteiras</button></div></div>'+
    '<p class="hint">A taxa em destaque conta sorteios, não jogos. Os números de 4, 5 e 6 acertos contam jogos conferidos que tiveram exatamente esse número de dezenas sorteadas.</p><div class="sim-method-grid">'+methodCards+'</div>'+
    '<div class="sim-explanation"><span data-icon="info" class="sim-info-icon" aria-hidden="true"></span><div><strong>Como interpretar</strong><p>Por exemplo, no método aleatório houve '+intFmt(sampleHits)+' jogos com 4 ou mais acertos em '+intFmt(sample.atLeast4)+' dos '+intFmt(n)+' sorteios ('+rate(sample)+'). Vários jogos podem acertar no mesmo sorteio. '+(data.size>6?'Como cada jogo tem '+data.size+' dezenas, um único jogo pode corresponder a várias combinações simples premiáveis. Estes números não representam quantidade de prêmios nem dinheiro recebido.':'São ocorrências simuladas, não apostas registradas nem prêmios recebidos.')+'</p></div></div></div>'+
    '<div class="card sim-analysis"><h2>Sorteios com 4 ou mais acertos</h2><p class="hint">O ponto mostra a taxa observada por sorteio; a linha, o intervalo de confiança de Wilson de 95% para cada carteira fixa. Intervalos individuais não testam a diferença entre métodos.</p><div class="sim-rates">'+chart+'</div><div class="axis-caption"><span>0%</span><span>'+percent(rateScale,2)+'</span></div></div>'+
    '<div class="card sim-analysis"><h2>Significância estatística</h2><div class="sim-conclusion"><span data-icon="clipboard-check" class="sim-info-icon" aria-hidden="true"></span><div><strong>'+escapeSimText(con)+'</strong><p>Comparação pareada contra o método aleatório: os mesmos sorteios foram usados em todos os métodos. O teste exato considera apenas sorteios em que um dos dois métodos teve 4+ acertos e o outro não.</p></div></div>'+
    '<div class="tablewrap"><table><thead><tr><th>Método × aleatório</th><th>Só este método</th><th>Só aleatório</th><th>Diferença na taxa</th><th>p ajustado</th><th>Interpretação</th></tr></thead><tbody>'+comparisons+'</tbody></table></div><p class="hint">Teste exato de McNemar bicaudal, ajuste de Holm para 3 comparações; nível de 5%. p.p. = pontos percentuais. O teste se refere às carteiras desta execução, não ao desempenho futuro dos métodos. A taxa depende também da sobreposição dos jogos.</p></div>'+
    '<div class="card sim-analysis"><h2>Acertos por jogo · observado e esperado</h2><p class="hint">Cada jogo é conferido em cada sorteio ('+intFmt(tickets)+' conferências por método). Esperado = probabilidade matemática de acertar exatamente k dezenas × '+intFmt(tickets)+'. O valor esperado é uma média teórica, não uma meta nem uma quantidade obrigatória. Δ = observado menos esperado.</p><div class="tablewrap"><table class="sim-exact-table"><thead><tr><th>Acertos exatos</th><th>Esperado</th>'+methodNames.map(m=>'<th>'+m+'</th>').join('')+'</tr></thead><tbody>'+expected.map((v,k)=>'<tr class="'+(k>=4?'sim-prize-row':'')+'"><td><strong>'+exactName(k)+'</strong></td><td>'+expectedCount(k)+'</td>'+data.strategies.map(s=>'<td><strong>'+intFmt(s.ticketHits[k])+'</strong><small class="sim-delta">Δ '+signed(s.ticketHits[k]-v*tickets)+'</small></td>').join('')+'</tr>').join('')+'</tbody></table></div><p class="hint">Os jogos da mesma carteira podem compartilhar dezenas. Por isso, estas diferenças são descritivas; não tratamos as '+intFmt(tickets)+' conferências como independentes para testar significância.</p></div>'+
    '<div class="card sim-analysis"><h2>Melhor resultado por sorteio</h2><p class="hint">Cada sorteio é contado uma única vez, pelo maior número de acertos. Exemplo: se dois jogos tiveram 4 acertos e outro teve 5, o sorteio entra apenas na linha de 5.</p><div class="tablewrap"><table><thead><tr><th>Melhor jogo</th>'+methodNames.map(m=>'<th>'+m+'</th>').join('')+'</tr></thead><tbody>'+expected.map((_,k)=>'<tr class="'+(k>=4?'sim-prize-row':'')+'"><td><strong>'+exactName(k)+'</strong></td>'+data.strategies.map(s=>'<td>'+intFmt(s.bestHits[k])+' <small class="sim-delta">'+percent(s.bestHits[k]/n,3)+'</small></td>').join('')+'</tr>').join('')+'<tr class="sim-total"><td><strong>4+ acertos</strong></td>'+data.strategies.map(s=>'<td><strong>'+intFmt(s.atLeast4)+'</strong><small class="sim-delta">'+rate(s)+'</small></td>').join('')+'</tr></tbody></table></div></div>'+
    '<div class="card"><h2>Cobertura das carteiras</h2><p class="hint">Cobertura é o total de dezenas usadas ao menos uma vez; sobreposição mede quantas dezenas dois jogos da mesma carteira compartilham, em média. Esses indicadores descrevem a carteira, não predizem o sorteio.</p><div class="tablewrap"><table><thead><tr><th>Método</th><th>Dezenas usadas</th><th>Jogos distintos</th><th>Sobreposição média</th><th>Combinações simples únicas</th><th>Chance exata de sena / carteira</th></tr></thead><tbody>'+data.strategies.map((s,i)=>'<tr><td>'+label(i)+'</td><td>'+s.info.coverage+'/60</td><td>'+s.info.unique+'</td><td>'+(data.count>1?pct(s.info.meanOverlap):'—')+'</td><td>'+intFmt(s.covered)+'</td><td>'+percent(s.exactSena,8)+'</td></tr>').join('')+'</tbody></table></div><p class="hint">A chance de sena da carteira é a quantidade de combinações simples distintas cobertas ÷ 50.063.860. Jogos ampliados podem compartilhar combinações e ter cobertura diferente, mesmo com o mesmo número de jogos. A ausência de senas em uma simulação não implica probabilidade zero; é um evento muito raro.</p><div class="notice">Nenhum método torna uma combinação individual mais provável. Simulação não é previsão de resultado nem recomendação de aposta.</div></div>';
  $('simExport').onclick=exportSimulation;
  $('simExportGames').onclick=exportSimulationGames;
}
function escapeSimText(value){return String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');}
function exportSimulationGames(){
  if(!simData)return;
  const d=simData;
  const lines=d.strategies.flatMap(s=>s.games.map((g,i)=>[modes[s.mode],d.seed,...d.period,i+1,...g.map(fmt),d.observedOnly?'sim':'nao',d.universe.eligible.length].join(';')));
  download('carteiras_monte_carlo.csv','metodo;semente;edicao_inicial;edicao_final;jogo;'+headers(d.size)+';excluir_nunca_sorteadas;universo_dezenas\n'+lines.join('\n')+'\n');
}
function exportSimulation(){
  if(!simData)return;
  const d=simData,head='metodo;semente;edicao_inicial;edicao_final;sorteios;jogos_por_metodo;dezenas_por_jogo;excluir_nunca_sorteadas;universo_dezenas;acertos_exatos;ocorrencias_por_jogo;melhor_resultado_por_sorteio;esperado_por_jogo;probabilidade_exata_por_jogo;taxa_sorteios_4_mais;ic95_4_mais_inferior;ic95_4_mais_superior;cobertura;media_sobreposicao;combinacoes_simples_distintas;probabilidade_sena_carteira;somente_metodo_4mais;somente_aleatorio_4mais;diferenca_taxa_4mais;p_exato_pareado;p_ajustado_holm';
  const lines=d.strategies.flatMap(s=>s.ticketHits.map((v,k)=>[modes[s.mode],d.seed,...d.period,d.draws,d.count,d.size,d.observedOnly?'sim':'nao',d.universe.eligible.length,k,v,s.bestHits[k],(d.theoretical[k]*d.count*d.draws).toFixed(5).replace('.',','),String(d.theoretical[k]).replace('.',','),String(s.atLeast4/d.draws).replace('.',','),...s.interval4.map(x=>String(x).replace('.',',')),s.info.coverage,d.count>1?String(s.info.meanOverlap).replace('.',','):'',s.covered,String(s.exactSena).replace('.',','),...(()=>{const c=d.comparisons4.find(c=>c.mode===s.mode);return c?[c.onlyMethod,c.onlyRandom,...[c.difference,c.p,c.adjusted].map(x=>String(x).replace('.',','))]:['','','','','']})()].join(';')));
  download('simulacao_monte_carlo.csv',head+'\n'+lines.join('\n')+'\n');
}
let profileData=[],profileRows=[],intelSelected=1,intelEstimates=[];
const intelP=n=>n<.0001?'&lt; 0,0001':n.toFixed(4).replace('.',',');
const intelDelay=x=>x.lastContest===null?'≥ '+x.delay:String(x.delay);
function renderIntelReading(){
 const d=Lab4.describeProfile(profileData,profileRows.length);
 const tiles=[['Acima da referência',d.above,'Mais de 10% observado'],['Na referência',d.equal,'Exatamente 10% observado'],['Abaixo da referência',d.below,'Menos de 10% observado']];
 const signal=d.significant.length>0;
 const heading=signal?d.significant.length+' dezena(s) com desvio estatisticamente significativo':'Nenhum desvio estatisticamente significativo';
 const explanation=signal?'Dezenas '+d.significant.map(fmt).join(', ')+': p ajustado inferior a 0,05. Investigue a qualidade da base e replique em dados independentes; isso não demonstra vantagem em sorteios futuros.':'Nenhuma das 60 dezenas apresentou p ajustado inferior a 0,05. Os desvios observados são compatíveis com flutuações aleatórias; isso não prova que o sorteio seja justo.';
 $('intelReading').innerHTML='<div class="intel-reading-grid">'+tiles.map(t=>'<div class="intel-reading-tile"><small>'+t[0]+'</small><strong>'+t[1]+'</strong><span>'+t[2]+'</span></div>').join('')+'</div><div class="intel-reading-copy'+(signal?' intel-signal':'')+'"><strong>'+heading+'</strong><p>'+explanation+'</p><p>Em '+intFmt(d.n)+' registros, esperaríamos em média '+pct(d.expectedCount)+' ocorrências por dezena. '+d.never+' nunca apareceram no período; sob o modelo uniforme, o esperado é '+pct(d.expectedNever)+'. '+(d.n<100?'A amostra é pequena: percentuais e estimativas podem variar bastante entre períodos.':'Mesmo em amostras maiores, diferenças históricas não alteram a chance teórica de 10%.')+'</p></div>';
}
const intelRateTone=v=>v<.05?0:v<.1-1e-12?1:Math.abs(v-.1)<1e-12?2:v<=.15?3:4;
function renderIntelMap(){
 if(!profileRows.length||!intelEstimates.length)return;
 const mode=$('intelMapMode').value||'frequency',n=profileRows.length;
 const legend=mode==='delay'?['0 registros','Até ⅓ do período','Até ⅔ do período','Mais de ⅔ do período','Não apareceu']:['Menos de 5%','5% a menos de 10%','10%','Acima de 10% até 15%','Acima de 15%'];
 $('intelMap').innerHTML=profileData.map(x=>{
  const v=mode==='estimate'?intelEstimates[x.number-1]:x.frequency;
  const tone=mode==='delay'?(x.lastContest===null?4:x.delay===0?0:x.delay<=n/3?1:x.delay<=2*n/3?2:3):intelRateTone(v);
  const value=mode==='delay'?intelDelay(x):percent(v,1);
  const label='Dezena '+fmt(x.number)+' · '+value+(mode==='delay'?' registros':'')+' · '+x.count+' ocorrências';
  return '<button type="button" class="intel-map-cell intel-tone-'+tone+'" data-intel-number="'+x.number+'" aria-label="'+label+'" aria-pressed="'+(x.number===intelSelected)+'"><strong>'+fmt(x.number)+'</strong><small>'+value+'</small></button>';
 }).join('');
 $('intelMapLegend').innerHTML=legend.map((x,i)=>'<span><i class="intel-tone-'+i+'"></i>'+x+'</span>').join('')+(mode==='estimate'?'<span>Modelo: '+estimateNames[$('estimateModel').value||'frequency']+'</span>':'');
 renderIntelDetail();
}
function renderIntelDetail(){
 const x=profileData.find(x=>x.number===intelSelected);if(!x)return;
 const n=profileRows.length,model=$('estimateModel').value||'frequency';
 const details=[['Ocorrências',x.count+' de '+n],['Esperadas em média',pct(x.expected)],['Frequência observada',percent(x.frequency,2)],['Probabilidade teórica','10%'],['Estimativa exploratória',percent(intelEstimates[x.number-1],2)],['Intervalo sem ocorrer',intelDelay(x)],['IC de 95%',percent(x.ci[0],1)+' – '+percent(x.ci[1],1)],['p ajustado',intelP(x.adjusted)]];
 $('intelDetail').innerHTML='<div class="intel-detail-head"><span class="ball">'+fmt(x.number)+'</span><div><h3>Dezena '+fmt(x.number)+'</h3><p>Último concurso no período: '+(x.lastContest??'não apareceu')+'</p></div></div><div class="intel-detail-data">'+details.map(([label,v])=>'<div><small>'+label+'</small><strong>'+v+'</strong></div>').join('')+'</div><p class="hint"><strong>'+ (x.adjusted<.05?'Desvio significativo (p ajustado &lt; 0,05).':'Sem desvio significativo após ajuste dos 60 testes.')+'</strong> '+(x.lastContest===null?'O intervalo é de pelo menos '+n+' registros; não sabemos a ocorrência anterior pelo período selecionado. ':'')+'Modelo: '+estimateNames[model]+'. A chance teórica continua sendo 10%.</p>';
}
function renderIntelCharts(){
 const f=[...profileData].sort((a,b)=>b.count-a.count||a.number-b.number).slice(0,8),d=[...profileData].sort((a,b)=>b.delay-a.delay||a.number-b.number).slice(0,8),fmax=Math.max(.1,...f.map(x=>x.frequency)),dmax=Math.max(1,...d.map(x=>x.delay));
 const line=(x,value,max,label,benchmark)=>'<div class="intel-chart-row"><strong>'+fmt(x.number)+'</strong><div class="intel-chart-track" aria-hidden="true"><div class="intel-chart-fill" style="width:'+100*value/max+'%"></div>'+(benchmark?'<i class="intel-benchmark" style="left:calc('+100*.1/max+'% - 1px)"></i>':'')+'</div><span>'+label+'</span></div>';
 $('intelFrequencyChart').innerHTML=f.map(x=>line(x,x.frequency,fmax,percent(x.frequency,1),true)).join('')+'<div class="intel-chart-note"><i></i> Referência teórica de 10%</div>';
 $('intelDelayChart').innerHTML='<div class="intel-chart-delay">'+d.map(x=>line(x,x.delay,dmax,intelDelay(x),false)).join('')+'</div><p class="hint">≥ indica ausência durante todo o período, sem determinar o intervalo real anterior.</p>';
}
const estimateNames={uniform:'Uniforme teórico',frequency:'Frequência suavizada',recent:'Frequência recente (20)',contest:'Final do concurso'};
function renderIntelTable(){
 const r=profileRows;if(!r.length)return;
 const raw=$('nextContest').value.trim(),next=raw?Number(raw):null,model=$('estimateModel').value||'frequency';
 const valid=next===null||(Number.isInteger(next)&&next>r.at(-1).contest&&next<=100000);
 const est=Lab4.estimates(r,valid?next:null,20),p=est[model]||est.frequency;intelEstimates=p;
 $('estimateInfo').textContent=!valid?'Informe um número inteiro de concurso posterior ao último registro do período. A condição pelo final não foi usada.':model==='contest'?(next===null?'Informe o número do próximo concurso para a análise condicional. Sem ele, a estimativa é uniforme.':est.groupCount+' concursos de treino com o mesmo algarismo final. Referência suavizada por 20 concursos uniformes.'):model==='uniform'?'A probabilidade matemática de cada dezena é 10% em um sorteio justo.':model==='recent'?'Usa os '+Math.min(20,r.length)+' últimos registros selecionados, suavizados por 20 concursos uniformes. Não representa previsão comprovada.':'Usa os '+r.length+' registros selecionados, suavizados por 20 concursos uniformes. Reduz oscilações em amostras pequenas, sem comprovar capacidade preditiva.';
 const copy=[...profileData],order=$('intelSort').value;
 if(order==='freq')copy.sort((a,b)=>b.count-a.count||a.number-b.number);
 else if(order==='rare')copy.sort((a,b)=>a.count-b.count||a.number-b.number);
 else if(order==='delay')copy.sort((a,b)=>b.delay-a.delay||a.number-b.number);
 $('intelRows').innerHTML=copy.map(x=>'<tr><td><strong>'+fmt(x.number)+'</strong></td><td>'+x.count+'</td><td><div class="intel-freq"><div class="track"><div class="fill" style="width:'+Math.min(100,x.frequency*200)+'%"></div></div>'+percent(x.frequency,2)+'</div></td><td>'+percent(x.ci[0],1)+' – '+percent(x.ci[1],1)+'</td><td>10%</td><td>'+percent(p[x.number-1],2)+'</td><td>'+(x.lastContest??'—')+'</td><td>'+(x.lastContest===null?'≥ '+x.delay:x.delay)+'</td><td class="intel-p">'+(x.adjusted<.05?'<span class="tag amber">'+intelP(x.adjusted)+'</span>':intelP(x.adjusted))+'</td></tr>').join('');
 renderIntelMap();
}
function coTable(list){
 return '<div class="tablewrap"><table><thead><tr><th>Dezenas</th><th>Ocorrências</th><th>Esperado</th></tr></thead><tbody>'+list.map(x=>'<tr><td><strong>'+x.nums.map(fmt).join(' · ')+'</strong></td><td>'+x.count+'</td><td>'+pct(x.expected)+'</td></tr>').join('')+'</tbody></table></div>';
}
function renderIntel(){
 const r=chosen();profileRows=r;profileData=Lab4.profile(r);
 const never=profileData.filter(x=>!x.count).length,maxDelay=Math.max(...profileData.map(x=>x.delay));
 $('intelMetrics').innerHTML=metric('Probabilidade teórica','10%','Cada dezena · sorteio justo')+metric('Concursos analisados',intFmt(r.length),periodLabel(r))+metric('Sem ocorrência',never,'Esperado: '+pct(60*.9**r.length))+metric('Maior atraso',(never?'≥ ':'')+maxDelay,'Registros consecutivos da amostra');
 $('intelPeriod').textContent=baseLabel()+' · '+periodLabel(r)+' · '+r.length+' registros. Atraso é o total de registros selecionados desde a última ocorrência, não necessariamente concursos corridos.';
 renderIntelReading();renderIntelCharts();renderIntelTable();
 $('pairAnalysis').innerHTML=coTable(Lab4.cooccurrence(r,2));$('tripleAnalysis').innerHTML=coTable(Lab4.cooccurrence(r,3));
 const rep=Lab4.repetitions(r),actual=rep.comparisons;
 $('repeatAnalysis').innerHTML=actual?'<div class="stacked-legend"><span>Observado</span><span>Teórico</span></div>'+rep.counts.map((c,i)=>'<div class="intel-compare"><strong>'+i+'/6</strong><div><div class="track"><div class="fill" style="width:'+100*c/actual+'%"></div></div><div class="track theory"><div class="fill" style="width:'+100*rep.expected[i]+'%"></div></div></div><span>'+percent(c/actual,1)+' · '+percent(rep.expected[i],1)+'</span></div>').join('')+'<p class="hint">Média observada: '+pct(rep.mean)+' · média teórica: 0,60 · '+actual+' pares de registros.</p>':'<div class="empty">São necessários dois registros.</div>';
 const sums=r.map(x=>Lab.stats(x.nums).sum),avg=sums.reduce((a,b)=>a+b,0)/sums.length;
 $('sumAnalysis').innerHTML='<div class="grid3"><div class="theory-tile"><span>Mínima</span><strong>'+Math.min(...sums)+'</strong></div><div class="theory-tile"><span>Média</span><strong>'+pct(avg)+'</strong></div><div class="theory-tile"><span>Máxima</span><strong>'+Math.max(...sums)+'</strong></div></div><p class="hint">Desvio da média teórica: '+pct(avg-183)+'. Não constitui critério preditivo.</p>';
 $('hypResults').innerHTML='<div class="empty">Execute o teste para ver os grupos e o valor-p.</div>';
 $('forecastResults').innerHTML='<div class="empty">Aguardando validação cronológica.</div>';
}
function runHypothesis(){
 try{const data=Lab4.contestAnalysis(chosen(),$('contestFeature').value,{reps:Number($('hypReps').value)}),text=data.p===null?'A amostra não permite testar esta hipótese (grupos insuficientes).':'Valor-p exploratório = '+data.p.toFixed(4).replace('.',',')+' · ajustado = '+data.adjusted.toFixed(4).replace('.',',')+'. '+(data.adjusted<.05?'Contraste raro sob a hipótese de permutabilidade nesta amostra; não é prova de previsão.':'Não há evidência suficiente para rejeitar a hipótese de permutabilidade ao nível de 5%.');
 $('hypResults').innerHTML='<div class="notice">'+text+'</div><div class="tablewrap"><table><thead><tr><th>Grupo</th><th>Registros</th><th>Soma média</th><th>Pares médios</th><th>3 dezenas frequentes</th></tr></thead><tbody>'+data.groups.map(g=>'<tr><td>'+g.label+'</td><td>'+g.count+'</td><td>'+pct(g.meanSum)+'</td><td>'+pct(g.meanEven)+'</td><td>'+g.top.map(x=>fmt(x.number)+' ('+x.count+'x)').join(' · ')+'</td></tr>').join('')+'</tbody></table></div><p class="hint">Grupos pequenos são instáveis; comparação descritiva e exploratória.</p>';
 }catch(e){msg($('hypResults'),e.message)}
}
function runForecast(){
 try{const v=Lab4.validateForecast(chosen()),uniform=v.models[0].brier,comp=Lab4.compareForecast(v),both=comp.filter(x=>x.brier===-1&&x.logloss===-1),same=comp.filter(x=>x.brier===0&&x.logloss===0);
 const conclusion=both.length?'Menor erro nas duas métricas neste teste: '+both.map(x=>estimateNames[x.mode]).join(', ')+'.':comp.every(x=>x.brier===1&&x.logloss===1)?'A referência uniforme apresentou menor erro nas duas métricas que todos os modelos históricos.':same.length===comp.length?'Todos os modelos ficaram empatados com a referência uniforme.':'Nenhum modelo histórico superou a referência uniforme nas duas métricas; há empates ou resultados mistos.';
 const reading='<div class="intel-reading-copy intel-forecast-summary"><strong>'+conclusion+'</strong><p>Menor Brier e menor log loss indicam melhor desempenho neste conjunto de teste. Isso é uma comparação descritiva de '+v.n+' concursos, não um teste de significância nem garantia de previsão futura.</p></div>';
 const status=m=>{if(m.mode==='uniform')return 'Referência';const c=comp.find(x=>x.mode===m.mode);return c.brier===-1&&c.logloss===-1?'Menor erro em ambas':c.brier===1&&c.logloss===1?'Maior erro em ambas':c.brier===0&&c.logloss===0?'Empate':'Misto / empate parcial';};
 $('forecastResults').innerHTML='<div class="notice">'+v.n+' concursos testados cronologicamente ('+v.first+'–'+v.last+'). O modelo teórico uniforme é a referência. Os modelos históricos são avaliados sem acesso ao resultado alvo.</div>'+reading+'<div class="tablewrap"><table><thead><tr><th>Modelo</th><th>Brier</th><th>Diferença vs. uniforme</th><th>Log loss</th><th>Leitura</th></tr></thead><tbody>'+v.models.map(m=>'<tr><td>'+estimateNames[m.mode]+'</td><td>'+m.brier.toFixed(6).replace('.',',')+'</td><td>'+((m.brier-uniform)>0?'+':'')+(m.brier-uniform).toFixed(6).replace('.',',')+'</td><td>'+m.logloss.toFixed(6).replace('.',',')+'</td><td>'+status(m)+'</td></tr>').join('')+'</tbody></table></div>';
 }catch(e){msg($('forecastResults'),e.message)}
}
function exportIntel(){
 const r=profileRows,raw=$('nextContest').value.trim(),next=raw?Number(raw):null,est=Lab4.estimates(r,Number.isInteger(next)&&next>r.at(-1).contest&&next<=100000?next:null),mode=$('estimateModel').value;
 const head='dezena;ocorrencias;frequencia;probabilidade_teorica;estimativa_modelo;modelo;ic95_inferior;ic95_superior;ultimo_concurso;atraso_registros;p_ajustado';
 const lines=profileData.map(x=>[fmt(x.number),x.count,x.frequency,x.theoretical,est[mode][x.number-1],estimateNames[mode],...x.ci,x.lastContest??'',x.delay,x.adjusted].map(v=>String(v).replace('.',',')).join(';'));
 download('indicadores_estatisticos.csv',[head,...lines,''].join(String.fromCharCode(10)));
}
$('intelSort').onchange=renderIntelTable;$('estimateModel').onchange=renderIntelTable;$('nextContest').onchange=renderIntelTable;
$('intelMapMode').onchange=renderIntelMap;
$('intelMap').onclick=e=>{const target=e.target.closest('[data-intel-number]');if(!target)return;intelSelected=Number(target.dataset.intelNumber);for(const el of document.querySelectorAll('#intelMap [data-intel-number]'))el.setAttribute('aria-pressed',String(Number(el.dataset.intelNumber)===intelSelected));renderIntelDetail();};
$('intelExport').onclick=exportIntel;$('runHyp').onclick=runHypothesis;$('runForecast').onclick=runForecast;
$('allImport').onchange=async()=>{
 const file=$('allImport').files[0];if(!file)return;
 $('allStatus').textContent='Lendo e validando a planilha...';
 try{
  if(file.size>35*1024*1024)throw Error('O arquivo excede 35 MB.');
  const imported=/\.xlsx$/i.test(file.name)?await Lab4.parseXLSX(await file.arrayBuffer()):Lab4.parseGeneralCSV(await file.text());
  const status=Lab4.integrity(imported,viradaRows);
  if(status.mismatches.length)throw Error('Divergência em concurso(s) da Virada: '+status.mismatches.join(', ')+'. Confira a fonte antes de importar.');
  fullRows=imported;$('exportAll').disabled=false;
  $('allStatus').textContent=status.count+' concursos importados · nº '+status.first.contest+' a '+status.last.contest+' · último resultado em '+dateFmt(status.last.date)+' · '+status.matched+' edições especiais conferidas · '+(status.complete?'sem lacunas desde concurso 1 até o último importado.':'Base parcial: '+status.missing+' lacunas internas; início no concurso '+status.first.contest+'.')+' O último resultado importado pode não ser o último oficial.';
  activateBase('all');if(typeof proSaveBase==='function')proSaveBase();
 }catch(e){$('allStatus').textContent='Importação não realizada: '+e.message}
 finally{$('allImport').value=''}
};
$('exportAll').onclick=()=>{if(fullRows.length)download('megasena_completa.csv',Lab4.generalCSV(fullRows))};
$('simStart').onclick=runSimulation;
$('simCancel').onclick=()=>{resetSimulation();$('simResults').innerHTML='<div class="empty">Simulação cancelada. Nenhum resultado parcial foi exibido.</div>'};
$('simSize').onchange=()=>{resetSimulation();renderTheory()};
$('observedOnly').onchange=()=>{renderPoolPreview();criteriaChanged()};$('simObservedOnly').onchange=()=>{resetSimulation();renderPoolPreview()};
$('gameSize').onchange=()=>{renderSizeSummary();criteriaChanged()};$('count').oninput=()=>{renderSizeSummary();criteriaChanged()};$('unitPrice').oninput=()=>{renderSizeSummary();renderGenerationCriteria()};
for(const id of ['evenFilter','bandFilter','excludeFilter','maxLast'])$(id).onchange=criteriaChanged;
$('criteriaSort').onchange=$('criteriaFilter').onchange=renderCriteriaTable;
$('criteriaTest').onclick=runCriteriaTest;$('criteriaCancel').onclick=()=>invalidateCriteriaTest('Comparação cancelada; nenhum resultado parcial foi exibido.');
$('criteriaIntel').onclick=()=>setPage('intelligence');$('criteriaExport').onclick=exportCriteriaWeights;$('criteriaReportExport').onclick=exportCriteriaReport;
renderTheory();renderSizeSummary();
$('mode').onchange();render();

