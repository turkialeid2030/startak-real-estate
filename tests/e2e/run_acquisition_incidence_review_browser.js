'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs/promises');
const {chromium,firefox,webkit,expect}=require('@playwright/test');
const {localTlsPreview}=require('./local-tls-preview');
const {NAMESPACE}=require('../../src/storage/browser-local-storage-provider');
const ar=require('../../src/i18n/locales/ar-SA');
const DIR='runtime-evidence/remaining-audit';
(async()=>{
 await fs.mkdir(DIR,{recursive:true});
 const policy=(await fs.readFile('public/_headers','utf8')).split('\n').find(l=>l.includes('Content-Security-Policy:')).trim().slice('Content-Security-Policy:'.length).trim();
 const base=new URL(process.env.STARTAK_E2E_URL||'http://127.0.0.1:4173');base.search='';base.hash='';
 const server=await localTlsPreview(base.href.replace(/\/$/,''),{contentSecurityPolicy:policy});
 let browser,checks=0;const cases=[];
 try{
 for(const [engineName,engine] of Object.entries({chromium,firefox,webkit})){
  browser=await engine.launch({headless:true,...(engineName==='chromium'?{args:['--no-sandbox']}: {})});
  for(const [mode,width] of [['building',1366],['land',390]]){
   const before=checks,id='legacy-'+mode,baseInputs=require('../characterization/fixtures/'+(mode==='building'?'RE-GOLD-002-U':'RE-GOLD-001-U')+'.json').input_set;
   const record={id,name:id,mode,savedAt:'2026-12-04T12:00:00Z',inputs:{...baseInputs,...(mode==='building'?{exitTransferFeeRate:.05}:{}),rettRate:.05,rettEconomicBearer:'SELLER',brokerageRate:.025,brokeragePayer:'SHARED',brokerageBuyerShare:.4}};
   const context=await browser.newContext({viewport:{width,height:960},ignoreHTTPSErrors:server.local,acceptDownloads:true,locale:'ar-SA'});
   try{
    await context.addInitScript(({ns,record})=>{localStorage.setItem('startak.locale','ar-SA');if(!localStorage.getItem(ns+'deal:'+record.id)){localStorage.setItem(ns+'deal:'+record.id,JSON.stringify(record));localStorage.setItem(ns+'deals-index',JSON.stringify([{id:record.id,name:record.name,mode:record.mode,savedAt:record.savedAt}]))}},{ns:NAMESPACE,record});
    const page=await context.newPage();const response=await page.goto(server.url+'/?ownerView=advanced',{waitUntil:'load'});
    assert.ok(response?.ok());checks++;if(server.local){assert.equal(response.headers()['content-security-policy'],policy);checks++;}
    await page.getByTitle(ar.actions.savedDeals,{exact:true}).click();await page.getByRole('dialog').getByText(id,{exact:true}).click();
    const review=page.getByTestId('acquisition-incidence-review');await expect(review).toBeVisible({timeout:15000});checks++;
    await review.locator('summary').click();await review.getByTestId('prepare-incidence-review').click();await expect(review.getByRole('alert')).toBeVisible();checks++;
    for(const cost of ['rett','brokerage'])for(const [field,value] of Object.entries({sourceReference:'synthetic document/page',sourceDate:'2026-01-01',location:'synthetic',reviewerRef:'synthetic',documentDigestSha256:'a'.repeat(64)}))await review.getByTestId('incidence-'+cost+'-'+field).fill(value);
    await review.getByTestId('prepare-incidence-review').click();await expect(review.getByTestId('incidence-review-result')).toBeVisible({timeout:15000});checks++;
    const pending=page.waitForEvent('download');await review.getByTestId('download-incidence-review').click();const file=await pending;
    const packet=JSON.parse(await fs.readFile(await file.path(),'utf8'));
    assert.equal(packet.status,'REVIEW_REQUIRED');checks++;assert.equal(packet.transactionAuthorized,false);checks++;assert.equal(packet.originalReport.financial.results,null);checks++;
    const field=mode==='building'?'transferFeeRate':'landTransferFeeRate';
    assert.equal(packet.review.proposedRecord.inputs[field],0);checks++;
    const original=()=>page.evaluate(({ns,id})=>localStorage.getItem(ns+'deal:'+id),{ns:NAMESPACE,id});
    assert.equal(await original(),JSON.stringify(record));checks++;
    await review.getByTestId('incidence-copy-name').fill('research-'+mode);
    await expect(review.getByTestId('incidence-copy-save')).toBeDisabled();checks++;
    await review.getByTestId('incidence-copy-confirm').check();await review.getByTestId('incidence-copy-save').click();
    await expect(review.getByTestId('incidence-copy-saved')).toBeVisible();checks++;
    assert.equal(await original(),JSON.stringify(record));checks++;
    const copied=await page.evaluate(ns=>JSON.parse(localStorage.getItem(ns+'deals-index')).find(x=>x.name.startsWith('research-')),NAMESPACE);
    assert.ok(copied&&copied.id!==id);checks++;
    const saved=await page.evaluate(({ns,id})=>JSON.parse(localStorage.getItem(ns+'deal:'+id)),{ns:NAMESPACE,id:copied.id});
    assert.equal(saved.inputs[field],0);checks++;assert.equal(saved.inputProvenance.entries[field].authorityVerified,false);checks++;
    await review.getByTestId('incidence-rett-sourceReference').fill('changed');await expect(review.getByTestId('download-incidence-review')).toHaveCount(0);checks++;
    cases.push({engine:engineName,mode,width,checks:checks-before,status:'PASS'});console.log('INCIDENCE_UI_CASE=PASS '+engineName+' '+mode+' width='+width);
   }finally{await context.close();}
  }
  await browser.close();browser=null;
 }
 await fs.writeFile(DIR+'/acquisition-incidence-review.json',JSON.stringify({synthetic:true,checks,cases,transactionAuthorized:false,sourceCommit:process.env.STARTAK_SOURCE_COMMIT||null},null,2));
 console.log('INCIDENCE_UI_BROWSER=PASS checks='+checks);
 }finally{if(browser)await browser.close();await server.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
