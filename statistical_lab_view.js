/* 8.5: visual comparative laboratory. Local computation and local exports only. */
(()=>{
 'use strict';
 const el=id=>document.getElementById(id), names={uniform:'Uniforme (referência)',frequency:'Frequência suavizada',recent:'Frequência recente',contest:'Final do concurso',random:'Aleatório',frequent:'Frequentes',rare:'Menos frequentes',balanced:'Equilibrado',bayes:'Frequência bayesiana',conditional:'Condicional',logistic:'Regressão logística'};
 const f=(v,d=6)=>Number(v).toLocaleString('pt-BR',{minimumFractionDigits:d,maximumFractionDigits:d}),n=v=>Number(v).toLocaleString('pt-BR'),p=(v,d=2)=>f(v*100,d)+'%';
 const kpi=(label,value,detail)=>'<div class="stat-kpi"><span>'+label+'</span><strong>'+value+'</strong><small>'+detail+'</small></div>';
 const table=(heads,body,cls='')=>'<div class="tablewrap '+cls+'"><table><thead><tr>'+heads.map(h=>'<th>'+h+'</th>').join('')+'</tr></thead><tbody>'+body.map(r=>'<tr>'+r.map(c=>'<td>'+c+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
 const fill=(v,cls='')=>'<div class="stat-track" aria-hidden="true"><i class="stat-fill '+cls+'" style="width:'+Math.min(100,Math.max(0,v*100))+'%"></i></div>';
 const json=(filename,data)=>{const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(url),1500)};
 const scoreChart=(models,key)=>{const max=Math.max(...models.map(m=>m[key]),.0001);return models.map(m=>'<div class="stat-bar-row"><span>'+names[m.mode]+'</span>'+fill(m[key]/max,m.mode==='uniform'?'reference':'')+'<strong>'+f(m[key],6)+'</strong></div>').join('')};
 let result=null,audit=null,stamp='';
 function source(){const chosenRows=chosen();return {base:baseLabel(),period:periodLabel(chosenRows),rows:chosenRows,stamp:chosenRows.map(r=>r.contest+':'+r.nums.join(',')).join('|')};}
 function reset(){result=null;el('statReport').disabled=true;el('statCsv').disabled=true;el('statResults').hidden=true;el('statOutcome').innerHTML='<div class="empty">Execute a comparação para ver a interpretação e os gráficos.</div>';}
 function resetAdvanced(){
  mlToken++;if(mlWorker){mlWorker.terminate();mlWorker=null;}mlResult=null;el('mlRun').disabled=false;el('mlCancel').disabled=true;el('mlExport').disabled=true;el('mlOutput').replaceChildren();el('mlNumbers').className='empty';el('mlNumbers').textContent='Execute o experimento para visualizar.';el('mlStatus').textContent='Configuração alterada. Execute novamente com a base e o período atuais (mínimo de 150 concursos).';
 }
 function refresh(){
  const s=source();if(stamp!==s.stamp){if(stamp)resetAdvanced();reset();stamp=s.stamp;}
  el('statSample').textContent=s.base+' · '+s.period+' · '+n(s.rows.length)+' registros disponíveis · '+n(Math.max(0,s.rows.length-5))+' alvos possíveis após o treino inicial.';
  el('statRun').disabled=s.rows.length<6;
 }
 function renderScore(){
  if(!result)return;
  const d=result.analysis,key=el('statMetric').value,baseline=d.models[0];
  el('statChart').innerHTML=scoreChart(d.models,key);
  el('statScoreTable').innerHTML=table(['Modelo','Brier ↓','Log loss ↓','Δ Brier × uniforme','Δ log loss × uniforme'],
    d.models.map(m=>[names[m.mode],f(m.brier),f(m.logloss),(m.brier-baseline.brier>0?'+':'')+f(m.brier-baseline.brier),(m.logloss-baseline.logloss>0?'+':'')+f(m.logloss-baseline.logloss)]));
  el('statTargets').innerHTML=d.models[0].targets.map((t,i)=>'<tr><td>'+t.contest+'</td><td>'+t.trainThrough+'</td>'+d.models.map(m=>'<td>'+f(m.targets[i][key],6)+'</td>').join('')+'</tr>').join('');
  el('statStability').innerHTML=d.n<2?'<p class="hint">Amostra de um alvo: duas metades não são aplicáveis.</p>':table(['Modelo','Primeira metade ('+d.models[0].halves[0].n+' alvos)','Segunda metade ('+d.models[0].halves[1].n+' alvos)'],d.models.map(m=>[names[m.mode],...m.halves.map(h=>f(h[key],6)+'<br><small>'+h.first+'–'+h.last+'</small>')]));
 }
 function renderCalibration(){
  if(!result)return;
  const m=result.analysis.models.find(x=>x.mode===el('statModel').value);
  const scale=1; // bars show a common 0–100% scale
  el('statCalibration').innerHTML='<div class="stat-legend"><span><i></i>Previsto</span><span><i class="observed"></i>Observado</span></div>'+m.bins.map(b=>'<div class="stat-cal-row"><span>'+p(b.low,0)+'–'+p(b.high,0)+'<small>'+n(b.count)+' estimativas</small></span><div>'+fill(b.meanPrediction/scale)+fill(b.frequency/scale,'observed')+'</div><div><small>Prev. '+p(b.meanPrediction)+'</small><small>Obs. '+p(b.frequency)+'</small></div></div>').join('')+'<p class="hint">As '+n(result.analysis.n*60)+' estimativas marginais não constituem observações independentes.</p>';
 }
 el('statRun').onclick=()=>{
  reset();try{
   const s=source(),analysis=Lab85.chronology(s.rows,{window:Number(el('statWindow').value),maxTests:Number(el('statTests').value)});
   result={schema:1,version:'__APP_VERSION__',base:s.base,period:s.period,analysis};const d=analysis,better=d.models.slice(1).filter(m=>m.brierSkill>1e-10&&m.logSkill>1e-10).length;
   el('statOutcome').innerHTML='<div class="stat-grid">'+kpi('Concursos testados',n(d.n),'Alvos '+d.first+'–'+d.last)+kpi('Treino inicial',n(d.initialTrainCount),'Até o concurso '+d.initialTrain)+kpi('Referência uniforme','10%','Por dezena em sorteio justo')+'</div><div class="stat-inline-note"><strong>Leitura:</strong> '+(better?better+' de 3 modelos tiveram erro menor nos dois indicadores neste recorte. Isso não comprova vantagem preditiva.':'Nenhum dos três modelos exploratórios reduziu simultaneamente os dois erros neste recorte.')+(d.n<30?' A amostra é pequena: interprete com cautela.':'')+' Não há recomendação de dezenas ou método de aposta.</div>';
   el('statResults').hidden=false;el('statReport').disabled=false;el('statCsv').disabled=false;renderScore();renderCalibration();
  }catch(e){el('statOutcome').textContent=e.message}
 };
 el('statMetric').onchange=renderScore;el('statModel').onchange=renderCalibration;
 el('statWindow').onchange=el('statTests').onchange=reset;
 el('statReport').onclick=()=>{if(result)json('comparacao_cronologica_8_5.json',result)};
 el('statCsv').onclick=()=>{if(!result)return;const a=result.analysis;exCSV('comparacao_cronologica_8_5.csv',['base','periodo','modelo','janela_recente','n_alvos','primeiro_alvo','ultimo_alvo','brier','log_loss','delta_brier','delta_log_loss'],a.models.map(m=>[result.base,result.period,names[m.mode],a.window,a.n,a.first,a.last,m.brier,m.logloss,m.brier-a.models[0].brier,m.logloss-a.models[0].logloss]));};
 el('mlWindow').addEventListener('change',resetAdvanced);
 function clearAudit(){audit=null;el('statAuditExport').disabled=true;el('statAuditOutput').innerHTML='<div class="empty">Execute a auditoria para consultar a cobertura.</div>'}
 el('statGames').oninput=clearAudit;
 el('statTakeCurrent').onclick=()=>{clearAudit();if(!games.length){el('statAuditOutput').textContent='Nenhuma carteira atual. Informe jogos manualmente ou gere uma carteira no módulo correspondente.';return}el('statGames').value=games.map(g=>g.map(fmt).join(' ')).join('\n');};
 el('statAuditRun').onclick=()=>{
  clearAudit();try{
   const lines=el('statGames').value.trim().split(/\r?\n/).filter(x=>x.trim());
   if(lines.length>200||lines.some(x=>!/^\s*\d{1,2}(?:[\s,;]+\d{1,2})*\s*$/.test(x)))throw Error('Informe até 200 jogos, uma linha por jogo, somente dezenas numéricas.');
   audit=Lab85.audit(lines.map(x=>x.trim().split(/[\s,;]+/).map(Number)));const m=audit.metrics,repeat=audit.fullDuplicateGames,max=Math.max(...audit.usage,1);
   el('statAuditOutput').innerHTML='<div class="stat-grid">'+kpi('Jogos informados',n(audit.games.length),n(m.unique)+' distintos')+kpi('Combinações nominais',n(m.total),'Soma por jogo')+kpi('Combinações distintas',n(m.covered),'Contadas uma única vez')+kpi('Combinações repetidas',n(m.repeated),'Nominais menos distintas')+kpi('Dezenas utilizadas',m.coverage+' / 60','Uso na carteira')+kpi('Jogos inteiros repetidos',n(repeat),'Além da primeira ocorrência')+'</div><h3>Distribuição da cobertura</h3><div class="stat-dupe-bar" role="img" aria-label="'+p(m.efficiency)+' combinações distintas; '+p(1-m.efficiency)+' repetidas"><span style="width:'+m.efficiency*100+'%"></span><span style="width:'+(1-m.efficiency)*100+'%"></span></div><p class="hint">'+p(m.efficiency)+' distintas · '+p(1-m.efficiency)+' repetidas. Uma repetição não acrescenta um resultado simples distinto à carteira.</p><h3>Uso das 60 dezenas</h3><div class="stat-use-grid">'+audit.usage.map((v,i)=>'<div class="stat-use-cell" style="background:rgba(25,123,100,'+(v/max*.20)+')"><b>'+fmt(i+1)+'</b><small>'+v+'×</small></div>').join('')+'</div><h3>Sobreposição entre pares de jogos</h3><p class="hint">'+n(audit.pairCount)+' pares · média '+(audit.pairCount?f(m.meanOverlap,2):'—')+' dezenas em comum.</p>'+table(['Dezenas em comum','Pares'],audit.overlaps.map((v,i)=>[i,v]).filter(x=>x[1]).map(r=>[r[0],n(r[1])]))+'<details class="stat-details"><summary>Ver detalhes por jogo</summary>'+table(['Jogo','Dezenas','Combinações','Situação'],audit.games.map(g=>[g.index,'<div class="balls">'+balls(g.numbers)+'</div>',n(g.nominal),g.duplicate?'Repetição integral':'Primeira ocorrência']),'stat-audit-table')+'</details><p class="hint">Auditoria matemática, sem inferência sobre o próximo sorteio.</p>';
   el('statAuditExport').disabled=false;
  }catch(e){el('statAuditOutput').textContent=e.message}
 };
 el('statAuditExport').onclick=()=>{if(audit)json('auditoria_cobertura_8_5.json',{version:'__APP_VERSION__',...audit})};
 // Clear on selected base/period changes (including reloading a historical base).
 const oldRender=render;render=function(){oldRender();refresh()};
 // Clear on authentication changes; the local audit must not be carried to the next account.
 let account=cloudSession?.user?.id||'';
 const authObserver=new MutationObserver(()=>{const next=cloudSession?.user?.id||'';if(next!==account){account=next;el('statGames').value='';clearAudit();}});
 authObserver.observe(el('loginGate'),{attributes:true,attributeFilter:['hidden','class','style']});
 // Existing advanced model UI uses unchanged metrics, with a consistent chart.
 const oldML=renderML;renderML=function(){oldML();if(mlResult){const chart=document.createElement('div');chart.className='stat-bars';chart.setAttribute('aria-label','Brier por modelo avançado, menor é melhor');chart.innerHTML=scoreChart(mlResult.models,'brier');el('mlOutput').append(chart);}};
 // Append convergence and exact-vs-observed rare-event report without modifying prior result tables.
 const oldSim=renderSimulation;
 renderSimulation=function(data){oldSim(data);const rows=Lab85.monteSummary(data),model=Object.assign(document.createElement('div'),{className:'card stat-monte-card'});model.innerHTML='<div class="card-head"><div><h2>Precisão da simulação e eventos raros</h2><p class="hint">A sena por sorteio é comparada com a probabilidade exata da carteira. Valores esperados podem ser fracionários.</p></div><button id="statMonteExport" class="btn secondary">Relatório JSON</button></div>'+table(['Método','Senas observadas','Senas esperadas','Taxa observada','Taxa exata','IC 95% da taxa'],rows.map(s=>[names[s.mode],n(s.hits),f(s.expected,4),p(s.observed,6),p(s.exact,8),p(s.interval[0],6)+' – '+p(s.interval[1],6)]))+'<p class="hint">Zero ocorrência não significa chance zero. Intervalos referem-se aos sorteios fictícios e às carteiras fixas desta execução.</p><div class="stat-subhead"><div><h3>Evolução cumulativa · 4 ou mais acertos</h3><p class="hint">Dez pontos de acompanhamento, usando os mesmos sorteios e carteiras da simulação. Pontos cumulativos dependem uns dos outros.</p></div><div class="field"><label for="statMonteModel">Método</label><select id="statMonteModel">'+data.strategies.map(s=>'<option value="'+s.mode+'">'+names[s.mode]+'</option>').join('')+'</select></div></div><div id="statConvergence"></div>';
  el('simResults').append(model);
  const draw=()=>{const method=el('statMonteModel').value,points=data.checkpoints||[];const max=Math.max(.001,...points.flatMap(c=>Object.values(c.rates)));el('statConvergence').innerHTML='<div class="stat-convergence">'+points.map(c=>'<div class="stat-bar-row"><span>'+n(c.draws)+' sorteios</span>'+fill(c.rates[method]/max)+'<strong>'+p(c.rates[method],3)+'</strong></div>').join('')+'</div><p class="hint">Escala das barras: 0 a '+p(max,3)+'. Oscilações não demonstram tendência futura.</p>';};
  el('statMonteModel').onchange=draw;draw();el('statMonteExport').onclick=()=>json('monte_carlo_precisao_8_5.json',{version:'__APP_VERSION__',draws:data.draws,count:data.count,size:data.size,seed:data.seed,period:data.period,contestPeriod:data.contestPeriod,observedOnly:data.observedOnly,summary:rows,checkpoints:data.checkpoints});
 };
 refresh();
})();
