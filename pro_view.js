'use strict';
// Professional UI; all private records remain local until explicitly synchronized.
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const status5=(id,t)=>{ $(id).textContent=t;if(id==='cloudStatus'){ $(id).hidden=!t;if($('cloudSettingsStatus'))$('cloudSettingsStatus').textContent=t; } };
const proDbName='megasena-lab-professional-v5';
const officialCloud=location.origin==='https://wloiolanet.github.io'&&/^\/Mega(?:\/|$)/.test(location.pathname);
let proDb=null,records=[],confData=[],confRows=[],confPage=0,confFilter=0,confOrder='max',confDetailIndex=0,confDetailPage=0,coverToken=0,cloudConfig=null,cloudSession=null;
const recordTitle=r=>r.kind==='virada'?'Mega da Virada '+r.target:'Concurso '+r.target;
function openProDb(){return new Promise((resolve,reject)=>{if(!globalThis.indexedDB){reject(Error('IndexedDB indisponível'));return}const req=indexedDB.open(proDbName,1);req.onupgradeneeded=()=>req.result.createObjectStore('state');req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error||Error('Falha de armazenamento'));req.onblocked=()=>reject(Error('Feche outras abas da versão antiga.'))})}
function dbGet(key){return new Promise((resolve,reject)=>{if(!proDb){resolve(undefined);return}const q=proDb.transaction('state','readonly').objectStore('state').get(key);q.onsuccess=()=>resolve(q.result);q.onerror=()=>reject(q.error)})}
function dbSet(key,value){return new Promise((resolve,reject)=>{if(!proDb){reject(Error('Armazenamento local indisponível; exporte o backup.'));return}const tx=proDb.transaction('state','readwrite');tx.objectStore('state').put(value,key);tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error||Error('Gravação interrompida'))})}
async function persistRecords(){try{await dbSet('records',records);status5('storeStatus',records.length+' carteiras gravadas neste navegador. Exporte backup regularmente.');return true}catch(e){status5('storeStatus','Atenção: registros nesta sessão, sem gravação permanente. '+e.message);return false}}
function parseGamesText(text){
 const lines=text.trim().split(/\r?\n/).filter(l=>l.trim());
 const games=lines.map(line=>{const tokens=line.trim().split(/[\s,;\-]+/).filter(Boolean);if(tokens.some(t=>!/^\d{1,2}$/.test(t)))throw Error('Use somente dezenas numéricas separadas por espaço, uma linha por jogo.');return tokens.map(Number).sort((a,b)=>a-b)});
 if(!Lab5.safeGames(games))throw Error('Informe de 1 a 200 jogos de 6 a 20 dezenas distintas (01–60).');return games
}
function parseParticipants(text){return text.trim().split(/\r?\n/).filter(l=>l.trim()).map(l=>{const p=l.split(';');if(p.length!==2)throw Error('Use Nome;cotas em cada linha do bolão.');return {name:p[0],shares:Number(p[1])}})}
const gameText=g=>g.map(a=>a.map(fmt).join(' ')).join('\n');
function updateBaseInfo(){
 const integ=Lab4.integrity(fullRows,viradaRows);
 const text=fullRows.length?integ.count+' concursos · nº '+integ.first.contest+' a '+integ.last.contest+' · último em '+dateFmt(integ.last.date)+' · '+(integ.complete?'sem lacunas até o último registrado':'base parcial')+' · '+integ.matched+' edições especiais correspondentes. Confira a CAIXA para saber se há resultado mais recente.': 'Base geral não disponível. Importe XLSX/CSV da CAIXA.';
 status5('baseInfo',text+' | '+viradaRows.length+' edições da Virada.');
}
async function proSaveBase(){
 updateBaseInfo();renderSaved();
 try{await dbSet('bases',{full:fullRows.length?Lab4.generalCSV(fullRows):'',virada:Lab.toCSV(viradaRows)});return true}catch(e){status5('baseInfo',$('baseInfo').textContent+' | Base não persistida: '+e.message);return false}
}
function installEmbedded(){
 const raw=$('initialFull').textContent.trim();if(!raw)return;
 const a=Lab4.parseGeneralCSV(raw),i=Lab4.integrity(a,viradaRows);
 if(i.mismatches.length||!i.complete)throw Error('Base integrada inválida.');
 fullRows=a;$('exportAll').disabled=false;
 status5('allStatus',i.count+' concursos integrados · nº '+i.first.contest+' a '+i.last.contest+' · até '+dateFmt(i.last.date)+' · '+i.matched+' edições da Virada conferidas. Fonte: ValorFinal (CC BY 4.0), dados da CAIXA. A base pode não conter concursos posteriores.');
 updateBaseInfo()
}
function shareGames(title,portfolio,detail=''){
 if(!Lab5.safeGames(portfolio)){alert('Nenhum jogo disponível.');return}
 const text='MegaSena Lab 6.0 Expert\n'+title+'\n'+portfolio.map((g,i)=>'Jogo '+String(i+1).padStart(2,'0')+': '+g.map(fmt).join(' ')).join('\n')+(detail?'\n'+detail:'')+'\nPalpites exploratórios; não são comprovantes de aposta.';
 // WhatsApp click-to-chat accepts text; very long portfolios are provided as file.
 if(encodeURIComponent(text).length<=1800){window.open('https://wa.me/?text='+encodeURIComponent(text),'_blank','noopener,noreferrer');return}
 const blob=new Blob([text],{type:'text/plain;charset=utf-8'}),file=new File([blob],'palpites_megasena.txt',{type:'text/plain'});
 if(navigator.canShare?.({files:[file]})){navigator.share({files:[file],title:'Palpites MegaSena'}).catch(()=>{});return}
 const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=file.name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1500);alert('Carteira extensa: arquivo de texto gerado. Anexe-o à conversa no WhatsApp.');
}
$('shareCurrent').onclick=()=>shareGames(baseLabel(),games);
$('gotoConference').onclick=()=>{if(!games.length){alert('Gere uma carteira primeiro.');return}setPage('conference');$('confInput').value=gameText(games);runConf()};
$('gotoSave').onclick=()=>{if(!games.length){alert('Gere uma carteira primeiro.');return}setPage('mygames');fillSave()};
$('confCurrent').onclick=()=>{if(!games.length){status5('confStatus','Nenhuma carteira gerada.');return}$('confInput').value=gameText(games);runConf()};
$('confSaved').onclick=()=>setPage('mygames');
function runConf(){
 try{
  const g=parseGamesText($('confInput').value);confRows=$('confScope').value==='all'?rows:chosen();confData=Lab5.historical(g,confRows,{includeMatches:false});confPage=0;confFilter=0;confOrder='max';$('confExport').disabled=false;$('confShare').disabled=false;
  status5('confStatus',g.length+' jogos × '+confRows.length+' concursos = '+intFmt(g.length*confRows.length)+' conferências. '+baseLabel()+'.');drawConf();drawConfDetail(0);
 }catch(e){confData=[];confRows=[];$('confExport').disabled=$('confShare').disabled=true;status5('confStatus',e.message);$('confResults').innerHTML='';$('confDetails').innerHTML=''}
}
$('confRun').onclick=runConf;
function drawConf(){
 const filtered=confData.filter(x=>x.max>=confFilter).sort((a,b)=>confOrder==='index'?a.i-b.i:confOrder==='last'?b.last.length-a.last.length||a.i-b.i:b.max-a.max||b.counts[6]-a.counts[6]||b.counts[5]-a.counts[5]||b.counts[4]-a.counts[4]||a.i-b.i);
 const count=k=>confData.reduce((n,x)=>n+x.counts[k],0),per=20;
 confPage=Math.min(confPage,Math.max(0,Math.ceil(filtered.length/per)-1));
 $('confResults').innerHTML='<div class="card"><h2>Coincidências por jogo e concurso</h2><p class="hint">Contagens por coincidência exata (4, 5 ou 6 dezenas sorteadas), não número de prêmios individuais nem performance futura.</p><div class="pro-kpis">'+[4,5,6].map(k=>'<div class="theory-tile"><span>'+['','','','','4 coincidências','5 coincidências','6 coincidências'][k]+'</span><strong>'+intFmt(count(k))+'</strong></div>').join('')+'</div><div class="pro-filter"><div class="field"><label for="confMin">Máximo histórico</label><select id="confMin">'+[0,1,2,3,4,5,6].map(k=>'<option value="'+k+'" '+(confFilter===k?'selected':'')+'>'+(k?k+' ou mais':'Todos')+'</option>').join('')+'</select></div><div class="field"><label for="confOrder">Ordenação</label><select id="confOrder"><option value="max" '+(confOrder==='max'?'selected':'')+'>Maior coincidência</option><option value="index" '+(confOrder==='index'?'selected':'')+'>Número do jogo</option><option value="last" '+(confOrder==='last'?'selected':'')+'>Coincidência com último</option></select></div></div><div class="tablewrap"><table><thead><tr><th>Jogo / dezenas</th><th>Máximo</th><th>4</th><th>5</th><th>6</th><th>Último resultado</th><th></th></tr></thead><tbody>'+filtered.slice(confPage*per,(confPage+1)*per).map(x=>'<tr><td><strong>'+String(x.i+1).padStart(2,'0')+'</strong><div class="balls">'+balls(x.g,x.last)+'</div></td><td><span class="tag">'+x.max+'/6</span></td><td>'+x.counts[4]+'</td><td>'+x.counts[5]+'</td><td>'+x.counts[6]+'</td><td>'+x.last.length+' · '+(x.last.map(fmt).join(' ')||'—')+'</td><td><button class="btn secondary" data-conf="'+x.i+'">Detalhar</button></td></tr>').join('')+'</tbody></table></div><div class="mini-nav"><button id="confPrev" class="btn secondary">Anterior</button><span class="hint">'+filtered.length+' jogos · pág. '+(confPage+1)+'/'+Math.max(1,Math.ceil(filtered.length/per))+'</span><button id="confNext" class="btn secondary">Próxima</button></div></div>';
 $('confMin').onchange=()=>{confFilter=Number($('confMin').value);confPage=0;drawConf()};$('confOrder').onchange=()=>{confOrder=$('confOrder').value;confPage=0;drawConf()};
 $('confPrev').disabled=confPage===0;$('confNext').disabled=(confPage+1)*per>=filtered.length;$('confPrev').onclick=()=>{confPage--;drawConf()};$('confNext').onclick=()=>{confPage++;drawConf()};
 document.querySelectorAll('[data-conf]').forEach(b=>b.onclick=()=>drawConfDetail(Number(b.dataset.conf)))
}
function drawConfDetail(i,reset=true){
 const x=confData[i];if(!x)return;if(reset)confDetailPage=0;confDetailIndex=i;
 if(!x.matches){confData.forEach(z=>{z.matches=null});x.matches=Lab.compare(x.g,confRows);}
 const per=100,items=x.matches.slice(confDetailPage*per,(confDetailPage+1)*per);
 $('confDetails').innerHTML='<div class="card"><div class="card-head"><div><h2>Jogo '+(i+1)+' · histórico completo da conferência</h2><div class="balls">'+balls(x.g)+'</div><p class="hint">'+x.matches.length+' concursos, ordenados por acertos e concurso mais recente.</p></div><button class="btn secondary" id="confDetailExport">CSV detalhado</button></div><div class="tablewrap"><table><thead><tr><th>Concurso</th><th>Acertos</th><th>Dezenas coincidentes</th></tr></thead><tbody>'+items.map(r=>'<tr><td>'+r.contest+'</td><td><span class="tag '+(r.hits>=4?'amber':'')+'">'+r.hits+'/6</span></td><td><div class="balls">'+balls(r.common,r.common)+'</div></td></tr>').join('')+'</tbody></table></div><div class="mini-nav"><button class="btn secondary" id="confDetailPrev">Anterior</button><span class="hint">Página '+(confDetailPage+1)+' de '+Math.max(1,Math.ceil(x.matches.length/per))+'</span><button class="btn secondary" id="confDetailNext">Próxima</button></div></div>';
 $('confDetailPrev').disabled=confDetailPage===0;$('confDetailNext').disabled=(confDetailPage+1)*per>=x.matches.length;$('confDetailPrev').onclick=()=>{confDetailPage--;drawConfDetail(i,false)};$('confDetailNext').onclick=()=>{confDetailPage++;drawConfDetail(i,false)};$('confDetailExport').onclick=()=>download('conferencia_jogo_'+(i+1)+'.csv','concurso;acertos;coincidentes\n'+x.matches.map(r=>[r.contest,r.hits,r.common.map(fmt).join(' ')].join(';')).join('\n'))
}
$('confExport').onclick=()=>{if(confData.length)download('conferencia_carteira.csv','jogo;dezenas;maximo;4_coincidencias;5_coincidencias;6_coincidencias;ultimo_resultado\n'+confData.map(x=>[x.i+1,x.g.map(fmt).join(' '),x.max,...x.counts.slice(4),x.last.map(fmt).join(' ')].join(';')).join('\n'))};
$('confShare').onclick=()=>{if(confData.length)shareGames('Conferência histórica — '+baseLabel(),confData.map(x=>x.g),'Comparados '+confRows.length+' concursos; máxima coincidência '+Math.max(...confData.map(x=>x.max))+'/6.')};
function fillSave(){
 if(!games.length){status5('saveStatus','Nenhuma carteira gerada. Cole os jogos manualmente.');return}
 $('saveGamesText').value=gameText(games);$('saveKind').value=activeBase;$('savePrice').value=String(gameContext?.price??$('unitPrice').value);$('saveName').value='Carteira '+new Date().toLocaleDateString('pt-BR');
 $('saveTarget').value=activeBase==='virada'?String(Math.max(...viradaRows.map(x=>x.year))+1):String(fullRows.at(-1).contest+1);
 status5('saveSource',games.length+' palpites preparados. Confira o concurso alvo sugerido antes de salvar.')
}
$('saveCurrent').onclick=fillSave;
$('saveKind').onchange=()=>{$('saveTarget').value='';$('saveTarget').placeholder=$('saveKind').value==='virada'?'Ex.: 2026':'Número do concurso'};
$('saveBtn').onclick=async()=>{
 try{
  const group=parseParticipants($('groupInput').value);
  const parsed=parseGamesText($('saveGamesText').value),generation=typeof generationMeta==='function'?generationMeta(parsed):undefined;
  const criteriaReport=typeof criteriaAudit!=='undefined'&&criteriaAudit&&gameText(parsed)===gameText(games)?criteriaAudit:undefined;
  const r=Lab5.makeRecord({criteriaReport,name:$('saveName').value,kind:$('saveKind').value,target:Number($('saveTarget').value),games:parsed,price:Number($('savePrice').value),group,confirmed:$('saveConfirmed').checked,generation});
  records=[r,...records];const ok=await persistRecords();renderSaved();status5('saveStatus',ok?'Carteira salva neste navegador.'+(r.criteriaReport?' Resumo de geração vinculado.':''):'Carteira mantida nesta sessão; faça backup JSON.');$('saveConfirmed').checked=false;showRecord(r.id)
 }catch(e){status5('saveStatus',e.message)}
};
function renderSaved(){
 $('savedList').innerHTML=records.length?records.map(r=>{const result=Lab5.targetResult(r,fullRows,viradaRows),n=r.games.reduce((s,g)=>s+Lab.comb(g.length,6),0),best=result?Math.max(...Lab5.against(r.games,result).map(g=>g.hits)):null;return '<div class="pro-card"><div class="card-head"><div><h3>'+esc(r.name)+'</h3><p class="hint">'+recordTitle(r)+' · '+r.games.length+' jogos · '+intFmt(n)+' combinações nominais · referência '+money(n*r.price)+'</p><span class="pro-tag '+(result?'':'tag-warning')+'">'+(result?'Resultado disponível · máx. '+best+'/6':'Aguardando resultado na base')+'</span> <span class="pro-tag">'+(r.confirmed?'Aposta declarada':'Palpite simulado')+'</span></div><div class="pro-actions"><button class="btn" data-record="'+r.id+'">Conferir / abrir</button><button class="btn secondary" data-mg-publish-record="'+r.id+'" hidden>Publicar no grupo</button><button class="btn secondary" data-cloud-save="'+r.id+'">Salvar no banco</button><button class="btn secondary" data-share="'+r.id+'">WhatsApp</button><button class="btn secondary" data-history-record="'+r.id+'">Histórico</button><button class="btn secondary" data-delete="'+r.id+'">Excluir local</button></div></div></div>'}).join(''):'<div class="empty">Nenhuma carteira salva neste navegador. Gere uma carteira, restaure seu Backup JSON ou entre na nuvem em Configurações.</div>';
 document.querySelectorAll('[data-record]').forEach(b=>b.onclick=()=>showRecord(b.dataset.record));
 document.querySelectorAll('[data-cloud-save]').forEach(b=>b.onclick=()=>saveRecordCloud(b.dataset.cloudSave,b));
 document.querySelectorAll('[data-share]').forEach(b=>b.onclick=()=>{const r=records.find(x=>x.id===b.dataset.share);if(r)shareGames(r.name+' — '+recordTitle(r),r.games)});
 document.querySelectorAll('[data-history-record]').forEach(b=>b.onclick=()=>{const r=records.find(x=>x.id===b.dataset.historyRecord);if(r){activateBase(r.kind);if(activeBase!==r.kind){alert('Importe a base geral antes de conferir.');return}setPage('conference');$('confInput').value=gameText(r.games);runConf()}});
 document.querySelectorAll('[data-delete]').forEach(b=>b.onclick=async()=>{if(!confirm('Excluir esta carteira somente do navegador? Se já foi publicada em um grupo, o bolão e seus pagamentos continuam no servidor. Para excluir o bolão publicado, acesse Meus grupos.'))return;records=records.filter(r=>r.id!==b.dataset.delete);if(typeof removeExpertLedger==='function')await removeExpertLedger(b.dataset.delete);await persistRecords();renderSaved();$('savedDetail').innerHTML=''})
 if(typeof mgBindSaved==='function')mgBindSaved();if(typeof onExpertData==='function')onExpertData();updateCloudSummary();
}
function showRecord(id){
 const r=records.find(a=>a.id===id);if(!r)return;
 const result=Lab5.targetResult(r,fullRows,viradaRows),n=r.games.reduce((s,g)=>s+Lab.comb(g.length,6),0),cost=n*r.price,totalShares=r.group.reduce((s,p)=>s+p.shares,0);
 let html='<div class="card"><div class="card-head"><div><h2>'+esc(r.name)+'</h2><p class="hint">'+recordTitle(r)+' · '+r.games.length+' jogos · '+(r.confirmed?'Aposta declarada pelo usuário; não verificada':'Simulação, não é comprovante')+'</p></div><button class="btn secondary" id="savedDetailShare">WhatsApp</button></div>';
 if(result){const details=Lab5.against(r.games,result),sum=k=>details.reduce((s,x)=>s+x.prizes[k],0);
 html+='<p><strong>Resultado registrado — concurso '+result.contest+' · '+dateFmt(result.date)+'</strong></p><div class="balls">'+balls(result.nums)+'</div><div class="pro-kpis">'+[['Quadras','quadra'],['Quinas','quina'],['Senas','sena']].map(([label,k])=>'<div class="theory-tile"><span>'+label+' teóricas (combinações simples)</span><strong>'+intFmt(sum(k))+'</strong></div>').join('')+'</div><p class="hint">Contagem combinatória de prêmios potenciais nas combinações simples, inclusive jogos ampliados; não comprova pagamento nem registro oficial.</p><div class="tablewrap"><table><thead><tr><th>Jogo</th><th>Dezenas coincidentes</th><th>Acertos</th><th>4 / 5 / 6 combinações premiáveis</th></tr></thead><tbody>'+details.map(x=>'<tr><td>'+String(x.i+1).padStart(2,'0')+'<div class="balls">'+balls(x.g,x.common)+'</div></td><td>'+x.common.map(fmt).join(' ')+'</td><td>'+x.hits+'/6</td><td>'+x.prizes.quadra+' / '+x.prizes.quina+' / '+x.prizes.sena+'</td></tr>').join('')+'</tbody></table></div>'
 }else html+='<div class="notice">Resultado do alvo ainda não consta na base. Atualize a base e volte a conferir. Não significa que o jogo não foi premiado.</div><div class="tablewrap"><table><thead><tr><th>Jogo</th><th>Dezenas</th></tr></thead><tbody>'+r.games.map((g,i)=>'<tr><td>'+(i+1)+'</td><td><div class="balls">'+balls(g)+'</div></td></tr>').join('')+'</tbody></table></div>';
 if(totalShares)html+='<h3 style="margin-top:18px">Bolão · '+intFmt(totalShares)+' cotas</h3><p class="hint">Custo nominal de referência '+money(cost)+'; divisão proporcional meramente informativa, sem controle de pagamentos.</p><div class="tablewrap"><table><thead><tr><th>Participante</th><th>Cotas</th><th>Participação</th><th>Custo de referência</th></tr></thead><tbody>'+r.group.map(p=>'<tr><td>'+esc(p.name)+'</td><td>'+p.shares+'</td><td>'+percent(p.shares/totalShares,2)+'</td><td>'+money(cost*p.shares/totalShares)+'</td></tr>').join('')+'</tbody></table></div>';
 if(r.criteriaReport){const a=r.criteriaReport;html+='<div class="ops-saved-audit"><h3>Critérios da geração arquivados</h3><p class="hint">'+esc(a.base)+' · '+esc(a.period)+' · '+a.records+' concursos · '+esc(modes[a.settings.mode]||a.settings.mode)+'</p><p>'+intFmt(a.coverage.unique)+' combinações distintas · '+intFmt(a.coverage.duplicates)+' duplicadas</p><button class="btn secondary" id="savedCriteriaExport" data-icon="download">Baixar relatório da carteira</button></div>'}
 $('savedDetail').innerHTML=html+'</div>';if(r.criteriaReport)$('savedCriteriaExport').onclick=()=>downloadJSON('criterios-'+r.id+'.json',r.criteriaReport);$('savedDetailShare').onclick=()=>shareGames(r.name+' — '+recordTitle(r),r.games)
}
function downloadJSON(name,val){const text=JSON.stringify(val,null,2),blob=new Blob([text],{type:'application/json'}),a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1500)}
$('backupBtn').onclick=()=>downloadJSON('megasena_lab_backup_v5.json',{schema:1,created:new Date().toISOString(),records});
function mergeRecords(incoming){
 const map=new Map(records.map(r=>[r.id,r]));let added=0,conflicts=0;
 for(const item of incoming.map(Lab5.normalizeRecord)){const old=map.get(item.id);if(!old){map.set(item.id,item);added++}else if(JSON.stringify(old)!==JSON.stringify(item))conflicts++}
 records=[...map.values()].sort((a,b)=>b.created.localeCompare(a.created));return {added,conflicts}
}
$('restoreFile').onchange=async()=>{
 const f=$('restoreFile').files[0];if(!f)return;
 try{if(f.size>10*1024*1024)throw Error('Backup excede 10 MB.');const obj=JSON.parse(await f.text());if(obj.schema!==1||!Array.isArray(obj.records)||obj.records.length>1000)throw Error('Formato de backup inválido.');const r=mergeRecords(obj.records);await persistRecords();renderSaved();status5('saveStatus',r.added+' carteiras restauradas; '+r.conflicts+' conflitos preservaram dados locais.')}catch(e){status5('saveStatus','Backup recusado: '+e.message)}finally{$('restoreFile').value=''}
};
$('budgetRun').onclick=()=>{try{
 const plan=Lab5.budgetPlan(Number($('budgetLimit').value),Number($('budgetPrice').value));$('budgetResults').innerHTML=plan.length?'<div class="tablewrap"><table><thead><tr><th>Dezenas</th><th>Jogos (máx.)</th><th>Combinações nominais</th><th>Custo de referência</th><th>Limite sena</th><th></th></tr></thead><tbody>'+plan.map(x=>'<tr><td>'+x.size+'</td><td>'+x.count+'</td><td>'+intFmt(x.nominal)+'</td><td>'+money(x.cost)+'</td><td>'+percent(x.upper,8)+'</td><td><button class="btn secondary" data-budget="'+x.size+'">Configurar</button></td></tr>').join('')+'</tbody></table></div>':'<p class="hint">Nenhuma configuração dentro desse limite.</p>';
 document.querySelectorAll('[data-budget]').forEach(b=>b.onclick=()=>{const x=plan.find(p=>p.size===Number(b.dataset.budget));$('gameSize').value=x.size;$('count').value=x.count;$('unitPrice').value=$('budgetPrice').value;renderSizeSummary();criteriaChanged();setPage('generator')})
 }catch(e){msg($('budgetResults'),e.message)}};
function measureCurrent(){
 if(!games.length)throw Error('Gere uma carteira primeiro.');
 const m=Lab5.metrics(games);
 $('coverMetrics').innerHTML='<div class="pro-kpis">'+[['Combinações de 6 distintas',intFmt(m.c6)],['Grupos de 5 distintos',intFmt(m.c5)],['Grupos de 4 distintos',intFmt(m.c4)],['Sena (probabilidade exata)',percent(m.exactSena,9)],['Repetições de seis',intFmt(m.repeated)],['Eficiência de sena',percent(m.efficiency,2)]].map(([a,b])=>'<div class="theory-tile"><span>'+a+'</span><strong>'+b+'</strong></div>').join('')+'</div><p class="hint">As coberturas de grupos de 4/5 são auxiliares; somente a cobertura de seis é uma probabilidade exata da sena.</p>';return m
}
$('coverMeasure').onclick=()=>{if($('coverCancel').disabled===false){status5('coverStatus','Cancele a simulação para medir novamente.');return}try{measureCurrent();$('coverSimResult').innerHTML='';status5('coverStatus','Cobertura calculada.')}catch(e){status5('coverStatus',e.message)}};
$('coverSim').onclick=()=>{const token=++coverToken;try{const m=measureCurrent(),portfolio=games.map(g=>[...g]),n=Number($('coverDraws').value),seed=Number($('coverSeed').value),sim=Lab5.simulate(portfolio,n,seed);$('coverCancel').disabled=false;$('coverSim').disabled=true;$('coverProgress').hidden=false;$('coverProgress').value=0;$('coverSimResult').innerHTML='';function step(){if(token!==coverToken)return;try{const p=sim.step(400);$('coverProgress').value=p.done/p.total*100;status5('coverStatus',intFmt(p.done)+' / '+intFmt(p.total)+' sorteios');if(!p.complete){setTimeout(step,0);return}$('coverCancel').disabled=true;$('coverSim').disabled=false;const res=sim.result();$('coverSimResult').innerHTML='<div class="tablewrap"><table><thead><tr><th>Evento</th><th>Estimativa</th><th>IC 95%</th><th>Ocorrências</th></tr></thead><tbody>'+res.map(r=>'<tr><td>'+r.threshold+' ou mais</td><td>'+percent(r.p,6)+'</td><td>'+percent(r.ci[0],6)+' – '+percent(r.ci[1],6)+'</td><td>'+r.count+'/'+n+'</td></tr>').join('')+'</tbody></table></div><p class="hint">Sena exata: '+percent(m.exactSena,9)+'. Para eventos muito raros, zero observações não significa probabilidade zero. Semente '+seed+'.</p>'}catch(e){status5('coverStatus',e.message);$('coverSim').disabled=false;$('coverCancel').disabled=true}}setTimeout(step,0)}catch(e){status5('coverStatus',e.message);$('coverSim').disabled=false;$('coverCancel').disabled=true}};
$('coverCancel').onclick=()=>{coverToken++;$('coverSim').disabled=false;$('coverCancel').disabled=true;$('coverProgress').hidden=true;status5('coverStatus','Simulação cancelada. Nenhuma estimativa parcial.')};
$('gotoHistory').onclick=()=>setPage('history');
$('confPrint').onclick=$('savedPrint').onclick=()=>window.print();
$('closureRun').onclick=()=>{try{
 const pool=parseGamesText($('closurePool').value);if(pool.length!==1)throw Error('Informe um único universo.');
 const c=Lab5.closure(games,pool[0]);$('closureResult').innerHTML='<div class="notice">Condição: as 6 dezenas sorteadas estão dentro do universo de '+c.pool.length+' dezenas. Em sorteio uniforme, essa condição tem probabilidade '+percent(c.eventProbability,9)+'.</div><div class="tablewrap"><table><thead><tr><th>Acertos em pelo menos um jogo</th><th>Combinações cobertas</th><th>Cobertura condicional</th><th>Garantia condicional</th></tr></thead><tbody>'+c.thresholds.map(t=>'<tr><td>'+t.hits+' ou mais</td><td>'+intFmt(t.covered)+' / '+intFmt(c.total)+'</td><td>'+percent(t.ratio,5)+'</td><td>'+(t.guaranteed?'Sim, sob condição':'Não')+'</td></tr>').join('')+'</tbody></table></div><p class="hint">Não é garantia de premiação incondicional; não considera sorteios fora do universo.</p>'
 }catch(e){msg($('closureResult'),e.message)}};

// Optional cloud service — no secret/service_role key, no browser-stored login token.
function validateCloud(url,key){
 let u;try{u=new URL(url)}catch(e){throw Error('URL Supabase inválida.')}
 if(u.protocol!=='https:'||!/^([a-z0-9-]+)\.supabase\.co$/i.test(u.hostname)||u.port||u.pathname!=='/'||u.search||u.hash||u.username||u.password)throw Error('Informe a URL HTTPS do projeto *.supabase.co, sem caminho.');
 key=String(key).trim();let safe=key.startsWith('sb_publishable_')&&key.length>20;
 if(!safe&&key.split('.').length===3){try{const body=JSON.parse(atob(key.split('.')[1].replace(/-/g,'+').replace(/_/g,'/')));safe=body.role==='anon'}catch(_){}}
 if(!safe)throw Error('Use uma chave pública publishable ou JWT com role anon. Chaves secretas não são aceitas.');
 return {url:u.origin,key}
}
function updateCloudSummary(){
 const state=$('cloudStateLabel'),configured=!!cloudConfig,on=!!cloudSession;
 if(!state)return;
 state.className='pro-tag'+(!configured?' tag-warning':'');
 state.textContent=on?'Nuvem conectada':configured?'Servidor configurado · faça login':'Modo local · nuvem não configurada';
 $('cloudLocalCount').textContent=records.length+' carteira(s) neste navegador';
 $('cloudHelp').textContent=on?'As carteiras da nuvem pertencem à conta conectada. As cópias locais continuam neste navegador.':configured?'Entre com o e-mail e a senha da sua conta para carregar carteiras na nuvem.':'O administrador precisa ativar o Supabase. Enquanto isso, gere, salve e restaure carteiras localmente.';
}
let authBusy=false,recoveryActive=false,authReady=false,authLocalMode=false;
function updateLoginShell(){
 const connected=!!cloudSession,open=connected||(!officialCloud&&authLocalMode&&!recoveryActive);
 const wasOpen=!$('appShell').hidden;
 $('appShell').hidden=!open;$('appShell').inert=!open;$('loginGate').hidden=open;
 $('loginContent').hidden=recoveryActive;$('cloudSetup').hidden=officialCloud;
 $('authLocal').hidden=officialCloud||!authReady||authBusy||recoveryActive;
 $('settingsLoginActions').hidden=connected;
 const email=connected?String(cloudSession.user.email||'E-mail indisponível'):'Modo local';
 $('sessionEmail').textContent=email;$('sessionEmail').title=email;
 $('sessionInitial').textContent=connected&&email?email[0].toUpperCase():'L';
 $('sessionLabel').textContent=connected?'Conta conectada':'Sem login';
 $('settingsAccountEmail').textContent=email;
 $('cloudLogout').hidden=!connected;$('localLogin').hidden=connected;
 if(open!==wasOpen){window.scrollTo(0,0);if(!open&&!recoveryActive&&authReady)$('cloudEmail').focus({preventScroll:true})}
}
function resetPasswordVisibility(){
 $('cloudPassword').type='password';$('togglePassword').textContent='Mostrar';$('togglePassword').setAttribute('aria-pressed','false');
}
$('togglePassword').onclick=()=>{const show=$('cloudPassword').type==='password';$('cloudPassword').type=show?'text':'password';$('togglePassword').textContent=show?'Ocultar':'Mostrar';$('togglePassword').setAttribute('aria-pressed',String(show))};
$('authLocal').onclick=()=>{if(officialCloud||!authReady||authBusy||recoveryActive)return;authLocalMode=true;resetPasswordVisibility();$('cloudPassword').value='';setPage('overview');cloudButtons()};
$('localLogin').onclick=$('settingsLogin').onclick=()=>goCloudLogin();
function endCloudSession(message){
 cloudSession=null;authLocalMode=false;$('cloudPassword').value='';$('cloudEmail').value='';resetPasswordVisibility();$('cloudList').replaceChildren();status5('cloudStatus',message);cloudButtons();
}
function cloudButtons(){const on=!!cloudSession,blocked=on||!authReady||authBusy||recoveryActive||!cloudConfig;if(typeof refreshExpertAuth==='function')refreshExpertAuth();if(typeof refreshMultiAuth==='function')refreshMultiAuth();$('cloudSignup').disabled=blocked;$('cloudRecover').disabled=blocked;for(const id of ['cloudLogout','cloudPull','cloudPush'])$(id).disabled=!on;$('cloudLogin').disabled=blocked;$('cloudLogin').textContent=authBusy&&!on&&!recoveryActive?'Aguarde...':'Entrar';updateCloudSummary();updateLoginShell()}
function applyCloudConfig(cfg){cloudConfig=validateCloud(cfg.url,cfg.key);if(officialCloud){$('cloudUrl').readOnly=true;$('cloudKey').readOnly=true;$('cloudConfig').disabled=true;}$('cloudUrl').value=cloudConfig.url;$('cloudKey').value=cloudConfig.key;$('cloudSetup').open=false;cloudButtons()}
$('settingsLocal').onclick=()=>{setPage('mygames');$('savedList').scrollIntoView({block:'nearest'})};
$('settingsRestore').onclick=()=>{setPage('mygames');$('restoreFile').click()};

function authErrorText(code,status,operation){
 const byCode={invalid_credentials:'E-mail ou senha incorretos. Confira os dados ou use Esqueci minha senha.',email_not_confirmed:'E-mail ainda não confirmado. Abra a mensagem de confirmação enviada ao endereço cadastrado.',email_address_not_authorized:'O serviço de e-mail do projeto não está autorizado a enviar para este endereço. Solicite auxílio ao administrador.',otp_expired:'Este link expirou ou já foi usado. Solicite outro link.',user_already_exists:'Não foi possível criar a conta novamente. Se já tiver cadastro, use Entrar ou Esqueci minha senha.',email_exists:'Não foi possível criar a conta novamente. Se já tiver cadastro, use Entrar ou Esqueci minha senha.',weak_password:'Senha não atende aos requisitos de segurança. Use pelo menos 8 caracteres e uma senha exclusiva.',over_email_send_rate_limit:'Limite de e-mails atingido. Aguarde antes de tentar novamente.',over_request_rate_limit:'Muitas solicitações. Aguarde alguns minutos.',signup_disabled:'O cadastro de novos usuários está desabilitado. Contate o administrador.',same_password:'Escolha uma senha diferente da atual.',session_not_found:'Link ou sessão de recuperação expirado. Solicite novo link.',bad_jwt:'Link inválido ou expirado. Solicite nova recuperação.'};
 if(byCode[code])return byCode[code];
 if(status===429)return 'Muitas tentativas. Aguarde antes de tentar novamente.';
 if(operation==='login'&&status===400)return 'Não foi possível entrar. Confira e-mail e senha, confirme seu e-mail ou use Esqueci minha senha.';
 if(operation==='recover')return 'Não foi possível enviar a recuperação agora. Tente mais tarde ou contate o administrador.';
 if(operation==='signup')return 'Cadastro não concluído. Verifique os dados e a disponibilidade de envio de e-mail.';
 if(operation==='reset')return 'Não foi possível atualizar a senha. Verifique os requisitos ou solicite um novo link.';
 return 'Falha de autenticação (HTTP '+status+'). Contate o administrador se persistir.';
}
async function cloudRequest(path,method='GET',body,authed=true){
 if(!cloudConfig)throw Error('Configure seu projeto Supabase.');
 if(authed&&!cloudSession)throw Error('Entre para sincronizar.');
 const session=cloudSession,config=cloudConfig;const headers={apikey:config.key,'Content-Type':'application/json'};if(authed)headers.Authorization='Bearer '+session.access_token;
 if(method==='POST'&&path.startsWith('/rest/v1/')&&!path.startsWith('/rest/v1/rpc/'))headers.Prefer='return=minimal';
 const r=await fetch(config.url+path,{method,headers,body:body===undefined?undefined:JSON.stringify(body),credentials:'omit',referrerPolicy:'no-referrer',cache:'no-store'});
 if(authed&&cloudSession!==session)throw Error('A conta mudou; operação interrompida.');
 if(!r.ok){if(path.startsWith('/auth/v1/')&&!authed){let e;try{e=await r.json()}catch(_){}const op=path.includes('/token')?'login':path.includes('/signup')?'signup':path.includes('/recover')?'recover':'auth';throw Error(authErrorText(e?.error_code||e?.code,r.status,op))}if(r.status===401&&authed){endCloudSession('Sessão expirada ou não autorizada. Entre novamente.');throw Error('Sessão expirada ou não autorizada. Entre novamente.')} if(r.status===409)throw Error('Conflito de registro na nuvem; baixe e confira antes de enviar novamente.');throw Error('Supabase retornou HTTP '+r.status+'. Confira credenciais, schema e políticas RLS.')}
 const t=await r.text();if(authed&&cloudSession!==session)throw Error('A conta mudou; operação interrompida.');return t?JSON.parse(t):null
}
$('cloudConfig').onclick=async()=>{if(officialCloud||authBusy||recoveryActive)return;try{const next=validateCloud($('cloudUrl').value,$('cloudKey').value);cloudSession=null;applyCloudConfig(next);$('cloudList').innerHTML='';try{await dbSet('cloudConfig',cloudConfig);status5('cloudStatus','Configuração pública salva. Entre com uma conta criada no seu projeto.')}catch(e){status5('cloudStatus','Configuração válida nesta sessão. Não foi persistida.')}}catch(e){status5('cloudStatus',e.message)}};
$('loginForm').onsubmit=async e=>{e.preventDefault();if(!authReady||authBusy||recoveryActive||cloudSession)return;authBusy=true;cloudButtons();try{
 if(!cloudConfig)throw Error('Salve a configuração primeiro.');
 const email=$('cloudEmail').value.trim(),password=$('cloudPassword').value;if(!email||!password)throw Error('Preencha e-mail e senha.');$('cloudLogin').disabled=true;
 const s=await cloudRequest('/auth/v1/token?grant_type=password','POST',{email,password},false);
 if(!s?.access_token||!s.user?.id)throw Error('Resposta de autenticação inválida.');cloudSession={access_token:s.access_token,user:s.user};authLocalMode=false;
 status5('cloudStatus','Conectado como '+s.user.email+'. A sessão está apenas na memória desta aba.')
 }catch(e){cloudSession=null;status5('cloudStatus',e.message)}finally{authBusy=false;$('cloudPassword').value='';resetPasswordVisibility();cloudButtons()}};
$('cloudLogout').onclick=()=>{
 const session=cloudSession,cfg=cloudConfig;if(!session)return;
 // Lock immediately; revoking this session is best-effort and cannot invalidate a subsequent login.
 endCloudSession('Sessão local encerrada. Entre para acessar novamente.');
 if(cfg)fetch(cfg.url+'/auth/v1/logout?scope=local',{method:'POST',headers:{apikey:cfg.key,Authorization:'Bearer '+session.access_token},credentials:'omit',cache:'no-store',referrerPolicy:'no-referrer'}).catch(()=>{});
};
async function listCloud(){
 const session=cloudSession;const out=[];for(let start=0;start<1000;start+=100){if(!session||cloudSession!==session)throw Error('A conta mudou; operação interrompida.');const r=await cloudRequest('/rest/v1/lab5_portfolios?select=id,payload&order=id.asc&limit=100&offset='+start);if(!Array.isArray(r))throw Error('Resposta inesperada.');for(const x of r){const normalized=Lab5.normalizeRecord(x.payload);if(x.id!==normalized.id)throw Error('Identidade de carteira não corresponde.');out.push(normalized)}if(r.length<100)return out}throw Error('Mais de 1.000 carteiras na nuvem; use exportação administrativa.')
}
function goCloudLogin(){if(cloudSession){setPage('settings');return}authLocalMode=false;status5('cloudStatus','Entre com sua conta para acessar os recursos da nuvem.');cloudButtons();$('cloudEmail').focus({preventScroll:true})}
async function saveRecordCloud(id,button){
 if(!cloudSession){goCloudLogin();return}
 const r=records.find(x=>x.id===id);if(!r)return;
 const session=cloudSession;
 if(!confirm('Salvar uma cópia de "'+r.name+'" no banco da conta '+session.user.email+'? Inclui os jogos e, se houver, nomes e cotas dos participantes.'))return;
 button.disabled=true;
 try{
  status5('savedCloudStatus','Consultando o banco...');
  const rows=await cloudRequest('/rest/v1/lab5_portfolios?select=id,payload&id=eq.'+encodeURIComponent(id));
  if(cloudSession!==session)throw Error('A conta mudou; operação interrompida.');
  if(!Array.isArray(rows)||rows.length>1)throw Error('Resposta inesperada do banco.');
  if(rows.length){const old=Lab5.normalizeRecord(rows[0].payload);if(JSON.stringify(old)!==JSON.stringify(r))throw Error('Há uma versão diferente no banco. Nenhum registro foi sobrescrito.');status5('savedCloudStatus','Carteira já salva no banco. Nenhuma cópia duplicada criada.');return}
  await cloudRequest('/rest/v1/lab5_portfolios','POST',{id:r.id,user_id:session.user.id,payload:r});
  status5('savedCloudStatus','Carteira "'+r.name+'" salva no banco com sucesso.');
 }catch(e){status5('savedCloudStatus','Não foi possível confirmar a gravação no banco. A carteira local foi preservada. '+e.message)}finally{button.disabled=false}
}
$('savedCloudPull').onclick=async()=>{
 if(!cloudSession){goCloudLogin();return}
 const session=cloudSession;$('savedCloudPull').disabled=true;
 try{status5('savedCloudStatus','Carregando suas carteiras...');const items=await listCloud();if(cloudSession!==session)throw Error('A conta mudou; operação interrompida.');const r=mergeRecords(items),ok=await persistRecords();renderSaved();renderCloud(items);status5('savedCloudStatus',items.length+' no banco; '+r.added+' novas; '+r.conflicts+' conflitos preservados.'+(ok?'':' A cópia local não foi persistida; exporte um backup JSON.'))}catch(e){status5('savedCloudStatus',e.message)}finally{$('savedCloudPull').disabled=false}
};
function renderCloud(cloudRecords){
 $('cloudList').innerHTML=cloudRecords.length?'<h3>Minhas carteiras na nuvem</h3>'+cloudRecords.map(r=>'<div class="pro-card"><div class="card-head"><div><strong>'+esc(r.name)+'</strong><p class="hint">'+recordTitle(r)+' · '+r.games.length+' jogos</p></div><button class="btn secondary" data-cloud-delete="'+r.id+'">Excluir da nuvem</button></div></div>').join(''):'<p class="hint">Nenhuma carteira na nuvem.</p>';
 document.querySelectorAll('[data-cloud-delete]').forEach(b=>b.onclick=async()=>{if(!confirm('Excluir da nuvem esta carteira? A cópia local permanece.'))return;try{await cloudRequest('/rest/v1/lab5_portfolios?id=eq.'+encodeURIComponent(b.dataset.cloudDelete),'DELETE');renderCloud(await listCloud());status5('cloudStatus','Registro excluído da nuvem.')}catch(e){status5('cloudStatus',e.message)}})
}
$('cloudPull').onclick=async()=>{const session=cloudSession;try{status5('cloudStatus','Consultando suas carteiras...');const items=await listCloud();if(!session||cloudSession!==session)throw Error('A conta mudou; operação interrompida.');const r=mergeRecords(items);await persistRecords();renderSaved();renderCloud(items);status5('cloudStatus',r.added+' recebidas; '+r.conflicts+' conflitos mantiveram cópia local; '+items.length+' registros na nuvem.')}catch(e){status5('cloudStatus',e.message)}};
$('cloudPush').onclick=async()=>{if(!records.length){status5('cloudStatus','Nenhuma carteira local.');return}if(!confirm('Enviar todas as carteiras deste navegador à conta conectada, incluindo nomes e cotas de bolões? Certifique-se de que são suas.'))return;
 const session=cloudSession;try{const known=await listCloud();if(!session||cloudSession!==session)throw Error('A conta mudou; operação interrompida.');const map=new Map(known.map(r=>[r.id,r])),newRows=[],conflicts=[];for(const r of records){const old=map.get(r.id);if(!old)newRows.push({id:r.id,user_id:session.user.id,payload:r});else if(JSON.stringify(old)!==JSON.stringify(r))conflicts.push(r.id)}
 let sent=0;for(let i=0;i<newRows.length;i+=20){if(cloudSession!==session)throw Error('A conta mudou; operação interrompida.');const batch=newRows.slice(i,i+20);await cloudRequest('/rest/v1/lab5_portfolios','POST',batch);sent+=batch.length;status5('cloudStatus',sent+' de '+newRows.length+' enviados.')}
 if(cloudSession!==session)throw Error('A conta mudou; operação interrompida.');renderCloud(await listCloud());status5('cloudStatus',sent+' enviados; '+conflicts.length+' conflitos não sobrescritos. Registros iguais foram ignorados.')
 }catch(e){status5('cloudStatus','Envio interrompido; lotes anteriores podem ter sido gravados. '+e.message)}
};
const proInit=(async function initProfessional(){
 try{installEmbedded()}catch(e){status5('allStatus','Falha na base incorporada: '+e.message)}
 if(fullRows.length){$('exportAll').disabled=false;render()}
 try{
  proDb=await openProDb();const saved=await dbGet('records');if(saved){if(!Array.isArray(saved))throw Error('Carteiras locais inválidas.');records=saved.map(Lab5.normalizeRecord)}
  const bases=await dbGet('bases');if(bases){
   const candidateVirada=bases.virada?Lab.parseCSV(bases.virada):viradaRows;
   const candidateFull=bases.full?Lab4.parseGeneralCSV(bases.full):fullRows;
   const q=Lab4.integrity(candidateFull,candidateVirada);
   if(q.mismatches.length)throw Error('Histórico local divergente; base incorporada foi mantida.');
   // Never replace a newer complete bundled history with an older or incomplete snapshot.
   if(candidateFull.length&&q.complete&&candidateFull.at(-1).contest>= (fullRows.at(-1)?.contest??0)){fullRows=candidateFull;$('exportAll').disabled=false;status5('allStatus',q.count+' concursos restaurados do banco local · até '+dateFmt(q.last.date)+' · '+q.matched+' edições conferidas.')}
   const check=Lab4.integrity(fullRows,candidateVirada);if(!check.mismatches.length&&candidateVirada.at(-1).year>=viradaRows.at(-1).year)viradaRows=candidateVirada;
   rows=activeBase==='all'?fullRows:viradaRows;render()
  }
  const cfg=officialCloud?null:await dbGet('cloudConfig');if(cfg){try{applyCloudConfig(cfg);status5('cloudStatus','Configuração pública carregada. Entre novamente para sincronizar.')}catch(e){status5('cloudStatus','Configuração local inválida: '+e.message)}}
  status5('storeStatus',records.length+' carteiras disponíveis no banco deste navegador.');
 }catch(e){status5('storeStatus','Atenção: '+e.message+' · faça backup JSON; sincronização é opcional.')}
 if(!cloudConfig){try{const deployed=JSON.parse($('deploymentCloud').textContent);if(deployed){applyCloudConfig(deployed);status5('cloudStatus','')}}catch(e){status5('cloudStatus','Configuração do site inválida: '+e.message)}}
 if(!cloudConfig)status5('cloudStatus','Servidor não configurado. Configure o Supabase ou use o modo local na versão portátil.');authReady=true;renderSaved();updateBaseInfo();cloudButtons();$('budgetRun').onclick()
})();
