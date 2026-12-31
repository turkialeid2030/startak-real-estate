'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {buildPersonalFinancialStudy,verifyPersonalFinancialStudy,htmlFinancialStudy}=
 require('../../src/app/personal-financial-study');
const dir=path.join(__dirname,'../characterization/fixtures');
const source=name=>JSON.parse(fs.readFileSync(path.join(dir,name+'.json'),'utf8')).input_set;
const at=new Date('2026-10-24T15:00:00Z');
let checks=0;
for(const [mode,name] of [['building','RE-GOLD-002-U'],['land','RE-GOLD-001-U']]){
 const inputs=source(name);
 const report=buildPersonalFinancialStudy({mode,inputs,assumptionModelVersion:'LEGACY',generatedAt:at});
 assert.equal(verifyPersonalFinancialStudy(report),true);
 assert.equal(report.financial.personalResearchIntegrity.computationChecked,true);
 assert.equal(report.financial.personalResearchIntegrity.financialDecisionAuthorized,false);
 assert.equal(report.financial.personalResearchIntegrity.independentlyVerifiedMarketAccuracy,false);
 assert.equal(report.financial.usesPreviousValidResults,false);
 assert.ok(report.financial.results && report.financial.annualCashflows.length>=2);
 const html=htmlFinancialStudy(report,{locale:'ar-SA'});
 assert.ok(html.includes('سلامة النتائج المالية'));
 assert.ok(html.includes('الاعتماد على مصادر سوق مستقلة'));
 assert.ok(!html.includes('HOLD_INPUT_OR_FINANCIAL_INTEGRITY'));
 assert.ok(!html.includes('PERSONAL_RESEARCH_MATH_CHECKED'));
 checks+=10;
 const invalid=buildPersonalFinancialStudy({mode,inputs:{...inputs,
   [mode==='building'?'buildingPrice':'landPricePerSqm']:NaN},
   assumptionModelVersion:'LEGACY',generatedAt:at});
 assert.equal(verifyPersonalFinancialStudy(invalid),true);
 assert.equal(invalid.financial.status,'INPUTS_INVALID');
 assert.equal(invalid.financial.results,null);
 assert.equal(invalid.financial.governance,null);
 assert.equal(invalid.financial.personalResearchIntegrity.computationChecked,false);
 assert.deepEqual(invalid.financial.annualCashflows,[]);
 assert.equal(invalid.financial.usesPreviousValidResults,false);
 checks+=7;
}
const report=buildPersonalFinancialStudy({mode:'building',inputs:source('RE-GOLD-002-U'),
  assumptionModelVersion:'LEGACY',generatedAt:at});
const mutation=JSON.parse(JSON.stringify(report));
mutation.financial.personalResearchIntegrity.reasonCodes.push('MANUAL_OVERRIDE');
assert.equal(verifyPersonalFinancialStudy(mutation),false);
checks++;
console.log('PERSONAL_REPORT_ARITHMETIC_SAFETY=PASS checks='+checks);


// An attacker can recompute an unkeyed digest. Verify the duplicate fields
// rendered by the combined financial report, not just the inner C75 hash.
const {digest}=require('../../src/app/personal-financial-study');
const rehash=patch=>{const r={...JSON.parse(JSON.stringify(report)),...patch};delete r.reportHashSha256;return {...r,reportHashSha256:digest(r)};};
for(const patch of [
 {preliminaryValue:987654321},{methods:[{method:'MARKET_COMPARABLE',state:'AVAILABLE',diagnosticValue:987654321}]},
 {reportLabelAr:'تقييم عقاري معتمد'},{reportLabelEn:'Certified appraisal'},
 {warnings:['VERIFIED']},{reportStatus:'PRELIMINARY_VALUE_CALCULATED'},{caseId:'OTHER-CASE'},
 {currency:'USD'},{financial:{...report.financial,currency:'USD'}},
 {financial:{...report.financial,personalResearchIntegrity:{...report.financial.personalResearchIntegrity,financialDecisionAuthorized:true}}},
 {financial:{...report.financial,personalResearchIntegrity:{...report.financial.personalResearchIntegrity,reasonCodes:['MANUAL_OVERRIDE']}}},
 {financial:{...report.financial,results:{...report.financial.results,NOI:report.financial.results.NOI+100000}}},
 {financial:{...report.financial,results:null}}
]){
 const forged=rehash(patch);
 assert.equal(verifyPersonalFinancialStudy(forged),false);
 assert.throws(()=>htmlFinancialStudy(forged),/PERSONAL_FINANCIAL_DIGEST_INVALID/);
}
let reads=0;
const getter=Object.defineProperty({...report},'financial',{enumerable:true,get(){reads++;return report.financial;}});
assert.equal(verifyPersonalFinancialStudy(getter),false);
assert.equal(reads,0);
assert.equal(verifyPersonalFinancialStudy(JSON.parse(JSON.stringify(report))),true);
console.log('PERSONAL_FINANCIAL_REPORT_MIRROR_AND_AUTHORITY=PASS negative=14 positive=1');


const lowerPrice=buildPersonalFinancialStudy({mode:'building',inputs:{...source('RE-GOLD-002-U'),discountRate:.5},assumptionModelVersion:'LEGACY',generatedAt:at});
assert.strictEqual(lowerPrice.financial.purchaseAlternative,lowerPrice.financial.results.purchaseAlternative);
assert.equal(verifyPersonalFinancialStudy(lowerPrice),true);
const altered=JSON.parse(JSON.stringify(lowerPrice));
altered.financial.purchaseAlternative={...altered.financial.purchaseAlternative,transactionAuthorized:true};
delete altered.reportHashSha256;
altered.reportHashSha256=digest(altered);
assert.equal(verifyPersonalFinancialStudy(altered),false);
assert.equal(verifyPersonalFinancialStudy(JSON.parse(JSON.stringify(lowerPrice))),true);
console.log('PERSONAL_FINANCIAL_CANONICAL_PURCHASE_ALIAS=PASS');


// B15: the combined report's derived financial displays must agree with
// canonical results and inputs even after its unkeyed digest is recomputed.
{
 let cases=0;
 for(const [mode,name] of [['building','RE-GOLD-002-U'],['land','RE-GOLD-001-U']]){
  const clean=buildPersonalFinancialStudy({mode,inputs:source(name),assumptionModelVersion:'LEGACY',generatedAt:at});
  assert.equal(verifyPersonalFinancialStudy(JSON.parse(JSON.stringify(clean))),true);
  const mutations=[
   f=>{f.annualCashflows[1].unleveredCashflow=987654321.12;},
   f=>{f.annualCashflows[1].year=99;},
   f=>{f.annualCashflows=[];},
   f=>{f.timingBasis={synthetic:'incorrect'};},
   f=>{f.modelScope={synthetic:'incorrect'};},
   f=>{f.payback={synthetic:'incorrect'};},
   f=>{f.geometryReview={synthetic:'incorrect'};},
   f=>{f.status='CERTIFIED';},
  ];
  for(const mutate of mutations){
   const changed=JSON.parse(JSON.stringify(clean));
   mutate(changed.financial);
   delete changed.reportHashSha256;
   changed.reportHashSha256=digest(changed);
   assert.equal(verifyPersonalFinancialStudy(changed),false);
   assert.throws(()=>htmlFinancialStudy(changed),/PERSONAL_FINANCIAL_DIGEST_INVALID/);
   cases++;
  }
 }
 console.log('B15_FINANCIAL_DERIVED_MIRRORS=PASS negative='+cases+' positive=2');
}
