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
const engineName=process.env.STARTAK_BROWSER||'chromium';
const engines={chromium,firefox,webkit};
if(!Object.hasOwn(engines,engineName))throw Error('Unsupported browser: '+engineName);
try{
 await fs.mkdir(DIR,{recursive:true});server=await preview({preview:{host:'127.0.0.1',port:4177,strictPort:true}});
 browser=await engines[engineName].launch({headless:true,...(engineName==='chromium'?{args:['--no-sandbox']}: {})});
 const seeds=['building','land'].map((mode,i)=>({id:'SYNTH-D04-'+mode,name:'SYNTH-D04 / '+mode,mode,inputs:gold[i?'RE-GOLD-001_land_development':'RE-GOLD-002_existing_building'].inputs,savedAt:'2026-10-30T00:00:00.000Z'}));
 const assets=await fs.readdir('dist/assets');
 for(const missing of ['shared','primary']){
 const pattern=missing==='shared'?/^FinancialCharts-.*\.js$/:/^FinancialChartPrimary-.*\.js$/;
 const matches=assets.filter(n=>pattern.test(n));
 if(matches.length!==1)throw Error('Expected one chart asset for '+missing);
 const path='dist/assets/'+matches[0];
 const originalBytes=await fs.readFile(path);
 const backup=path+'.local-diagnostic-hold';
 if(await fs.stat(backup).then(()=>true,()=>false))throw Error('Existing diagnostic backup');
 let checks=0;
 for(const seed of seeds)for(const tab of ['cashflow','sensitivity']){
  const ctx=await browser.newContext({locale:'ar-SA',viewport:{width:seed.mode==='land'?390:1366,height:960}});
  let moved=false;
  try{
   await ctx.route('**/*',route=>new URL(route.request().url()).origin==='http://127.0.0.1:4177'?route.continue():route.abort());
   const p=await ctx.newPage();
   await p.addInitScript(({namespace,seed})=>{localStorage.setItem('startak.presentation.locale','ar-SA');localStorage.setItem(namespace+'deal:'+seed.id,JSON.stringify(seed));localStorage.setItem(namespace+'deals-index',JSON.stringify([{id:seed.id,name:seed.name,mode:seed.mode,savedAt:seed.savedAt}]));},{namespace,seed});
   await fs.rename(path,backup);moved=true;
   const requestLog=[];
   p.on('response',r=>{if(new URL(r.url()).pathname.endsWith(path.split('/').pop()))requestLog.push({status:r.status(),type:r.headers()['content-type']||''});});
   const load=async(reload=false)=>{
    if(reload)await p.reload({waitUntil:'domcontentloaded'});
    else await p.goto('http://127.0.0.1:4177/?ownerView=advanced',{waitUntil:'domcontentloaded'});
    await p.getByTitle(ar.actions.savedDeals,{exact:true}).click();
    await p.getByRole('dialog').getByRole('button',{name:seed.name,exact:true}).click();
    await p.getByRole('button',{name:ar.tabs[tab],exact:true}).click();
   };
   await load();
   const warning=p.getByTestId('workspace-unavailable-'+tab+'-chart');
   await expect(warning).toBeVisible({timeout:30000});checks++;
   const main=p.locator('main');
   const numerical=tab==='cashflow'?main.getByRole('table').filter({has:p.getByRole('columnheader',{name:ar.cashFlow.tableColCumulative,exact:true})}):main.getByTestId('sensitivity-numeric-results');
   await expect(numerical).toBeVisible();checks++;
   const original=await numerical.textContent();
   if(!original.trim())throw Error('Missing numerical output');checks++;
   if(tab==='sensitivity'){await expect(numerical.getByTestId('sensitivity-numeric-row')).toHaveCount(4);checks++;}
   const fallback=main.getByTestId('financial-chart-fallback-'+tab);
   await expect(fallback).toBeVisible();checks++;
   const rows=fallback.getByTestId('fallback-chart-row');
   const rowCount=await rows.count();
   if(tab==='sensitivity'){await expect(rows).toHaveCount(4);checks++;}
   else {const tableRows=await numerical.getByRole('row').count();if(rowCount<2||rowCount!==tableRows-1)throw Error('Fallback cashflow row count differs from table');checks++;}
   const expected=tab==='cashflow'?await numerical.locator('tbody tr td:nth-child(2)').allTextContents():await numerical.getByTestId('sensitivity-numeric-row').locator('.rf-num').allTextContents();
   const actual=await fallback.getByTestId('fallback-chart-value').allTextContents();
   if(JSON.stringify(actual)!==JSON.stringify(expected))throw Error('Fallback numeric values differ from canonical detailed results');
   checks++;
   const text=await fallback.textContent();
   if(!/\d/.test(text))throw Error('Missing numeric fallback values');checks++;
   await p.getByTestId('locale-switch').click();
   await expect(warning).toContainText('Only the advanced chart is unavailable');checks++;
   await expect(fallback).toBeVisible();checks++;
   await p.getByTestId('locale-switch').click();
   await expect(numerical).toHaveText(original);checks++;
   await expect(fallback).toHaveText(text);checks++;
   const retry=p.getByTestId('retry-financial-chart-'+tab);
   await expect(retry).toBeVisible();checks++;
   await p.evaluate(()=>{document.documentElement.dataset.chartRecoveryDocument='unchanged';});
   const originalUrl=p.url();
   const length=p.getByRole('textbox',{name:new RegExp('^'+(seed.mode==='land'?ar.inputLand.landLength:ar.inputBuilding.landLength)+' ')});
   const priorLength=await length.inputValue();
   await retry.click();
   if(missing==='primary'){
    await expect(main.locator('.recharts-wrapper').first()).toBeVisible({timeout:30000});checks++;
    await expect(warning).toHaveCount(0);checks++;
    await expect(fallback).toHaveCount(0);checks++;
   }else{
    // The shared implementation is still missing: fail safely without
    // asserting that an alternate entry can recover missing common code.
    await expect(warning).toBeVisible({timeout:30000});checks++;
    await expect(fallback).toBeVisible();checks++;
    await expect(retry).toHaveCount(0);checks++;
   }
   await expect(p.locator('html')).toHaveAttribute('data-chart-recovery-document','unchanged');checks++;
   if(p.url()!==originalUrl)throw Error('Unexpected navigation');checks++;
   await expect(length).toHaveValue(priorLength);checks++;
   await expect(numerical).toHaveText(original);checks++;
   console.log('CHART_EXPLICIT_RETRY=PASS missing='+missing+' mode='+seed.mode+' tab='+tab+' browser='+engineName);
   await fs.rename(backup,path);moved=false;
   if(!(await fs.readFile(path)).equals(originalBytes))throw Error('Built bytes changed');checks++;
   console.log('ACTUAL_MISSING_ASSET_FALLBACK=PASS mode='+seed.mode+' tab='+tab+' browser='+engineName+' missing='+missing+' rows='+rowCount);
  }finally{if(moved)await fs.rename(backup,path);await ctx.close();}
 }
 console.log('ACTUAL_MISSING_ASSET_FALLBACK_MATRIX=PASS missing='+missing+' checks='+checks);
 }
}finally{await browser?.close();if(server)await new Promise(resolve=>server.httpServer.close(resolve));}