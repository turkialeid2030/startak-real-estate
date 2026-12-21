import {preview} from 'vite';
import {chromium,firefox,webkit,expect} from '@playwright/test';
import fs from 'node:fs/promises';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),{collectLocaleSurface}=require('./locale-surface-check');
const ar=require('../../src/i18n/locales/ar-SA'),en=require('../../src/i18n/locales/en');
const gold=require('../reference/RE-GOLD-baseline.json'),{ALL_SECTORS}=require('../../src/governance/personal-asset-universe');
const namespace=require('../../src/storage/browser-local-storage-provider').NAMESPACE;
const DIR='runtime-evidence/remaining-audit';let server,browser;
const rows=[],errors=[];
let chartFault=false,chartFaultHits=0,chartHealthyHits=0;
const chartAssets=(await fs.readdir('dist/assets')).filter(n=>/^FinancialCharts-.*\.js$/.test(n));
if(chartAssets.length!==1)throw Error('Expected one built shared chart asset');
const chartPath='/assets/'+chartAssets[0];
const isChartUrl=url=>new URL(url,'http://127.0.0.1:4177').pathname===chartPath;
// Real HTTP fault injection, isolated to the local preview server and exact built asset.
// Do not use browser route.fulfill for MIME faults: WebKit returned synthetic HTML after unroute.
const mimeFaultPlugin={name:'d04-local-chart-mime-fault',configurePreviewServer(s){
 s.middlewares.use((req,res,next)=>{
  if(!isChartUrl(req.url||'/'))return next();
  if(!chartFault){chartHealthyHits++;return next();}
  chartFaultHits++;
  res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store, max-age=0'});
  res.end('<!doctype html><title>Synthetic unavailable chart</title>');
 });
}};
const engineName=process.env.STARTAK_BROWSER||'chromium';
const engines={chromium,firefox,webkit};
if(!Object.hasOwn(engines,engineName))throw Error('Unsupported browser: '+engineName);
try{
 await fs.mkdir(DIR,{recursive:true});server=await preview({plugins:[mimeFaultPlugin],preview:{host:'127.0.0.1',port:4177,strictPort:true}});
 browser=await engines[engineName].launch({headless:true,...(engineName==='chromium'?{args:['--no-sandbox']}: {})});
 const context=await browser.newContext({locale:'ar-SA',viewport:{width:1366,height:960}}),page=await context.newPage();
 page.on('pageerror',e=>errors.push(e.message));
 const seeds=['building','land'].map((mode,i)=>({id:'SYNTH-D04-'+mode,name:'SYNTH-D04 / العقار '+mode,mode,inputs:gold[i?'RE-GOLD-001_land_development':'RE-GOLD-002_existing_building'].inputs,savedAt:'2026-10-30T00:00:00.000Z'}));
 await page.addInitScript(({namespace,seeds})=>{localStorage.setItem('startak.presentation.locale','ar-SA');for(const s of seeds)localStorage.setItem(namespace+'deal:'+s.id,JSON.stringify(s));localStorage.setItem(namespace+'deals-index',JSON.stringify(seeds.map(({inputs,...s})=>s)));},{namespace,seeds});
 await page.goto('http://127.0.0.1:4177/?ownerView=advanced',{waitUntil:'domcontentloaded'});
 await expect(page.getByTestId('canonical-case-workspace-panel')).toBeVisible({timeout:30000});
 let locale='ar-SA';
 const setLocale=async next=>{if(next!==locale){await page.getByTestId('locale-switch').click();locale=next;}await expect(page.locator('html')).toHaveAttribute('dir',locale==='en'?'ltr':'rtl');};
 const expand=async()=>{await page.locator('details').evaluateAll(nodes=>{for(const n of nodes)n.open=true;});let n=0;while(n++<50&&await page.locator('button[aria-expanded="false"]:visible').count())await page.locator('button[aria-expanded="false"]:visible').first().click();};
 const scan=async(id,expandSurface=true)=>{if(expandSurface)await expand();const result=await page.evaluate(collectLocaleSurface,{locale});if(result.checkedTextNodes<100)throw Error('Locale scan has insufficient rendered coverage: '+id);rows.push({id,...result});if(result.issues.length)console.log('D04_UNTRANSLATED '+id+' '+JSON.stringify(result.issues.slice(0,80)));};
 for(const seed of seeds){
  await setLocale('en');await page.getByTitle(en.actions.savedDeals,{exact:true}).click();const dialog=page.getByRole('dialog');
  await scan(seed.mode+'-saved-dialog-en',false);await dialog.getByRole('button',{name:seed.name,exact:true}).click();
  await expand();
  // Actual input warning and canonical rejection must agree, including after a
  // previous valid result exists. Test both modes and both land dimensions.
  for(const [field,label] of [['landLength',seed.mode==='land'?'Length':'Land Length'],['landWidth',seed.mode==='land'?'Width':'Land Width']])for(const invalidValue of ['0','0.005']){
   const input=page.getByRole('textbox',{name:new RegExp('^'+label+' ')});
   await input.fill(invalidValue);
   await expect(page.getByTestId('current-calculation-unavailable')).toHaveCount(2);
   await expect(page.getByRole('status',{name:'Updated key performance indicators',exact:true})).toHaveCount(0);
   await input.fill(String(seed.inputs[field]));
   await expect(page.getByTestId('current-calculation-unavailable')).toHaveCount(0);
   await expect(page.getByRole('status',{name:'Updated key performance indicators',exact:true})).toBeVisible();
   console.log('CURRENT_DIMENSION_GUARD=PASS mode='+seed.mode+' field='+field+' rejected='+invalidValue);
  }
  // Verify the real rendered financing disclosure, not just the helper.
  // Use explicit synthetic horizons; restore the original case before D04 scans.
  await setLocale('en');
  await page.getByRole('button',{name:en.tabs.dashboard,exact:true}).click();
  await expand();
  const coverage=page.getByTestId('debt-sizing-noi-coverage');
  const leverage=()=>page.getByRole('switch',{name:en.financingInput.toggle||'Enable Financial Leverage',exact:true});
  const field=label=>page.locator('label').filter({hasText:label}).locator('input').first();
  let coverageChecks=0;
  await expect(coverage).toHaveCount(0);coverageChecks++;
  await leverage().click();
  await expect(coverage).toBeVisible({timeout:30000});coverageChecks++;
  if(seed.mode==='land'){
   const operating=field(en.inputLand.operatingPeriod),term=field(en.financingInput.loanTenorLabelLand);
   await operating.fill('3');await term.fill('10');
   await expect(coverage).toContainText('3 of 10 years supplied; 7 years assume repeated last NOI.',{timeout:30000});coverageChecks++;
   await expect(coverage).toContainText('Not independently verified or lender approved.');coverageChecks++;
   await operating.fill('4');
   await expect(coverage).toContainText('4 of 10 years supplied; 6 years assume repeated last NOI.',{timeout:30000});coverageChecks++;
  }else{
   await expect(coverage).toContainText('Forecast coverage:',{timeout:30000});coverageChecks++;
   await expect(coverage).toContainText(/not independently verified/i);coverageChecks++;
  }
  await page.setViewportSize({width:768,height:900});
  await expect(coverage).toBeVisible();coverageChecks++;
  await page.setViewportSize({width:390,height:844});
  await expect(coverage).toBeVisible();coverageChecks++;
  await setLocale('ar-SA');
  await expect(coverage).toContainText('تغطية التوقعات:');coverageChecks++;
  if(seed.mode==='land'){await expect(coverage).toContainText('6 سنة مفترضة');coverageChecks++;}
  await page.setViewportSize({width:1366,height:960});
  await setLocale('en');
  if(seed.mode==='land'){
   await field(en.inputLand.operatingPeriod).fill(String(seed.inputs.operatingPeriod));
   await field(en.financingInput.loanTenorLabelLand).fill(String(seed.inputs.loanTenor));
   await expect(coverage).toContainText('8 of 8 financing years supplied.',{timeout:30000});coverageChecks++;
  }
  await leverage().click();await expect(coverage).toHaveCount(0);coverageChecks++;
  console.log('FINANCING_NOI_DISCLOSURE_BROWSER=PASS mode='+seed.mode+' checks='+coverageChecks+' browser='+engineName+' widths=390,768,1366 locales=ar-SA,en synthetic=true');
  for(const tab of ['dashboard','cashflow','sensitivity']){
   await setLocale('en');await page.getByRole('button',{name:en.tabs[tab],exact:true}).click();
   await scan(seed.mode+'-'+tab+'-en');await setLocale('ar-SA');await scan(seed.mode+'-'+tab+'-ar');
  }
 }
 await setLocale('en');await page.getByRole('button',{name:en.mode.building,exact:true}).click();await page.getByRole('button',{name:en.tabs.dashboard,exact:true}).click();await expand();
 const universe=page.getByTestId('personal-asset-universe-panel');
 for(const assetClass of Object.keys(ALL_SECTORS)){
  await universe.getByTestId('personal-asset-universe-select').selectOption(assetClass);
  await universe.getByTestId('personal-sector-calculate').click();
  if(await universe.getByTestId('limited-interest-calculate').count())await universe.getByTestId('limited-interest-calculate').click();
  if(await universe.getByTestId('phased-development-calculate').count())await universe.getByTestId('phased-development-calculate').click();
  await setLocale('en');await scan('sector-'+assetClass+'-hold-en');await setLocale('ar-SA');await scan('sector-'+assetClass+'-hold-ar');
 }
 // Isolated, synthetic chart delivery failures; never send test telemetry externally.
 await context.close();
 let chartFailureChecks=0;
 for(const seed of seeds)for(const tab of ['cashflow','sensitivity']){
  const ctx=await browser.newContext({locale:'ar-SA',viewport:{width:seed.mode==='land'?390:1366,height:960}});
  try{
   await ctx.route('**/*',route=>new URL(route.request().url()).origin==='http://127.0.0.1:4177'?route.continue():route.abort());
   const beforeFault=chartFaultHits;
   chartFault=true;
   const p=await ctx.newPage();
   await p.addInitScript(({namespace,seed})=>{localStorage.setItem('startak.presentation.locale','ar-SA');localStorage.setItem(namespace+'deal:'+seed.id,JSON.stringify(seed));localStorage.setItem(namespace+'deals-index',JSON.stringify([{id:seed.id,name:seed.name,mode:seed.mode,savedAt:seed.savedAt}]));},{namespace,seed});
   const load=async(reload=false)=>{
    if(reload)await p.reload({waitUntil:'domcontentloaded'});
    else await p.goto('http://127.0.0.1:4177/?ownerView=advanced',{waitUntil:'domcontentloaded'});
    await p.getByTitle(ar.actions.savedDeals,{exact:true}).click();
    await p.getByRole('dialog').getByRole('button',{name:seed.name,exact:true}).click();
    await p.getByRole('button',{name:ar.tabs[tab],exact:true}).click();
   };
   const faultResponse=p.waitForResponse(r=>isChartUrl(r.url()),{timeout:30000});
   const [badResponse]=await Promise.all([faultResponse,load()]);
   if(badResponse.status()!==200||!/^text\/html\b/i.test(badResponse.headers()['content-type']||''))throw Error('Real HTTP MIME fault not observed');
   chartFailureChecks++;
   const warning=p.getByTestId('workspace-unavailable-'+tab+'-chart');
   await expect(warning).toBeVisible({timeout:30000});chartFailureChecks++;
   await expect(warning).toContainText('الرسم المتقدم فقط غير متاح');chartFailureChecks++;
   if(chartFaultHits<=beforeFault)throw Error('Local server did not deliver actual chart MIME fault');chartFailureChecks++;
   const main=p.locator('main');
   const numerical=tab==='cashflow'?main.getByRole('table').filter({has:p.getByRole('columnheader',{name:ar.cashFlow.tableColCumulative,exact:true})}):main.getByTestId('sensitivity-numeric-results');
   await expect(numerical).toBeVisible();chartFailureChecks++;
   const basic=main.getByTestId('financial-chart-fallback-'+tab);
   await expect(basic).toBeVisible();chartFailureChecks++;
   if(tab==='sensitivity')await expect(basic.getByTestId('fallback-chart-row')).toHaveCount(4);
   else if(await basic.getByTestId('fallback-chart-row').count()<2)throw Error('Missing fallback cashflow rows');
   chartFailureChecks++;
   const basicText=await basic.textContent();
   if(!basicText.trim())throw Error('Missing fallback results');chartFailureChecks++;
   const original=await numerical.textContent();
   if(!original.trim())throw Error('Numerical result absent');chartFailureChecks++;
   await p.getByTestId('locale-switch').click();
   await expect(warning).toContainText('Only the advanced chart is unavailable');chartFailureChecks++;
   await p.getByTestId('locale-switch').click();
   await expect(numerical).toHaveText(original);chartFailureChecks++;
   const deliveryButton=p.getByTestId('check-chart-delivery-'+tab);
   const deliveryStatus=p.getByTestId('chart-delivery-status-'+tab);
   await deliveryButton.click();
   await expect(deliveryStatus).toHaveAttribute('data-delivery','failed',{timeout:20000});chartFailureChecks++;
   await expect(numerical).toHaveText(original);chartFailureChecks++;
   chartFault=false;
   const beforeVerifiedDelivery=chartHealthyHits;
   await deliveryButton.click();
   await expect(deliveryStatus).toHaveAttribute('data-delivery','verified',{timeout:20000});chartFailureChecks++;
   if(chartHealthyHits<=beforeVerifiedDelivery)throw Error('Explicit chart delivery check did not reach healthy local preview');chartFailureChecks++;
   await expect(warning).toBeVisible();chartFailureChecks++;
   await expect(numerical).toHaveText(original);chartFailureChecks++;
   await p.getByRole('button',{name:ar.tabs.dashboard,exact:true}).click();
   await expect(p.getByRole('status',{name:/مؤشرات الأداء/})).toBeVisible();chartFailureChecks++;
   const beforeHealthy=chartHealthyHits;
   // Same-page reload must request the restored asset from the actual preview server.
   const restoredResponse=p.waitForResponse(r=>isChartUrl(r.url()),{timeout:30000});
   const [response]=await Promise.all([restoredResponse,load(true)]);
   const mime=response.headers()['content-type']||'';
   if(!response.ok()||!/javascript|ecmascript/i.test(mime))throw Error('Restored chart delivery invalid: status='+response.status()+' mime='+mime);
   if(chartHealthyHits<=beforeHealthy)throw Error('Restored chart did not reach healthy local preview server');chartFailureChecks++;
   console.log('CHART_RESTORED_ASSET_DELIVERY=PASS browser='+engineName+' mode='+seed.mode+' tab='+tab+' status='+response.status()+' mime='+mime);chartFailureChecks++;
   await expect(main.locator('.recharts-wrapper').first()).toBeVisible({timeout:30000});chartFailureChecks++;
   await expect(warning).toHaveCount(0);chartFailureChecks++;
   await expect(numerical).toHaveText(original);chartFailureChecks++;
   console.log('CHART_MIME_ISOLATION=PASS mode='+seed.mode+' tab='+tab+' browser='+engineName+' checks=23 synthetic=true');
  }finally{chartFault=false;await ctx.close();}
 }
 console.log('CHART_MIME_MATRIX=PASS checks='+chartFailureChecks+' browser='+engineName);
 if(rows.length!==40)errors.push('REGISTERED_STATE_COUNT_MISMATCH');
 const report={schemaVersion:1,browser:engineName,status:rows.every(x=>x.issues.length===0)&&errors.length===0?'PASS':'FAIL',coverageScope:'REGISTERED_RENDERED_UI_MATRIX_NOT_ALL_POSSIBLE_STATES',rows,errors,transactionAuthorized:false,professionalApproval:false};
 await fs.writeFile(DIR+'/d04-locale-matrix.json',JSON.stringify(report,null,2));
 console.log('D04_REGISTERED_LOCALE_MATRIX='+report.status+' states='+rows.length+' issues='+rows.reduce((n,x)=>n+x.issues.length,0));
 if(report.status!=='PASS')throw Error('Rendered locale matrix contains untranslated system content or runtime errors');
}catch(error){await fs.writeFile(DIR+'/d04-locale-matrix.json',JSON.stringify({schemaVersion:1,browser:engineName,status:'FAIL',coverageScope:'REGISTERED_RENDERED_UI_MATRIX_NOT_ALL_POSSIBLE_STATES',rows,errors:[...errors,String(error.message)],transactionAuthorized:false,professionalApproval:false},null,2));throw error;}finally{await browser?.close();if(server)await new Promise(resolve=>server.httpServer.close(resolve));}
