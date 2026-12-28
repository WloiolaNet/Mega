/* MegaSena Lab 6.0 — probabilidades exatas, evolução de carteiras, laboratório e gestão. */
(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory(require('./engine'),require('./professional'));else root.Lab6=factory(root.Lab,root.Lab5)})(typeof globalThis!=='undefined'?globalThis:this,function(Lab,P){
'use strict';
const range=n=>Array.from({length:n},(_,i)=>i),sum=a=>a.reduce((s,v)=>s+v,0);
const rank=range(7).map(k=>range(60).map(n=>Lab.comb(n,k)));
function mark(g,k,table){const a=g.slice().sort((x,y)=>x-y).map(n=>n-1);function rec(i,left,r,j){if(!left){table[r]=1;return}for(let p=i;p<=a.length-left;p++)rec(p+1,left-1,r+rank[j][a[p]],j+1)}rec(0,k,0,1)}
/* For every possible SIX-number result, test whether at least one selected ticket contains
   a subset of length 4 or 5. Distinct outcomes, not sum of overlapping per-ticket odds.
   Universe option only for brute-force verification in tests; production always 60. */
function exactPortfolio(games,{universe=60}={}){
 if(!P.safeGames(games)||!Number.isInteger(universe)||universe<6||universe>60||games.some(g=>g.some(n=>n>universe)))throw Error('Carteira ou universo inválido.');
 const total=Lab.comb(universe,6),four=new Uint8Array(Lab.comb(universe,4)),five=new Uint8Array(Lab.comb(universe,5));
 games.forEach(g=>{mark(g,4,four);mark(g,5,five)});
 const six=Lab.coveredCombinations(games);let c4=0,c5=0,done=0,a=0,b=1;
 const r1=rank[1],r2=rank[2],r3=rank[3],r4=rank[4],r5=rank[5],limit=universe;
 function step(pairs=2){
  if(!Number.isInteger(pairs)||pairs<1)throw Error('Lote inválido.');
  for(let round=0;round<pairs&&a<limit-5;round++){
   const aa=r1[a],bb=r1[b],ab=aa+r2[b];
   for(let c=b+1;c<limit-3;c++){const abc=ab+r3[c],ac=aa+r2[c],bc=bb+r2[c];
    for(let d=c+1;d<limit-2;d++){const abcd=abc+r4[d],abd=ab+r3[d],acd=ac+r3[d],bcd=bc+r3[d],ad=aa+r2[d],bd=bb+r2[d],cd=r1[c]+r2[d];
     for(let e=d+1;e<limit-1;e++){
      const abcde=abcd+r5[e],abce=abc+r4[e],abde=abd+r4[e],acde=acd+r4[e],bcde=bcd+r4[e],cde=cd+r3[e],abe=ab+r3[e],ace=ac+r3[e],ade=ad+r3[e],bce=bc+r3[e],bde=bd+r3[e];
      const fourWithoutF=four[abcd]||four[abce]||four[abde]||four[acde]||four[bcde];
      for(let f=e+1;f<limit;f++){
       const f5=r5[f],f4=r4[f];
       if(five[abcde]||five[abcd+f5]||five[abce+f5]||five[abde+f5]||five[acde+f5]||five[bcde+f5]){c5++;c4++}
       else if(fourWithoutF||four[abc+f4]||four[abd+f4]||four[abe+f4]||four[acd+f4]||four[ace+f4]||four[ade+f4]||four[bcd+f4]||four[bce+f4]||four[bde+f4]||four[cde+f4])c4++;
       done++;
      }
     }
    }
   }
   b++;if(b>=limit-4){a++;b=a+1}
  }
  return {done,total,complete:a>=limit-5};
 }
 function result(){if(done!==total)throw Error('Auditoria ainda não terminou.');return {total,counts:{quadra:c4,quina:c5,sena:six},probability:{quadra:c4/total,quina:c5/total,sena:six/total},best:{below4:total-c4,quadra:c4-c5,quina:c5-six,sena:six}}}
 return {step,result}
}
function evolutionary(rows,cfg={}) {
 const {count=10,size=6,seed=2026,objective='hybrid',generations=12,population=8,...filters}=cfg;
 if(!Number.isInteger(count)||count<1||count>40||!Number.isInteger(size)||size<6||size>12)throw Error('Laboratório evolutivo: até 40 jogos de 6 a 12 dezenas. Para carteiras maiores, use a otimização gulosa.');
 if(!Number.isInteger(seed)||seed<0||seed>4294967295||![8,12,24].includes(generations)||![6,8,10].includes(population)||!P.objectives[objective])throw Error('Configuração evolutiva inválida.');
 const rng=Lab.seeded(seed),options={...filters,count,size},baseline=Lab.generate(rows,options,rng);
 let evals=0,gen=0,history=[];
 const evaluate=g=>{const metrics=P.metrics(g);evals++;return {g,metrics,score:P.vector(metrics,objective)}};
 const compare=(a,b)=>P.compareVec(a.score,b.score);
 const initial=evaluate(baseline);let pool=[initial],best=initial;
 // Population of complete portfolios; all tickets meet the same user filters.
 function candidate(){return Lab.generate(rows,{...options,count:1},rng)[0]}
 function child(a,b){
  const out=[],seen=new Set(),add=g=>{const k=Lab.key(g);if(!seen.has(k)){seen.add(k);out.push(g)}};
  for(let i=0;i<count;i++){const x=rng()<.5?a.g[i]:b.g[i];add(x)}
  for(const g of a.g){if(out.length>=count)break;add(g)}
  // Mutation: replace one or two distinct games by feasible random candidates.
  const mutations=count>2&&rng()<.35?2:1;
  for(let j=0;j<mutations;j++){
   const idx=Math.floor(rng()*count),old=Lab.key(out[idx]);
   for(let attempt=0;attempt<15;attempt++){const g=candidate(),k=Lab.key(g);if(!seen.has(k)){seen.delete(old);seen.add(k);out[idx]=g;break}}
  }
  return out
 }
 function tournament(){let x=pool[Math.floor(rng()*pool.length)];for(let i=0;i<2;i++){const y=pool[Math.floor(rng()*pool.length)];if(compare(y,x)>0)x=y}return x}
 function step(){
  if(gen>=generations)return {done:gen,total:generations,complete:true,evals};
  if(gen===0){while(pool.length<population)pool.push(evaluate(Lab.generate(rows,options,rng)))}
  pool.sort((a,b)=>compare(b,a));const next=pool.slice(0,2);
  while(next.length<population)next.push(evaluate(child(tournament(),tournament())));
  next.sort((a,b)=>compare(b,a));pool=next;if(compare(pool[0],best)>0)best=pool[0];gen++;
  history.push({generation:gen,c4:best.metrics.c4,c5:best.metrics.c5,c6:best.metrics.c6});
  return {done:gen,total:generations,complete:gen===generations,evals}
 }
 return {step,result(){if(gen!==generations)throw Error('Busca em andamento.');return {baseline:initial.g,games:best.g,before:initial.metrics,after:best.metrics,history,seed,objective,generations,population,evals,count,size}}}
}
// A chronological feature table. At contest i only rows [0,i) are visible.
function features(rows){
 const W=[5,20,100],counts=Array.from({length:3},()=>new Int32Array(60)),total=new Int32Array(60),last=new Int32Array(60).fill(-1),conditionalSeen=new Int32Array(60),conditionalHit=new Int32Array(60);
 let prev=new Set(),out=[];
 for(let i=0;i<=rows.length;i++){
  const n=i<rows.length?rows[i].contest:null,X=[],Y=i<rows.length?new Set(rows[i].nums):null;
  for(let j=0;j<60;j++){
   const was=prev.has(j+1),gap=last[j]<0?Math.min(i,50):Math.min(i-last[j]-1,50);
   const long=(total[j]+2)/(i+20),short=W.map((w,k)=>(counts[k][j]+2)/(Math.min(w,i)+20));
   const cond=was?(conditionalHit[j]+2)/(conditionalSeen[j]+20):long;
   // Centered/scaled features, no date/number leakage.
   const x=[1,(long-.1)*8,(short[0]-.1)*8,(short[1]-.1)*8,(short[2]-.1)*8,(gap-9)/25,was?1:0,(cond-.1)*8];
   X.push({x,long,short:short[1],cond,y:Y?Number(Y.has(j+1)):null});
  }
  out.push({contest:n,items:X});
  if(i===rows.length)break;
  for(const v of prev){conditionalSeen[v-1]++;if(Y.has(v))conditionalHit[v-1]++}
  for(const v of rows[i].nums){total[v-1]++;last[v-1]=i;for(const c of counts)c[v-1]++}
  for(let k=0;k<W.length;k++)if(i>=W[k])for(const v of rows[i-W[k]].nums)counts[k][v-1]--;
  prev=Y
 }
 return out
}
const sigmoid=x=>1/(1+Math.exp(-Math.max(-35,Math.min(35,x))));
function calibrate(logits){
 // Equal marginal sum: exactly six numbers in every actual draw.
 let lo=-35,hi=35;for(let i=0;i<50;i++){const m=(lo+hi)/2,s=sum(logits.map(z=>sigmoid(z+m)));if(s>6)hi=m;else lo=m}return logits.map(z=>sigmoid(z+(lo+hi)/2))
}
const dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0);
function train(data,lambda,epochs=30){
 const w=[Math.log(1/9),0,0,0,0,0,0,0];
 const count=data.length*60;if(!count)throw Error('Treino vazio.');
 for(let epoch=0;epoch<epochs;epoch++){
  const grad=Array(w.length).fill(0);
  for(const r of data)for(const a of r.items){const d=sigmoid(dot(w,a.x))-a.y;for(let j=0;j<w.length;j++)grad[j]+=d*a.x[j]}
  for(let j=0;j<w.length;j++)w[j]-=.6*(grad[j]/count+(j?lambda*w[j]:0))
 }
 return w
}
function prediction(r,mode,w){
 if(mode==='uniform')return Array(60).fill(.1);
 const logits=r.items.map(a=>{if(mode==='logistic')return dot(w,a.x);const p=mode==='bayes'?a.long:mode==='recent'?a.short:a.cond;return Math.log(p/(1-p))});
 return calibrate(logits)
}
function scores(data,mode,w,seed=2026){
 const rng=Lab.seeded(seed);let b=0,loss=0,hits=0;
 for(const r of data){const p=prediction(r,mode,w),ties=range(60).map(()=>rng());for(let j=0;j<60;j++){const y=r.items[j].y,q=Math.min(1-1e-12,Math.max(1e-12,p[j]));b+=(p[j]-y)**2;loss-=y*Math.log(q)+(1-y)*Math.log(1-q)}
  const top=range(60).sort((a,b)=>p[b]-p[a]||ties[a]-ties[b]).slice(0,6);hits+=sum(top.map(j=>r.items[j].y))
 }
 return {mode,brier:b/(data.length*60),logloss:loss/(data.length*60),meanTop6:hits/data.length,n:data.length}
}
function intelligence(rows,{maxRows=2000}={}){
 if(!Array.isArray(rows)||rows.length<150||![500,1000,2000,5000].includes(maxRows))throw Error('São necessários ao menos 150 concursos. Use a base geral e um período maior.');
 const ordered=rows.slice().sort((a,b)=>a.contest-b.contest).slice(-maxRows),f=features(ordered),all=f.slice(20,-1),n=all.length;
 const i1=Math.floor(n*.6),i2=Math.floor(n*.8),tr=all.slice(0,i1),val=all.slice(i1,i2),test=all.slice(i2);
 // Tune only on validation. Fit selected lambda on train+validation, then evaluate untouched chronological holdout.
 const candidates=[.001,.01,.1,1].map(lambda=>{const w=train(tr,lambda);return {lambda,score:scores(val,'logistic',w).brier}}).sort((a,b)=>a.score-b.score||a.lambda-b.lambda);
 const lambda=candidates[0].lambda,w=train(all.slice(0,i2),lambda);
 const models=['uniform','bayes','recent','conditional','logistic'].map(m=>scores(test,m,w));
 const next=prediction(f.at(-1),'logistic',w);
 return {models,lambda,candidates,train:tr.length,validation:val.length,test:test.length,trainRange:[tr[0].contest,tr.at(-1).contest],validationRange:[val[0].contest,val.at(-1).contest],testRange:[test[0].contest,test.at(-1).contest],next,w}
}
function moneySplit(cents,shares){
 if(!Number.isSafeInteger(cents)||cents<0||!Array.isArray(shares)||!shares.length||shares.some(x=>!Number.isInteger(x)||x<1||x>10000)||sum(shares)>1000000)throw Error('Valores de cotas inválidos.');
 const total=BigInt(sum(shares)),n=BigInt(cents),parts=shares.map((s,i)=>{const m=n*BigInt(s);return {i,value:Number(m/total),rem:m%total}});
 const left=cents-sum(parts.map(x=>x.value));parts.slice().sort((a,b)=>a.rem===b.rem?a.i-b.i:a.rem>b.rem?-1:1).slice(0,left).forEach(p=>p.value++);
 return parts.map(p=>p.value)
}
function ledger(record,result,paid=[],rates=[null,null,null]){
 const costCents=Math.round(sum(record.games.map(g=>Lab.comb(g.length,6)))*record.price*100),shares=record.group.map(x=>x.shares),costs=shares.length?moneySplit(costCents,shares):[];
 const matches=result?P.against(record.games,result):null,counts=matches?['quadra','quina','sena'].map(k=>sum(matches.map(m=>m.prizes[k]))):null;
 const rateValid=rates.length===3&&rates.every(r=>r===null||(Number.isSafeInteger(r)&&r>=0));
 if(!rateValid)throw Error('Rateio inválido.');
 const payout=counts&&counts.every((c,i)=>c===0||rates[i]!==null)?sum(counts.map((c,i)=>c*(rates[i]??0))):null;
 if(payout!==null&&!Number.isSafeInteger(payout))throw Error('Valor de prêmio excede precisão segura.');
 const payouts=payout!==null&&shares.length?moneySplit(payout,shares):null;
 const rows=record.group.map((p,i)=>{const v=paid[i]??0;if(!Number.isSafeInteger(v)||v<0)throw Error('Valor declarado inválido.');return {...p,cost:costs[i],paid:v,balance:costs[i]-v,payout:payouts?payouts[i]:null}});
 return {costCents,counts,payout,rows,paid:sum(rows.map(x=>x.paid))}
}
function performance(records,full,virada){
 const out=records.map(r=>{
  const result=P.targetResult(r,full,virada),nominal=sum(r.games.map(g=>Lab.comb(g.length,6))),best=result?Math.max(...P.against(r.games,result).map(x=>x.hits)):null;
  // Strict pre-result indication: saved timestamp local civil day before draw date.
  const dateParts=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date(r.created)).map(x=>[x.type,x.value])),day=dateParts.year+'-'+dateParts.month+'-'+dateParts.day,pre=result?day<result.date:false;
  return {id:r.id,name:r.name,target:r.target,kind:r.kind,nominal,best,confirmed:r.confirmed,pre,result,group:r.group.length,method:r.generation?.method||'Não informado'}
 });
 return {records:out,pending:out.filter(r=>!r.result).length,completed:out.filter(r=>r.result).length,pre:out.filter(r=>r.pre).length,declared:out.filter(r=>r.confirmed).length,thresholds:[4,5,6].map(k=>out.filter(r=>r.best!==null&&r.best>=k).length)}
}
return {exactPortfolio,evolutionary,features,intelligence,calibrate,moneySplit,ledger,performance}
});
