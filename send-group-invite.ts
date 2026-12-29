// Supabase Edge Function: never return credentials. No client-supplied recipient or message.
const SITE = 'https://wloiolanet.github.io';
const APP = SITE + '/Mega/';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ADDRESS = /^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/;
type Delivery = {status:'accepted'|'failed'|'uncertain';reason:string|null};
const fail=(reason:string):Delivery=>({status:'failed',reason});
const ambiguous=():Delivery=>({status:'uncertain',reason:'delivery_ambiguous'});
const accepted=():Delivery=>({status:'accepted',reason:null});
const clean=(s:unknown)=>String(s||'').replace(/[\r\n\t]/g,' ').slice(0,100);
const encoder=new TextEncoder();
const b64=(value:string)=>btoa(Array.from(encoder.encode(value),b=>String.fromCharCode(b)).join(''));
const within=<T>(promise:Promise<T>,ms=8000):Promise<T>=>new Promise((resolve,reject)=>{
 const timer=setTimeout(()=>reject(new Error('timeout')),ms);
 promise.then(v=>{clearTimeout(timer);resolve(v)},e=>{clearTimeout(timer);reject(e)});
});
function validAddress(value:unknown):value is string {return typeof value==='string'&&value.length<=254&&ADDRESS.test(value)}
async function gmailSend(user:string,password:string,to:string,subject:string,body:string,id:string):Promise<Delivery>{
 if(!validAddress(user)||!validAddress(to))return fail('invalid_address');
 let conn:Deno.TlsConn|undefined, dataSent=false,buffer='';
 const decoder=new TextDecoder();
 try{
  // Port 465 is implicit TLS; certificate validation remains enabled.
  const opening=Deno.connectTls({hostname:'smtp.gmail.com',port:465});
  try{conn=await within(opening,7000)}catch(e){opening.then(c=>c.close()).catch(()=>{});throw e;}
  const c=conn;
  const line=async():Promise<string>=>{
   for(let n=0;n<64;n++){
    const i=buffer.indexOf('\r\n');if(i>=0){const s=buffer.slice(0,i);buffer=buffer.slice(i+2);return s}
    const v=new Uint8Array(4096);const len=await within(c.read(v));if(!len)throw Error('eof');
    buffer+=decoder.decode(v.subarray(0,len),{stream:true});
    if(buffer.length>65536)throw Error('oversized');
   }throw Error('reply');
  };
  const reply=async():Promise<number>=>{
   let code=0;for(let n=0;n<64;n++){const l=await line();const m=/^(\d{3})([ -])/.exec(l);if(!m)throw Error('reply');const next=Number(m[1]);if(code&&code!==next)throw Error('reply');code=next;if(m[2]===' ')return code}throw Error('reply');
  };
  const write=async(s:string)=>{const b=encoder.encode(s);let off=0;while(off<b.length){const n=await within(c.write(b.subarray(off)));if(n<=0)throw Error('write');off+=n}};
  const cmd=async(s:string,expected:number[])=>{await write(s+'\r\n');const code=await reply();if(!expected.includes(code))throw Error('rejected')};
  if(await reply()!==220)return fail('provider_rejected');
  await cmd('EHLO megasena-lab.local',[250]);
  await cmd('AUTH PLAIN '+b64('\0'+user+'\0'+password.replace(/\s/g,'')),[235]);
  await cmd('MAIL FROM:<'+user+'>',[250]);
  await cmd('RCPT TO:<'+to+'>',[250,251]);
  await cmd('DATA',[354]);
  const encoded=b64(body).match(/.{1,76}/g)?.join('\r\n')||'';
  const headers=['From: MegaSena Lab <'+user+'>','To: <'+to+'>','Subject: =?UTF-8?B?'+b64(subject)+'?=','Date: '+new Date().toUTCString(),'Message-ID: <'+id+'@'+user.split('@')[1]+'>','MIME-Version: 1.0','Content-Type: text/plain; charset=UTF-8','Content-Transfer-Encoding: base64'];
  dataSent=true;
  await write(headers.join('\r\n')+'\r\n\r\n'+encoded+'\r\n.\r\n');
  const code=await reply();
  // A definitive 4xx/5xx after DATA indicates no acceptance; a broken connection is ambiguous.
  if(code===250)return accepted();
  if(code>=400&&code<600)return fail('provider_rejected');
  return ambiguous();
 }catch(e){return dataSent?ambiguous():fail(e instanceof Error&&e.message==='rejected'?'provider_rejected':'connection')}
 finally{try{conn?.close()}catch{}}
}
async function resendSend(key:string,sender:string,to:string,subject:string,body:string,id:string):Promise<Delivery>{
 if(!validAddress(to))return fail('invalid_address');
 try{
  const r=await fetch('https://api.resend.com/emails',{method:'POST',headers:{Authorization:'Bearer '+key,'Content-Type':'application/json','Idempotency-Key':'megasena-'+id},body:JSON.stringify({from:sender,to:[to],subject,text:body}),signal:AbortSignal.timeout(15000)});
  if(r.ok){const data=await r.json();return typeof data.id==='string'?accepted():ambiguous()}
  return r.status>=500||r.status===408?ambiguous():fail('provider_rejected');
 }catch{return ambiguous()}
}
// Encryption key derived from backend-only service key; a key rotation requires re-entering the password.
const encodedBytes=(value:Uint8Array)=>btoa(Array.from(value,b=>String.fromCharCode(b)).join(''));
const decodedBytes=(value:string)=>Uint8Array.from(atob(value),c=>c.charCodeAt(0));
const gmailSecretKey=async(service:string,url:string)=>{
 const key=await crypto.subtle.importKey('raw',encoder.encode(service),'HKDF',false,['deriveKey']);
 return crypto.subtle.deriveKey({name:'HKDF',hash:'SHA-256',salt:encoder.encode(url),info:encoder.encode('megasena-lab/gmail/credential/v1')},key,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
};
const gmailAad=(sender:string)=>encoder.encode('megasena-lab/gmail/v1:'+sender.toLowerCase());
async function sealGmail(password:string,sender:string,service:string,url:string){
 const nonce=crypto.getRandomValues(new Uint8Array(12));
 const ciphertext=await crypto.subtle.encrypt({name:'AES-GCM',iv:nonce,additionalData:gmailAad(sender)},await gmailSecretKey(service,url),encoder.encode(password));
 return {ciphertext:encodedBytes(new Uint8Array(ciphertext)),nonce:encodedBytes(nonce)};
}
async function openGmail(record:Record<string,unknown>,sender:string,service:string,url:string){
 if(record.sender!==sender.toLowerCase()||typeof record.ciphertext!=='string'||typeof record.nonce!=='string')throw Error('invalid credential');
 const bytes=await crypto.subtle.decrypt({name:'AES-GCM',iv:decodedBytes(record.nonce),additionalData:gmailAad(sender)},await gmailSecretKey(service,url),decodedBytes(record.ciphertext));
 const password=new TextDecoder().decode(bytes);
 if(!/^[A-Za-z0-9]{16}$/.test(password))throw Error('invalid credential');
 return password;
}
Deno.serve(async(req:Request):Promise<Response>=>{
 const origin=req.headers.get('origin');
 const cors={'Access-Control-Allow-Origin':SITE,'Access-Control-Allow-Headers':'authorization, apikey, content-type, x-client-info','Access-Control-Allow-Methods':'POST, OPTIONS','Vary':'Origin'};
 const out=(body:Record<string,unknown>,status=200)=>new Response(JSON.stringify(body),{status,headers:{...cors,'Content-Type':'application/json','Cache-Control':'no-store'}});
 if(origin&&origin!==SITE)return out({status:'failed'},403);
 if(req.method==='OPTIONS')return new Response(null,{status:204,headers:cors});
 if(req.method!=='POST')return out({status:'failed'},405);
 const auth=req.headers.get('authorization');
 if(!auth||!/^Bearer [^\s]+$/.test(auth))return out({status:'failed'},403);
 const url=Deno.env.get('SUPABASE_URL'),anon=Deno.env.get('SUPABASE_ANON_KEY'),service=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
 if(!url||!anon||!service)return out({status:'not_configured'});
 const gmailUser=Deno.env.get('MEGA_GMAIL_USER'),envGmailPass=Deno.env.get('MEGA_GMAIL_APP_PASSWORD'),resendKey=Deno.env.get('RESEND_API_KEY'),sender=Deno.env.get('MEGA_INVITE_FROM');

 const versionRpc=(version:string,name:string,payload:Record<string,unknown>,token:string,apikey:string)=>fetch(url+'/rest/v1/rpc/lab'+version+'_'+name,{method:'POST',headers:{Authorization:token,apikey,'Content-Type':'application/json'},body:JSON.stringify(payload),signal:AbortSignal.timeout(12000)});
 const rpc=(name:string,payload:Record<string,unknown>,token:string,apikey:string)=>versionRpc('771',name,payload,token,apikey);
 const newRpc=(name:string,payload:Record<string,unknown>,token:string,apikey:string)=>versionRpc('772',name,payload,token,apikey);
 const readGmail=async():Promise<{password?:string;source:string;updated_at?:string;ready:boolean}>=>{
  if(!validAddress(gmailUser))return {source:'none',ready:false};
  try{
   const r=await newRpc('credential_read',{},'Bearer '+service,service);
   if(r.status===404)return {source:envGmailPass?'environment':'none',password:envGmailPass,ready:false};
   if(!r.ok)return {source:'unavailable',ready:false};
   const record=await r.json();
   if(!record.ciphertext)return {source:envGmailPass?'environment':'none',password:envGmailPass,ready:true};
   try{return {source:'platform',password:await openGmail(record,gmailUser,service,url),updated_at:record.updated_at,ready:true}}
   catch{return {source:'invalid',ready:true}}
  }catch{return {source:'unavailable',ready:false}}
 };
 const access=async()=>{
  const r=await newRpc('credential_access',{},auth,anon);
  if(!r.ok)return null;
  const a=await r.json();
  return a&&UUID.test(a.id)&&validAddress(gmailUser)&&validAddress(a.email)&&a.email.toLowerCase()===gmailUser.toLowerCase()?a:null;
 };
 let kind:string,target:string|null,user:string|null,password:unknown;
 try{
  const raw=await req.text();if(raw.length>512)return out({status:'failed'},400);
  const input=JSON.parse(raw);kind=input.kind??'invite';password=input.password;target=input.code??input.target??null;user=input.user??null;
  if(!['invite','test','pool','receipt','status','save_gmail','recovery'].includes(kind)||(['invite','pool','receipt','recovery'].includes(kind)&&!(typeof target==='string'&&UUID.test(target)))||(kind==='pool'&&!(typeof user==='string'&&UUID.test(user))))return out({status:'failed'},400);
  if(kind!=='pool')user=null;if(kind==='test'||kind==='status'||kind==='save_gmail')target=null;
 }catch{return out({status:'failed'},400)}
 if(kind==='save_gmail'){
  if(origin!==SITE)return out({status:'failed'},403);
  if(typeof password!=='string'||! /^[A-Za-z0-9]{16}$/.test(password.replace(/ /g,'')))return out({status:'invalid_password'},400);
  try{
   const a=await access();if(!a||!gmailUser)return out({status:'forbidden'},403);
   const encrypted=await sealGmail(password.replace(/ /g,''),gmailUser,service,url);
   password=undefined;
   const r=await newRpc('credential_write',{p_actor:a.id,p_sender:gmailUser,p_ciphertext:encrypted.ciphertext,p_nonce:encrypted.nonce},'Bearer '+service,service);
   if(!r.ok)return out({status:'unavailable'},503);
   return out({status:'saved'});
  }catch{return out({status:'unavailable'},503)}
 }
 if(kind==='status'){
  try{
   const r=await rpc('config',{},auth,anon);if(!r.ok)return out({status:'unavailable'});
   const d=await r.json(),g=await readGmail();
   let canEdit=false;try{canEdit=g.ready&&!!await access()}catch{}
   const configured=d.provider==='gmail'?!!g.password:d.provider==='resend'?!!(resendKey&&sender):false;
   return out({status:configured?'configured':'not_configured',provider:d.provider,gmail_editable:canEdit,gmail_source:canEdit?g.source:'none',gmail_sender:canEdit?gmailUser:null,gmail_updated_at:canEdit?g.updated_at:null});
  }catch{return out({status:'unavailable'})}
 }
 let job;try{
  const r=kind==='recovery'?await versionRpc('774','prepare_recovery',{p_user:target},auth,anon):await rpc('prepare',{p_kind:kind,p_target:target,p_user:user},auth,anon);if(!r.ok)return out({status:'unavailable'});
  job=await r.json();if(job.status!=='processing')return out({status:job.status});
  if(!UUID.test(job.id)||!['gmail','resend'].includes(job.provider))return out({status:'unavailable'});
 }catch{return out({status:'unavailable'})}
 let delivery:Delivery=fail('not_configured');
 const gmailPass=job.provider==='gmail'?(await readGmail()).password:undefined;
 if(job.provider==='gmail'?!!(validAddress(gmailUser)&&gmailPass):!!(resendKey&&sender)){
  try{
   const r=kind==='recovery'?await versionRpc('774','recovery_payload',{p_id:job.id},'Bearer '+service,service):await rpc('payload',{p_id:job.id},'Bearer '+service,service);
   if(!r.ok){delivery=fail('invalid_address')}else{
    const payload=await r.json();
    if(!validAddress(payload.to))delivery=fail('invalid_address');
    else{
     const group=clean(payload.group);
     const messages:Record<string,[string,string]>={
      invite:['Convite para o MegaSena Lab','Você recebeu um convite para ingressar no grupo privado "'+group+'".\n\nAcesse '+APP+'#convite='+encodeURIComponent(target!)+'\n\nEntre ou crie uma conta com o mesmo e-mail. O convite vale até 7 dias após a criação. Se não reconhecer o convite, ignore a mensagem.'],
      test:['Teste de e-mail — MegaSena Lab','Este é um teste solicitado pela administração central do MegaSena Lab. Nenhum dado financeiro está incluído.'],
      pool:['Novo bolão publicado — MegaSena Lab','Há uma publicação no seu grupo privado "'+group+'". Acesse sua conta para consultar os detalhes: '+APP],
      receipt:['Comprovante registrado — MegaSena Lab','Um comprovante foi registrado para sua conta no grupo privado "'+group+'". Consulte a situação em '+APP+'\n\nEste aviso não confirma crédito bancário nem movimenta dinheiro.']
     };
     let subject:string,body:string;
     if(kind==='recovery'){
      // Generate a one-time recovery link in Auth; neither administrator nor logs receive it.
      const response=await fetch(url+'/auth/v1/admin/generate_link?redirect_to='+encodeURIComponent(APP),{method:'POST',headers:{Authorization:'Bearer '+service,apikey:service,'Content-Type':'application/json'},body:JSON.stringify({type:'recovery',email:payload.to,redirect_to:APP}),signal:AbortSignal.timeout(12000)});
      if(!response.ok)throw Error('recovery');
      const generated=await response.json();
      const action=new URL(generated.action_link);
      if(action.origin!==new URL(url).origin||action.pathname!=='/auth/v1/verify'||action.searchParams.get('type')!=='recovery'||action.searchParams.get('redirect_to')!==APP||!action.searchParams.get('token'))throw Error('invalid recovery link');
      subject='Redefinição de senha — MegaSena Lab';
      body='A administração solicitou a redefinição da senha da sua conta MegaSena Lab.\n\nPara escolher uma nova senha, abra este link privado:\n'+action.href+'\n\nSe não solicitou a alteração, ignore este e-mail. Sua senha permanece inalterada até a redefinição. Não compartilhe o link.';
     }else{[subject,body]=messages[kind]}
     delivery=job.provider==='gmail'?await gmailSend(gmailUser!,gmailPass!,payload.to,subject,body,job.id):await resendSend(resendKey!,sender!,payload.to,subject,body,job.id);
    }
   }
  }catch{delivery=fail('connection')}
 }
 try{
  const done=await rpc('finish',{p_id:job.id,p_status:delivery.status,p_reason:delivery.reason},'Bearer '+service,service);
  if(!done.ok)return out({status:'uncertain'});
 }catch{return out({status:'uncertain'})}
 return out({status:delivery.reason==='not_configured'?'not_configured':delivery.status,reason:delivery.reason});
});
