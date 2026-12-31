const assert=require('node:assert/strict'),fs=require('node:fs'),pw=require('playwright');
const {verifyGovernedReviewedDecisionExport}=require('../../src/decision-intelligence/governed-human-review');
const {verifyGovernedDecisionOperationalExport}=require('../../src/app/governed-decision-operational');
(async()=>{
 const cases=[];
 for(const engine of [pw.chromium,pw.firefox,pw.webkit]){
  const browser=await engine.launch({headless:true});
  try{
   for(const locale of ['ar-SA','en'])for(const width of [390,1366]){
    const page=await browser.newPage({viewport:{width,height:840},acceptDownloads:true});
    page.setDefaultTimeout(12000);
    const errors=[];page.on('pageerror',e=>{errors.push(e.name);console.error(e.message.slice(0,98));});
    const url=new URL(process.env.STARTAK_E2E_URL||'http://127.0.0.1:4241');
    assert(['127.0.0.1','localhost'].includes(url.hostname));
    await page.route('**/*',r=>new URL(r.request().url()).origin===url.origin?r.continue():r.abort());
    const {savedDeal,governedDecision}=require('./decision-fixture');
    const record=savedDeal({governedDealDecision:governedDecision(false)});
    const empty=savedDeal({id:'OTHER',name:'Other',governedDealDecision:undefined});
    const invalid={...record,id:'MISMATCH',name:'Invalid'};
    await page.addInitScript(({record,empty,invalid,locale})=>{
     const prefix='STARTAK_REAL_ESTATE:SAVED_DEALS:';
     localStorage.setItem('startak.presentation.locale',locale);
     localStorage.setItem(prefix+'deals-index',JSON.stringify([record,empty,invalid].map(({id,name,mode,savedAt})=>({id,name,mode,savedAt}))));
     for(const r of [record,empty,invalid])localStorage.setItem(prefix+'deal:'+r.id,JSON.stringify(r===invalid?record:r));
    },{record,empty,invalid,locale});
    await page.clock.setFixedTime(new Date('2026-09-30T10:00:00Z'));
    await page.goto(url.origin+'/?ownerView=advanced');
    const get=s=>page.getByTestId(s);
    await get('open-saved-deals').click();
    const review=get('review-saved-decision');
    assert.equal((await review.first().textContent()).trim(),locale==='en'?'Review':'مراجعة');
    await review.nth(1).click();
    await get('saved-decision-review').getByRole('status').waitFor();
    assert.equal(await get('c6-human-review-workflow').count(),0);
    await get('review-back').click();
    await review.nth(2).click();
    await get('saved-decision-review').getByRole('alert').waitFor();
    await get('review-back').click();
    await review.first().click();
    await get('c6-reviewer-id').waitFor();
    assert(await get('saved-decision-review').evaluate(e=>e.scrollWidth<=e.clientWidth+1));
    const download=async id=>{
     const [f]=await Promise.all([page.waitForEvent('download'),get(id).click()]);
     const payload=JSON.parse(fs.readFileSync(await f.path(),'utf8').replace(/^\uFEFF/,''));
     await f.delete();
     assert.equal(payload.transactionAuthorized,false);
     return payload;
    };
    assert(await get('c6-reviewed-export').isDisabled());
    const first=await download('c5-governed-analytical-export');
    assert(verifyGovernedDecisionOperationalExport(first));
    await get('c6-reviewer-id').fill('fixture-reviewer');
    await get('c6-review-recommendation').selectOption('HOLD_FOR_EVIDENCE');
    await get('c6-review-rationale').fill(locale==='en'?'Synthetic case only':'حالة مصطنعة للمراجعة فقط');
    await get('c6-record-review').click();
    await get('c6-reviewer-id').waitFor({state:'hidden'});
    const last=await download('c6-reviewed-export');
    assert(verifyGovernedReviewedDecisionExport(last));
    assert(await get('saved-decision-review').evaluate(e=>e.scrollWidth<=e.clientWidth+1));
    assert.equal(last.approvalAuthorized,false);assert.equal(last.review.recommendation,'HOLD_FOR_EVIDENCE');
    await get('review-back').click();
    await review.first().click();
    await get('c6-reviewer-id').waitFor();
    assert.equal(await get('c6-reviewer-id').inputValue(),'');
    assert(await get('c6-reviewed-export').isDisabled());
    const saved=await page.evaluate(id=>localStorage.getItem('STARTAK_REAL_ESTATE:SAVED_DEALS:deal:'+id),record.id);
    assert.equal(saved,JSON.stringify(record));
    assert.deepEqual(errors,[]);
    cases.push({browser:engine.name(),locale,width,ready:true,exportsVerified:2,approval:false});
    console.error('OK',engine.name(),locale,width);await page.close();
   }
  }finally{await browser.close()}
 }
 console.log(JSON.stringify({scope:'Saved deals in local Vite build, synthetic records and fixture clock, external requests blocked.',cases},null,1));
})().catch(e=>{console.error(e.message.slice(0,198),e.stack.split('\n').find(l=>l.includes('ui.cjs')));process.exitCode=1});
