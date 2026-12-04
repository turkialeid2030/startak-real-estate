'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const {chromium,firefox,webkit,expect}=require('@playwright/test');
const {makeC15Fixture}=require('../defects/c15_governed_rental_regulation');
function containsSyntheticMarker(value){
 let candidate=String(value??'');
 for(let i=0;i<3;i++){
  if(/LEASE-15-A|PROP-15|CASE-15/i.test(candidate))return true;
  try{const decoded=decodeURIComponent(candidate);if(decoded===candidate)break;candidate=decoded;}catch{break;}
 }
 return false;
}
const BASE=process.env.STARTAK_E2E_URL||'http://127.0.0.1:4173';
(async()=>{
 const kind=process.env.C15_BROWSER||'chromium',locale=process.env.C15_LOCALE||'ar-SA',width=Number(process.env.C15_WIDTH||1366);const browser=await ({chromium,firefox,webkit})[kind].launch(kind==='chromium'?{headless:true,args:['--no-sandbox']}:{headless:true});
 const context=await browser.newContext({viewport:{width,height:844},locale,acceptDownloads:true});
 const page=await context.newPage();await page.addInitScript(l=>localStorage.setItem('startak.presentation.locale',l),locale);
 let checks=0;const ok=(value,message)=>{assert.ok(value,message);checks++};
 const errors=[],writes=[],headerChecks=[];let observationErrors=0;
 const observe=(channel,...values)=>{if(values.some(containsSyntheticMarker))writes.push(channel);};
 context.on('request',r=>{
  observe('request-url/body',r.url(),r.postData());
  headerChecks.push(r.allHeaders().then(h=>observe('request-header',...Object.values(h))).catch(()=>{observationErrors++;}));
 });
 page.on('websocket',ws=>{observe('websocket-url',ws.url());ws.on('framesent',f=>observe('websocket-frame',f.payload));});
 for(const [value,expected] of [['https://example.test/?id=CASE-15',true],['%43%41%53%45%2D%31%35',true],['%2543%2541%2553%2545%252D%2531%2535',true],['PROP-15',true],['lease-15-a',true],['normal request',false],['%',false],[null,false]])assert.equal(containsSyntheticMarker(value),expected,'marker detector self-test');
 page.on('pageerror',e=>errors.push(e.message));
 const ready='READY_FOR_PROFESSIONAL_RENTAL_REGULATION_REVIEW',input=makeC15Fixture();
 try{
  const url=new URL(BASE);url.searchParams.set('ownerView','advanced');
  await page.goto(url.href,{waitUntil:'domcontentloaded',timeout:30000});
  const panel=page.getByTestId('local-rental-regulation');
  await expect(panel).toBeVisible({timeout:25000});ok(await panel.getAttribute('dir')===(locale==='en'?'ltr':'rtl'),'locale direction');

  const caseField=panel.getByTestId('c15-case');
  await caseField.fill('CASE-15');
  await panel.getByTestId('c15-property').fill('PROP-15');
  await panel.getByTestId('c15-date').fill('2026-10-01');
  const upload=async value=>panel.getByTestId('c15-file').setInputFiles({name:'synthetic-rental-review.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(value))});
  await upload(input);
  await expect(panel.getByTestId('c15-status')).toHaveAttribute('data-status',ready);
  await expect(panel.getByTestId('c15-result')).toBeVisible();ok(true,'review visible');const box=await panel.boundingBox();ok(box.x>=-1&&box.x+box.width<=width+1,'panel fits viewport');
  const pending=page.waitForEvent('download');await panel.getByTestId('c15-export').click();
  const download=await pending,report=JSON.parse(await fs.readFile(await download.path(),'utf8'));
  ok(report.caseId==='CASE-15'&&report.propertyRef==='PROP-15','scope');
  const rent=report.reviews.find(x=>x.proposalId==='PROPOSAL-RENT-15'),notice=report.reviews.find(x=>x.proposalId==='PROPOSAL-NOTICE-15');
  ok(rent.currentContractedAnnualRentSar===100000&&rent.numericCheck.maximumProfessionallySuppliedAnnualRentSar===105000&&!rent.numericCheck.arithmeticWithinSuppliedBound,'supplied bound arithmetic');
  ok(notice.numericCheck.elapsedNoticeDays===36&&notice.numericCheck.arithmeticWithinSuppliedBound,'elapsed notice arithmetic');
  ok(report.legalComplianceDetermined===false&&report.legalApplicabilityDetermined===false&&report.transactionAuthorized===false&&report.sourceAuthenticityIndependentlyVerified===false,'no legal or transaction authority');
  await panel.getByTestId('c15-property').fill('OTHER');
  await expect(panel.getByTestId('c15-result')).toHaveCount(0);ok(true,'scope change revokes stale output');
  await upload(input);await expect(panel.getByTestId('c15-status')).toHaveAttribute('data-status','HOLD_LOCAL_RENTAL_REGULATION');
  await expect(panel.getByTestId('c15-export')).toHaveCount(0);ok(true,'scope mismatch cannot export');
  await panel.getByTestId('c15-property').fill('PROP-15');
  await upload({...input,leaseRecords:[]});await expect(panel.getByTestId('c15-status')).toHaveAttribute('data-status','HOLD_LOCAL_RENTAL_REGULATION');
  await expect(panel.getByTestId('c15-result')).toHaveCount(0);ok(true,'missing originals held');
  await panel.getByTestId('c15-reset').click();await expect(panel.getByTestId('c15-status')).toHaveCount(0);ok(true,'reset clears state');
  await Promise.all(headerChecks);ok(observationErrors===0,'request header observation completed');ok(writes.length===0,'no observed synthetic source identifiers in request URLs, bodies, headers or outgoing WebSocket frames');ok(errors.length===0,'no page exception');
  console.log('C15_LOCAL_BROWSER=PASS checks='+checks+' synthetic=true externalAuthority=false');
 }finally{await context.close();await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
