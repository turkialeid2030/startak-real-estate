'use strict';
// New coverage of the company calibration control reached from the original
// built application. Synthetic fixtures only; no real or blind tenant cases.
const assert=require('node:assert/strict');
const path=require('node:path');
const fs=require('node:fs');
const {spawn}=require('node:child_process');
const http=require('node:http');
const {chromium}=require(process.env.STARTAK_PLAYWRIGHT_MODULE||'playwright');
const {row,h}=require('../architecture/run_company_calibration');
const {args,caseId,propertyRef,asOfDate}=require('../fixtures/synthetic-income-asset');
const root=path.resolve(__dirname,'../..');
const data={training:Array.from({length:30},(_,i)=>row(i+800,i%3)),
 validation:Array.from({length:30},(_,i)=>row(i+900,i%3)),referenceDefinitionHash:h('built-app-def'),referenceCustodianHash:h('built-app-custodian')};
const actual=row(2001,2);
const normAr=s=>s.replace(/[٠-٩]/g,c=>'٠١٢٣٤٥٦٧٨٩'.indexOf(c)).replace(/٬/g,',');
const pause=ms=>new Promise(r=>setTimeout(r,ms));
let checks=0;
const check=(v,msg)=>{assert.ok(v,msg);checks++;};
async function availablePort(){
 const s=http.createServer();await new Promise(r=>s.listen(0,'127.0.0.1',r));const port=s.address().port;
 await new Promise(r=>s.close(r));return port;
}
async function main(){
 assert.ok(fs.existsSync(path.join(root,'dist/index.html')),'Build the exact review checkout first');
 const port=await availablePort(),base='http://127.0.0.1:'+port;
 const vite=spawn(process.execPath,[path.join(root,'node_modules/vite/bin/vite.js'),'preview','--host','127.0.0.1','--port',String(port),'--strictPort'],{cwd:root,stdio:['ignore','pipe','pipe'],windowsHide:true});
 let log='';vite.stdout.on('data',b=>log+=b.toString());vite.stderr.on('data',b=>log+=b.toString());
 let browser;
 try{
  for(let i=0;i<100;i++){try{if((await fetch(base)).ok)break;}catch{} if(vite.exitCode!=null||i===99)throw Error('Preview unavailable '+log);await pause(100);}
  browser=await chromium.launch({headless:true,executablePath:process.env.STARTAK_CHROMIUM_EXECUTABLE||undefined,args:['--no-sandbox']});
  let blocked=0,posts=0;
  for(const locale of ['en','ar-SA']){
   const en=locale==='en';
   const ctx=await browser.newContext({viewport:{width:en?1280:390,height:900},locale});
   const page=await ctx.newPage(),errors=[];page.on('pageerror',e=>errors.push(String(e)));
   await ctx.route('**/*',route=>{
    const req=route.request();
    if(!req.url().startsWith(base+'/')){blocked++;return route.abort();}
    if(!['GET','HEAD'].includes(req.method())){posts++;return route.abort();}
    return route.continue();
   });
   await page.addInitScript(l=>localStorage.setItem('startak.presentation.locale',l),locale);
   await page.goto(base+'/?ownerView=advanced');
   const panel=page.getByTestId('local-income-review');
   await panel.waitFor({state:'visible',timeout:30000});checks++;
   check(await panel.getAttribute('dir')===(en?'ltr':'rtl'),'Wrong locale');
   await page.getByTestId('income-review-case').fill(caseId);
   await page.getByTestId('income-review-property').fill(propertyRef);
   await page.getByTestId('income-review-date').fill(asOfDate);
   const file=page.getByTestId('income-review-file');
   const importData=(l,d)=>l.setInputFiles({name:'synthetic-only.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(d))});
   await importData(file,args());
   await page.getByTestId('income-review-result').waitFor({state:'visible',timeout:20000});checks++;
   const host=page.getByTestId('lease-review-host');
   await host.locator('summary').click();
   const select=host.locator('select');await select.waitFor({state:'visible',timeout:10000});
   const options=await select.locator('option').evaluateAll(xs=>xs.map(x=>({value:x.value,text:x.textContent.trim(),disabled:x.disabled})));
   const opt=options.find(x=>x.value!==''&&!x.disabled);
   check(!!opt,'Single lease tenant missing: '+JSON.stringify(options));
   check(opt.text==='B','Unexpected synthetic tenant: '+JSON.stringify(options));
   await select.selectOption(opt.value);
   const nums=host.locator('input[type=number]');
   for(const [i,v] of ['3','25000','1','600000','5','1'].entries())await nums.nth(i).fill(v);
   const evidence={tenantId:'B',leaseId:'L3',annualRevenue:20000000,tenantClass:'LARGE',facts:actual.input.facts.map(f=>({...f,tenantId:'B'}))};
   await host.locator('textarea').fill(JSON.stringify(evidence));
   const storage=await page.evaluate(()=>JSON.stringify(Object.entries(localStorage).sort()));
   const upload=host.locator('input[type=file]'),review=host.getByRole('button',{name:en?'Review lease':'فحص العقد',exact:true});
   const quality=host.locator('output').nth(1),result=host.locator('output').nth(0);
   const waitText=async (loc,fragment)=>{
    await loc.waitFor({state:'visible'});
    await page.waitForFunction(([idx,s])=>document.querySelector('[data-testid="lease-review-host"]').querySelectorAll('output')[idx]?.textContent.includes(s),
     [await loc.evaluate(el=>Array.from(el.closest('[data-testid="lease-review-host"]').querySelectorAll('output')).indexOf(el)),fragment],{timeout:20000});checks++;
   };
   // This covers different actual UI composition from the isolated control test.
   await importData(upload,data);
   await waitText(quality,en?'Research profile available':'ملف بحثي متاح');
   await review.click();
   const output=normAr(await result.innerText());
   for(const v of en?['625,000','Escalate','Policy hold','Analytically favourable']:['625,000','رفع لصاحب الصلاحية','معلّق لمراجعة السياسة','ملائم تحليليًا'])check(output.includes(v),'Missing '+v+': '+output);
   const after=await page.evaluate(()=>JSON.stringify(Object.entries(localStorage).sort()));
   check(after===storage,'Calibration changed app browser storage');
   await page.getByTestId('income-review-property').fill('SYNTH-CHANGED');
   await page.getByTestId('lease-review-host').waitFor({state:'detached',timeout:10000});checks++;
   await page.getByTestId('income-review-property').fill(propertyRef);
   await importData(file,args());
   await page.getByTestId('income-review-result').waitFor({state:'visible',timeout:20000});
   await host.locator('summary').click();
   await waitText(quality,en?'blind holdout remains closed':'الاختبار المحجوب مغلق');
   check(errors.length===0,'JS error '+errors.join(';'));
   await ctx.close();
  }
  check(posts===0,'Unexpected write request from advanced app');
  console.log(JSON.stringify({checks,browser:browser.version(),blockedExternalAttempts:blocked,blockedWriteRequests:posts,source:'LOCAL BUILT APPLICATION /?ownerView=advanced',nominalSAR:625000,locales:['en','ar-SA'],blindCases:0,realCases:0,approved:false}));
 }finally{if(browser)await browser.close();vite.kill();}
}
main().catch(e=>{console.error(e);process.exitCode=1});
