'use strict';
// Real browser integration of the original review control, not full app build.
// All case records are synthetic and independent from the empirical holdout.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const http=require('node:http');
const {chromium}=require(process.env.STARTAK_PLAYWRIGHT_MODULE||'playwright');
const root=path.resolve(__dirname,'../..');
const {row,h}=require('./run_company_calibration');
const modules=[
 'src/components/lease-review-control.js','src/tenant-intelligence/index.js',
 'src/tenant-intelligence/company-calibration.js','src/tenant-intelligence/audit-evidence.js',
 'src/crypto/sha256.js','src/compliance/decision-support.js'];
const bundle=modules.map(n=>'factories['+JSON.stringify(n)+']=function(require,module,exports){\n'+fs.readFileSync(path.join(root,n),'utf8')+'\n};').join('\n');
const resolver=String.raw`
const factories=Object.create(null),cache=Object.create(null);
`;
const loader=String.raw`
function load(id) {
 if(cache[id])return cache[id].exports;
 if(!factories[id])throw Error('Missing module '+id);
 const m={exports:{}};cache[id]=m;
 factories[id](p=>{
   const parts=id.split('/');parts.pop();
   for(const part of p.split('/')) {if(part==='..')parts.pop();else if(part!=='.')parts.push(part);}
   const base=parts.join('/');
   const resolved=[base,base+'.js',base+'/index.js'].find(x=>factories[x]);
   if(!resolved)throw Error('Missing module '+base);
   return load(resolved);
 },m,m.exports);return m.exports;
}
window.testMount=(host,tenants,asOf,en)=>load('src/components/lease-review-control.js').mountLeaseReview(host,tenants,asOf,en);
`;
const browserSource=resolver+bundle+loader;
const actual=row(1001,2);
const data={training:Array.from({length:30},(_,i)=>row(i+500,i%3)),
 validation:Array.from({length:30},(_,i)=>row(i+600,i%3)),referenceDefinitionHash:h('browser-def'),referenceCustodianHash:h('browser-reviewer')};
const server=http.createServer((req,res)=>{
 if(req.url==='/'){res.setHeader('Content-Type','text/html; charset=utf-8');res.end('<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Isolated original module test</title></head><body><main id="host"></main><script src="/bundle.js"></script></body></html>');}
 else if(req.url==='/bundle.js'){res.setHeader('Content-Type','text/javascript; charset=utf-8');res.end(browserSource);}
 else if(req.url==='/favicon.ico'){res.statusCode=204;res.end();}
 else {res.statusCode=404;res.end();}
});
let checks=0;
const checked=(condition,msg)=>{assert.ok(condition,msg);checks++};
async function run() {
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const base='http://127.0.0.1:'+server.address().port;
 const executablePath=process.env.STARTAK_CHROMIUM_EXECUTABLE||undefined;
 const browser=await chromium.launch({executablePath,headless:true,args:['--no-sandbox']});
 try{
  const ctx=await browser.newContext({viewport:{width:1280,height:900}});
  const page=await ctx.newPage(),errors=[],requests=[];
  page.on('pageerror',err=>errors.push(String(err)));page.on('request',req=>requests.push(req.url()));
  await ctx.route('**/*',route=>route.request().url().startsWith(base+'/')?route.continue():route.abort());
  const mount=async en=>{
    await page.goto(base);
    await page.evaluate(([tenant,en])=>{document.documentElement.lang=en?'en':'ar';document.documentElement.dir=en?'ltr':'rtl';window.testMount(document.querySelector('#host'),[{tenantRef:tenant,leaseIds:['CHROMIUM-SYNTH'],annualContractRentSar:500000}], '2025-12-01',en);},[actual.tenantHash,en]);
    await page.getByText(en?'Tenant solvency review':'مراجعة ملاءة المستأجر',{exact:true}).click();
    await page.getByRole('combobox').selectOption('0');
    const nums=page.locator('input[type=number]');
    for(const [i,v] of ['3','50000','1','1000000','5','1'].entries())await nums.nth(i).fill(v);
    await page.locator('textarea').fill(JSON.stringify({tenantId:actual.tenantHash,leaseId:'CHROMIUM-SYNTH',annualRevenue:20000000,tenantClass:'LARGE',facts:actual.input.facts}));
  };
  await mount(true);
  const output=page.locator('output').nth(0),quality=page.locator('output').nth(1);
  const upload=async obj=>page.locator('input[type=file]').setInputFiles({name:'synthetic.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(obj))});
  const awaitText=async (locator,fragment)=>{await page.waitForFunction(([i,s])=>document.querySelectorAll('output')[i].textContent.includes(s),[await locator.evaluate(el=>Array.from(document.querySelectorAll('output')).indexOf(el)),fragment]);checks++;};
  const before=requests.length;
  await upload({...data,holdout:[]});await awaitText(quality,'File rejected');
  await upload(data);await awaitText(quality,'Research profile available');await awaitText(quality,'no blind holdout');
  await page.getByRole('button',{name:'Review lease'}).click();
  const en=await output.innerText();
  for(const s of ['Fixed rent SAR 1,050,000','Escalate','Policy hold','Research calibration class: Analytically favourable','not a blind-holdout result'])checked(en.includes(s),'Missing English '+s+' in '+en);
  await page.getByRole('button',{name:'Clear calibration'}).click();await page.getByRole('button',{name:'Review lease'}).click();
  checked(!(await output.innerText()).includes('Research calibration class'),'Profile remained after clear');
  checked(requests.length===before,'Network during review');
  checked(await page.evaluate(()=>localStorage.length===0&&sessionStorage.length===0),'Storage write');
  checked((await ctx.cookies()).length===0,'Cookie created');
  await page.setViewportSize({width:390,height:844});await mount(false);
  await awaitText(quality,'الاختبار المحجوب مغلق');
  await page.getByRole('button',{name:'فحص العقد'}).click();
  const ar=await output.innerText();const normalized=ar.replace(/[٠-٩]/g,c=>'٠١٢٣٤٥٦٧٨٩'.indexOf(c)).replace(/٬/g,',');
  checked(normalized.includes('1,050,000'),'Arabic total mismatch: '+ar);
  checked(ar.includes('رفع لصاحب الصلاحية'),'Arabic escalation missing');
  checked(ar.includes('معلّق لمراجعة السياسة'),'Arabic policy hold missing');
  checked(!ar.includes('تصنيف المعايرة البحثي'),'Profile survived remount');
  checked(errors.length===0,'Browser JS errors: '+errors.join(';'));
  console.log(JSON.stringify({checks,browser:browser.version(),externalRequests:requests.filter(u=>!u.startsWith(base+'/')).length,realCases:0,blindCases:0,scope:'ORIGINAL DOM MODULE, ISOLATED CHROMIUM, SYNTHETIC ONLY',englishNominalSAR:1050000,arabicNominalSAR:1050000,approved:false}));
 }finally{await browser.close();}
}
run().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>server.close());
