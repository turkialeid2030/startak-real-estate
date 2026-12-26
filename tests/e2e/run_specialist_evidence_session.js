'use strict';
const assert=require('node:assert/strict');
const {chromium,firefox,webkit,expect}=require('@playwright/test');
const {createHash}=require('node:crypto');
const url=new URL('/?ownerView=advanced',process.env.STARTAK_E2E_URL||'http://127.0.0.1:4173');
assert.ok(['localhost','127.0.0.1'].includes(url.hostname));
(async()=>{
 const engine=process.env.STARTAK_BROWSER||'chromium';
 const browser=await ({chromium,firefox,webkit})[engine].launch();
 try{
 for(const [locale,width] of [['ar-SA',360],['en',1366]]){
  const page=await browser.newPage({locale,viewport:{width,height:850}});
  const errors=[];page.on('pageerror',e=>errors.push(e.name));
  await page.route('**/*',r=>new URL(r.request().url()).origin===url.origin?r.continue():r.abort());
  await page.addInitScript(lang=>localStorage.setItem('startak.presentation.locale',lang),locale);
  await page.goto(url.href);
  const select=page.getByTestId('personal-asset-universe-select');
  const el=id=>page.getByTestId('specialist-'+id);
  for(const [asset,subtype] of [['HOSPITALITY','RESORT'],['INDUSTRIAL_LOGISTICS','WAREHOUSE']]){
   await select.selectOption(asset);
   await el('review').locator('summary').click();
   await expect(el('project')).toHaveValue('');
   await el('project').fill('SYN-ID');await el('date').fill('2026-01-01');await el('start').click();
   await expect(el('blockers').locator('li')).toHaveCount(6);
   await el('intake-subtype').selectOption(subtype);await el('intake-property-ref').fill('SYN-REF');
   await el('intake-as-of').fill('2025-12-31');await el('intake-evidence-zoning').fill('SYN-ZONE');
   await el('intake-save').click();await expect(el('intake-error')).toBeVisible();
   await el('intake-as-of').fill('2026-01-02');await el('intake-save').click();
   await expect(el('intake-count')).toContainText('1 / 9');
   await expect(el('doc-file-inspection')).toBeDisabled();
   const buffer=Buffer.from('%PDF-1.7\nonly a synthetic parser fixture');
   const fingerprint=createHash('sha256').update(buffer).digest('hex');
   await el('doc-file-zoning').setInputFiles({name:'synthetic.pdf',mimeType:'application/pdf',buffer});
   await expect(el('doc-fingerprint-zoning')).toContainText(fingerprint);
   await el('intake-evidence-zoning').fill('SYN-CHANGE');
   await expect(el('doc-hash-panel')).toHaveCount(0);
   await el('intake-save').click();await expect(el('doc-hash-count')).toContainText('0 / 9');
   assert.equal(await page.evaluate(k=>[localStorage,sessionStorage].some(s=>JSON.stringify(s).includes(k)),fingerprint),false);
   await el('reset').click();await expect(el('intake-panel')).toHaveCount(0);
   assert.deepEqual(errors,[]);
   console.log('SPECIALIST_LOCAL_REVIEW',engine,locale,width,asset,'HOLD');
  }
  await select.selectOption('RESIDENTIAL');await expect(el('review')).toHaveCount(0);
  await page.close();
 }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
