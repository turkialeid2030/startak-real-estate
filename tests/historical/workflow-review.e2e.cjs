// Build with STARTAK_SOURCE_COMMIT=$(git rev-parse HEAD), serve dist on loopback.
const assert=require('node:assert/strict');
const pw=require('playwright');
const revision=require('node:child_process').execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
const cases=require('./workflow-fixture.cjs').collect(revision);
assert.equal(cases.length,16);
const url=new URL(process.env.STARTAK_E2E_URL||'http://127.0.0.1:4252');
assert(['127.0.0.1','localhost'].includes(url.hostname));
async function check(browser,locale,width){
 const page=await browser.newPage({viewport:{width,height:820}});
 page.setDefaultTimeout(8000);
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/*',r=>new URL(r.request().url()).origin===url.origin?r.continue():r.abort());
 await page.addInitScript(l=>localStorage.setItem('startak.presentation.locale',l),locale);
 await page.goto(url.origin+'/?ownerView=advanced');
 const get=id=>page.getByTestId(id);
 await get('open-saved-deals').click();
 const open=get('open-workflow-review');
 assert((await open.textContent()).includes(locale==='en'?'Review':'مراجعة'));
 await open.click();
 const panel=get('workflow-review');
 await panel.getByText(revision).waitFor();
 const file=panel.locator('input[type=file]');
 const load=content=>file.setInputFiles({name:'local.json',mimeType:'application/json',buffer:Buffer.from(content)});
 const requests=[];
 page.on('request',r=>requests.push(r.method()));
 for(const {input,result} of cases){
  const {revision:rev,reason,productionAuthorized,providerCallAuthorized,independentlyVerified,qualifiesAsEvidence,...fields}=result;
  assert.equal(fields.decision,'HOLD_NOT_AUTHORIZED');
  assert.deepEqual([productionAuthorized,providerCallAuthorized,independentlyVerified,qualifiesAsEvidence],[false,false,false,false]);
  await load(input);
  await get('workflow-result').waitFor();
  const values=await panel.locator('[data-field]').evaluateAll(nodes=>Object.fromEntries(nodes.map(n=>[n.dataset.field,n.textContent])));
  assert.deepEqual(values,Object.fromEntries(Object.entries(fields).map(([k,v])=>[k,String(v??'—')])));
  if(reason)assert((await panel.getByRole('alert').textContent()).includes(reason));
  else assert.equal(await panel.getByRole('alert').count(),0);
  assert(await panel.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
 }
 for(const [input,error] of [['{','INVALID_INPUT'],['{}','REVISION'],[JSON.stringify({revision,mode:'Q07'}),'UNKNOWN_MODE'],
  [JSON.stringify({revision,mode:'HISTORICAL',workflow:'unknown'}),'UNKNOWN_WORKFLOW'],[' '.repeat(2097153),'SIZE']]){
  await load(input);
  await panel.getByRole('alert').filter({hasText:error}).waitFor();
  assert.equal(await panel.locator('[data-field="currentScore"]').count(),0);
 }
 await panel.locator('button').click();
 await open.click();
 await get('workflow-review').waitFor();
 assert.equal(await panel.locator('[role=alert],[data-field]').count(),0);
 assert(!(await panel.textContent()).includes('نص يحتاج استكمال التعريب'));
 assert.deepEqual(requests,[]);
 assert.deepEqual(errors,[]);
 await page.close();
}
(async()=>{
 for(const engine of [pw.chromium,pw.firefox,pw.webkit]){
  const browser=await engine.launch();
  try{
   for(const [locale,width] of [['ar-SA',390],['en',1366]]){
    await check(browser,locale,width);
    console.log('OK',revision,engine.name(),locale,width,cases.length);
   }
  }finally{await browser.close();}
 }
})().catch(e=>{console.error(e);process.exitCode=1;});
