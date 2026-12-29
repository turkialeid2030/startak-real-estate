'use strict';
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const read=path=>require('node:fs').readFileSync(require.resolve(path),'utf8');
const source = [
  '../../src/compliance/decision-support',
  '../../src/tenant-intelligence',
  '../../src/components/lease-review-control',
].map(path=>read(path));
(async()=>{
 const browser=await chromium.launch(process.env.CHROME_BIN?{executablePath:process.env.CHROME_BIN}:{});
 try {
  for (const en of [true,false]) {
   const page=await browser.newPage({viewport:{width:390,height:844}});
   await page.setContent('<div id="host"></div>');
   await page.addScriptTag({content:source.map((s,i)=>
     'const lib'+i+'=(function(module,require){'+s+'\nreturn module.exports;})({},()=>'+(i?'lib'+(i-1):'null')+');'
   ).join('\n')});
   await page.evaluate(en=>{
     window.dispose=lib2.mountLeaseReview(document.querySelector('#host'),[
       {tenantRef:'A',leaseIds:['L'],annualContractRentSar:900000},
       {tenantRef:'B',leaseIds:['M','N'],annualContractRentSar:300000},
       {tenantRef:'C',leaseIds:['P'],annualContractRentSar:200000},
     ],'2026-06-01',en);
   },en);
   await page.click('summary');
   await page.selectOption('select','0');
   assert.ok(await page.locator('option[value="1"]').evaluate(option=>option.disabled && option.matches(':disabled')));
   const fields=page.locator('input');
   for (const [i,v] of ['7','50000','3','6500000','4'].entries()) await fields.nth(i).fill(v);
   await page.click('button');
   const output=page.locator('output');
   assert.ok((await output.innerText()).includes(new Intl.NumberFormat(en?'en':'ar-SA').format(3*900000 + 3*950000 + 1000000)));
   assert.match(await output.innerText(),en?/Escalate value \+ term/:/القيمة \+ المدة/);
   assert.match(await output.innerText(),en?/Evidence hold/:/لاستكمال الأدلة/);
   await page.fill('textarea','{"tenantId":"A","leaseId":"N","facts":[]}');
   assert.equal(await output.innerText(),'');
   await page.click('button');
   assert.match(await output.innerText(),en?/unavailable/:/تعذّر/);
   await page.evaluate(()=>{document.querySelector('select').value='1';});
   await page.fill('textarea','');
   await page.click('button');
   assert.match(await output.innerText(),en?/unavailable/:/تعذّر/);
   await page.selectOption('select','2');
   assert.equal(await page.inputValue('textarea'),'');
   assert.equal(await output.innerText(),'');
   await page.evaluate(()=>window.dispose());
   assert.equal(await page.locator('details').count(),0);
   await page.close();
  }
  console.log('Bilingual lease control checks passed');
 } finally { await browser.close(); }
})().catch(e=>{console.error(e);process.exitCode=1;});
