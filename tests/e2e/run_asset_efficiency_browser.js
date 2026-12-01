'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const {chromium,firefox,webkit,expect}=require('@playwright/test');
const {fixture,scope,expectedValues}=require('../defects/asset_efficiency_four_axis');
(async()=>{
 const name=process.env.STARTAK_BROWSER||'chromium',browser=await ({chromium,firefox,webkit}[name]).launch({headless:true});let checks=0;
 try{for(const locale of ['ar-SA','en']){
  const context=await browser.newContext({viewport:{width:390,height:844},acceptDownloads:true,locale});const page=await context.newPage();
  const errors=[];page.on('pageerror',e=>errors.push(String(e)));
  await page.addInitScript(l=>localStorage.setItem('startak.presentation.locale',l),locale);
  await page.goto(new URL('/?ownerView=advanced',process.env.STARTAK_E2E_URL||'http://127.0.0.1:4173').href);
  const el=id=>page.getByTestId(id),panel=el('local-asset-efficiency'),file=el('efficiency-file');
  const fill=async(fields)=>{for(const [field,value] of fields)await el('efficiency-'+field).fill(value);};
  const load=data=>file.setInputFiles({name:'synthetic-efficiency.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(data))});
  await expect(panel).toBeVisible();checks++;
  await expect(panel).toHaveAttribute('dir',locale==='en'?'ltr':'rtl');checks++;
  await expect(file).toBeDisabled();checks++;
  await fill([['case',scope.caseId],['property',scope.propertyRef],['scope',scope.marketScopeRef],['date',scope.asOfDate]]);
  await expect(file).toBeEnabled();checks++;
  let dl=page.waitForEvent('download');await el('efficiency-template').click();const template=JSON.parse(await fs.readFile(await (await dl).path(),'utf8'));
  assert.equal(template.caseId,scope.caseId);assert.equal(template.groups.financial.values.effectiveRevenueSar,null);checks++;
  await load({...fixture(),report:{spendingAuthorized:true}});
  await expect(el('efficiency-status')).toHaveAttribute('data-status','COMPLETE_RESEARCH_REVIEW');checks++;
  await expect(panel.locator('tbody tr')).toHaveCount(15);checks++;
  dl=page.waitForEvent('download');await el('efficiency-report').click();const report=JSON.parse(await fs.readFile(await (await dl).path(),'utf8'));
  assert.deepEqual(report.metrics.map(x=>x.value),expectedValues);checks++;
  assert.equal(report.spendingAuthorized,false);assert.equal(report.valuationChanged,false);checks++;
  await el('efficiency-property').fill('OTHER');await expect(el('efficiency-result')).toHaveCount(0);checks++;
  await load(fixture());await expect(el('efficiency-status')).toHaveAttribute('data-status','HOLD');checks++;
  await el('efficiency-property').fill(scope.propertyRef);
  const partial=fixture();delete partial.groups.financial;await load(partial);
  await expect(el('efficiency-status')).toHaveAttribute('data-status','PARTIAL_RESEARCH_REVIEW');checks++;
  await expect(el('efficiency-kpi-operatingSurplus')).toContainText('—');checks++;
  const bad=fixture();bad.groups.operational.values.occupiedAreaDays=30001;await load(bad);
  await expect(el('efficiency-status')).toHaveAttribute('data-status','HOLD');await expect(el('efficiency-result')).toHaveCount(0);checks++;
  if(locale==='ar-SA'){
   const {NAMESPACE}=require('../../src/storage/browser-local-storage-provider'),ar=require('../../src/i18n/locales/ar-SA'),gold=require('../reference/RE-GOLD-baseline.json');
   const seeds=[{id:scope.caseId,name:'SYNTH-EFF-LINKED'},{id:'SYNTH-EFF-OTHER',name:'SYNTH-EFF-OTHER-LINKED'}].map(x=>({...x,mode:'building',inputs:gold['RE-GOLD-002_existing_building'].inputs,savedAt:'2026-10-10T00:00:00Z'}));
   await page.evaluate(({namespace,seeds})=>{for(const s of seeds)localStorage.setItem(namespace+'deal:'+s.id,JSON.stringify(s));localStorage.setItem(namespace+'deals-index',JSON.stringify(seeds.map(({inputs,...s})=>s)));},{namespace:NAMESPACE,seeds});
   await page.reload();
   const bind=async s=>{await page.getByTitle(ar.actions.savedDeals,{exact:true}).click();await page.getByRole('dialog').getByRole('button',{name:s.name,exact:true}).click();await expect(el('efficiency-case')).toHaveValue(s.id);};
   const records=()=>page.evaluate(({namespace,seeds})=>seeds.map(s=>localStorage.getItem(namespace+'deal:'+s.id)),{namespace:NAMESPACE,seeds});
   await bind(seeds[0]);const before=await records();
   await fill([['property',scope.propertyRef],['scope',scope.marketScopeRef],['date',scope.asOfDate]]);await load(fixture());await expect(el('efficiency-result')).toBeVisible();checks++;
   await el('efficiency-share-scope').click();await el('urban-growth-apply-scope').click();await expect(el('urban-growth-scope')).toHaveValue(scope.marketScopeRef);await expect(el('urban-growth-date')).toHaveValue(scope.asOfDate);checks++;
   await bind(seeds[1]);await expect(el('efficiency-result')).toHaveCount(0);await expect(el('efficiency-apply-scope')).toBeDisabled();checks++;
   await fill([['property',scope.propertyRef],['scope',scope.marketScopeRef],['date',scope.asOfDate]]);await load(fixture());await expect(el('efficiency-status')).toHaveAttribute('data-status','HOLD');checks++;

   await bind(seeds[0]);await fill([['property',scope.propertyRef],['scope',scope.marketScopeRef],['date',scope.asOfDate]]);
   await load(fixture());await expect(el('efficiency-result')).toBeVisible();checks++;
   await el('efficiency-passphrase').fill('synthetic-browser-efficiency-42');
   await expect(el('efficiency-encrypted-save')).toBeDisabled();checks++;
   await el('efficiency-consent').check();await el('efficiency-encrypted-save').click();
   await expect(el('efficiency-storage-notice')).toContainText('تم التحقق من الحفظ المحلي المشفر',{timeout:15000});checks++;

    checks+=await require('./custody-cross-tab-fixture').assertCancelledQueuedSave({page,key:'efficiency-encrypted-draft:v1:'+scope.caseId,namespace:NAMESPACE,prefix:'efficiency',passphrase:'synthetic-browser-efficiency-42'});
    await load(fixture());await expect(el('efficiency-result')).toBeVisible();checks++;
    // A denied storage probe must revoke previously displayed research output.
    await expect(page.getByTestId('efficiency-result')).toBeVisible();
    const storedBefore=await page.evaluate(()=>Object.keys(localStorage).filter(k=>k.includes('encrypted-draft:v1:')).sort().map(k=>[k,localStorage.getItem(k)]));
    assert.ok(storedBefore.length>0);
    await page.evaluate(()=>{const original=Storage.prototype.setItem;window.__restoreCustodyProbe=()=>{Storage.prototype.setItem=original;delete window.__restoreCustodyProbe;};Storage.prototype.setItem=function(k,v){if(String(k).includes('__availability_probe__:'))throw new DOMException('Synthetic storage denial','SecurityError');return original.call(this,k,v);};});
    try{
      await page.getByTestId('efficiency-passphrase').fill('synthetic-browser-efficiency-42');
      await page.getByTestId('efficiency-encrypted-load').click();
      await expect(page.getByTestId('efficiency-passphrase')).toHaveValue('');
      await expect(page.getByTestId('efficiency-result')).toHaveCount(0);
      await expect(page.getByTestId('efficiency-report')).toHaveCount(0);
      assert.deepEqual(await page.evaluate(()=>Object.keys(localStorage).filter(k=>k.includes('encrypted-draft:v1:')).sort().map(k=>[k,localStorage.getItem(k)])),storedBefore);
      checks+=6;
      console.log('CUSTODY_STORAGE_DENIAL=PASS panel=efficiency checks=6');
    }finally{await page.evaluate(()=>window.__restoreCustodyProbe());}
   const raw=await page.evaluate(({namespace,id})=>localStorage.getItem(namespace+'efficiency-encrypted-draft:v1:'+id),{namespace:NAMESPACE,id:scope.caseId});
   assert.ok(raw&&!raw.includes(scope.propertyRef)&&!raw.includes('groups'));checks++;
   await page.reload();await bind(seeds[0]);await fill([['property',scope.propertyRef],['scope',scope.marketScopeRef],['date',scope.asOfDate]]);
   await el('efficiency-passphrase').fill('incorrect-browser-passphrase');await el('efficiency-encrypted-load').click();
   await expect(el('efficiency-storage-notice')).toContainText('تعذر الحفظ أو فتح المسودة',{timeout:15000});await expect(el('efficiency-result')).toHaveCount(0);checks++;
   await el('efficiency-passphrase').fill('synthetic-browser-efficiency-42');await el('efficiency-encrypted-load').click();
   await expect(el('efficiency-result')).toBeVisible({timeout:15000});checks++;
   const restoredDl=page.waitForEvent('download');await el('efficiency-report').click();const restored=JSON.parse(await fs.readFile(await (await restoredDl).path(),'utf8'));
   assert.deepEqual(restored.metrics,report.metrics);checks++;
   await el('efficiency-passphrase').fill('synthetic-browser-efficiency-42');await expect(el('efficiency-encrypted-delete')).toBeDisabled();checks++;
   await el('efficiency-delete-consent').check();await el('efficiency-encrypted-delete').click();await expect(el('efficiency-storage-notice')).toContainText('تم التحقق من حذف المسودة',{timeout:15000});checks++;
   await expect(el('efficiency-result')).toHaveCount(0);checks++;
   assert.equal(await page.evaluate(({namespace,id})=>localStorage.getItem(namespace+'efficiency-encrypted-draft:v1:'+id),{namespace:NAMESPACE,id:scope.caseId}),null);checks++;
   assert.deepEqual(await records(),before);checks++;
  }
  assert.equal(errors.length,0,errors.join(';'));checks++;await context.close();
 }}finally{await browser.close();}
 console.log('ASSET_EFFICIENCY_BROWSER_AND_SCOPE=PASS browser='+name+' checks='+checks+' synthetic_only=true');
})().catch(e=>{console.error(e);process.exitCode=1;});
