const assert=require('node:assert/strict'),fs=require('node:fs'),L=require('./engine'),A=require('./analytics'),S=require('./statistical_lab');
const virada=L.parseCSV(fs.readFileSync('dados/mega_da_virada.csv','utf8')),full=A.parseGeneralCSV(fs.readFileSync('dados/megasena_completa.csv','utf8'));
for(const rows of [virada,full,virada.slice(-6)]){
 const r=S.chronology(rows),ref=A.validateForecast(rows,{maxTests:100,recent:20});
 assert.equal(r.n,ref.n);assert.equal(r.first,ref.first);assert.equal(r.last,ref.last);
 r.models.forEach((m,i)=>{
  assert.ok(Math.abs(m.brier-ref.models[i].brier)<1e-10);
  assert.ok(Math.abs(m.logloss-ref.models[i].logloss)<1e-10);
  assert.equal(m.bins.reduce((s,b)=>s+b.count,0),60*r.n);
  assert.equal(m.bins.reduce((s,b)=>s+b.observed,0),6*r.n);
  assert.ok(Math.abs(m.bins.reduce((s,b)=>s+b.predicted,0)-6*r.n)<1e-8);
  assert.ok(m.targets.every(t=>t.trainThrough<t.contest));
  assert.equal(m.halves.length,r.n===1?0:2);
 });
 assert.ok(Math.abs(r.models[0].brier-.09)<1e-12);
}
const changed=virada.map(x=>({...x,nums:[...x.nums]}));changed.at(-1).nums=[1,2,3,4,5,6];
assert.deepEqual(S.chronology(changed).models.map(m=>m.targets.slice(0,-1)),S.chronology(virada).models.map(m=>m.targets.slice(0,-1)));
assert.throws(()=>S.chronology(virada.slice(0,5)),/seis concursos/);
assert.throws(()=>S.chronology([...virada,virada[0]]),/duplicados/);
const d=S.audit([[1,2,3,4,5,6,7],[1,2,3,4,5,6],[6,5,4,3,2,1]]);
assert.equal(d.metrics.total,9);assert.equal(d.metrics.covered,7);assert.equal(d.metrics.repeated,2);assert.equal(d.fullDuplicateGames,1);assert.equal(d.overlaps[6],3);
assert.equal(d.usage.reduce((s,v)=>s+v,0),19);assert.equal(S.audit([[1,2,3,4,5,6]]).pairCount,0);
assert.throws(()=>S.audit([[1,1,2,3,4,5]]),/distintas/);
const sim=L.simulate(virada,{draws:1000,count:10,size:10,seed:2026});
assert.equal(sim.checkpoints.length,10);assert.equal(sim.checkpoints[0].draws,100);
assert.deepEqual(sim.strategies.map(s=>sim.checkpoints.at(-1).rates[s.mode]),[.05,.05,.053,.045]);
const m=S.monteSummary(sim);assert.equal(m[0].hits,0);assert.ok(m[0].exact>0);assert.equal(m[0].nominal,2100);
assert.ok(m.every(x=>Math.abs(x.expected-x.exact*1000)<1e-12&&x.interval[1]>0));
console.log('OK: cronologia sem vazamento, calibração, referência matemática, duplicidade, cobertura, Monte Carlo.');
