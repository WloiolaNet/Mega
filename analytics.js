'use strict';
(function(root,factory){
 if(typeof module==='object'&&module.exports)module.exports=factory(require('./engine'));
 else root.Lab4=factory(root.Lab);
})(typeof globalThis!=='undefined'?globalThis:this,function(Lab){
 const N=Lab.NUMS, uniform=.1;
 const norm=s=>String(s??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'');
 const validDate=s=>{const d=new Date(s+'T00:00:00Z');return /^\d{4}-\d{2}-\d{2}$/.test(s)&&!isNaN(d)&&d.toISOString().slice(0,10)===s};
 function dateValue(value,date1904=false){
  const t=String(value??'').trim();let s=t;
  if(/^\d{1,2}[/.\-]\d{1,2}[/.\-]\d{4}$/.test(t)){const [d,m,y]=t.split(/[/.\-]/);s=y+'-'+m.padStart(2,'0')+'-'+d.padStart(2,'0')}
  else if(/^\d+(?:[.,]\d+)?$/.test(t)){
   const serial=Math.floor(Number(t.replace(',','.')))+(date1904?1462:0);
   if(serial<30000||serial>80000)throw Error('Data serial fora da faixa.');
   s=new Date(Date.UTC(1899,11,30)+serial*86400000).toISOString().slice(0,10);
  }
  if(!validDate(s)||s<'1996-01-01'||s>'2100-12-31')throw Error('Data inválida: '+t.slice(0,32));
  return s;
 }
 function csvRows(text){
  const t=text.replace(/^\uFEFF/,'');
  const first=t.split(/\r?\n/,1)[0],sep=first.includes(';')?';':first.includes('\t')?'\t':',';
  const records=[];let row=[],s='',q=false;
  for(let i=0;i<t.length;i++){
   const c=t[i];
   if(c==='"'){if(q&&t[i+1]==='"'){s+='"';i++}else q=!q}
   else if(!q&&c===sep){row.push(s);s=''}
   else if(!q&&(c==='\r'||c==='\n')){if(c==='\r'&&t[i+1]==='\n')i++;row.push(s);if(row.some(v=>v.trim()))records.push(row);row=[];s=''}
   else s+=c;
  }
  if(q)throw Error('O CSV contém aspas não fechadas.');
  row.push(s);if(row.some(v=>v.trim()))records.push(row);
  return records;
 }
 function parseTable(table,{date1904=false}={}){
  let header=-1,pos=null;
  for(let i=0;i<Math.min(table.length,30);i++){
   const h=table[i].map(norm), contest=h.findIndex(x=>['concurso','numerodoconcurso','nconcurso'].includes(x)),date=h.findIndex(x=>['data','datadosorteio','datasorteio','dataapuracao'].includes(x));
   const balls=Array.from({length:6},(_,j)=>h.findIndex(x=>['d'+(j+1),'bola'+(j+1),'dezena'+(j+1),(j+1)+'dezena'].includes(x)));
   if(contest>=0&&date>=0&&balls.every(x=>x>=0)){header=i;pos={contest,date,balls};break}
  }
  if(header<0)throw Error('Cabeçalho não reconhecido. Use Concurso, Data do Sorteio, Bola1...Bola6 ou concurso,data,d1...d6.');
  const seen=new Set(),rows=[];
  for(let i=header+1;i<table.length;i++){
   const r=table[i],raw=String(r[pos.contest]??'').trim();
   if(!raw){if(pos.balls.every(j=>!String(r[j]??'').trim()))continue;throw Error('Linha '+(i+1)+': concurso ausente.')}
   const contest=Number(raw),nums=pos.balls.map(j=>Number(String(r[j]??'').trim())).sort((a,b)=>a-b);
   if(!Number.isInteger(contest)||contest<1||contest>100000||seen.has(contest)||!Lab.valid(nums))throw Error('Linha '+(i+1)+': concurso duplicado ou seis dezenas inválidas.');
   let date;try{date=dateValue(r[pos.date],date1904)}catch(e){throw Error('Linha '+(i+1)+': '+e.message)}
   seen.add(contest);rows.push({contest,date,year:Number(date.slice(0,4)),nums});
  }
  if(!rows.length)throw Error('Nenhum resultado válido encontrado.');
  if(rows.length>20000)throw Error('Base excede o limite de 20.000 concursos.');
  rows.sort((a,b)=>a.contest-b.contest);
  for(let i=1;i<rows.length;i++)if(rows[i].date<rows[i-1].date)throw Error('Ordem de datas incompatível com os números de concurso.');
  return rows;
 }
 function parseGeneralCSV(text){return parseTable(csvRows(text))}
 function generalCSV(rows){return 'concurso,data,d1,d2,d3,d4,d5,d6\n'+rows.map(r=>[r.contest,r.date,...r.nums].join(',')).join('\n')+'\n'}
 function integrity(rows,known=[]){
  if(!rows.length)return {count:0,missing:0,matched:0,mismatches:[],first:null,last:null,complete:false};
  const m=new Map(rows.map(r=>[r.contest,r])),first=rows[0],last=rows.at(-1);
  const missing=last.contest-first.contest+1-rows.length,mismatches=[];let matched=0;
  for(const v of known){const r=m.get(v.contest);if(r){if(Lab.key(r.nums)!==Lab.key(v.nums)||r.date!==v.date)mismatches.push(v.contest);else matched++}}
  return {count:rows.length,missing,matched,mismatches,first,last,complete:first.contest===1&&missing===0};
 }
 // Leitor local XLSX: ZIP OpenXML, sem bibliotecas externas ou rede.
 const decoder=new TextDecoder('utf-8');
 async function unzipXML(bytes){
  const u=bytes instanceof Uint8Array?bytes:new Uint8Array(bytes),v=new DataView(u.buffer,u.byteOffset,u.byteLength);
  if(u.length<22||u.length>35*1024*1024)throw Error('Arquivo XLSX inválido ou maior que 35 MB.');
  let end=-1;for(let i=u.length-22;i>=Math.max(0,u.length-65557);i--)if(v.getUint32(i,true)===0x06054b50){end=i;break}
  if(end<0)throw Error('Arquivo não é um XLSX ZIP válido.');
  const total=v.getUint16(end+10,true),out={};let off=v.getUint32(end+16,true),budget=0;
  if(total>1000)throw Error('XLSX contém entradas em excesso.');
  for(let i=0;i<total;i++){
   if(off+46>u.length||v.getUint32(off,true)!==0x02014b50)throw Error('Diretório ZIP inválido.');
   const flags=v.getUint16(off+8,true),method=v.getUint16(off+10,true),compressed=v.getUint32(off+20,true),size=v.getUint32(off+24,true),a=v.getUint16(off+28,true),b=v.getUint16(off+30,true),c=v.getUint16(off+32,true),loc=v.getUint32(off+42,true);
   const name=decoder.decode(u.subarray(off+46,off+46+a));off+=46+a+b+c;
   if(!/^xl\/(?:sharedStrings\.xml|workbook\.xml|worksheets\/sheet\d+\.xml)$/.test(name))continue;
   if(flags&1||size>45*1024*1024||(budget+=size)>65*1024*1024)throw Error('XLSX protegido ou conteúdo descompactado excessivo.');
   if(loc+30>u.length||v.getUint32(loc,true)!==0x04034b50)throw Error('Entrada ZIP inválida.');
   const base=loc+30+v.getUint16(loc+26,true)+v.getUint16(loc+28,true);
   if(base+compressed>u.length)throw Error('Entrada ZIP incompleta.');
   let data=u.subarray(base,base+compressed);
   if(method===8){
    if(typeof DecompressionStream==='undefined')throw Error('Este navegador não descompacta XLSX. Abra no Chrome/Edge atual ou importe CSV.');
    const reader=new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();let chunks=[],len=0;
    for(;;){const {done,value}=await reader.read();if(done)break;len+=value.length;if(len>size||len>45*1024*1024){await reader.cancel();throw Error('XLSX descompactado excede limites.')}chunks.push(value)}
    data=new Uint8Array(len);let p=0;for(const x of chunks){data.set(x,p);p+=x.length}
   }else if(method!==0)throw Error('Compressão XLSX não suportada.');
   if(data.length!==size)throw Error('Tamanho do arquivo XML incompatível.');
   out[name]=decoder.decode(data);
  }
  return out;
 }
 const unxml=s=>String(s??'').replace(/&(#x[\da-f]+|#\d+|amp|lt|gt|quot|apos);/gi,(_,m)=>{if(m[0]==='#'){const x=m[1].toLowerCase()==='x'?parseInt(m.slice(2),16):parseInt(m.slice(1),10);return x>=0&&x<=0x10ffff?String.fromCodePoint(x):''}return ({amp:'&',lt:'<',gt:'>',quot:'"',apos:"'"})[m.toLowerCase()]||''});
 function texts(xml,tag){const regex=new RegExp('<(?:[\\w-]+:)?'+tag+'(?:\\s[^>]*)?>([\\s\\S]*?)<\\/(?:[\\w-]+:)?'+tag+'>','g');return [...xml.matchAll(regex)].map(x=>unxml(x[1]))}
 function xlsxTable(xml,strings){
  const rows=[];
  for(const m of xml.matchAll(/<(?:[\w-]+:)?row(?:\s[^>]*)?>([\s\S]*?)<\/(?:[\w-]+:)?row>/g)){
   const arr=[];
   for(const c of m[1].matchAll(/<(?:[\w-]+:)?c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/(?:[\w-]+:)?c>)/g)){
    const ref=c[1].match(/\br="([A-Z]+)\d+"/),type=c[1].match(/\bt="([^"]+)"/)?.[1],body=c[2]||'';
    let index=arr.length;if(ref){index=0;for(const k of ref[1])index=index*26+k.charCodeAt(0)-64;index--}
    if(index>500)continue;
    const value=texts(body,'v')[0]??'';
    arr[index]=type==='s'?strings[Number(value)]??'':type==='inlineStr'?texts(body,'t').join(''):value;
   }
   if(arr.some(x=>String(x??'').trim()))rows.push(arr);
  }
  return rows;
 }
 async function parseXLSX(bytes){
  const files=await unzipXML(bytes),shared=files['xl/sharedStrings.xml']||'',strings=[];
  for(const x of shared.matchAll(/<(?:[\w-]+:)?si(?:\s[^>]*)?>([\s\S]*?)<\/(?:[\w-]+:)?si>/g))strings.push(texts(x[1],'t').join(''));
  const date1904=/date1904="(?:1|true)"/i.test(files['xl/workbook.xml']||'');
  let error='Nenhuma planilha de resultados reconhecida.';
  for(const name of Object.keys(files).filter(n=>/worksheets\/sheet\d+\.xml$/.test(n)).sort()){
   try{return parseTable(xlsxTable(files[name],strings),{date1904})}catch(e){error=e.message}
  }
  throw Error(error);
 }
 function binomial(n,p){
  const a=new Float64Array(n+1),mode=Math.min(n,Math.floor((n+1)*p));a[mode]=1;
  for(let k=mode;k>0;k--)a[k-1]=a[k]*k/(n-k+1)*(1-p)/p;
  for(let k=mode;k<n;k++)a[k+1]=a[k]*(n-k)/(k+1)*p/(1-p);
  const sum=a.reduce((x,y)=>x+y,0);return Array.from(a,x=>x/sum);
 }
 function profile(rows){
  const n=rows.length;if(!n)throw Error('Histórico vazio.');
  const counts=Lab.freq(rows),last=Array(61).fill(-1);rows.forEach((r,i)=>r.nums.forEach(x=>last[x]=i));
  const dist=binomial(n,.1),left=[],right=[];let s=0;for(let k=0;k<=n;k++){s+=dist[k];left[k]=s}
  s=0;for(let k=n;k>=0;k--){s+=dist[k];right[k]=s}
  return N.map(x=>{
   const k=counts[x],lastIndex=last[x],p=Math.min(1,2*Math.min(left[k],right[k])),ci=Lab.wilson(k,n);
   return {number:x,count:k,frequency:k/n,expected:n*.1,theoretical:.1,ci,p,adjusted:Math.min(1,60*p),
    lastContest:lastIndex<0?null:rows[lastIndex].contest,lastDate:lastIndex<0?null:rows[lastIndex].date,delay:lastIndex<0?n:n-1-lastIndex};
  });
 }
 // Descriptive comparisons against exact expected counts; corrected tests are separate.
 function describeProfile(profile,n){
  if(!n||profile.length!==60)throw Error('Amostra inválida.');
  const above=profile.filter(x=>10*x.count>n).length,below=profile.filter(x=>10*x.count<n).length;
  return {n,above,below,equal:60-above-below,never:profile.filter(x=>x.count===0).length,
   expectedNever:60*.9**n,expectedCount:n/10,significant:profile.filter(x=>x.adjusted<.05).map(x=>x.number),
   maxDelay:Math.max(...profile.map(x=>x.delay)),top:profile.filter(x=>x.count===Math.max(...profile.map(y=>y.count)))};
 }
 function compareForecast(v){
  const ref=v.models.find(m=>m.mode==='uniform');
  const cmp=(a,b)=>Math.abs(a-b)<=1e-12?0:a<b?-1:1;
  return v.models.filter(m=>m.mode!=='uniform').map(m=>({mode:m.mode,brier:cmp(m.brier,ref.brier),logloss:cmp(m.logloss,ref.logloss)}));
 }
 function cooccurrence(rows,k=2,limit=12){
  if(![2,3].includes(k))throw Error('Escolha par ou trinca.');
  const a=new Map();
  for(const r of rows){const ns=r.nums;for(let i=0;i<6;i++)for(let j=i+1;j<6;j++){
   if(k===2){const key=ns[i]+'-'+ns[j];a.set(key,(a.get(key)||0)+1)}
   else for(let z=j+1;z<6;z++){const key=ns[i]+'-'+ns[j]+'-'+ns[z];a.set(key,(a.get(key)||0)+1)}
  }}
  const theoretical=Lab.comb(60-k,6-k)/Lab.T;
  return [...a].map(([key,count])=>({nums:key.split('-').map(Number),count,frequency:count/rows.length,theoretical,expected:theoretical*rows.length})).sort((a,b)=>b.count-a.count||a.nums.join('-').localeCompare(b.nums.join('-'))).slice(0,limit);
 }
 function repetitions(rows){
  const counts=Array(7).fill(0);for(let i=1;i<rows.length;i++)counts[Lab.hits(rows[i].nums,rows[i-1].nums)]++;
  return {comparisons:Math.max(0,rows.length-1),counts,expected:Lab.exactDistribution(),mean:rows.length>1?counts.reduce((s,n,i)=>s+n*i,0)/(rows.length-1):null};
 }
 function feature(row,previous,mode){
  if(mode==='last')return String(row.contest%10);
  if(mode==='parity')return row.contest%2?'Ímpar':'Par';
  if(mode==='digits')return String(String(row.contest).split('').reduce((s,x)=>s+Number(x),0));
  if(mode==='gap')return previous?(row.contest-previous.contest===1?'Consecutivo':'Salto ≥ 2'):null;
  throw Error('Característica desconhecida.');
 }
 function seeded(seed){let a=seed|0;return ()=>{a=(a+0x6D2B79F5)|0;let t=a;t=Math.imul(t^(t>>>15),t|1);t^=t+Math.imul(t^(t>>>7),t|61);return ((t^(t>>>14))>>>0)/4294967296}}
 function contestAnalysis(rows,mode,{reps=1000,seed=2026}={}){
  if(!Number.isInteger(reps)||reps<100||reps>5000)throw Error('Número de permutações inválido.');
  const groups=new Map(),values=[],labels=[];
  rows.forEach((r,i)=>{const g=feature(r,rows[i-1],mode);if(g===null)return;const st=Lab.stats(r.nums);if(!groups.has(g))groups.set(g,{count:0,sum:0,even:0,freq:Array(61).fill(0)});const x=groups.get(g);x.count++;x.sum+=st.sum;x.even+=st.even;r.nums.forEach(n=>x.freq[n]++);values.push(st.sum);labels.push(g)});
  const groupsOut=[...groups].map(([label,g])=>({label,count:g.count,meanSum:g.sum/g.count,meanEven:g.even/g.count,top:N.slice().sort((a,b)=>g.freq[b]-g.freq[a]||a-b).slice(0,3).map(n=>({number:n,count:g.freq[n]}))})).sort((a,b)=>a.label.localeCompare(b.label,'pt-BR',{numeric:true}));
  const n=values.length;if(n<5||groups.size<2)return {groups:groupsOut,n,p:null,adjusted:null,reps,statistic:null};
  const names=[...groups.keys()],ids=labels.map(x=>names.indexOf(x)),sizes=names.map(x=>groups.get(x).count),avg=values.reduce((a,b)=>a+b,0)/n;
  const stat=v=>{const sums=Array(names.length).fill(0);for(let i=0;i<n;i++)sums[ids[i]]+=v[i];return sums.reduce((s,x,i)=>s+sizes[i]*(x/sizes[i]-avg)**2,0)};
  const observed=stat(values),random=seeded(seed);let ge=0;
  for(let b=0;b<reps;b++){const x=values.slice();for(let i=n-1;i>0;i--){const j=Math.floor(random()*(i+1));[x[i],x[j]]=[x[j],x[i]]}if(stat(x)>=observed-1e-9)ge++}
  const p=(ge+1)/(reps+1);return {groups:groupsOut,n,p,adjusted:Math.min(1,p*4),reps,statistic:observed};
 }
 function estimates(rows,nextContest,recent=20){
  if(!rows.length)throw Error('Histórico vazio.');
  const approx=rs=>{const f=Lab.freq(rs);return N.map(n=>(f[n]+2)/(rs.length+20))}; // prior equivalente a 20 sorteios uniformes
  const subset=Number.isInteger(nextContest)?rows.filter(r=>r.contest%10===nextContest%10):[];
  return {uniform:N.map(()=>.1),frequency:approx(rows),recent:approx(rows.slice(-recent)),contest:approx(subset),groupCount:subset.length};
 }
 function validateForecast(rows,{recent=20,maxTests=300,minTrain=5}={}){
  if(rows.length<=minTrain)throw Error('São necessários pelo menos '+(minTrain+1)+' concursos.');
  const names=['uniform','frequency','recent','contest'],out=Object.fromEntries(names.map(k=>[k,{brier:0,logloss:0}]));
  const start=Math.max(minTrain,rows.length-maxTests),n=rows.length-start;
  for(let i=start;i<rows.length;i++){
   const e=estimates(rows.slice(0,i),rows[i].contest,recent),w=new Set(rows[i].nums);
   for(const k of names){for(let j=0;j<60;j++){const y=w.has(j+1)?1:0,p=e[k][j];out[k].brier+=(p-y)**2;out[k].logloss-=y*Math.log(p)+(1-y)*Math.log(1-p)}}
  }
  return {n,first:rows[start].contest,last:rows.at(-1).contest,models:names.map(k=>({mode:k,brier:out[k].brier/(60*n),logloss:out[k].logloss/(60*n)}))};
 }
 return {parseGeneralCSV,parseXLSX,generalCSV,integrity,profile,describeProfile,compareForecast,cooccurrence,repetitions,contestAnalysis,estimates,validateForecast};
});
