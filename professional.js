/* MegaSena Lab 5.0 — funções combinatórias, conferência e registros. */
(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory(require('./engine.js'));else root.Lab5=factory(root.Lab)})(typeof globalThis!=='undefined'?globalThis:this,function(Lab){
'use strict';
const objectives={sena:'Sena',quina:'Quina (cobertura de 5)',quadra:'Quadra (cobertura de 4)',hybrid:'Híbrida (prioriza sena)'};
const safeGames=g=>Array.isArray(g)&&g.length>=1&&g.length<=200&&g.every(Lab.validGame);
function sorted(g){return [...g].sort((a,b)=>a-b)}
const rankTable=Array.from({length:7},(_,k)=>Array.from({length:61},(_,n)=>Lab.comb(n-1,k)));
function ranks(g,k,visit){const a=sorted(g);function rec(start,left,rank,i){if(!left){visit(rank);return}for(let j=start;j<=a.length-left;j++)rec(j+1,left-1,rank+rankTable[i][a[j]],i+1)}rec(0,k,0,1)}
const C=Array.from({length:7},(_,k)=>Lab.comb(60,k));
function index(k){const bits=new Uint32Array(Math.ceil(C[k]/32));let total=0;return {gain(g){let x=0;ranks(g,k,r=>{if(!(bits[r>>>5]&(1<<(r&31))))x++});return x},add(g){ranks(g,k,r=>{const i=r>>>5,b=1<<(r&31);if(!(bits[i]&b)){bits[i]|=b;total++}})},count(){return total}}}
function coverage(games,k){if(!safeGames(games)||![4,5,6].includes(k))throw Error('Carteira inválida.');if(k===6)return Lab.coveredCombinations(games);const i=index(k);games.forEach(g=>i.add(g));return i.count()}
function metrics(games){const m=Lab.portfolioMetrics(games);return {...m,c4:coverage(games,4),c5:coverage(games,5),c6:m.covered}}
function vector(m,objective){switch(objective){case 'quadra':return [m.c4,m.c5,m.c6,-m.meanOverlap];case 'quina':return [m.c5,m.c6,m.c4,-m.meanOverlap];case 'hybrid':return [m.c6,m.c4/C[4]+m.c5/C[5],-m.meanOverlap];default:return [m.c6,-m.meanOverlap]}}
function compareVec(a,b){for(let i=0;i<a.length;i++)if(a[i]!==b[i])return a[i]>b[i]?1:-1;return 0}
function createOptimizer(rows,options={}){
 const {count=10,size=6,seed=2026,effort=8,objective='sena',...filters}=options;
 if(!Number.isInteger(seed)||seed<0||seed>4294967295||![4,8,16].includes(effort)||!objectives[objective])throw Error('Semente, intensidade ou objetivo inválido.');
 // Sena original mantém o algoritmo anterior.
 if(objective==='sena'){const j=Lab.createOptimizer(rows,options);return {step:j.step,result:()=>{const out=j.result();return {...out,before:{...out.before,c4:coverage(out.baseline,4),c5:coverage(out.baseline,5)},after:{...out.after,c4:coverage(out.games,4),c5:coverage(out.games,5)},objective}}}}
 const rng=Lab.seeded(seed),cfg={...filters,count,size},baseline=Lab.generate(rows,cfg,rng),before=metrics(baseline);
 const ix={4:index(4),5:index(5),6:index(6)},selected=[],keys=new Set(),uses=Array(61).fill(0);
 let examined=0;
 function score(g){return vector({c4:ix[4].gain(g),c5:ix[5].gain(g),c6:ix[6].gain(g),meanOverlap:g.reduce((n,x)=>n+uses[x],0)},objective)}
 function step(batch=1){const end=Math.min(count,selected.length+batch);while(selected.length<end){
  let best=baseline.find(g=>!keys.has(Lab.key(g))),b=score(best);examined++;
  const seen=new Set([Lab.key(best)]);
  for(let j=0;j<effort;j++){const g=Lab.generate(rows,{...cfg,count:1},rng)[0],k=Lab.key(g);if(keys.has(k)||seen.has(k))continue;seen.add(k);examined++;const v=score(g);if(compareVec(v,b)>0){best=g;b=v}}
  selected.push(best);keys.add(Lab.key(best));best.forEach(n=>uses[n]++);for(const k of [4,5,6])ix[k].add(best);
 }return {done:selected.length,total:count,complete:selected.length===count,examined}}
 function result(){if(selected.length!==count)throw Error('Otimização incompleta.');const after=metrics(selected),better=compareVec(vector(after,objective),vector(before,objective))>=0;return {baseline,games:better?selected:baseline,before,after:better?after:before,keptBaseline:!better,examined,seed,effort,count,size,nominal:count*Lab.comb(size,6),upperBound:Math.min(count*Lab.comb(size,6),Lab.universe(rows,!!filters.observedOnly).possiblePoolDraws),objective}}
 return {step,result};
}
function historical(games,rows,{includeMatches=true}={}){if(!safeGames(games))throw Error('Informe de 1 a 200 jogos de 6 a 20 dezenas distintas.');return games.map((g,i)=>{const a=sorted(g),counts=Array(7).fill(0);let max=0;for(const r of rows){const h=Lab.hits(a,r.nums);counts[h]++;if(h>max)max=h}const last=rows.at(-1),common=last?a.filter(n=>last.nums.includes(n)):[];return {i,g:a,counts,matches:includeMatches?Lab.compare(a,rows):null,max,last:common}})}
function against(games,result){return games.map((g,i)=>{const common=sorted(g).filter(n=>result.nums.includes(n)),hits=common.length;return {i,g:sorted(g),common,hits,prizes:{quadra:Lab.comb(hits,4)*Lab.comb(g.length-hits,2),quina:Lab.comb(hits,5)*Lab.comb(g.length-hits,1),sena:Lab.comb(hits,6)}}})}
// O ano civil na base geral pode ser o seguinte ao da edição da Virada.
// Só reconhecer o concurso agendado quando houver um resultado válido registrado.
const viradaEdition=Object.freeze({year:2026,contest:3100});
function scheduledVirada(r){
 return r.contest===viradaEdition.contest&&r.date>=viradaEdition.year+'-12-31'&&
  r.date<=(viradaEdition.year+1)+'-01-07'&&Lab.valid(r.nums);
}
function targetResult(record,full,virada){
 if(record.kind!=='virada')return full.find(r=>r.contest===record.target)||virada.find(r=>r.contest===record.target);
 const special=virada.find(r=>r.year===record.target);
 if(special||record.target!==viradaEdition.year)return special;
 const general=full.find(scheduledVirada);
 return general&&{...general,year:record.target};
}
function budgetPlan(budget,price){if(!Number.isFinite(budget)||!Number.isFinite(price)||budget<0||price<=0)throw Error('Informe valores válidos.');const cents=Math.round(budget*100),unit=Math.round(price*100);if(unit<1)throw Error('Preço inválido.');return Array.from({length:15},(_,i)=>i+6).map(size=>{const simple=Lab.comb(size,6),count=Math.min(200,Math.floor(cents/(unit*simple))),nominal=count*simple;return {size,count,nominal,cost:nominal*unit/100,upper:Math.min(nominal,Lab.T)/Lab.T}}).filter(x=>x.count>0)}
function simulate(games,draws,seed){if(!safeGames(games)||![1000,10000,50000,100000].includes(draws)||!Number.isInteger(seed)||seed<0||seed>4294967295)throw Error('Parâmetros inválidos.');const rng=Lab.seeded(seed),hits=[0,0,0],pool=Array.from({length:60},(_,i)=>i+1),masks=games.map(g=>new Set(g));let done=0;return {step(batch=1000){const end=Math.min(draws,done+batch);for(;done<end;done++){const a=pool.slice();for(let i=0;i<6;i++){const j=i+Math.floor(rng()*(60-i));[a[i],a[j]]=[a[j],a[i]]}const draw=a.slice(0,6);let max=0;for(const g of masks){let k=0;for(const n of draw)if(g.has(n))k++;if(k>max)max=k;if(max===6)break}for(let k=4;k<=6;k++)if(max>=k)hits[k-4]++}return {done,total:draws,complete:done===draws}},result(){if(done!==draws)throw Error('Simulação incompleta.');return hits.map((count,i)=>({threshold:i+4,count,p:count/draws,ci:Lab.wilson(count,draws)}))}}}

function closure(games,pool){
 if(!safeGames(games)||!Lab.validGame(pool))throw Error('Informe uma carteira e um universo de 6 a 20 dezenas distintas.');
 const a=sorted(pool),groups=games.map(g=>{let mask=0;for(let i=0;i<a.length;i++)if(g.includes(a[i]))mask|=1<<i;return mask});
 const count=[0,0,0];let total=0;
 function pop(x){x=x-((x>>>1)&0x55555555);x=(x&0x33333333)+((x>>>2)&0x33333333);return (((x+(x>>>4))&0x0f0f0f0f)*0x01010101)>>>24}
 function rec(i,left,mask){if(!left){total++;let max=0;for(const g of groups){const h=pop(g&mask);if(h>max)max=h;if(max===6)break}for(let k=4;k<=6;k++)if(max>=k)count[k-4]++;return}for(let j=i;j<=a.length-left;j++)rec(j+1,left-1,mask|1<<j)}
 rec(0,6,0);return {pool:a,total,eventProbability:total/Lab.T,thresholds:count.map((covered,i)=>({hits:i+4,covered,ratio:covered/total,guaranteed:covered===total}))}
}

const uuid=()=>globalThis.crypto?.randomUUID?.()||'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g,c=>{const r=Math.floor(Math.random()*16);return (c==='x'?r:(r&3)|8).toString(16)});
const validId=s=>typeof s==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(s);
// Compact, bounded audit. The full historical dataset stays in the independent JSON export.
function normalizeAudit(a,games){
 if(!a||typeof a!=='object'||!Array.isArray(a.games)||a.games.length!==games.length||!Array.isArray(a.weights)||a.weights.length!==60||!a.settings||!a.coverage)return undefined;
 const n=(v,min,max)=>Number.isSafeInteger(v)&&v>=min&&v<=max;
 const str=(v,max)=>typeof v==='string'?v.slice(0,max):'';
 const settings=a.settings,rows=a.records;
 if(!n(rows,1,100000)||!n(a.firstContest,1,100000)||!n(a.lastContest,a.firstContest,100000)||!['random','frequent','rare','balanced'].includes(settings.mode)||!n(settings.size,6,20)||!n(settings.count,1,200)||settings.count!==games.length||games.some(g=>g.length!==settings.size)||!Number.isFinite(settings.price)||settings.price<.01||settings.price>100000||!n(settings.maxLast,0,6)||!Number.isFinite(Date.parse(a.created)))return undefined;
 const weights=a.weights.map((x,i)=>{if(!x||x.number!==i+1||!n(x.count,0,rows)||!n(x.weight,0,rows+1)||typeof x.eligible!=='boolean'||!x.weights||!['random','frequent','rare','balanced'].every(k=>n(x.weights[k],1,rows+1))||x.weight!==(x.eligible?x.weights[settings.mode]:0))return null;return {number:i+1,count:x.count,frequency:x.count/rows,eligible:x.eligible,weight:x.weight,weights:{random:x.weights.random,frequent:x.weights.frequent,rare:x.weights.rare,balanced:x.weights.balanced},usedInGames:games.filter(g=>g.includes(i+1)).length}});
 if(weights.some(x=>!x))return undefined;
 const details=a.games.map((x,i)=>{if(!x||x.index!==i+1||!Array.isArray(x.numbers)||JSON.stringify(sorted(x.numbers))!==JSON.stringify(games[i])||!n(x.maxHistorical,0,6)||!n(x.last,0,6)||!Array.isArray(x.counts)||x.counts.length!==7||!x.counts.every(y=>n(y,0,rows))||x.counts.reduce((t,y)=>t+y,0)!==rows)return null;return {index:i+1,numbers:[...games[i]],maxHistorical:x.maxHistorical,bestContest:n(x.bestContest,1,100000)?x.bestContest:null,counts:[...x.counts],last:x.last}});
 if(details.some(x=>!x))return undefined;
 const nominal=games.reduce((t,g)=>t+Lab.comb(g.length,6),0),unique=a.coverage.unique;
 if(!n(unique,1,Math.min(nominal,Lab.T)))return undefined;
 const p=a.provenance||{};
 return {schema:1,version:str(a.version,20),created:new Date(a.created).toISOString(),base:str(a.base,120),period:str(a.period,120),records:rows,firstContest:a.firstContest,lastContest:a.lastContest,settings:{mode:settings.mode,size:settings.size,count:settings.count,price:settings.price,observedOnly:!!settings.observedOnly,even:!!settings.even,bands:!!settings.bands,exclude:!!settings.exclude,maxLast:settings.maxLast},provenance:{kind:str(p.kind,40),seed:n(p.seed,0,4294967295)?p.seed:null,objective:str(p.objective,80)},coverage:{nominal,unique,duplicates:nominal-unique,probabilitySena:unique/Lab.T,costEstimate:nominal*settings.price},weights,games:details,note:'Resumo auditável da geração. A cópia histórica integral está no relatório JSON original; pesos e coincidências não são previsão nem comprovante de aposta.'};
}
function normalizeRecord(x){
 if(!x||!validId(x.id)||typeof x.name!=='string'||!x.name.trim()||x.name.length>100||!['virada','all'].includes(x.kind)||!Number.isInteger(x.target)||x.target<1||(x.kind==='virada'&&(x.target<2009||x.target>2100))||(x.kind==='all'&&x.target>100000)||!safeGames(x.games)||!Number.isFinite(x.price)||x.price<0||x.price>100000||!Number.isFinite(Date.parse(x.created)))throw Error('Registro de palpite inválido.');
 const group=Array.isArray(x.group)?x.group.map(p=>({name:String(p.name??'').trim().slice(0,80),shares:Number(p.shares)})):[];
 if(group.length>100||group.some(p=>!p.name||!Number.isInteger(p.shares)||p.shares<1||p.shares>10000))throw Error('Cotas de bolão inválidas.');
 const r={id:x.id.toLowerCase(),name:x.name.trim(),kind:x.kind,target:x.target,games:x.games.map(sorted),price:x.price,created:new Date(x.created).toISOString(),group,confirmed:x.confirmed===true};
 if(x.generation&&typeof x.generation==='object'){const g=x.generation;if(typeof g.method==='string'&&g.method.length<=80){r.generation={method:g.method,objective:String(g.objective??'').slice(0,80),seed:Number.isInteger(g.seed)&&g.seed>=0&&g.seed<=4294967295?g.seed:null,base:String(g.base??'').slice(0,120)}}}
 const compact=normalizeAudit(x.criteriaReport,r.games);if(compact)r.criteriaReport=compact;
 return r;
}
function makeRecord(input){return normalizeRecord({...input,id:uuid(),created:new Date().toISOString()})}
return {objectives,coverage,metrics,createOptimizer,historical,against,viradaEdition,scheduledVirada,targetResult,budgetPlan,simulate,closure,normalizeAudit,normalizeRecord,makeRecord,safeGames,vector,compareVec};
});
