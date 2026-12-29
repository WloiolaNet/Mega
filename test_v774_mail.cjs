const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),ts=require(process.env.TYPESCRIPT_MODULE||'typescript');
const code=ts.transpileModule(fs.readFileSync('send-group-invite.ts','utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.None},reportDiagnostics:true});assert.deepEqual(code.diagnostics,[]);
const id='11111111-1111-4111-8111-111111111111',to='membro@example.com';
let badRecoveryLink=false,generatedCalls=0;let record=null,writeCalls=0,otherSender=false;let handler,provider='gmail',configured=true,role='admin',drop=false,refuse=false,calls=[],writes=[],mode='test',closed=false;
const replies=['220 smtp.example ESMTP\r\n','250-smtp.example\r\n250 AUTH PLAIN\r\n','235 2.7.0 Authenticated\r\n','250 OK\r\n','250 OK\r\n','354 Continue\r\n','250 Accepted\r\n'];
const env={SUPABASE_URL:'https://synthetic.supabase.co',SUPABASE_ANON_KEY:'fake-anon',SUPABASE_SERVICE_ROLE_KEY:'fake-service',MEGA_GMAIL_USER:'synthetic@gmail.com',RESEND_API_KEY:'fake-resend',MEGA_INVITE_FROM:'Test <test@example.com>'};
const encoder=new TextEncoder(),decoder=new TextDecoder();
const context={URL,Deno:{serve:f=>handler=f,env:{get:k=>configured||!['MEGA_GMAIL_USER','MEGA_GMAIL_APP_PASSWORD'].includes(k)?env[k]:undefined},connectTls:async o=>{assert.deepEqual(JSON.parse(JSON.stringify(o)),{hostname:'smtp.gmail.com',port:465});let i=0;return {read:async b=>{if(drop&&i===6)return null;const reply=encoder.encode(refuse&&i===6?'550 Rejected\r\n':replies[i++]);b.set(reply);return reply.length},write:async b=>{writes.push(decoder.decode(b));return b.length},close:()=>{closed=true}}}},TextEncoder,TextDecoder,btoa,atob,crypto:require('node:crypto').webcrypto,Request,Response,AbortSignal,setTimeout,clearTimeout,fetch:async (url,opts)=>{
 const body=JSON.parse(opts.body);calls.push({url,body,auth:opts.headers.Authorization});
 if(url.includes('/auth/v1/admin/generate_link?')){assert.equal(opts.headers.Authorization,'Bearer fake-service');assert.equal(body.email,to);assert.equal(body.type,'recovery');generatedCalls++;return Response.json({action_link:(badRecoveryLink?'https://evil.example':'https://synthetic.supabase.co')+'/auth/v1/verify?type=recovery&token=synthetic-secret&redirect_to='+encodeURIComponent('https://wloiolanet.github.io/Mega/')})}
 if(url.endsWith('prepare_recovery'))return role==='admin'?Response.json({status:'processing',id,provider}):new Response(null,{status:403});
 if(url.startsWith('https://api.resend.com')){assert.equal(body.to[0],to);return Response.json({id:'synthetic'})}
 if(url.endsWith('credential_read')){assert.equal(opts.headers.Authorization,'Bearer fake-service');return Response.json(record||{})}
 if(url.endsWith('credential_access'))return role==='admin'?Response.json({id,email:otherSender?'other@gmail.com':'synthetic@gmail.com'}):new Response(null,{status:403});
 if(url.endsWith('credential_write')){assert.equal(opts.headers.Authorization,'Bearer fake-service');assert.equal(body.p_actor,id);assert.equal(body.p_sender,'synthetic@gmail.com');assert.ok(!JSON.stringify(body).includes('abcdefghijklmnop'));record={sender:body.p_sender,ciphertext:body.p_ciphertext,nonce:body.p_nonce};writeCalls++;return new Response(null,{status:204})}
 if(url.endsWith('config'))return role==='admin'?Response.json({provider}):new Response(null,{status:403});
 if(url.endsWith('prepare'))return role==='admin'?Response.json({status:'processing',id,provider}):new Response(null,{status:403});
 if(url.endsWith('payload')){assert.equal(opts.headers.Authorization,'Bearer fake-service');return Response.json({to,group:'Grupo teste'})}
 if(url.endsWith('finish')){assert.equal(opts.headers.Authorization,'Bearer fake-service');return new Response(null,{status:204})}
 throw Error('Unexpected URL '+url)
}};
vm.createContext(context);vm.runInContext(code.outputText,context);
async function request(body){return (await handler(new Request('https://synthetic.example',{method:'POST',headers:{authorization:'Bearer fake-user',origin:'https://wloiolanet.github.io'},body:JSON.stringify(body)}))).json()}
(async()=>{
 let status=await request({kind:'status'});assert.equal(status.status,'not_configured');assert.equal(status.gmail_editable,true);
 role='member';assert.equal((await request({kind:'save_gmail',password:'abcdefghijklmnop'})).status,'forbidden');role='admin';otherSender=true;assert.equal((await request({kind:'save_gmail',password:'abcdefghijklmnop'})).status,'forbidden');otherSender=false;
 assert.equal((await request({kind:'save_gmail',password:'invalid'})).status,'invalid_password');assert.equal(writeCalls,0);
 assert.deepEqual(await request({kind:'save_gmail',password:'abcd efgh ijkl mnop'}),{status:'saved'});assert.equal(writeCalls,1);
 status=await request({kind:'status'});assert.equal(status.status,'configured');assert.equal(status.gmail_source,'platform');assert.ok(!JSON.stringify(status).includes('abcdefghijklmnop'));assert.ok(!JSON.stringify(status).includes(record.ciphertext));
 assert.equal((await request({kind:'status'})).status,'configured');assert.equal((await request({kind:'test',to:'attacker@example.com'})).status,'accepted');assert.ok(closed);assert.ok(writes.some(x=>x.startsWith('RCPT TO:<'+to+'>')));assert.ok(!writes.join('').includes('attacker@example.com'));assert.ok(writes.some(x=>x.includes('Content-Transfer-Encoding: base64')));assert.equal(calls.at(-1).body.p_status,'accepted');
 assert.ok(writes.some(x=>x.includes(btoa('\0synthetic@gmail.com\0abcdefghijklmnop'))));writes=[];drop=true;assert.equal((await request({kind:'test'})).status,'uncertain');assert.equal(calls.at(-1).body.p_reason,'delivery_ambiguous');drop=false;
 refuse=true;assert.equal((await request({kind:'test'})).status,'failed');refuse=false;
 record=null;configured=false;assert.equal((await request({kind:'status'})).status,'not_configured');assert.equal((await request({kind:'test'})).status,'not_configured');assert.equal(calls.at(-1).body.p_reason,'not_configured');configured=true;
 provider='resend';assert.equal((await request({code:id})).status,'accepted');assert.ok(calls.find(x=>x.url==='https://api.resend.com/emails').body.text.includes('#convite='+id));
 let reset=await request({kind:'recovery',target:id,email:'attacker@example.com'});assert.equal(reset.status,'accepted');assert.equal(generatedCalls,1);assert.ok(!JSON.stringify(reset).includes('synthetic-secret'));assert.ok(calls.findLast(x=>x.url==='https://api.resend.com/emails').body.text.includes('synthetic-secret'));badRecoveryLink=true;assert.equal((await request({kind:'recovery',target:id})).status,'failed');badRecoveryLink=false;
 role='member';assert.equal((await request({kind:'recovery',target:id})).status,'unavailable');assert.equal(generatedCalls,2);assert.equal((await request({kind:'test'})).status,'unavailable');assert.equal((await request({kind:'status'})).status,'unavailable');
 console.log('OK 7.7.2: criptografia, ACL, testes de transporte Gmail TLS simulado, Resend simulado, rejeição, falha ambígua, configuração ausente e endereço independente do navegador.');
})().catch(e=>{console.error(e);process.exit(1)});
