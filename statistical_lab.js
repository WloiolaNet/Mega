// 8.5: local, descriptive validation and coverage audit. No remote calls.
(function(root,factory){
 if(typeof module==='object'&&module.exports)module.exports=factory(require('./engine'),require('./analytics'));
 else root.Lab85=factory(root.Lab,root.Lab4);
})(typeof globalThis!=='undefined'?globalThis:this,function(Lab,Lab4){
 'use strict';
 const MODES=['uniform','frequency','recent','contest'];
 const mean=a=>a.reduce((s,x)=>s+x,0)/a.length;
 function chronology(rows,{window=20,maxTests=100,minTrain=5}={}){
  if(!Array.isArray(rows)||!Number.isInteger(window)||window<5||window>100||!Number.isInteger(maxTests)||maxTests<1||maxTests>300||minTrain!==5)throw Error('Configuração de validação inválida.');
  const ordered=rows.slice().sort((a,b)=>a.contest-b.contest);
  if(ordered.length<=minTrain)throw Error('São necessários pelo menos seis concursos no período.');
  if(ordered.some((r,i)=>!Number.isInteger(r.contest)||r.contest<1||!Lab.valid(r.nums)||(i&&r.contest<=ordered[i-1].contest)))throw Error('Histórico inválido ou com concursos duplicados.');
  const first=Math.max(minTrain,ordered.length-maxTests),n=ordered.length-first;
  const all=MODES.map(mode=>({mode,bins:Array.from({length:20},(_,i)=>({low:i/20,high:(i+1)/20,count:0,predicted:0,observed:0})),targets:[]}));
  for(let i=first;i<ordered.length;i++){
   const target=ordered[i],est=Lab4.estimates(ordered.slice(0,i),target.contest,window),w=new Set(target.nums);
   for(const a of all){
    let brier=0,logloss=0;
    est[a.mode].forEach((p,j)=>{
     const y=Number(w.has(j+1)),b=a.bins[Math.min(19,Math.floor(p*20))];
     b.count++;b.predicted+=p;b.observed+=y;
     brier+=(p-y)**2;logloss-=y*Math.log(p)+(1-y)*Math.log(1-p);
    });
    a.targets.push({contest:target.contest,trainThrough:ordered[i-1].contest,trainCount:i,brier:brier/60,logloss:logloss/60});
   }
  }
  const models=all.map(a=>{
   const brier=mean(a.targets.map(t=>t.brier)),logloss=mean(a.targets.map(t=>t.logloss));
   const halves=n>=2?[a.targets.slice(0,Math.floor(n/2)),a.targets.slice(Math.floor(n/2))].map(ts=>({first:ts[0].contest,last:ts.at(-1).contest,n:ts.length,brier:mean(ts.map(t=>t.brier)),logloss:mean(ts.map(t=>t.logloss))})):[];
   return {...a,brier,logloss,halves,bins:a.bins.filter(b=>b.count).map(b=>({...b,meanPrediction:b.predicted/b.count,frequency:b.observed/b.count}))};
  });
  const baseline=models[0];
  models.forEach(m=>{m.brierSkill=1-m.brier/baseline.brier;m.logSkill=1-m.logloss/baseline.logloss;});
  return {schema:1,window,maxTests,n,records:ordered.length,first:ordered[first].contest,last:ordered.at(-1).contest,initialTrain:ordered[first-1].contest,initialTrainCount:first,models};
 }
 function audit(games){
  if(!Array.isArray(games)||games.length<1||games.length>200||!games.every(Lab.validGame))throw Error('Informe de 1 a 200 jogos de 6 a 20 dezenas distintas.');
  const sorted=games.map(g=>g.slice().sort((a,b)=>a-b)),metrics=Lab.portfolioMetrics(sorted),usage=Array(61).fill(0),overlaps=Array(21).fill(0),multiplicity=new Map();
  const entries=sorted.map((g,i)=>{
   g.forEach(n=>usage[n]++);const key=Lab.key(g);const previous=multiplicity.get(key)||0;multiplicity.set(key,previous+1);
   return {index:i+1,numbers:g,nominal:Lab.comb(g.length,6),duplicate:previous>0};
  });
  for(let i=0;i<sorted.length;i++)for(let j=0;j<i;j++)overlaps[Lab.hits(sorted[i],sorted[j])]++;
  return {schema:1,games:entries,metrics,usage:usage.slice(1),pairCount:Lab.comb(sorted.length,2),overlaps,fullDuplicateGames:sorted.length-multiplicity.size};
 }
 function monteSummary(data){
  if(!data||!Number.isInteger(data.draws)||data.draws<1)throw Error('Simulação incompleta.');
  return data.strategies.map(s=>{const hits=s.bestHits[6],expected=data.draws*s.exactSena;
   return {mode:s.mode,hits,expected,observed:hits/data.draws,exact:s.exactSena,interval:Lab.wilson(hits,data.draws),nominal:s.games.reduce((v,g)=>v+Lab.comb(g.length,6),0),distinct:s.covered};
  });
 }
 return {MODES,chronology,audit,monteSummary};
});
