const assert=require('node:assert/strict'),fs=require('node:fs'),L=require('./engine');
const rows=L.parseCSV(fs.readFileSync(require('node:path').join(__dirname,'dados/mega_da_virada.csv'),'utf8'));
const max=L.simulate(rows,{draws:100000,count:100,seed:2026});
// Reproduce the user's screenshot and assert paired discordance, not just marginal rates.
const screenshot=L.simulate(rows,{draws:1000,count:10,size:10,seed:2026});
assert.deepEqual(screenshot.strategies.map(s=>s.ticketHits),[
 [3159,4242,2074,475,49,1,0],[3184,4256,2013,495,48,3,1],
 [3213,4248,2043,442,53,1,0],[3158,4210,2102,484,44,2,0]
]);
assert.deepEqual(screenshot.strategies.map(s=>s.atLeast4),[50,50,53,45]);
assert.deepEqual(screenshot.comparisons4.map(c=>[c.onlyMethod,c.onlyRandom]),[[47,47],[47,44],[44,49]]);
assert.ok(screenshot.comparisons4.every(c=>c.adjusted===1));
assert.equal(L.pairedExactP(0,0),1);
assert.equal(L.pairedExactP(0,1),1);
assert.ok(Math.abs(L.pairedExactP(0,5)-.0625)<1e-12);
assert.ok(Math.abs(L.pairedExactP(1,9)-22/1024)<1e-12);
assert.ok(L.pairedExactP(49500,50500)<.002);
assert.ok(L.pairedExactP(50000,50000)===1);
assert.equal(L.pairedExactP(100000,0),0); // numerically tiny (below representable double).
const adjusted=L.pairedComparisons([{mode:'a',onlyMethod:0,onlyRandom:10},{mode:'b',onlyMethod:1,onlyRandom:9},{mode:'c',onlyMethod:5,onlyRandom:5}],100);
assert.ok(Math.abs(adjusted[0].adjusted-3*2/1024)<1e-12);
assert.ok(Math.abs(adjusted[1].adjusted-2*22/1024)<1e-12);
for(const c of max.comparisons4){
 const s=max.strategies.find(s=>s.mode===c.mode);
 assert.equal(c.onlyMethod-c.onlyRandom,s.atLeast4-max.strategies[0].atLeast4);
 assert.ok(c.onlyMethod+c.onlyRandom<=max.draws);
 assert.ok(c.adjusted>=c.p&&c.adjusted<=1);
}
console.log('OK: reprodução da imagem (1.000 sorteios, 10 jogos, 10 dezenas), McNemar exato e Holm.');
