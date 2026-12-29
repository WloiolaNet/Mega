const {chromium}=require('playwright'),assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,headless:true,args:['--no-sandbox']});
 try{
  for(const width of [1440,390]){
   const ctx=await browser.newContext({viewport:{width,height:900},acceptDownloads:true});
   await ctx.route('https://*.supabase.co/**',r=>r.abort());
   const page=await ctx.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
   await page.goto('file://'+path.resolve(__dirname,'index.html'));
   await page.locator('#authLocal').click();
   if(width<901)await page.click('#modernMenuToggle');
   await page.locator('[data-page="intelligence"]').click();
   assert.equal(await page.locator('#intelMap [data-intel-number]').count(),60);
   assert.equal(await page.locator('#intelRows tr').count(),60);
   assert.match(await page.locator('#intelReading').innerText(),/8 nunca apareceram/);
   assert.match(await page.locator('#intelReading').innerText(),/Nenhum desvio estatisticamente significativo/);
   await page.locator('#intelMap [data-intel-number="10"]').click();
   assert.match(await page.locator('#intelDetail').innerText(),/5 de 17/);
   assert.match(await page.locator('#intelDetail').innerText(),/29,41%/);
   assert.equal(await page.locator('#intelMap [aria-pressed="true"]').count(),1);
   assert.equal(await page.locator('#intelFrequencyChart .intel-chart-row').count(),8);
   if(process.env.MEGA_SCREENSHOTS){await page.locator('#intelMapCard').scrollIntoViewIfNeeded();await page.screenshot({path:'/tmp/mega777-'+width+'.png'});}
   await page.selectOption('#intelMapMode','delay');
   assert.match(await page.locator('#intelMap [data-intel-number="7"]').innerText(),/≥ 17/);
   await page.selectOption('#intelMapMode','estimate');await page.selectOption('#estimateModel','uniform');
   assert.match(await page.locator('#intelMap [data-intel-number="10"]').innerText(),/10%/);
   assert.match(await page.locator('#intelDetail').innerText(),/Uniforme teórico/);
   await page.click('#runForecast');assert.match(await page.locator('#forecastResults').innerText(),/12 concursos testados/);
   assert.match(await page.locator('#forecastResults').innerText(),/referência uniforme apresentou menor erro/);
   const dlPromise=page.waitForEvent('download');await page.click('#intelExport');const dl=await dlPromise;
   assert.equal(dl.suggestedFilename(),'indicadores_estatisticos.csv');
   assert.equal(fs.readFileSync(await dl.path(),'utf8').trim().split('\n').length,61);
   await page.selectOption('#window','5');assert.match(await page.locator('#intelDetail').innerText(),/de 5/);
   await page.click('#runForecast');assert.match(await page.locator('#forecastResults').innerText(),/pelo menos 6/);
   await page.selectOption('#window','all');await page.selectOption('#baseType','all');
   assert.match(await page.locator('#intelDetail').innerText(),/de 3099/);
   assert.equal(await page.locator('#intelMap [data-intel-number]').count(),60);
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),true);
   assert.deepEqual(errors,[]);await ctx.close();
  }
 }finally{await browser.close()}
 console.log('OK: painel interativo em desktop e celular, mudança de período/base/modelo, validação, CSV e sem erros JS.');
})().catch(e=>{console.error(e);process.exitCode=1});
