'use strict';
(function(root,factory){
  if (typeof module==='object' && module.exports) module.exports=factory();
  else root.Lab=factory();
})(typeof globalThis!=='undefined'?globalThis:this,function(){
  const NUMS=Array.from({length:60},(_,i)=>i+1);
  const T=50063860;
  const fmt=n=>String(n).padStart(2,'0');
  const key=a=>[...a].sort((a,b)=>a-b).join('-');
  const validGame=a=>Array.isArray(a)&&a.length>=6&&a.length<=20&&new Set(a).size===a.length&&a.every(n=>Number.isInteger(n)&&n>=1&&n<=60);
  const valid=a=>validGame(a)&&a.length===6;
  const hits=(a,b)=>a.filter(x=>b.includes(x)).length;
  function parseCSV(text){
    const lines=text.replace(/^\uFEFF/,'').trim().split(/\r?\n/).filter(l=>l.trim());
    const sep=lines[0]?.includes(';')?';':',';
    if(lines[0]?.trim().toLowerCase()!==['edicao','concurso','data','d1','d2','d3','d4','d5','d6'].join(sep))throw Error('Cabeçalho esperado: edicao,concurso,data,d1,d2,d3,d4,d5,d6.');
    const seenYears=new Set(),seenContests=new Set();
    const rows=lines.slice(1).map((l,i)=>{
      const p=l.split(sep).map(x=>x.trim());
      const [year,contest]=p.map(Number),date=p[2],nums=p.slice(3).map(Number).sort((a,b)=>a-b);
      const dt=new Date(date+'T00:00:00Z');
      if(p.length!==9||!Number.isInteger(year)||year<2009||year>2100||!Number.isInteger(contest)||contest<1||
        !/^\d{4}-\d{2}-\d{2}$/.test(date)||isNaN(dt)||dt.toISOString().slice(0,10)!==date||
        ![year,year+1].includes(dt.getUTCFullYear())||!valid(nums)||seenYears.has(year)||seenContests.has(contest))
        throw Error('Linha '+(i+2)+' inválida: confira edição, concurso, data e seis dezenas únicas.');
      seenYears.add(year);seenContests.add(contest);return {year,contest,date,nums};
    });
    if(!rows.length)throw Error('O arquivo não tem resultados.');
    return rows.sort((a,b)=>a.year-b.year);
  }
  function toCSV(rows){return 'edicao,concurso,data,d1,d2,d3,d4,d5,d6\n'+rows.map(r=>[r.year,r.contest,r.date,...r.nums].join(',')).join('\n')+'\n'}
  function freq(rows){const f=Array(61).fill(0);for(const r of rows)for(const n of r.nums)f[n]++;return f}
  function stats(a){
    const b=[...a].sort((a,b)=>a-b);
    return {even:b.filter(n=>n%2===0).length,low:b.filter(n=>n<=30).length,sum:b.reduce((s,n)=>s+n,0),consecutive:b.slice(1).filter((n,i)=>n===b[i]+1).length,spread:b.at(-1)-b[0],bands:new Set(b.map(n=>Math.floor((n-1)/10))).size};
  }
  function pairs(rows){
    const counts=new Map();
    for(const {nums} of rows)for(let i=0;i<6;i++)for(let j=i+1;j<6;j++){
      const k=fmt(nums[i])+' · '+fmt(nums[j]);counts.set(k,(counts.get(k)||0)+1);
    }
    return [...counts].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0]));
  }
  function rand(){if(typeof crypto!=='undefined'&&crypto.getRandomValues)return crypto.getRandomValues(new Uint32Array(1))[0]/4294967296;return Math.random()}
  function seeded(seed){let x=seed>>>0;return ()=>{x=(1664525*x+1013904223)>>>0;return x/4294967296}}
  function sample(weights,rng=rand,size=6,allowed=NUMS){
    const pool=allowed.slice(),w=weights.slice(), out=[];
    for(let i=0;i<size;i++){
      let v=rng()*w.reduce((a,b)=>a+b,0),j=0;
      while(j<w.length-1&&v>=w[j]){v-=w[j];j++}
      out.push(pool.splice(j,1)[0]);w.splice(j,1);
    }
    return out.sort((a,b)=>a-b);
  }
  function universe(rows,observedOnly=false){
    const counts=freq(rows);
    const eligible=NUMS.filter(n=>!observedOnly||counts[n]>0);
    const excluded=NUMS.filter(n=>!eligible.includes(n));
    return {eligible,excluded,possiblePoolDraws:comb(eligible.length,6),poolDrawProbability:comb(eligible.length,6)/T};
  }
  // Single source of truth for actual sampler weights and audit preview.
  function generationCriteria(rows,{mode='random',observedOnly=false}={}){
    if(!['random','frequent','rare','balanced'].includes(mode))throw Error('Método desconhecido.');
    const f=freq(rows),max=Math.max(...f);
    const entries=NUMS.map(number=>{
      const count=f[number],eligible=!observedOnly||count>0;
      const weights={random:1,frequent:1+count,rare:1+max-count,balanced:1};
      return {number,count,frequency:rows.length?count/rows.length:0,eligible,weights,weight:eligible?weights[mode]:0};
    });
    return {mode,max,entries,allowed:entries.filter(x=>x.eligible).map(x=>x.number),weights:entries.filter(x=>x.eligible).map(x=>x.weight)};
  }
  // Chronological comparison: all methods are tested on exactly the same targets.
  function createCriteriaBacktest(rows,opts={}){
    const {count=20,size=6,seed=2026,window=20,maxTests=30}=opts;
    if(!Number.isInteger(count)||count<1||count>20||!Number.isInteger(size)||size<6||size>20||!Number.isInteger(window)||window<5||window>20||!Number.isInteger(maxTests)||maxTests<1||maxTests>30||!Number.isInteger(seed)||seed<0||seed>4294967295)throw Error('Parâmetros do teste inválidos.');
    if(rows.length<6)throw Error('São necessários pelo menos 6 concursos para a validação cronológica.');
    const ordered=[...rows].sort((a,b)=>a.contest-b.contest),modes=['random','frequent','rare','balanced'],skipped=[],targets=[];
    const first=Math.max(5,ordered.length-maxTests),total=ordered.length-first;
    let i=first;
    const summaries=modes.map(mode=>({mode,hits:Array(7).fill(0),best:Array(7).fill(0)}));
    function step(){
      if(i<ordered.length){
        const idx=i++,past=ordered.slice(Math.max(0,idx-window),idx),target=ordered[idx];
        try{
          const counts=modes.map(mode=>{
            const g=generate(past,{...opts,count,size,mode},seeded((seed+Math.imul(target.contest,1009))>>>0));
            const hist=Array(7).fill(0);g.forEach(x=>hist[hits(x,target.nums)]++);return {hist,best:hist.findLastIndex(x=>x>0)};
          });
          counts.forEach((x,j)=>{x.hist.forEach((n,k)=>summaries[j].hits[k]+=n);summaries[j].best[x.best]++});
          targets.push({contest:target.contest,training:past.length});
        }catch(e){skipped.push({contest:target.contest,reason:e.message});}
      }
      return {done:i-first,total,complete:i===ordered.length};
    }
    function result(){if(i!==ordered.length)throw Error('Teste incompleto.');return {count,size,seed,window,total,targets,skipped,models:summaries};}
    return {step,result};
  }
  function generate(rows,{count=10,size=6,mode='random',even=false,bands=false,exclude=false,observedOnly=false,maxLast=6}={},rng=rand){
    if(!Number.isInteger(size)||size<6||size>20)throw Error('Escolha de 6 a 20 dezenas por jogo.');
    if(!Number.isInteger(count)||count<1||count>200)throw Error('Escolha entre 1 e 200 sugestões.');
    if(!['random','frequent','rare','balanced'].includes(mode))throw Error('Método desconhecido.');
    if(!Number.isInteger(maxLast)||maxLast<0||maxLast>6)throw Error('Limite de repetidas inválido.');
    const last=rows.at(-1);
    const criteria=generationCriteria(rows,{mode,observedOnly}),allowed=criteria.allowed;
    if(size>allowed.length)throw Error('Há somente '+allowed.length+' dezenas disponíveis após o filtro. Reduza o tamanho do jogo ou amplie o período.');
    if(comb(allowed.length,size)<count)throw Error('O universo filtrado não contém jogos distintos suficientes. Reduza a quantidade de jogos ou amplie o período.');
    const weights=criteria.weights;
    let seen=new Set(),games=[],minEven=Math.ceil(size/3),maxEven=Math.floor(2*size/3);
    const evenAvailable=allowed.filter(n=>n%2===0).length;
    if((even||mode==='balanced')&&(evenAvailable<minEven||allowed.length-evenAvailable<size-maxEven))throw Error('O universo não permite o equilíbrio de pares e ímpares escolhido.');
    if((bands||mode==='balanced')&&new Set(allowed.map(n=>Math.floor((n-1)/10))).size<4)throw Error('O universo não contém quatro faixas de dezenas.');
    for(let tries=0;games.length<count&&tries<Math.max(10000,count*500);tries++){
      const a=sample(weights,rng,size,allowed),s=stats(a),k=key(a);
      if(seen.has(k)||(last&&hits(last.nums,a)>maxLast)||(exclude&&rows.some(r=>hits(r.nums,a)===6))||((even||mode==='balanced')&&!(s.even>=minEven&&s.even<=maxEven))||((bands||mode==='balanced')&&s.bands<4))continue;
      seen.add(k);games.push(a);
    }
    if(games.length!==count)throw Error('Não foi possível gerar todas as combinações com esses filtros.');
    return games;
  }
  function compare(a,rows){return rows.map(r=>({year:r.year,contest:r.contest,hits:hits(a,r.nums),common:a.filter(n=>r.nums.includes(n))})).sort((a,b)=>b.hits-a.hits||b.contest-a.contest)}
  function backtest(rows,{mode='frequent',count=100,size=6,window=5,seed=2026,observedOnly=false,maxTests=300}={}){
    if(!Number.isInteger(size)||size<6||size>20)throw Error('Escolha de 6 a 20 dezenas por jogo.');
    if(rows.length<3)throw Error('São necessárias pelo menos 3 edições.');
    if(!Number.isInteger(window)||window<2||!Number.isInteger(count)||count<1||count>200)throw Error('Parâmetros inválidos.');
    if(!['random','frequent','rare','balanced'].includes(mode))throw Error('Método desconhecido.');
    const ordered=[...rows].sort((a,b)=>a.contest-b.contest),results=[],skipped=[];
    if(!Number.isInteger(maxTests)||maxTests<1||maxTests>300)throw Error('Limite de concursos de teste inválido.');
    const start=Math.max(2,ordered.length-maxTests);
    for(let i=start;i<ordered.length;i++){
      const past=ordered.slice(Math.max(0,i-window),i),target=ordered[i];
      const pool=universe(past,observedOnly);
      if(observedOnly&&(size>pool.eligible.length||comb(pool.eligible.length,size)<count)){skipped.push({year:target.year,contest:target.contest,eligible:pool.eligible.length,reason:'Universo insuficiente para a quantidade de jogos.'});continue;}
      const evaluate=(strategy,s,restrict)=>{
        const games=generate(past,{count,size,mode:strategy,observedOnly:restrict},seeded(s));
        const counts=Array(7).fill(0);games.forEach(g=>counts[hits(g,target.nums)]++);
        return counts;
      };
      // Para cada edição, apenas concursos anteriores entram na geração.
      try{
        const method=evaluate(mode,seed+i*1009,observedOnly);
        const random=evaluate('random',seed+i*2027,false);
        results.push({year:target.year,contest:target.contest,training:past.length,eligible:pool.eligible.length,method,random});
      }catch(e){if(!observedOnly)throw e;skipped.push({year:target.year,contest:target.contest,eligible:pool.eligible.length,reason:e.message})}
    }
    const sum=k=>results.reduce((a,r)=>a.map((n,i)=>n+r[k][i]),Array(7).fill(0));
    if(!results.length)throw Error('Nenhuma edição pôde ser testada com esses filtros. Amplie a janela de treino ou reduza a quantidade/tamanho dos jogos.');
    return {results,skipped,observedOnly,limited:start>2,method:sum('method'),random:sum('random'),total:results.length*count};
  }
  function probability(count){return count/T}
  // Probabilidade exata de k acertos em um jogo simples, sob sorteio uniforme.
  function comb(n,k){
    if(!Number.isInteger(n)||!Number.isInteger(k)||n<0||k<0||k>n)return 0;
    k=Math.min(k,n-k);let c=1;
    for(let i=1;i<=k;i++)c=c*(n-k+i)/i;
    return Math.round(c);
  }
  function exactDistribution(size=6){
    if(!Number.isInteger(size)||size<6||size>20)throw Error('Escolha de 6 a 20 dezenas por jogo.');
    return Array.from({length:7},(_,k)=>comb(size,k)*comb(60-size,6-k)/T);
  }
  // Co-lex ranking: cada subconjunto de 6 tem índice único de 0 até C(60,6)-1.
  const rank=Array.from({length:7},(_,k)=>Array.from({length:61},(_,n)=>comb(n-1,k)));
  function forEachRank(g,visit){
    const a=[...g].sort((x,y)=>x-y),m=a.length;
    for(let i=0;i<m-5;i++){const r1=rank[1][a[i]];
      for(let j=i+1;j<m-4;j++){const r2=r1+rank[2][a[j]];
        for(let k=j+1;k<m-3;k++){const r3=r2+rank[3][a[k]];
          for(let l=k+1;l<m-2;l++){const r4=r3+rank[4][a[l]];
            for(let q=l+1;q<m-1;q++){const r5=r4+rank[5][a[q]];
              for(let z=q+1;z<m;z++)visit(r5+rank[6][a[z]]);
            }
          }
        }
      }
    }
  }
  function coverageIndex(){
    const bits=new Uint32Array(Math.ceil(T/32));let count=0;
    function gain(g){
      let n=0;forEachRank(g,v=>{if(!(bits[v>>>5]&(1<<(v&31))))n++});return n;
    }
    function add(g){
      let n=0;forEachRank(g,v=>{const slot=v>>>5,bit=1<<(v&31);if(!(bits[slot]&bit)){bits[slot]|=bit;n++}});
      count+=n;return n;
    }
    return {gain,add,count:()=>count};
  }
  function coveredCombinations(games){
    if(!Array.isArray(games)||!games.every(validGame))throw Error('Carteira inválida.');
    if(games.every(g=>g.length===6))return new Set(games.map(key)).size;
    const index=coverageIndex();games.forEach(g=>index.add(g));return index.count();
  }
  function portfolioMetrics(games){
    if(!Array.isArray(games)||!games.length||!games.every(validGame))throw Error('Carteira inválida.');
    const covered=coveredCombinations(games),total=games.reduce((sum,g)=>sum+comb(g.length,6),0),info=portfolioInfo(games);
    let maxOverlap=0;for(let i=0;i<games.length;i++)for(let j=i+1;j<games.length;j++)maxOverlap=Math.max(maxOverlap,hits(games[i],games[j]));
    return {covered,total,repeated:total-covered,efficiency:covered/total,exactSena:covered/T,coverage:info.coverage,meanOverlap:info.meanOverlap,maxOverlap,unique:info.unique};
  }
  function createOptimizer(rows,options={}){
    const {count=10,size=6,seed=2026,effort=8,...filters}=options;
    if(!Number.isInteger(seed)||seed<0||seed>4294967295)throw Error('Semente: informe um inteiro de 0 a 4.294.967.295.');
    if(![4,8,16].includes(effort))throw Error('Intensidade inválida.');
    const rng=rng32(seed),random=()=>rng()/4294967296;
    const settings={...filters,count,size};
    // Referência gerada com os mesmos parâmetros. As opções originais permanecem válidas.
    const baseline=generate(rows,settings,random);
    const baseMetrics=portfolioMetrics(baseline);
    const selected=[],selectedKeys=new Set(),usage=Array(61).fill(0),index=coverageIndex();
    const nominal=comb(size,6),poolLimit=universe(rows,!!filters.observedOnly).possiblePoolDraws;
    let examined=0;
    function candidateScore(g){return {g,gain:index.gain(g),overlap:g.reduce((sum,n)=>sum+usage[n],0)};}
    function step(batch=4){
      if(!Number.isInteger(batch)||batch<1)throw Error('Lote inválido.');
      const end=Math.min(count,selected.length+batch);
      while(selected.length<end){
        // Sempre existe uma combinação viável da carteira de referência que ainda não foi escolhida.
        const fallback=baseline.find(g=>!selectedKeys.has(key(g)));
        let best=candidateScore(fallback);
        examined++;
        const seen=new Set([key(fallback)]);
        // Busca gulosa de ganho marginal; em empate minimiza a sobreposição com a carteira atual.
        for(let i=0;i<effort;i++){
          const g=generate(rows,{...settings,count:1},random)[0],k=key(g);
          if(selectedKeys.has(k)||seen.has(k))continue;
          seen.add(k);const val=candidateScore(g);examined++;
          if(val.gain>best.gain||(val.gain===best.gain&&val.overlap<best.overlap))best=val;
        }
        const g=best.g;selected.push(g);selectedKeys.add(key(g));g.forEach(n=>usage[n]++);index.add(g);
      }
      return {done:selected.length,total:count,complete:selected.length===count,examined};
    }
    function result(){
      if(selected.length!==count)throw Error('A otimização ainda não terminou.');
      const candidateMetrics=portfolioMetrics(selected);
      // Garantia de não-regressão em relação à referência desta execução.
      const better=candidateMetrics.covered>baseMetrics.covered||
        (candidateMetrics.covered===baseMetrics.covered&&candidateMetrics.meanOverlap<=baseMetrics.meanOverlap);
      const optimized=better?selected:baseline;
      return {baseline:baseline.map(g=>[...g]),games:optimized.map(g=>[...g]),
        before:baseMetrics,after:better?candidateMetrics:baseMetrics,
        keptBaseline:!better,examined,seed,effort,count,size,nominal:count*nominal,
        upperBound:Math.min(count*nominal,poolLimit)};
    }
    return {step,result};
  }
  function optimize(rows,options){
    const o=createOptimizer(rows,options);while(!o.step(10).complete){}return o.result();
  }
  function wilson(k,n){
    if(!Number.isInteger(k)||!Number.isInteger(n)||n<1||k<0||k>n)throw Error('Contagem de simulação inválida.');
    const z=1.959963984540054,p=k/n,d=1+z*z/n;
    const center=(p+z*z/(2*n))/d,half=z*Math.sqrt((p*(1-p)+z*z/(4*n))/n)/d;
    return [k===0?0:Math.max(0,center-half),k===n?1:Math.min(1,center+half)];
  }
  function rng32(seed){
    let state=seed>>>0;
    return ()=>{
      let t=state=(state+0x6D2B79F5)|0;
      t=Math.imul(t^(t>>>15),t|1);
      t^=t+Math.imul(t^(t>>>7),t|61);
      return ((t^(t>>>14))>>>0);
    };
  }
  function bounded(rng,n){
    const limit=4294967296-(4294967296%n);let x;
    do{x=rng()}while(x>=limit);
    return x%n;
  }
  function mask(a){
    let lo=0,hi=0;
    for(const n of a){const bit=n-1;if(bit<32)lo|=1<<bit;else hi|=1<<(bit-32)}
    return [lo,hi];
  }
  function pop(x){
    x=x-((x>>>1)&0x55555555);
    x=(x&0x33333333)+((x>>>2)&0x33333333);
    return Math.imul((x+(x>>>4))&0x0f0f0f0f,0x01010101)>>>24;
  }
  function uniformMask(rng){
    let lo=0,hi=0,t=0;
    while(t<6){
      const bit=bounded(rng,60);
      if(bit<32){const b=1<<bit;if(lo&b)continue;lo|=b}
      else{const b=1<<(bit-32);if(hi&b)continue;hi|=b}
      t++;
    }
    return [lo,hi];
  }
  function portfolioInfo(games){
    const counts=Array(61).fill(0);
    for(const g of games){if(!validGame(g))throw Error('Jogo inválido na carteira.');for(const n of g)counts[n]++}
    const pairCount=comb(games.length,2);
    return {coverage:counts.slice(1).filter(n=>n>0).length,
      meanOverlap:pairCount?counts.reduce((s,n)=>s+comb(n,2),0)/pairCount:0,
      unique:new Set(games.map(key)).size};
  }
  // Exact two-sided paired binary test (McNemar): condition on discordant draws.
  // Scale the lower binomial tail relative to its largest term to avoid overflow.
  function pairedExactP(a,b){
    if(!Number.isSafeInteger(a)||!Number.isSafeInteger(b)||a<0||b<0)throw Error('Contagem pareada inválida.');
    const n=a+b,k=Math.min(a,b);
    if(n===0||a===b)return 1;
    let logMass=-n*Math.LN2;
    for(let j=1;j<=k;j++)logMass+=Math.log((n-j+1)/j);
    let term=1,sum=1;
    for(let j=k;j>0;j--){term*=j/(n-j+1);sum+=term;if(term===0)break;}
    return Math.min(1,2*Math.exp(logMass+Math.log(sum)));
  }
  function pairedComparisons(pairs,n){
    const result=pairs.map(({mode,onlyMethod,onlyRandom})=>({mode,onlyMethod,onlyRandom,
      difference:n?(onlyMethod-onlyRandom)/n:0,p:pairedExactP(onlyMethod,onlyRandom),adjusted:1}));
    // Holm correction for the three comparisons against the random reference.
    const ordered=result.slice().sort((a,b)=>a.p-b.p);
    let previous=0;
    ordered.forEach((r,i)=>{previous=Math.min(1,Math.max(previous,(ordered.length-i)*r.p));r.adjusted=previous;});
    return result;
  }
  const SIM_MODES=['random','frequent','rare','balanced'];
  function createSimulation(rows,{draws=20000,count=25,size=6,seed=2026,observedOnly=false}={}){
    if(!Number.isInteger(size)||size<6||size>20)throw Error('Escolha de 6 a 20 dezenas por jogo.');
    if(!Array.isArray(rows)||!rows.length)throw Error('Selecione um histórico válido.');
    if(!Number.isInteger(draws)||draws<100||draws>100000)throw Error('Simulações: escolha de 100 a 100.000 sorteios fictícios.');
    if(!Number.isInteger(count)||count<1||count>100)throw Error('Carteira: escolha de 1 a 100 jogos por método.');
    if(!Number.isInteger(seed)||seed<0||seed>4294967295)throw Error('Semente: informe um inteiro entre 0 e 4.294.967.295.');
    // Carteiras fixas, de mesmo tamanho, geradas antes de simular qualquer sorteio.
    const simUniverse=universe(rows,observedOnly);
    const strategies=SIM_MODES.map((mode,i)=>{
      const gRng=rng32((seed+Math.imul(i+1,0x9e3779b9))>>>0);
      const games=generate(rows,{count,size,mode,observedOnly},()=>gRng()/4294967296);
      const info=portfolioInfo(games);
      if(info.unique!==count)throw Error('Carteira possui duplicidades.');
      const covered=coveredCombinations(games);
      return {mode,games,covered,masks:games.map(mask),ticketHits:Array(7).fill(0),bestHits:Array(7).fill(0),info};
    });
    const drawRng=rng32((seed^0xA5A5A5A5)>>>0);
    let done=0;const checkpoints=[];const checkpointStep=Math.ceil(draws/10);
    const pairs=SIM_MODES.slice(1).map(mode=>({mode,onlyMethod:0,onlyRandom:0}));
    // Todas as estratégias recebem exatamente o mesmo sorteio em cada rodada.
    function step(batch=500){
      if(!Number.isInteger(batch)||batch<1)throw Error('Lote de simulação inválido.');
      const end=Math.min(draws,done+batch);
      while(done<end){
        const [lo,hi]=uniformMask(drawRng);
        let randomSuccess=false;
        for(let i=0;i<strategies.length;i++){
          const s=strategies[i];let best=0;
          for(const m of s.masks){
            const h=pop(lo&m[0])+pop(hi&m[1]);
            s.ticketHits[h]++;if(h>best)best=h;
          }
          s.bestHits[best]++;
          const success=best>=4;
          if(i===0)randomSuccess=success;
          else if(success!==randomSuccess)pairs[i-1][success?'onlyMethod':'onlyRandom']++;
        }
        done++;
        if(done%checkpointStep===0||done===draws)checkpoints.push({draws:done,rates:Object.fromEntries(strategies.map(s=>[s.mode,s.bestHits.slice(4).reduce((a,b)=>a+b,0)/done]))});
      }
      return {done,total:draws,complete:done===draws};
    }
    function result(){
      const probs=exactDistribution(size);
      return {draws:done,targetDraws:draws,count,size,seed,observedOnly,checkpoints:checkpoints.map(c=>({draws:c.draws,rates:{...c.rates}})),universe:simUniverse,period:[rows[0].year,rows.at(-1).year],contestPeriod:[rows[0].contest,rows.at(-1).contest],
        theoretical:probs,comparisons4:pairedComparisons(pairs,done),
        strategies:strategies.map(s=>{
          const atLeast4=s.bestHits.slice(4).reduce((a,b)=>a+b,0);
          const interval4=done?wilson(atLeast4,done):[0,1];
          return {mode:s.mode,games:s.games.map(g=>[...g]),ticketHits:[...s.ticketHits],bestHits:[...s.bestHits],atLeast4,interval4,
            info:{...s.info},covered:s.covered,exactSena:s.covered/T};
        })};
    }
    return {step,result};
  }
  function simulate(rows,options){
    const simulation=createSimulation(rows,options);
    while(!simulation.step(1000).complete){}
    return simulation.result();
  }
  return {NUMS,T,fmt,key,valid,validGame,hits,parseCSV,toCSV,freq,universe,stats,pairs,generationCriteria,createCriteriaBacktest,generate,compare,backtest,probability,seeded,comb,exactDistribution,coveredCombinations,portfolioMetrics,createOptimizer,optimize,wilson,portfolioInfo,pairedExactP,pairedComparisons,createSimulation,simulate};
});
