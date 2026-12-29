const assert=require('node:assert/strict'),fs=require('node:fs'),L=require('./engine'),A=require('./analytics');
const virada=L.parseCSV(fs.readFileSync('dados/mega_da_virada.csv','utf8'));
const full=A.parseGeneralCSV(fs.readFileSync('dados/megasena_completa.csv','utf8'));
for(const r of [virada,virada.slice(-5),full,full.slice(-100)]){
 const profile=A.profile(r),d=A.describeProfile(profile,r.length);
 assert.equal(d.above+d.equal+d.below,60);
 assert.equal(profile.reduce((n,x)=>n+x.count,0),6*r.length);
 assert.equal(d.expectedCount,r.length/10);
 assert.equal(d.never,profile.filter(x=>x.lastContest===null).length);
 assert.equal(d.significant.length,profile.filter(x=>x.adjusted<.05).length);
 assert.ok(Math.abs(d.expectedNever-60*.9**r.length)<1e-10);
}
assert.equal(virada.length,17);
const p=A.profile(virada),d=A.describeProfile(p,17);
assert.equal(d.never,8);assert.equal(d.maxDelay,17);
assert.deepEqual(d.top.map(x=>x.number),[10,33]);assert.equal(d.top[0].count,5);
assert.equal(d.significant.length,0);
const forecast=A.validateForecast(virada);
assert.equal(forecast.n,12);
assert.ok(A.compareForecast(forecast).every(x=>x.brier===1&&x.logloss===1));
assert.deepEqual(A.compareForecast({models:[{mode:'uniform',brier:.1,logloss:.2},{mode:'frequency',brier:.09,logloss:.3},{mode:'recent',brier:.1,logloss:.2}]}),[{mode:'frequency',brier:-1,logloss:1},{mode:'recent',brier:0,logloss:0}]);
assert.throws(()=>A.validateForecast(virada.slice(-5)),/pelo menos 6/);
console.log('OK: análise da Virada, base completa, amostras pequenas, desvios corrigidos e comparação de modelos.');
