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

   const fields=page.locator('input');
   for(const [i,v] of ['2','0','1','','','1'].entries()) if(v) await fields.nth(i).fill(v);
   const paymentPlan={leaseId:'L',currency:'SAR',start:'2026-01-01',grossSAR:1035000,taxSAR:135000,
     rows:[{number:1,due:'2026-01-15',netSAR:300000,taxSAR:45000,grossSAR:345000},
       {number:2,due:'2027-01-15',netSAR:600000,taxSAR:90000,grossSAR:690000}]};
   const check=async()=>{
     await page.fill('textarea',JSON.stringify({tenantId:'A',leaseId:'L',facts:[],paymentPlan}));
     await page.click('button');
     return page.locator('output').innerText();
   };
   const out=await check();
   assert.match(out,en?/Year 1/:/السنة/);
   assert.match(out,en?/345,000/:/فرق التوقيت/);
   paymentPlan.rows[1].number=1;
   assert.match(await check(),en?/unavailable/:/تعذّر/);
   await page.close();
  }
  console.log('Bilingual payment timing checks passed');
 } finally { await browser.close(); }
})().catch(e=>{console.error(e);process.exitCode=1;});
