const A=require('node:assert/strict'),fs=require('node:fs'),L=require('./engine'),V=require('./analytics');
const rows=L.parseCSV(fs.readFileSync('dados/mega_da_virada.csv','utf8')),full=V.parseGeneralCSV(fs.readFileSync('dados/megasena_completa.csv','utf8'));
for(const base of [rows,full,rows.slice(-5),[]])for(const mode of ['random','frequent','rare','balanced'])for(const observedOnly of [false,true]){
 const c=L.generationCriteria(base,{mode,observedOnly}),f=L.freq(base),max=Math.max(...f);
 A.equal(c.entries.length,60);
 A.deepEqual(c.allowed,L.universe(base,observedOnly).eligible);
 A.deepEqual(c.weights,c.allowed.map(n=>mode==='frequent'?1+f[n]:mode==='rare'?1+max-f[n]:1));
 A.ok(c.entries.filter(x=>!x.eligible).every(x=>x.weight===0));
}
const c=L.generationCriteria(rows,{mode:'frequent',observedOnly:true});
A.equal(c.entries[9].weight,6);A.equal(c.entries[6].weight,0);A.equal(c.entries[6].weights.frequent,1);
function checkJob(r,opts){const job=L.createCriteriaBacktest(r,opts);while(!job.step().complete){}const d=job.result();A.equal(d.targets.length+d.skipped.length,d.total);for(const m of d.models){A.equal(m.hits.reduce((a,b)=>a+b,0),d.targets.length*d.count);A.equal(m.best.reduce((a,b)=>a+b,0),d.targets.length);}return d}
const opt={count:10,size:6,seed:2026,window:20,maxTests:30,observedOnly:false};
const v=checkJob(rows,opt);A.equal(v.targets.length,12);A.deepEqual(v,checkJob(rows,opt));
const sums=v.models.map(m=>({hits:Array(7).fill(0),best:Array(7).fill(0)}));
for(const target of v.targets){const i=rows.findIndex(x=>x.contest===target.contest),train=rows.slice(Math.max(0,i-20),i);A.equal(target.training,train.length);v.models.forEach((m,j)=>{const g=L.generate(train,{...opt,mode:m.mode},L.seeded((2026+Math.imul(target.contest,1009))>>>0)),h=g.map(x=>L.hits(x,rows[i].nums));h.forEach(n=>sums[j].hits[n]++);sums[j].best[Math.max(...h)]++});}
v.models.forEach((m,j)=>{A.deepEqual(m.hits,sums[j].hits);A.deepEqual(m.best,sums[j].best)});
const f=checkJob(full,opt);A.equal(f.targets.length,30);
const impossible=checkJob(rows,{...opt,count:20,size:20,observedOnly:true,maxLast:0});A.ok(impossible.skipped.length>0);
A.throws(()=>L.createCriteriaBacktest(rows.slice(-5),opt),/6 concursos/);
console.log('OK: pesos reais, quatro métodos, amostragem cronológica sem vazamento, alvos comuns, treino limitado, reprodução e omissão.');
