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
   await page.locator('[data-page="generator"]').click();
   await page.selectOption('#mode','frequent');
   assert.equal(await page.locator('#criteriaRows [data-criteria-number]').count(),60);
   assert.equal(await page.locator('[data-criteria-number="10"] [data-active-weight]').getAttribute('data-active-weight'),'6');
   await page.check('#observedOnly');
   assert.equal(await page.locator('[data-criteria-number="7"] [data-active-weight]').getAttribute('data-active-weight'),'0');
   await page.selectOption('#criteriaFilter','excluded');assert.equal(await page.locator('#criteriaRows [data-criteria-number]').count(),8);
   await page.selectOption('#criteriaFilter','all');
   await page.selectOption('#criteriaSort','weight');assert.equal(await page.locator('#criteriaRows tr').first().getAttribute('data-criteria-number'),'10');
   if(process.env.MEGA_SCREENSHOTS){await page.locator('#generationCriteriaCard').scrollIntoViewIfNeeded();await page.screenshot({path:'/tmp/mega778-'+width+'.png'});}
   const dl1=page.waitForEvent('download');await page.click('#criteriaExport');const csv=await dl1;
   assert.equal(csv.suggestedFilename(),'criterios_geracao.csv');assert.equal(fs.readFileSync(await csv.path(),'utf8').trim().split('\n').length,61);
   await page.click('#generateBtn');
   assert.match(await page.locator('#generationReport').innerText(),/Frequência histórica/);
   await page.selectOption('#mode','random');assert.match(await page.locator('#generationReport').innerText(),/configuração atual foi alterada/);
   const dl2=page.waitForEvent('download');await page.click('#criteriaReportExport');const js=await dl2;
   const r=JSON.parse(fs.readFileSync(await js.path(),'utf8'));
   assert.equal(r.version,require('./package.json').version);assert.equal(r.settings.mode,'frequent');assert.equal(r.weights[9].weight,6);assert.equal(r.weights[6].weight,0);
   assert.equal(r.historicalRecords.length,17);assert.equal(r.games.length,10);assert.equal(r.weights.reduce((s,x)=>s+x.usedInGames,0),60);
   await page.uncheck('#observedOnly');await page.click('#criteriaTest');
   await page.waitForSelector('.criteria-result-table');
   assert.match(await page.locator('#criteriaTestResults').innerText(),/12 concursos testados em comum/);
   assert.equal(await page.locator('.criteria-result-table tbody tr').count(),4);
   await page.selectOption('#window','5');assert.match(await page.locator('#generationReport').innerText(),/Gere uma carteira/);
   await page.click('#criteriaTest');assert.match(await page.locator('#criteriaTestResults').innerText(),/6 concursos/);
   await page.selectOption('#window','all');await page.selectOption('#baseType','all');
   assert.match(await page.locator('#criteriaPreview').innerText(),/3.099 registros/);
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),true);
   assert.deepEqual(errors,[]);await ctx.close();
  }
 }finally{await browser.close()}
 console.log('OK: critérios, filtros, pesos, relatório congelado, comparativo, exportação, desktop/celular.');
})().catch(e=>{console.error(e);process.exitCode=1});
