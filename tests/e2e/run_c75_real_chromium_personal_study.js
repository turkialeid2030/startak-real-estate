'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const {chromium,expect}=require('@playwright/test');
const BASE=process.env.STARTAK_E2E_URL||'http://127.0.0.1:4173';
let checks=0;
function ok(x,msg){assert.ok(x,msg);checks++;}
async function download(page,selector){
 const pending=page.waitForEvent('download');
 await page.getByTestId(selector).click();
 const file=await pending;
 const downloaded=await file.path();
 const content=await fs.readFile(downloaded,'utf8');
 return {file,content};
}

async function configure(page,asset){
 const panel=page.getByTestId('valuation-v1-panel');
 await panel.getByTestId('valuation-v1-configure').click();
 await panel.getByLabel('معرّف المشروع',{exact:true}).fill('PERSONAL-C75-'+asset);
 await panel.getByText('فئة الأصل',{exact:true}).locator('..').locator('select').selectOption(asset);
 await panel.getByText('مرحلة دورة الحياة',{exact:true}).locator('..').locator('select').selectOption('STABILIZED');
 await panel.getByText('الاستراتيجية الاستثمارية',{exact:true}).locator('..').locator('select').selectOption('CORE_INCOME');
 await panel.getByText('نموذج الدخل',{exact:true}).locator('..').locator('select').selectOption('LEASE_INCOME');
 await panel.getByText('معالجة المصروفات التشغيلية',{exact:true}).locator('..').locator('select').selectOption('MARKET_ESTIMATE');
 await panel.getByText('أساس القيمة',{exact:true}).locator('..').locator('select').selectOption('MARKET_VALUE');
 await panel.getByLabel('العملة',{exact:true}).fill('SAR');
 await panel.getByLabel('تاريخ التقييم',{exact:true}).fill('2026-10-09');
 await panel.getByTestId('valuation-v1-apply').click();
}
(async()=>{
 const browser=await chromium.launch({headless:true,args:['--no-sandbox']});
 const context=await browser.newContext({viewport:{width:1366,height:960},locale:'ar-SA',acceptDownloads:true});
 const page=await context.newPage();
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 try{
  const advancedUrl=new URL(BASE);advancedUrl.searchParams.set('ownerView','advanced');
  await page.goto(advancedUrl.href,{waitUntil:'domcontentloaded',timeout:30000});
  const panel=page.getByTestId('c75-personal-research-workspace');
  await expect(panel).toBeVisible({timeout:25000});
  await expect(panel).toHaveAttribute('dir','rtl');
  const displayedInitialStatus=(await panel.getByTestId('c75-personal-status').innerText()).trim();
  ok(displayedInitialStatus.length>0,'personal study shows actual current status');
  console.log('C75_BROWSER_INITIAL_STATUS='+displayedInitialStatus);
  const initial=await download(page,'c75-export-personal-json');
  const first=JSON.parse(initial.content);
  ok(first.purpose==='PERSONAL_INVESTMENT_RESEARCH','real browser exported personal-purpose draft');
  const labels={
   PRELIMINARY_VALUE_CALCULATED:'مؤشر تقييم إضافي أولي غير معتمد',
   METHOD_INDICATIONS_ONLY:'مؤشرات مناهج تقييم إضافية فقط',
   SPECIALIST_INPUTS_ONLY:'مدخلات تقييم متخصص أولية',
   INPUTS_REQUIRED:'التقييم الإضافي يحتاج مدخلات وأدلة',
  };
  ok(displayedInitialStatus===labels[first.reportStatus],
   'download matches the separate localized additional-valuation status');
  ok((await panel.getByTestId('c75-financial-status').innerText()).includes('الحساب المالي'),
   'financial computation status is independently visible instead of conflated with appraisal inputs');
  if(first.reportStatus!=='PRELIMINARY_VALUE_CALCULATED'){
   ok(first.preliminaryValue===null,'no calculator output is invented for incomplete stage');
  }else{
   ok(typeof first.preliminaryValue==='number'&&Number.isFinite(first.preliminaryValue),
    'calculated preliminary value requires a finite numeric result');
  }
  ok(first.professionalAppraisalClaim===false&&first.transactionAuthorityClaim===false,
   'no official appraisal/transaction claim');
  ok(initial.file.suggestedFilename().endsWith('.json'),'JSON actually downloaded locally');
  const initialHtml=await download(page,'c75-export-personal-html');
  ok(initialHtml.file.suggestedFilename().endsWith('.html'),'HTML actually downloaded locally');
  ok(initialHtml.content.includes('dir="rtl"')&&initialHtml.content.includes('دراسة استثمار عقاري شخصية'),
   'downloaded HTML is Arabic RTL');
  ok(!initialHtml.content.includes('<script'),'download has no active script');
  // Mainline's existing valuation editor is covered by its legacy runtime
  // architectural tests. This browser job probes only the NEW personal
  // export surface, without coupling to unrelated workspace form fields.
  await expect(page.getByTestId('valuation-v1-panel')).toBeVisible();
  const again=await download(page,'c75-export-personal-json');
  const second=JSON.parse(again.content);
  ok(second.purpose==='PERSONAL_INVESTMENT_RESEARCH',
   'repeat personal export works without enterprise approval');
  ok(second.preliminaryValue===null,'no fabricated value on repeated personal draft');
  // Recover the historical configured-office journey using current labels.
  await configure(page,'OFFICE');
  await expect(panel).toBeVisible();
  const configured=JSON.parse((await download(page,'c75-export-personal-json')).content);
  ok(configured.assetClass==='OFFICE'&&configured.projectId==='PERSONAL-C75-OFFICE','configured office identity flows into downloaded report');
  ok(configured.externalGoLiveGateRequiredForPersonalExport===false,'personal export remains independent of enterprise approval');
  ok(configured.professionalAppraisalClaim===false&&configured.transactionAuthorityClaim===false,'no professional or transaction authority');
  ok(/^[a-f0-9]{64}$/.test(configured.reportHashSha256),'report contains diagnostic SHA-256');
  ok(configured.reportStatus==='INPUTS_REQUIRED'&&configured.preliminaryValue===null,'configuration alone never invents a valuation');
  ok(errors.length===0,'no React page exceptions occurred');
  console.log('C75_REAL_CHROMIUM_PERSONAL_EXPORT=PASS checks='+checks);
  console.log('C75_INITIAL_AND_REPEAT_JSON_PLUS_ARABIC_HTML_DOWNLOADED=TRUE');
 }finally{await context.close();await browser.close();}
})().catch(e=>{console.error('C75_REAL_CHROMIUM_PERSONAL_EXPORT=FAIL',e);process.exitCode=1;});
