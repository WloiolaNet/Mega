'use strict';
let expertLedger={},exactGames=[],exactLabel='',exactToken=0,exactResult=null,exactComparison=null,evoToken=0,evoResult=null,mlResult=null,mlWorker=null,mlToken=0,dashData=null,cloudGroups=[];
const exCard=(label,value,detail='')=>'<div class="expert-result"><span>'+esc(label)+'</span><strong>'+esc(value)+'</strong><small>'+esc(detail)+'</small></div>';
const csvValue=v=>{let s=String(v??'');if(/^[=+\-@\t\r]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"'};
const exCSV=(name,head,rows)=>download(name,[head,...rows].map(a=>a.map(csvValue).join(';')).join('\n'));
function onExpertPage(page){if(page==='dashboard')renderDashboard();if(page==='expert'||page==='groups')renderExpertSelects();if(page==='groups'){renderLedger();refreshExpertAuth()}}
function onExpertData(){renderExpertSelects();if($('dashboard').classList.contains('active'))renderDashboard();if($('groups').classList.contains('active'))renderLedger()}
function renderExpertSelects(){
 for(const [id,subset] of [['exactSaved',records],['groupRecord',records]]){
  const el=$(id);if(!el)return;const v=el.value;el.innerHTML='<option value="">'+(subset.length?'Selecione':'Nenhuma carteira neste navegador')+'</option>'+subset.map(r=>'<option value="'+r.id+'">'+esc(r.name)+' · '+esc(recordTitle(r))+(id==='groupRecord'?' · '+(r.group.length?r.group.length+' participante(s)':'sem participantes'):'')+'</option>').join('');
  if(subset.some(r=>r.id===v))el.value=v;
  else if(id==='groupRecord'&&subset.length)el.value=subset.find(r=>r.group.length)?.id||subset[0].id;
 }
 $('groupSummary').textContent=records.length+' carteira(s) local(is) · '+records.filter(r=>r.group.length).length+' bolão(ões) com participantes';
 updateGroupButtons();
}
function updateGroupButtons(){const r=records.find(x=>x.id===$('groupRecord')?.value);$('groupPrint').disabled=!r?.group.length;$('groupsPublish').disabled=!cloudSession||!r?.group.length;}
function generationMeta(parsed){
 if(!gameContext||gameText(parsed)!==gameText(games))return undefined;
 return {method:gameContext.evolutionary?'Evolutivo · '+modes[gameContext.mode]:modes[gameContext.mode]||'Manual',objective:gameContext.evolutionary?gameContext.evolutionary.objective:optimization?.objective||'',seed:gameContext.evolutionary?.seed??optimization?.seed??null,base:gameContext.scope+' · '+gameContext.firstContest+'–'+gameContext.lastContest}
}
function renderDashboard(){
 dashData=Lab6.performance(records,fullRows,viradaRows);
 const d=dashData;
 $('dashMetrics').innerHTML=metric('Carteiras locais',d.records.length,'Palpites e apostas declaradas')+metric('Resultados disponíveis',d.completed,'Alvo encontrado na base')+metric('Aguardando',d.pending,'Resultado ainda ausente')+metric('Registros anteriores',d.pre,'Data anterior ao dia do sorteio');
 $('dashHits').innerHTML='<div class="expert-result-grid">'+d.thresholds.map((n,i)=>exCard([4,5,6][i]+' ou mais',intFmt(n),'Carteiras com pelo menos um jogo')).join('')+'</div><p class="hint">Inclui registros retrospectivos. Não comprova performance de previsão nem premiação.</p>';
 const latest=fullRows.at(-1),special=viradaRows.at(-1);$('dashBase').innerHTML='<div class="expert-line"><span class="expert-badge">'+fullRows.length+' concursos</span><span class="expert-badge">'+viradaRows.length+' edições especiais</span></div><p>Último geral: <strong>'+(latest?latest.contest+' · '+dateFmt(latest.date):'—')+'</strong></p>'+(latest?'<div class="balls">'+balls(latest.nums)+'</div>':'')+'<p class="hint">Virada mais recente: '+special.year+' · concurso '+special.contest+'. A atualização regular não identifica a edição especial automaticamente.</p>';
 const f=$('dashFilter').value,arr=d.records.filter(r=>f==='all'||f==='pending'&&!r.result||f==='completed'&&r.result||f==='pre'&&r.pre||f==='declared'&&r.confirmed);
 $('dashTable').innerHTML=arr.length?'<div class="tablewrap"><table><thead><tr><th>Carteira / alvo</th><th>Método</th><th>Combinações nominais</th><th>Melhor jogo</th><th>Classificação</th><th></th></tr></thead><tbody>'+arr.map(r=>'<tr><td><strong>'+esc(r.name)+'</strong><div class="hint">'+(r.kind==='virada'?'Virada ':'Concurso ')+r.target+'</div></td><td>'+esc(r.method)+'</td><td>'+intFmt(r.nominal)+'</td><td>'+ (r.best===null?'—':r.best+'/6')+'</td><td><span class="expert-badge '+(r.result&&!r.pre?'warning':'')+'">'+(r.result?r.pre?'Data anterior':'Retrospectivo / mesmo dia':'Pendente')+'</span><div class="hint">'+(r.confirmed?'Aposta declarada':'Simulação')+'</div></td><td><button class="btn secondary" data-dash-open="'+r.id+'">Abrir</button></td></tr>').join('')+'</tbody></table></div>':'<div class="empty">Nenhuma carteira neste filtro. Salve seus jogos em Meus palpites.</div>';
 document.querySelectorAll('[data-dash-open]').forEach(b=>b.onclick=()=>{setPage('mygames');showRecord(b.dataset.dashOpen)})
}
$('dashFilter').onchange=renderDashboard;
$('dashHistory').onclick=()=>setPage('history');
$('dashPrint').onclick=$('groupPrint').onclick=()=>window.print();
$('dashExport').onclick=()=>{renderDashboard();exCSV('desempenho_megasena.csv',['nome','tipo','alvo','metodo','combinacoes_nominais','maximo','resultado_disponivel','data_anterior','declarada'],dashData.records.map(r=>[r.name,r.kind,r.target,r.method,r.nominal,r.best??'',Boolean(r.result),r.pre,r.confirmed]))};
// Official public read-only endpoint, no credentials, no external betting.
const CAIXA='https://servicebus2.caixa.gov.br/portaldeloterias/api/megasena';
async function official(n=null){
 const ctl=new AbortController(),timer=setTimeout(()=>ctl.abort(),12000);
 try{const res=await fetch(CAIXA+(n===null?'':'/'+n),{signal:ctl.signal,credentials:'omit',referrerPolicy:'no-referrer',cache:'no-store'});if(!res.ok)throw Error('CAIXA retornou HTTP '+res.status);const j=await res.json(),contest=Number(j.numero),nums=(j.listaDezenas||[]).map(Number).sort((a,b)=>a-b),parts=String(j.dataApuracao||'').split('/'),date=parts.length===3?parts.reverse().join('-'):'',today=new Date().toISOString().slice(0,10);
  if(j.tipoJogo!=='MEGA_SENA'||!Number.isInteger(contest)||contest<1||(n!==null&&contest!==n)||!Lab.valid(nums)||!/^\d{4}-\d{2}-\d{2}$/.test(date)||isNaN(Date.parse(date))||new Date(date).toISOString().slice(0,10)!==date||date>today)throw Error('Resposta histórica inválida.');
  const rates=[3,2,1].map(k=>{const x=j.listaRateioPremio?.find(a=>Number(a.faixa)===k),v=x?.valorPremio;return typeof v==='number'&&Number.isFinite(v)&&v>=0?Math.round(v*100):null});
  return {contest,date,year:Number(date.slice(0,4)),nums,rates,special:Number(j.indicadorConcursoEspecial)}
 }finally{clearTimeout(timer)}
}
const sameOfficial=(r,s)=>r.contest===s.contest&&r.date===s.date&&Lab.key(r.nums)===Lab.key(s.nums);
$('dashUpdate').onclick=async()=>{
 $('dashUpdate').disabled=true;status5('dashUpdateStatus','Consultando o resultado oficial mais recente...');
 try{
  const i=Lab4.integrity(fullRows,viradaRows);if(!i.complete||i.mismatches.length)throw Error('A base geral é parcial ou divergente. Importe a planilha oficial antes de atualizar.');
  const last=fullRows.at(-1),latest=await official();if(latest.contest<last.contest)throw Error('Resposta mais antiga que a cópia local.');
  if(latest.contest-last.contest>30)throw Error('Mais de 30 concursos pendentes. Utilize a planilha oficial ou a atualização GitHub.');
  const confirm=latest.contest===last.contest?latest:await official(last.contest);if(!sameOfficial(last,confirm))throw Error('Último resultado local diverge da CAIXA.');
  if(latest.contest===last.contest){status5('dashUpdateStatus','Base atualizada até o último concurso retornado pela CAIXA: '+latest.contest+' · '+dateFmt(latest.date)+'.');return}
  const additions=[];for(let n=last.contest+1;n<=latest.contest;n++){const r=n===latest.contest?latest:await official(n);if(r.date<(additions.at(-1)||last).date)throw Error('Datas fora de sequência.');additions.push(r);status5('dashUpdateStatus','Validando concurso '+n+' de '+latest.contest+'...')}
  const next=[...fullRows,...additions.map(({contest,date,year,nums})=>({contest,date,year,nums}))],verified=Lab4.integrity(next,viradaRows);if(!verified.complete||verified.mismatches.length)throw Error('Integridade não aprovada.');
  if(fullRows.at(-1).contest!==last.contest)throw Error('A base foi alterada durante a consulta. Tente novamente.');
  fullRows=next;if(activeBase==='all'){rows=fullRows;render();clearGenerated()}else{renderOverviewDraws()}
  $('exportAll').disabled=false;status5('allStatus',next.length+' concursos · atualização oficial até '+dateFmt(latest.date));const saved=await proSaveBase();renderDashboard();status5('dashUpdateStatus',additions.length+' novo(s) concurso(s) incorporado(s); '+(saved?'salvos no navegador.':'somente nesta sessão; exporte a base.')+' Confirme e importe a Virada separadamente quando necessário.')
 }catch(e){status5('dashUpdateStatus','Consulta não concluída: '+e.message+'. A base anterior foi preservada. Use importação oficial ou GitHub Actions.')}finally{$('dashUpdate').disabled=false}
};
function setExact(g,label){
 if(!Lab5.safeGames(g)){status5('exactStatus','Nenhuma carteira válida.');return}exactToken++;exactGames=g.map(a=>[...a]);exactLabel=label;exactResult=null;exactComparison=null;status5('exactSource',label+' · '+g.length+' jogos · '+g.reduce((n,a)=>n+Lab.comb(a.length,6),0).toLocaleString('pt-BR')+' combinações nominais.');$('exactOutput').innerHTML='';$('exactProgress').hidden=true;$('exactRun').disabled=false;$('exactCompare').disabled=false;$('exactCancel').disabled=true;$('exactExport').disabled=true;status5('exactStatus','Carteira carregada.')
}
$('exactCurrent').onclick=()=>setExact(games,'Carteira gerada');
$('exactSaved').onchange=()=>{const r=records.find(x=>x.id===$('exactSaved').value);if(r)setExact(r.games,r.name+' — '+recordTitle(r))};
$('exactRun').onclick=()=>{
 const token=++exactToken;exactResult=null;exactComparison=null;$('exactExport').disabled=true;
 try{
  const job=Lab6.exactPortfolio(exactGames);status5('exactSource',exactLabel+' · '+exactGames.length+' jogos · '+intFmt(exactGames.reduce((n,a)=>n+Lab.comb(a.length,6),0))+' combinações nominais.');$('exactRun').disabled=true;$('exactCompare').disabled=true;$('exactCancel').disabled=false;$('exactProgress').hidden=false;$('exactProgress').value=0;$('exactOutput').innerHTML='';
  const tick=()=>{if(token!==exactToken)return;try{const p=job.step(3);$('exactProgress').value=p.done/p.total*100;status5('exactStatus',intFmt(p.done)+' / '+intFmt(p.total)+' resultados examinados');if(!p.complete){setTimeout(tick,0);return}exactResult=job.result();$('exactRun').disabled=false;$('exactCompare').disabled=false;$('exactCancel').disabled=true;$('exactExport').disabled=false;renderExact()}catch(e){status5('exactStatus',e.message);$('exactRun').disabled=false;$('exactCancel').disabled=true}};
  setTimeout(tick,0)
 }catch(e){status5('exactStatus',e.message)}
};
$('exactCancel').onclick=()=>{exactToken++;$('exactRun').disabled=false;$('exactCompare').disabled=false;$('exactCancel').disabled=true;$('exactProgress').hidden=true;status5('exactStatus','Auditoria cancelada. Nenhum resultado parcial.');$('exactOutput').innerHTML=''};
$('exactCompare').onclick=()=>{
 const source=evoResult?{baseline:evoResult.baseline,games:evoResult.games,label:'Busca evolutiva'}:optimization?{baseline:optimization.baseline,games:optimization.games,label:'Busca gulosa'}:null;
 if(!source){status5('exactStatus','Execute primeiro uma otimização gulosa ou evolutiva.');return}
 const token=++exactToken;exactResult=null;exactComparison=null;$('exactExport').disabled=true;$('exactOutput').innerHTML='';
 try{
  const portfolios=[source.baseline,source.games],jobs=portfolios.map(g=>Lab6.exactPortfolio(g)),results=[];let phase=0;
  $('exactRun').disabled=$('exactCompare').disabled=true;$('exactCancel').disabled=false;$('exactProgress').hidden=false;$('exactProgress').value=0;status5('exactSource',source.label+' · referência e selecionada · '+portfolios[0].length+' jogos cada.');
  const tick=()=>{if(token!==exactToken)return;try{const p=jobs[phase].step(3);$('exactProgress').value=(phase+p.done/p.total)*50;status5('exactStatus',(phase===0?'Referência':'Selecionada')+' · '+intFmt(p.done)+' / '+intFmt(p.total)+' resultados');if(!p.complete){setTimeout(tick,0);return}results.push(jobs[phase].result());phase++;if(phase<2){setTimeout(tick,0);return}
   exactComparison={label:source.label,before:results[0],after:results[1]};$('exactRun').disabled=$('exactCompare').disabled=false;$('exactCancel').disabled=true;$('exactExport').disabled=false;renderExactCompare()
  }catch(e){status5('exactStatus',e.message);$('exactRun').disabled=$('exactCompare').disabled=false;$('exactCancel').disabled=true}};
  setTimeout(tick,0)
 }catch(e){status5('exactStatus',e.message);$('exactRun').disabled=$('exactCompare').disabled=false;$('exactCancel').disabled=true}
};
function renderExactCompare(){
 const x=exactComparison,b=x.before,a=x.after,labels=[['quadra','Quadra ou melhor'],['quina','Quina ou melhor'],['sena','Sena']];
 $('exactOutput').innerHTML='<div class="tablewrap"><table><thead><tr><th>Evento</th><th>Referência</th><th>Selecionada</th><th>Diferença (p.p.)</th><th>Resultados adicionais</th></tr></thead><tbody>'+labels.map(([k,n])=>{const d=(a.probability[k]-b.probability[k])*100,delta=a.counts[k]-b.counts[k];return '<tr><td>'+n+'</td><td>'+percent(b.probability[k],9)+'</td><td><strong>'+percent(a.probability[k],9)+'</strong></td><td>'+(d>0?'+':'')+d.toLocaleString('pt-BR',{maximumFractionDigits:9})+'</td><td>'+(delta>0?'+':'')+intFmt(delta)+'</td></tr>'}).join('')+'</tbody></table></div><div class="expert-note">A comparação mede a chance matemática de pelo menos um jogo alcançar cada faixa, sem somar eventos sobrepostos. O custo nominal é igual; não há garantia de melhoria simultânea em todas as faixas. O objetivo da busca pode privilegiar a sena ou grupos de 4/5.</div>'
}
function renderExact(){
 const d=exactResult,labels=[['quadra','Quadra ou melhor'],['quina','Quina ou melhor'],['sena','Sena']];
 $('exactOutput').innerHTML='<div class="expert-result-grid">'+labels.map(([k,name])=>exCard(name,percent(d.probability[k],9),d.counts[k]?'1 em '+intFmt(Math.round(1/d.probability[k]))+' · '+intFmt(d.counts[k])+' resultados':'Nenhum resultado coberto')).join('')+'</div><h3>Melhor resultado de cada sorteio</h3><div class="tablewrap"><table><thead><tr><th>Melhor acerto na carteira</th><th>Resultados distintos</th><th>Probabilidade exata</th></tr></thead><tbody>'+[['below4','Até 3'],['quadra','4'],['quina','5'],['sena','6']].map(([k,n])=>'<tr><td>'+n+'</td><td>'+intFmt(d.best[k])+'</td><td>'+percent(d.best[k]/d.total,9)+'</td></tr>').join('')+'</tbody></table></div><div class="expert-note">Cada sorteio é contado uma única vez, mesmo quando vários jogos acertam. Eventos “ou melhor” se incluem uns nos outros. Até 3 significa ausência de quadra ou melhor. Resultado matemático sob hipótese de sorteio uniforme, não previsão.</div>'
}
$('exactExport').onclick=()=>{if(exactComparison){const x=exactComparison;exCSV('comparacao_probabilidades_exatas.csv',['objetivo','evento','referencia','selecionada','diferenca','resultados_a_mais'],['quadra','quina','sena'].map(k=>[x.label,k,x.before.probability[k],x.after.probability[k],x.after.probability[k]-x.before.probability[k],x.after.counts[k]-x.before.counts[k]]));return}if(exactResult){const d=exactResult;exCSV('probabilidade_exata.csv',['carteira','evento','resultados','universo','probabilidade'],[['Quadra ou mais',d.counts.quadra],['Quina ou mais',d.counts.quina],['Sena',d.counts.sena]].map(([a,b])=>[exactLabel,a,b,d.total,b/d.total]))}};
$('evoSettings').onclick=()=>setPage('generator');
$('evoRun').onclick=()=>{
 const token=++evoToken;evoResult=null;$('evoApply').disabled=$('evoExport').disabled=true;
 try{
  const cfg=generatorSettings(),base=activeBase,period=$('window').value,objective=$('evoObjective').value,seed=Number($('evoSeed').value),generations=Number($('evoGen').value),population=Number($('evoPop').value),job=Lab6.evolutionary(cfg.r,{...cfg.options,objective,seed,generations,population});
  $('evoRun').disabled=true;$('evoCancel').disabled=false;$('evoProgress').hidden=false;$('evoProgress').value=0;$('evoOutput').innerHTML='';
  const tick=()=>{if(token!==evoToken)return;try{const p=job.step();$('evoProgress').value=p.done/p.total*100;status5('evoStatus','Geração '+p.done+' / '+p.total+' · '+intFmt(p.evals)+' carteiras avaliadas');if(!p.complete){setTimeout(tick,0);return}evoResult={...job.result(),cfg,base,period};$('evoRun').disabled=false;$('evoCancel').disabled=true;$('evoApply').disabled=$('evoExport').disabled=false;renderEvolution()}catch(e){status5('evoStatus',e.message);$('evoRun').disabled=false;$('evoCancel').disabled=true}};
  setTimeout(tick,0)
 }catch(e){status5('evoStatus',e.message)}
};
$('evoCancel').onclick=()=>{evoToken++;$('evoRun').disabled=false;$('evoCancel').disabled=true;$('evoProgress').hidden=true;status5('evoStatus','Busca cancelada. Nenhum resultado parcial.')};
function renderEvolution(){
 const x=evoResult,b=x.before,a=x.after,row=(label,one,two)=>'<tr><td>'+label+'</td><td>'+one+'</td><td><strong>'+two+'</strong></td></tr>';
 $('evoOutput').innerHTML='<div class="expert-result-grid">'+exCard('Carteiras avaliadas',intFmt(x.evals),'Semente '+x.seed)+exCard('Combinações únicas de 6',intFmt(a.c6),'Referência '+intFmt(b.c6))+exCard('Custo de referência',money(a.total*x.cfg.price),'Igual nas duas carteiras')+'</div><div class="tablewrap"><table><thead><tr><th>Indicador</th><th>Referência</th><th>Melhor carteira</th></tr></thead><tbody>'+row('Grupos de 4',intFmt(b.c4),intFmt(a.c4))+row('Grupos de 5',intFmt(b.c5),intFmt(a.c5))+row('Combinações de 6',intFmt(b.c6),intFmt(a.c6))+row('Combinações duplicadas',intFmt(b.repeated),intFmt(a.repeated))+row('Sobreposição média',pct(b.meanOverlap),pct(a.meanOverlap))+row('Sena exata',percent(b.exactSena,9),percent(a.exactSena,9))+'</tbody></table></div><p class="hint">Objetivo '+esc(Lab5.objectives[x.objective])+' · '+x.count+' jogos de '+x.size+' dezenas · a melhor carteira inclui a referência como candidata. Audite quadra e quina no módulo de probabilidade exata.</p>'
}
$('evoApply').onclick=()=>{
 const e=evoResult;if(!e)return;
 // Prevent applying a stale context if history changed during experiment.
 const now=chosen();if(activeBase!==e.base||$('window').value!==e.period||now.length!==e.cfg.r.length||now.at(-1).contest!==e.cfg.r.at(-1).contest||Lab.key(now.at(-1).nums)!==Lab.key(e.cfg.r.at(-1).nums)){status5('evoStatus','A base foi alterada. Reexecute a busca.');return}
 resetOptimization();$('gameSize').value=e.size;$('count').value=e.count;$('mode').value=e.cfg.mode;$('unitPrice').value=e.cfg.price;for(const [id,key] of [['evenFilter','even'],['bandFilter','bands'],['excludeFilter','exclude'],['observedOnly','observedOnly']])$(id).checked=!!e.cfg.options[key];$('maxLast').value=e.cfg.options.maxLast;renderSizeSummary();renderPoolPreview();displayGames(e.games,e.cfg,true,{kind:"evolutionary",objective:e.objective,seed:e.seed,generations:e.generations,population:e.population,evals:e.evals,before:e.before,after:e.after});criteriaChanged();gameContext.evolutionary={objective:e.objective,seed:e.seed};$('gameSummary').textContent+=' · busca evolutiva (semente '+e.seed+')';setPage('generator')
};
$('evoExport').onclick=()=>{if(evoResult)exCSV('evolucao_carteira.csv',['geracao','grupos_4','grupos_5','combinacoes_6'],evoResult.history.map(x=>[x.generation,x.c4,x.c5,x.c6]))};
const modelName={uniform:'Uniforme (referência)',bayes:'Bayes · frequência',recent:'Bayes · recente',conditional:'Condicional suavizada',logistic:'Logística regularizada'};
$('mlRun').onclick=()=>{
 const token=++mlToken,source=chosen().map(r=>({...r,nums:[...r.nums]})),maxRows=Number($('mlWindow').value);if(source.length<150){status5('mlStatus','Amostra insuficiente: selecione Todos os concursos e um período de pelo menos 150 registros.');return}
 $('mlRun').disabled=true;$('mlCancel').disabled=false;$('mlExport').disabled=true;$('mlOutput').innerHTML='';$('mlNumbers').innerHTML='';mlResult=null;status5('mlStatus','Treinando modelos sem usar o bloco de teste...');
 const finish=(out,error)=>{if(token!==mlToken)return;if(mlWorker){mlWorker.terminate();mlWorker=null}$('mlRun').disabled=false;$('mlCancel').disabled=true;if(error){status5('mlStatus',error);return}mlResult=out;$('mlExport').disabled=false;renderML()};
 try{
  const script=['engineSource','professionalSource','expertSource'].map(id=>$(id).textContent).join('\n')+'\nself.onmessage=e=>{try{self.postMessage({result:Lab6.intelligence(e.data.rows,e.data.options)})}catch(err){self.postMessage({error:err.message})}};';
  const url=URL.createObjectURL(new Blob([script],{type:'text/javascript'}));mlWorker=new Worker(url);URL.revokeObjectURL(url);mlWorker.onmessage=e=>finish(e.data.result,e.data.error);mlWorker.onerror=()=>finish(null,'O navegador não conseguiu executar o laboratório. Tente um navegador atualizado.');mlWorker.postMessage({rows:source,options:{maxRows}})
 }catch(e){setTimeout(()=>{if(token!==mlToken)return;try{finish(Lab6.intelligence(source,{maxRows}))}catch(e){finish(null,e.message)}},20)}
};
$('mlCancel').onclick=()=>{mlToken++;if(mlWorker){mlWorker.terminate();mlWorker=null}$('mlRun').disabled=false;$('mlCancel').disabled=true;status5('mlStatus','Experimento cancelado.')};
function renderML(){
 const d=mlResult,u=d.models.find(x=>x.mode==='uniform'),better=d.models.filter(x=>x.mode!=='uniform'&&x.brier<u.brier).length;
 status5('mlStatus',better?better+' modelo(s) tiveram Brier menor que a referência neste bloco. Diferença histórica não prova capacidade de previsão.':'Nenhum modelo obteve Brier menor que o uniforme no bloco de teste.');
 $('mlOutput').innerHTML='<div class="expert-result-grid">'+exCard('Treinamento',intFmt(d.train),'Concursos '+d.trainRange.join('–'))+exCard('Validação',intFmt(d.validation),'Concursos '+d.validationRange.join('–'))+exCard('Teste reservado',intFmt(d.test),'Concursos '+d.testRange.join('–'))+'</div><div class="tablewrap"><table><thead><tr><th>Modelo</th><th>Brier ↓</th><th>Log loss ↓</th><th>Diferença Brier vs. uniforme</th><th>Acertos médios top 6</th></tr></thead><tbody>'+d.models.map(m=>'<tr><td><strong>'+esc(modelName[m.mode])+'</strong></td><td>'+m.brier.toFixed(7)+'</td><td>'+m.logloss.toFixed(7)+'</td><td>'+((m.brier-u.brier>=0?'+':'')+(m.brier-u.brier).toFixed(7))+'</td><td>'+m.meanTop6.toFixed(3)+'</td></tr>').join('')+'</tbody></table></div><p class="hint">Lambda selecionado apenas na validação: '+d.lambda+'. Brier e log loss menores são melhores; não representam ganho financeiro. Repetir vários experimentos e escolher o melhor pelo teste torna a análise exploratória.</p>';
 $('mlNumbers').className='expert-num';$('mlNumbers').innerHTML=d.next.map((p,i)=>'<div class="'+(p>.1?'high':'')+'"><strong>'+fmt(i+1)+'</strong><small>'+percent(p,2)+'</small></div>').join('')
}
$('mlExport').onclick=()=>{if(mlResult)exCSV('validacao_modelos.csv',['modelo','brier','log_loss','media_top6','n_teste','primeiro_teste','ultimo_teste','lambda_logistica'],mlResult.models.map(m=>[modelName[m.mode],m.brier,m.logloss,m.meanTop6,m.n,...mlResult.testRange,mlResult.lambda]))};
function validLedger(meta,r){
 if(!meta||typeof meta!=='object'||!Array.isArray(meta.paid)||!Array.isArray(meta.rates)||meta.paid.length!==r.group.length||meta.rates.length!==3||meta.paid.some(v=>!Number.isSafeInteger(v)||v<0||v>1e12)||meta.rates.some(v=>v!==null&&(!Number.isSafeInteger(v)||v<0||v>1e14)))throw Error('Registro de cotas/rateio inválido.');
 return {paid:[...meta.paid],rates:[...meta.rates],source:['manual','caixa','none'].includes(meta.source)?meta.source:'manual'}
}
async function removeExpertLedger(id){if(Object.prototype.hasOwnProperty.call(expertLedger,id)){delete expertLedger[id];try{await dbSet('expertLedger',expertLedger)}catch(_){}}}
const blankLedger=r=>({paid:r.group.map(()=>0),rates:[null,null,null],source:'none'});
function ledgerMeta(r){return expertLedger[r.id]||blankLedger(r)}
async function saveLedgerLocal(r,meta){expertLedger[r.id]=validLedger(meta,r);try{await dbSet('expertLedger',expertLedger);return true}catch(_){return false}}
const cents=v=>{if(v===''||v===undefined||v===null)return null;const n=Number(v);if(!Number.isFinite(n)||n<0||n>1e12)throw Error('Informe valor monetário válido.');return Math.round(n*100)};
const amt=c=>c===null?'—':money(c/100);
$('groupGoto').onclick=()=>setPage('mygames');
$('groupRestore').onclick=()=>{setPage('mygames');$('restoreFile').click()};
$('groupRecord').onchange=()=>{renderLedger();updateGroupButtons();status5('groupStatus','')};
function renderLedger(){
 const r=records.find(x=>x.id===$('groupRecord').value);updateGroupButtons();
 if(!r){$('groupLedger').innerHTML='<div class="empty">'+(records.length?'Selecione uma carteira acima.':'Você ainda não tem carteiras neste navegador. Use Meus palpites, restaure um backup da versão anterior ou carregue suas carteiras na nuvem.')+'</div>';return}
 if(!r.group.length){
  $('groupLedger').innerHTML='<div class="subcard"><h3>'+esc(r.name)+'</h3><p class="hint">'+esc(recordTitle(r))+' · '+r.games.length+' jogos · sem participantes cadastrados</p><div class="field"><label for="groupNewParticipants">Participantes e cotas (Nome;cotas, um por linha)</label><textarea id="groupNewParticipants" rows="4" placeholder="Participante A;2&#10;Participante B;1"></textarea></div><p class="hint">Será criada uma nova carteira de bolão com os mesmos jogos. A original permanece intacta.</p><div class="controls"><button class="btn" id="groupCreateFrom">Criar bolão desta carteira</button><button class="btn secondary" id="groupOpenOriginal">Abrir carteira original</button></div></div>';
  $('groupOpenOriginal').onclick=()=>{setPage('mygames');showRecord(r.id)};
  $('groupCreateFrom').onclick=async()=>{try{const group=parseParticipants($('groupNewParticipants').value);if(!group.length)throw Error('Informe pelo menos um participante com cotas.');const newRecord=Lab5.makeRecord({...r,name:(r.name.slice(0,91)+' · bolão'),group,confirmed:false});records=[newRecord,...records];const ok=await persistRecords();renderSaved();$('groupRecord').value=newRecord.id;renderLedger();status5('groupStatus',ok?'Bolão criado e salvo. A carteira original foi preservada.':'Bolão criado nesta sessão. Exporte o backup.')}catch(e){status5('groupStatus',e.message)}};
  return;
 }
 try{
  const meta=ledgerMeta(r),res=Lab5.targetResult(r,fullRows,viradaRows),l=Lab6.ledger(r,res,meta.paid,meta.rates);
  $('groupLedger').innerHTML='<div class="expert-result-grid">'+exCard('Custo nominal de referência',amt(l.costCents),'Não é cobrança oficial')+exCard('Contribuições declaradas',amt(l.paid),'Controle manual')+exCard('Prêmios potenciais',amt(l.payout),res?(l.payout===null?'Informe o rateio por faixa':'Valor teórico bruto'):'Resultado pendente')+'</div><h3>'+esc(r.name)+' · '+esc(recordTitle(r))+'</h3><div class="hint">'+(res?'Concurso '+res.contest+' · '+dateFmt(res.date)+' · '+l.counts.map((c,i)=>['quadras','quinas','senas'][i]+': '+intFmt(c)).join(' · '):'Resultado do alvo não disponível na base.')+'</div><div class="tablewrap expert-table"><table><thead><tr><th>Participante</th><th>Cotas</th><th>Referência</th><th>Valor declarado (R$)</th><th>Saldo de referência</th><th>Rateio bruto potencial</th></tr></thead><tbody>'+l.rows.map((p,i)=>'<tr><td><strong>'+esc(p.name)+'</strong></td><td>'+p.shares+'</td><td>'+amt(p.cost)+'</td><td><input type="number" min="0" step=".01" data-paid="'+i+'" value="'+(p.paid/100).toFixed(2)+'" aria-label="Contribuição declarada de '+esc(p.name)+'"></td><td>'+amt(p.balance)+'</td><td>'+amt(p.payout)+'</td></tr>').join('')+'</tbody></table></div><h3 style="margin-top:14px">Rateio por combinação simples premiada</h3><p class="hint">Use valores oficiais e confirme a faixa e o concurso. O cálculo divide centavos proporcionalmente às cotas, mas não comprova aposta ou pagamento. O rateio efetivo mudaria se outras apostas ganhadoras fossem registradas.</p><div class="controls">'+['Quadra','Quina','Sena'].map((p,i)=>'<div class="field expert-field"><label for="groupRate'+i+'">'+p+' (R$)</label><input id="groupRate'+i+'" type="number" step=".01" min="0" placeholder="Não informado" value="'+(meta.rates[i]===null?'':(meta.rates[i]/100).toFixed(2))+'"></div>').join('')+'<button class="btn secondary" id="groupRateOfficial" '+(res?'':'disabled')+'>Consultar rateio oficial</button></div><div class="hint">Origem dos valores: '+(meta.source==='caixa'?'CAIXA · consulta validada':meta.source==='manual'?'informação manual':'não informado')+'</div><div class="controls"><button class="btn" id="groupSaveLedger">Gravar controles locais</button><button class="btn secondary" id="groupCSV">Exportar CSV</button></div>';
  const readInputs=()=>({paid:Array.from(document.querySelectorAll('[data-paid]')).map(i=>cents(i.value)??0),rates:[0,1,2].map(i=>cents($('groupRate'+i).value))});
  $('groupSaveLedger').onclick=async()=>{try{const v=readInputs(),source=JSON.stringify(v.rates)===JSON.stringify(meta.rates)?meta.source:'manual';const ok=await saveLedgerLocal(r,{...v,source});renderLedger();status5('groupStatus',ok?'Controle salvo localmente.':'Controle nesta sessão; faça backup JSON.')}catch(e){status5('groupStatus',e.message)}};
  $('groupRateOfficial').onclick=async()=>{if(!res)return;$('groupRateOfficial').disabled=true;try{const saved=readInputs(),j=await official(res.contest);if(!sameOfficial(res,j))throw Error('O resultado da base diverge dos dados oficiais.');if(j.rates.some(v=>v===null))throw Error('Rateio oficial completo indisponível.');if($('groupRecord').value!==r.id)throw Error('A carteira selecionada mudou.');const ok=await saveLedgerLocal(r,{paid:saved.paid,rates:j.rates,source:'caixa'});renderLedger();status5('groupStatus','Rateio oficial validado para o concurso '+res.contest+(ok?'. Dados salvos.':'. Dados apenas nesta sessão.'))}catch(e){status5('groupStatus','Consulta recusada: '+e.message);renderLedger()}};
  $('groupCSV').onclick=()=>{try{const v=readInputs(),calc=Lab6.ledger(r,res,v.paid,v.rates);exCSV('controle_bolao.csv',['participante','cotas','referencia_R$','declarado_R$','saldo_referencia_R$','rateio_bruto_potencial_R$'],calc.rows.map(x=>[x.name,x.shares,(x.cost/100).toFixed(2),(x.paid/100).toFixed(2),(x.balance/100).toFixed(2),x.payout===null?'':(x.payout/100).toFixed(2)]))}catch(e){status5('groupStatus',e.message)}}
 }catch(e){msg($('groupLedger'),e.message)}
}
$('backupBtn').onclick=()=>downloadJSON('megasena_lab_backup_v6.json',{schema:1,created:new Date().toISOString(),records,ledger:expertLedger});
$('restoreFile').onchange=async()=>{
 const f=$('restoreFile').files[0];if(!f)return;
 try{
  if(f.size>15*1024*1024)throw Error('Backup excede 15 MB.');
  const obj=JSON.parse(await f.text());if(obj.schema!==1||!Array.isArray(obj.records)||obj.records.length>1000)throw Error('Formato de backup inválido.');
  const incoming=obj.records.map(Lab5.normalizeRecord),metas={};
  if(obj.ledger!==undefined){if(!obj.ledger||typeof obj.ledger!=='object'||Array.isArray(obj.ledger))throw Error('Controles de bolão inválidos.');for(const r of incoming)if(Object.prototype.hasOwnProperty.call(obj.ledger,r.id))metas[r.id]=validLedger(obj.ledger[r.id],r)}
  const before=new Map(records.map(r=>[r.id,JSON.stringify(r)])),m=mergeRecords(incoming);let ledgers=0,ledgerConflicts=0;
  for(const r of incoming){if(!metas[r.id])continue;if(before.has(r.id)&&before.get(r.id)!==JSON.stringify(r)){ledgerConflicts++;continue}if(expertLedger[r.id]){if(JSON.stringify(expertLedger[r.id])!==JSON.stringify(metas[r.id]))ledgerConflicts++;continue}expertLedger[r.id]=metas[r.id];ledgers++}
  const ok=await persistRecords();let savedLedger=true;try{await dbSet('expertLedger',expertLedger)}catch(_){savedLedger=false}renderSaved();status5('saveStatus',m.added+' carteiras e '+ledgers+' controles restaurados; '+(m.conflicts+ledgerConflicts)+' conflitos mantidos localmente.'+(!ok||!savedLedger?' Faça backup; armazenamento indisponível.':''))
 }catch(e){status5('saveStatus','Backup recusado: '+e.message)}finally{$('restoreFile').value=''}
};
// Shared group snapshots. All authorization is on Supabase RLS, not UI checks.
const isUUID=x=>typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(x);
function refreshExpertAuth(){
 const on=!!cloudSession;if(!$('groupsUser'))return;
 $('groupsRefresh').disabled=!on;updateGroupButtons();
 if(on){$('groupsUser').textContent='Identificador da sua conta (compartilhe somente com o proprietário para obter acesso): '+cloudSession.user.id}
 else{$('groupsUser').textContent=cloudConfig?'Entre com sua conta para consultar os grupos. Nenhum dado privado é enviado sem ação explícita.':'Banco online ainda não configurado. Você pode gerenciar bolões localmente sem login.';cloudGroups=[];$('groupsCloudList').innerHTML='';$('groupsCloudDetail').innerHTML=''}
}
$('groupsConfig').onclick=goCloudLogin;
async function listGroups(){
 const xs=await cloudRequest('/rest/v1/lab6_groups?select=id,owner_id,payload,created_at&order=created_at.desc&limit=200');
 if(!Array.isArray(xs))throw Error('Resposta de grupos inválida.');
 return xs.map(x=>{if(!isUUID(x.id)||!isUUID(x.owner_id))throw Error('Identificação inválida.');return {...x,payload:Lab5.normalizeRecord(x.payload)}})
}
async function refreshGroups(){
 if(!cloudSession){status5('groupsCloudStatus','Entre primeiro.');return}
 const user=cloudSession.user.id;
 try{const arr=await listGroups();if(cloudSession?.user.id!==user)return;cloudGroups=arr;
  $('groupsCloudList').innerHTML=arr.length?arr.map(g=>'<div class="pro-card"><div class="card-head"><div><strong>'+esc(g.payload.name)+'</strong><div class="hint">'+esc(recordTitle(g.payload))+' · '+g.payload.games.length+' jogos · '+(g.owner_id===user?'Proprietário':'Membro — leitura')+'</div></div><button class="btn secondary" data-shared-group="'+g.id+'">Abrir grupo</button></div></div>').join(''):'<div class="empty">Nenhum grupo disponível para sua conta.</div>';
  document.querySelectorAll('[data-shared-group]').forEach(b=>b.onclick=()=>showShared(b.dataset.sharedGroup));status5('groupsCloudStatus',arr.length+' grupos acessíveis'+(arr.length===200?' (limite da consulta)':'')+'.')
 }catch(e){status5('groupsCloudStatus',e.message+' Verifique se a migração 6.0 foi aplicada.')}
}
$('groupsRefresh').onclick=()=>refreshGroups();
$('groupsPublish').onclick=async()=>{
 const r=records.find(x=>x.id===$('groupRecord').value);
 if(!cloudSession||!r?.group.length){status5('groupsCloudStatus','Entre e selecione uma carteira com cotas.');return}
 if(!confirm('Publicar uma cópia de jogos, nome e apelidos/cotas desta carteira no Supabase? Somente a sua conta e membros que você autorizar poderão consultá-la. Os valores declarados de contribuição não serão enviados.'))return;
 try{const id=Lab5.makeRecord({...r}).id;await cloudRequest('/rest/v1/lab6_groups','POST',{id,owner_id:cloudSession.user.id,payload:r});await refreshGroups();status5('groupsCloudStatus','Snapshot publicado. Abra o grupo para autorizar membros.')}catch(e){status5('groupsCloudStatus',e.message)}
};
async function showShared(id){
 const g=cloudGroups.find(x=>x.id===id);if(!g||!cloudSession)return;
 const user=cloudSession.user.id,owner=user===g.owner_id,r=g.payload,res=Lab5.targetResult(r,fullRows,viradaRows);
 let html='<div class="expert-members"><h3>'+esc(r.name)+' — '+esc(recordTitle(r))+'</h3><p class="hint">Snapshot compartilhado; a carteira local não é alterada. '+(res?'Resultado disponível · concurso '+res.contest:'Resultado ainda ausente')+'</p><div class="tablewrap"><table><thead><tr><th>Jogo</th><th>Dezenas</th><th>Acertos</th></tr></thead><tbody>'+r.games.map((a,i)=>{const common=res?a.filter(n=>res.nums.includes(n)):[];return '<tr><td>'+(i+1)+'</td><td><div class="balls">'+balls(a,common)+'</div></td><td>'+(res?common.length+'/6':'—')+'</td></tr>'}).join('')+'</tbody></table></div><h3 style="margin-top:12px">Cotas</h3><div class="tablewrap"><table><thead><tr><th>Participante</th><th>Cotas</th></tr></thead><tbody>'+r.group.map(p=>'<tr><td>'+esc(p.name)+'</td><td>'+p.shares+'</td></tr>').join('')+'</tbody></table></div>';
 if(owner)html+='<h3 style="margin-top:12px">Autorizar acesso</h3><p class="hint">Solicite o identificador da conta autenticada ao participante. A autorização é independente das cotas declaradas.</p><div class="expert-line"><input id="memberId" type="text" placeholder="UUID da conta"><button class="btn" id="memberAdd">Autorizar leitura</button><button class="btn secondary" id="groupDeleteCloud">Excluir grupo</button></div><div id="memberList" style="margin-top:10px"></div>';
 else html+='<button class="btn secondary" id="groupLeave">Remover meu acesso</button>';
 $('groupsCloudDetail').innerHTML=html+'</div>';
 if(owner){
  async function members(){
   const rows=await cloudRequest('/rest/v1/lab6_group_members?select=member_id&group_id=eq.'+encodeURIComponent(id));if(!Array.isArray(rows)||rows.some(x=>!isUUID(x.member_id)))throw Error('Resposta de membros inválida.');
   if(cloudSession?.user.id!==user||!$('memberList'))return;
   $('memberList').innerHTML=rows.length?rows.map(x=>'<div class="expert-line" style="margin:5px 0"><span class="hint" style="overflow-wrap:anywhere">'+esc(x.member_id)+'</span><button class="btn secondary" data-revoke-member="'+x.member_id+'">Revogar</button></div>').join(''):'<p class="hint">Ainda não há membros autorizados.</p>';
   document.querySelectorAll('[data-revoke-member]').forEach(b=>b.onclick=async()=>{if(!confirm('Revogar acesso deste membro?'))return;try{await cloudRequest('/rest/v1/lab6_group_members?group_id=eq.'+id+'&member_id=eq.'+b.dataset.revokeMember,'DELETE');await members();status5('groupsCloudStatus','Acesso revogado.')}catch(e){status5('groupsCloudStatus',e.message)}})
  }
  $('memberAdd').onclick=async()=>{const member=$('memberId').value.trim().toLowerCase();if(!isUUID(member)||member===user){status5('groupsCloudStatus','Informe o UUID válido de outra conta.');return}if(!confirm('Autorizar esta conta a visualizar jogos e cotas do grupo?'))return;try{await cloudRequest('/rest/v1/lab6_group_members','POST',{group_id:id,member_id:member});await members();status5('groupsCloudStatus','Conta autorizada.')}catch(e){status5('groupsCloudStatus',e.message)}};
  $('groupDeleteCloud').onclick=async()=>{if(!confirm('Excluir o grupo compartilhado e os acessos de todos os membros? A carteira local não será excluída.'))return;try{await cloudRequest('/rest/v1/lab6_groups?id=eq.'+id,'DELETE');$('groupsCloudDetail').innerHTML='';await refreshGroups()}catch(e){status5('groupsCloudStatus',e.message)}};
  try{await members()}catch(e){status5('groupsCloudStatus',e.message)}
 }else $('groupLeave').onclick=async()=>{if(!confirm('Remover seu acesso a este grupo?'))return;try{await cloudRequest('/rest/v1/lab6_group_members?group_id=eq.'+id+'&member_id=eq.'+user,'DELETE');$('groupsCloudDetail').innerHTML='';await refreshGroups()}catch(e){status5('groupsCloudStatus',e.message)}}
}
proInit.then(async()=>{try{const l=await dbGet('expertLedger');if(l&&typeof l==='object'&&!Array.isArray(l)){for(const r of records)if(l[r.id])expertLedger[r.id]=validLedger(l[r.id],r)}}catch(e){status5('groupStatus','Controles locais não carregados: '+e.message)}renderExpertSelects();renderDashboard();if($('groups').classList.contains('active'))renderLedger();refreshExpertAuth()});
