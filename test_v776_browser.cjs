const {chromium}=require('playwright'),assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,headless:true,args:['--no-sandbox']});
 try {
  for(const width of [1440,390]){
   const ctx=await browser.newContext({viewport:{width,height:900},acceptDownloads:true});
   await ctx.route('https://*.supabase.co/**',r=>r.abort());
   const page=await ctx.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
   await page.goto('file://'+path.resolve(__dirname,'index.html'));
   await page.locator('#authLocal').click();
   if(width<901)await page.click("#modernMenuToggle");
   await page.locator('[data-page="simulation"]').click();
   await page.selectOption('#simDraws','1000');await page.selectOption('#simSize','10');await page.fill('#simCount','10');await page.fill('#simSeed','2026');
   await page.click('#simStart');await page.waitForSelector('.sim-method-card');
   assert.equal(await page.locator('.sim-method-card').count(),4);
   assert.deepEqual(await page.locator('.sim-rate-number').allTextContents(),['5%','5%','5,3%','4,5%']);
   assert.deepEqual(await page.locator('.sim-method-card:nth-child(2) .sim-hit-counts strong').allTextContents(),['48','3','1']);
   assert.match(await page.locator('.sim-conclusion').innerText(),/nenhuma das três comparações/);
   assert.match(await page.locator('.sim-exact-table').innerText(),/51,38/);
   assert.equal(await page.locator('#simResults .sim-total td').count(),5);
   assert.equal(await page.locator('.sim-method-card').evaluateAll(els=>els.every(e=>e.scrollWidth<=e.clientWidth+2)),true);
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),true);
   const dlPromise=page.waitForEvent('download');await page.click('#simExport');const dl=await dlPromise;
   assert.equal(dl.suggestedFilename(),'simulacao_monte_carlo.csv');
   const content=fs.readFileSync(await dl.path(),'utf8').trim().split('\n');const cols=content[0].split(';');
   assert.ok(cols.includes('p_ajustado_holm'));assert.ok(content.every(line=>line.split(';').length===cols.length));
   if(process.env.MEGA_SCREENSHOTS){await page.locator('.sim-analysis').first().scrollIntoViewIfNeeded();await page.screenshot({path:'/tmp/mega776-'+width+'.png'});}
   assert.deepEqual(errors,[]);
   await ctx.close();
  }
 }finally{await browser.close()}
 console.log('OK: painel Monte Carlo em desktop e celular, exemplo reproduzido, sem erros JS, exportação CSV.');
})().catch(e=>{console.error(e);process.exitCode=1});
