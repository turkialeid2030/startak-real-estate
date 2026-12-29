'use strict';
const assert=require('node:assert/strict');
const {fixture}=require('./lifecycle_review');
const {decisionFile}=require('../../src/lifecycle/decision-file');
const {compareDecision,auditDecision,digest}=require('../../src/lifecycle/decision-consistency');
const x=fixture();
const s={propertyRef:x.propertyRef,caseId:x.caseId,asOf:x.asOf,kind:'land',use:'warehouse',source:'property-register',
 sourceDate:'2025-12-31',termsSource:'finance-terms',area:1200,first:110,second:100,scenarioSource:'offer-source',discount:12};
const p={name:'development',basis:'estimate',method:'sale',months:12,delay:0,works:10000,reserve:1000,exit:200000,expenses:100,legalRef:'plan-1',physicalRef:'survey-1'};
const build=(patch={},record=x,plans=[p])=>decisionFile(record,{...s,...patch},plans,x.caseId);
const a=build(),b=build({first:109});
assert.deepEqual(a.integration.issues,[]);
assert.equal(a.integration.seriesCount,6);
assert.equal(a.fingerprint,b.fingerprint);
assert.notEqual(a.decisionFingerprint,b.decisionFingerprint);
assert.equal(compareDecision(JSON.parse(JSON.stringify(a)),a),'same');
assert.equal(compareDecision(a,b),'different');
assert.equal(compareDecision({...a,decisionFingerprint:null},a),'legacy');
assert.equal(compareDecision({...a,transactionAuthorized:true},a),'invalid');
assert.equal(compareDecision(null,a),'invalid');
for(const [code,edit] of [
 ['IRR',f=>f.holding.annualIrr=.999],['IRR',f=>f.cases[0].alternatives[0].analysis.equityAnnualIrr=.999],
 ['ROUTING',f=>f.specialists[0].engine='changed'],
 ['ROUTING',f=>f.specialists.pop()],['NPV',f=>f.holding.equityNpv+=.01],['COVERAGE',f=>f.holding.minimumCoverageAfterReserve++],
 ['LIQUIDITY',f=>f.liquidityReview.rows[0].peakGap++],
 ['OPERATIONS',f=>f.holding.firstYearNoi++],
 ['PORTFOLIO',f=>f.contribution.transactionAuthorized=true],
 ['SERVICE',f=>f.holding.annualCoverage[0].service++],['DEBT',f=>f.holding.loan++],
 ['EXIT',f=>f.holding.netExit++],['FUNDING',f=>f.holding.partnerCapital++],
 ['PORTFOLIO',f=>f.contribution.projectNpv++],['RANKING',f=>f.cases[0].leaders.push(0)],
 ['SCENARIO',f=>f.cases[0].alternatives[0].analysis.assumptions.works++],
 ['SERIES',f=>f.holding.ledger.equity.cash.pop()],['AUTHORITY',f=>f.productionAuthorized=true]
]){
 const copy=structuredClone(a);edit(copy);
 assert(auditDecision(copy).issues.includes(code),code);
 copy.decisionFingerprint=digest(copy);
 assert.equal(compareDecision(copy,a),'invalid');
}
for(const f of [build({},{...x,leverage:0}),build({},{...x,years:1,tenor:1}),
 build({},x,[p,{...p,name:'second',exit:220000}]),build({},x,[{...p,conflict:true}]),
 build({market:{accessState:'restricted'}})])assert.deepEqual(f.integration.issues,[]);
console.log('Decision export, series reconciliation, held scenarios, ranking, debt, portfolio and stale-file comparison verified.');

const refs=require('../../src/lifecycle/review').assess({...x,minutes:'A١۲',consent:'a12',evidence:{sale:'مستند١٢',terms:'مستند\u200b12'}},x.caseId);
assert(refs.holds.includes('REFERENCE_SCOPE')&&refs.holds.includes('VOTE'));
assert.equal(a.specialists.length,16);

const {reviewResult}=require('../../src/engines/recommendation/result-review');
const gold=require('../reference/RE-GOLD-baseline.json');
for(const [mode,id,calculate,gap] of [
 ['building','RE-GOLD-002_existing_building',require('../../src/engines/valuation/existing-building').calcExistingBuilding,'valueGapVsCost'],
 ['land','RE-GOLD-001_land_development',require('../../src/engines/valuation/land-development').calcLandDevelopment,'valueSurplusOverCost'],
]){
 for(const leverageEnabled of [false,true]){
  const inputs={...gold[id].inputs,leverageEnabled};
  const result=calculate(inputs);
  const review=(patch={},valid=true)=>reviewResult(mode,{...result,...patch},leverageEnabled,valid,inputs);
  assert.equal(review(),'consistent');
  assert.equal(review({},false),'incomplete');
  assert.equal(review({[gap]:NaN}),'incomplete');
  assert.equal(review({[gap]:result[gap]+1}),'amounts');
  assert.equal(review({c4:!result.c4}),'amounts');
  assert.equal(review({failedHardGates:['EXTRA']}),'criteria');
  assert.equal(review({verdict:'other'}),'criteria');
  assert.equal(review({criteriaDetail:result.criteriaDetail.slice(1)}),'criteria');
  assert.notEqual(reviewResult(mode,result,!leverageEnabled,true,inputs),'consistent');
  if(leverageEnabled){
   for(const field of ['loanAmount','equityRequired','debtService',...(mode==='land'?['constructionLoanBalance']:[])]){
    assert.equal(review({[field]:result[field]+0.01}),'financing');
   }
   assert.equal(review({leveredCashflows:[]}), 'financing');
   assert.equal(reviewResult(mode,result,true,true,{...inputs,loanRate:null}),'financing');
  }
 }
}

const canonicalEngine=require('../../src/engines');
for(const [mode,id,studyType] of [
 ['building','RE-GOLD-002_existing_building',canonicalEngine.STUDY_TYPE.EXISTING_BUILDING],
 ['land','RE-GOLD-001_land_development',canonicalEngine.STUDY_TYPE.LAND_DEVELOPMENT],
]){
 for(const terms of [{ltv:0},{ltv:.8},{ltv:.45,gracePeriodMonths:6,balloonPct:.1}]){
  const inputs={...gold[id].inputs,leverageEnabled:true,...terms};
  const result=canonicalEngine.calculateInvestmentCase({inputs,studyType,leverageEnabled:true});
  const review=patch=>reviewResult(mode,{...result,...patch},true,true,inputs);
  assert.equal(review({}),'consistent',mode+' '+JSON.stringify(terms));
  assert.equal(review({npv:result.npv>=0?-1:1}),'criteria');
  assert.equal(review({irr:result.c3?-1:2}),'criteria');
  assert.equal(review({debtService:result.debtService+1}),'financing');
  if(terms.ltv){
   assert.equal(review({annualDebtService:[]}),'financing');
   assert.equal(review({loanAmount:result.loanAmount+1}),'financing');
   assert.equal(review({financingEngineVersion:'UNKNOWN'}),'financing');
  }
 }
}

const {liquidityReview}=require('../../src/lifecycle/liquidity-review');
const liquidity=(capital,values)=>liquidityReview({partnerCapital:capital,ledger:{equity:{cash:values}}});
const cash=[-100,50,-49,...Array(9).fill(0),100];
const stress=liquidity(100,cash);
assert.deepEqual(stress.rows.map(r=>[r.firstGapMonth,r.peakGap,r.closingBalance]),
 [[null,0,101],[2,4,86],[2,9,71]]);
assert.equal(liquidity(80,cash).rows[0].firstGapMonth,0);
assert.throws(()=>liquidity(100,[...cash.slice(0,-1),null]));
assert.equal(a.liquidityReview.rows.length,3);
assert.equal(a.liquidityReview.transactionAuthorized,false);
const altered=structuredClone(a);
altered.integration.held++;
altered.decisionFingerprint=digest(altered);
assert.equal(compareDecision(altered,a),'invalid');
const prior=structuredClone(a);
delete prior.liquidityReview;
assert(auditDecision(prior).issues.includes("JOURNEY"));
delete prior.journey;
prior.decisionFingerprint=digest(prior);
assert.equal(compareDecision(prior,a),'different');
console.log('Property decision liquidity, evidence boundaries and native metric checks verified.');

const {changeMarketScope}=require('../../src/lifecycle/property-journey');
const market={location:'city',right:'freehold',value:{kind:'market',source:'REPORT-X',amount:1100000,date:s.asOf,readback:1100000,checkRef:'review-X'}};
const checked=build({market});
assert.equal(a.journey.report,'MISSING');
assert.equal(checked.journey.report,'READ_BACK');
assert.equal(build({market:{...market,value:{...market.value,readback:1}}}).journey.report,'CONFLICT');
assert.equal(checked.journey.transactionAuthorized,false);
assert.equal(compareDecision(checked,checked),'same');
for(const edit of [
 f=>f.journey.supportedSales++,
 f=>f.market.evidenceActions.transactionAuthorized=true,
 f=>f.sources.value.date='2020-01-01',
 f=>f.market.audit.readback++,
 f=>f.journey.report='MISSING'
]){
 const copy=structuredClone(checked);
 edit(copy);
 copy.decisionFingerprint=digest(copy);
 assert.equal(compareDecision(copy,checked),'invalid');
}
for(const patch of [{location:'another city'},{right:'leasehold'}]){
 const next=changeMarketScope(market,{...market,...patch,accessState:'yes',sales:[{matched:true,rightsConfirmed:true}]});
 assert.equal(next.value.amount,market.value.amount);
 assert.equal(next.value.readback,undefined);
 assert.equal(next.value.source,'');
 assert.equal(next.accessState,'');
 assert.equal(next.sales[0].rightsConfirmed,false);
 assert.equal(market.value.readback,1100000);
}

{
 const {qualityIndex,bindIndicator,confidence}=require('../../src/reporting/indicator-quality');
 const scope={...s,use:'shop',market:{...market,location:'city district'}};
 const point={year:2025,quarter:3,region:'region',city:'city',district:'district',kind:'shop',
  classification:'commercial',sourceFilename:'region.csv',sourceRow:2,count:611,reportedRentSar:null,reportedRentPerSqmSar:null};
 const link=bindIndicator(scope,point,qualityIndex([point])(point),'2025-11-01');
 assert.throws(()=>bindIndicator({...scope,use:'office'},point,qualityIndex([point])(point),'2025-11-01'));
 assert.throws(()=>bindIndicator({...scope,market},point,qualityIndex([point])(point),'2025-11-01'));
 assert.throws(()=>bindIndicator(scope,point,qualityIndex([point])(point),'2026-02-01'));
 const lease={...p,method:'lease',rate:200,capacity:900,remaining:24,occupancy:80};
 const file=build({use:scope.use,market:{...scope.market,indicator:link}},x,[p,lease]);
 assert.deepEqual(file.integration.issues,[]);
 assert.equal(file.market.confidence.rent,'MISSING');
 assert.equal(file.market.confidence.valuation,'INSUFFICIENT');
 assert.equal(compareDecision(file,file),'same');
 for(const c of file.cases){
  assert(!c.alternatives[0].holds.includes('incomeQuality'));
  assert(c.alternatives[1].holds.includes('incomeQuality'));
  assert.equal(c.alternatives[1].analysis,null);
 }
 for(const mutate of [m=>m.indicator.coverage[3].missing++,m=>m.confidence.leaseHold=false,m=>m.indicator.status='COMPLETE']){
  const copy=structuredClone(file);mutate(copy.market);copy.decisionFingerprint=digest(copy);
  assert.equal(compareDecision(copy,file),'invalid');
 }
 const complete={...point,reportedRentSar:100,reportedRentPerSqmSar:10};
 const {rentEvidence}=require('../../src/reporting/indicator-quality');
 const full=qualityIndex([complete])(complete);
 for(const patch of [{reportedRentSar:0},{reportedRentPerSqmSar:null},{count:2}]){
  assert.throws(()=>bindIndicator(scope,{...complete,...patch},full,'2025-11-01'),/INDICATOR_MISMATCH/);
 }
 assert.deepEqual(rentEvidence(point,'2025-10-01'),{days:1,rent:false,unit:false});
 assert.equal(rentEvidence(point,'2025-09-29').days,null);
 const attached=bindIndicator(scope,complete,qualityIndex([complete])(complete),'2025-11-01');
 const apply=patch=>confidence({...scope,market:{...scope.market,indicator:attached},...patch},{datedIndication:null});
 assert.equal(apply({}).income,'CONTEXT_ONLY');
 assert.equal(apply({}).valuation,'INSUFFICIENT');
 assert.equal(apply({propertyRef:'other'}).rent,'STALE');
 assert.equal(apply({}).transactionAuthorized,false);
}
