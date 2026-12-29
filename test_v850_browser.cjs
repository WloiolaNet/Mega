const {chromium}=require('playwright'),assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs');
const release=require('./package.json').version;
const root=__dirname,html=fs.readFileSync(path.join(root,'index.html'),'utf8');
assert.equal(html,fs.readFileSync(path.join(root,'MegaSena_Lab.html'),'utf8'));
assert.ok(html.includes('<title>MegaSena Lab '+release+' MultiGroup</title>'));
assert.ok(html.includes('<meta name="megasena-version" content="'+release+'">'));
assert.ok(!html.includes('__APP_VERSION__'));
assert.equal(JSON.parse(fs.readFileSync(path.join(root,'manifest.webmanifest'),'utf8')).name,'MegaSena Lab '+release+' MultiGroup');
assert.ok(fs.readFileSync(path.join(root,'sw.js'),'utf8').includes("const CACHE='megasena-pro-v8-shell-"+release+"';"));
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,headless:true,args:['--no-sandbox']});
 try{
  for(const width of [1440,390]){
   const ctx=await browser.newContext({viewport:{width,height:900},acceptDownloads:true});
   await ctx.route('https://*.supabase.co/**',r=>r.abort());
   const page=await ctx.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
   await page.goto('file://'+path.resolve(__dirname,'index.html'));await page.locator('#authLocal').click();
   if(width<901)await page.click('#modernMenuToggle');await page.locator('[data-page="models"]').click();
   assert.match(await page.locator('#statSample').innerText(),/17 registros/);
   await page.click('#statRun');assert.match(await page.locator('#statOutcome').innerText(),/12/);
   assert.equal(await page.locator('#statChart .stat-bar-row').count(),4);
   await page.selectOption('#statMetric','logloss');assert.equal(await page.locator('#statTargets tr').count(),12);
   await page.selectOption('#statModel','uniform');assert.equal(await page.locator('.stat-cal-row').count(),1);
   const dl1=page.waitForEvent('download');await page.click('#statReport');const r=JSON.parse(fs.readFileSync(await (await dl1).path(),'utf8'));
   assert.equal(r.version,release);assert.equal(r.analysis.n,12);assert.equal(r.analysis.models[0].bins[0].observed,72);
   const dc=page.waitForEvent('download');await page.click('#statCsv');assert.equal((await dc).suggestedFilename(),'comparacao_cronologica_8_5.csv');
   await page.fill('#statGames','01 02 03 04 05 06 07\n01 02 03 04 05 06\n06 05 04 03 02 01');
   await page.click('#statAuditRun');assert.deepEqual(await page.locator('#statAuditOutput .stat-kpi strong').allTextContents(),['3','9','7','2','7 / 60','1']);
   assert.equal(await page.locator('.stat-use-cell').count(),60);
   const dl2=page.waitForEvent('download');await page.click('#statAuditExport');const a=JSON.parse(fs.readFileSync(await (await dl2).path(),'utf8'));assert.equal(a.version,release);assert.equal(a.metrics.repeated,2);
   if(process.env.MEGA_SCREENSHOTS){await page.locator('#statCompare').scrollIntoViewIfNeeded();await page.screenshot({path:'/tmp/mega850-'+width+'.png'});}
   await page.fill('#statGames','01 01 02 03 04 05');await page.click('#statAuditRun');assert.match(await page.locator('#statAuditOutput').innerText(),/distintas/);assert.equal(await page.locator('#statAuditExport').isDisabled(),true);
   await page.selectOption('#window','5');assert.equal(await page.locator('#statRun').isDisabled(),true);assert.equal(await page.locator('#statReport').isDisabled(),true);
   await page.selectOption('#window','all');await page.selectOption('#baseType','all');assert.match(await page.locator('#statSample').innerText(),/3.099 registros/);
   await page.click('#statRun');assert.match(await page.locator('#statOutcome').innerText(),/100/);
   if(width===1440){await page.selectOption('#mlWindow','500');await page.click('#mlRun');await page.waitForSelector('#mlOutput .stat-bar-row',{timeout:60000});assert.equal(await page.locator('#mlOutput .stat-bar-row').count(),5);await page.selectOption('#window','5');assert.equal(await page.locator('#mlExport').isDisabled(),true);await page.selectOption('#window','all');}
   if(width<901)await page.click('#modernMenuToggle');await page.locator('[data-page="simulation"]').click();
   await page.selectOption('#simDraws','1000');await page.fill('#simCount','10');await page.selectOption('#simSize','10');await page.click('#simStart');
   await page.waitForSelector('#statMonteExport');assert.equal(await page.locator('#statConvergence .stat-bar-row').count(),10);
   await page.selectOption('#statMonteModel','rare');
   const dl3=page.waitForEvent('download');await page.click('#statMonteExport');const mc=JSON.parse(fs.readFileSync(await (await dl3).path(),'utf8'));assert.equal(mc.version,release);assert.equal(mc.checkpoints.length,10);assert.equal(mc.summary.length,4);
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),true);
   assert.deepEqual(errors,[]);await ctx.close();
  }
 }finally{await browser.close()}
 console.log('OK: laboratório desktop/celular, base Virada e geral, filtros, relatórios, validação e Monte Carlo.');
})().catch(e=>{console.error(e);process.exitCode=1});
