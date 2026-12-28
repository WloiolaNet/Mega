const {chromium}=require('playwright'),assert=require('node:assert/strict'),path=require('node:path'),http=require('node:http'),fs=require('node:fs');
(async()=>{
const app=fs.readFileSync(path.join(__dirname,'index.html'));const server=http.createServer((req,res)=>{res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});res.end(app)});await new Promise(r=>server.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+server.address().port+'/';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,headless:true,args:['--no-sandbox']});const ctx=await browser.newContext();const p=await ctx.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));
let recover=0,change=0,login=0;const TOK='test.token.mock';
await ctx.route('https://*.supabase.co/**',async route=>{
 const r=route.request(),u=new URL(r.url()),method=r.method();const headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,PUT,OPTIONS'};
 if(method==='OPTIONS')return route.fulfill({status:204,headers});
 if(u.pathname==='/auth/v1/token'){login++;return route.fulfill({status:400,headers,json:{code:'invalid_credentials',message:'raw response must not be printed'}})}
 if(u.pathname==='/auth/v1/signup')return route.fulfill({status:200,headers,json:{user:{id:'test'}}});
 if(u.pathname==='/auth/v1/recover'){recover++;assert.equal(r.postDataJSON().email,'synthetic@example.com');return route.fulfill({status:200,headers,json:{}})}
 if(u.pathname==='/auth/v1/user'&&method==='GET'){assert.equal(r.headers().authorization,'Bearer '+TOK);return route.fulfill({status:200,headers,json:{id:'synthetic',email:'synthetic@example.com'}})}
 if(u.pathname==='/auth/v1/user'&&method==='PUT'){assert.equal(r.headers().authorization,'Bearer '+TOK);assert.equal(r.postDataJSON().password,'new-synthetic-pass');change++;return route.fulfill({status:200,headers,json:{id:'synthetic'}})}
 if(u.pathname==='/auth/v1/logout')return route.fulfill({status:204,headers});
 return route.fulfill({status:404,headers});
});
await p.goto(url);await p.waitForFunction(()=>!document.querySelector('#cloudLogin').disabled);await p.evaluate(()=>setPage('settings'));await p.fill('#cloudEmail','synthetic@example.com');await p.fill('#cloudPassword','synthetic-wrong-password');await p.click('#cloudLogin');await p.waitForFunction(()=>document.querySelector('#cloudStatus').textContent.includes('E-mail ou senha incorretos'));assert.equal(login,1);assert.equal(await p.locator('#cloudPassword').inputValue(),'');
await p.fill('#cloudPassword','synthetic-new-account');await p.click('#cloudSignup');await p.waitForFunction(()=>document.querySelector('#cloudStatus').textContent.includes('Cadastrar novamente não altera'));await p.click('#cloudRecover');await p.waitForFunction(()=>document.querySelector('#cloudStatus').textContent.includes('Se a conta existir'));assert.equal(recover,1);
await p.goto(url+'#access_token='+TOK+'&refresh_token=discarded&type=recovery');await p.waitForFunction(()=>!document.querySelector('#recoverySave').disabled);assert.ok(!p.url().includes(TOK));assert.ok(await p.locator('#cloudLogin').isDisabled());
await p.fill('#recoveryPassword','new-synthetic-pass');await p.fill('#recoveryConfirm','different');await p.click('#recoverySave');assert.match(await p.locator('#recoveryStatus').textContent(),/confirme/);assert.equal(change,0);await p.fill('#recoveryConfirm','new-synthetic-pass');await p.click('#recoverySave');await p.waitForFunction(()=>document.querySelector('#cloudStatus').textContent.includes('Senha redefinida com sucesso'));assert.equal(change,1);assert.ok(await p.locator('#recoveryPanel').isHidden());assert.ok(await p.locator('#cloudLogin').isEnabled());
await p.goto(url+'#error_code=otp_expired&type=recovery');await p.waitForFunction(()=>document.querySelector('#cloudStatus').textContent.includes('Este link expirou'));assert.ok(await p.locator('#recoveryPanel').isHidden());assert.deepEqual(errors,[]);await browser.close();server.close();console.log('OK: login inválido, cadastro sem falsa confirmação, solicitação de recuperação, callback sem token na URL, senhas divergentes, alteração simulada, expiração e limpeza.')
})().catch(e=>{console.error(e);process.exit(1)});
