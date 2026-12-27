'use strict';
const assert=require('node:assert/strict');
const {inspect}=require('../../tools/review-property-engines.cjs');
const {specialists}=require('../../src/ai/specialists');
const {verifyReturn}=require('../../src/lifecycle/decision-consistency');
const {selectFinancialResult}=require('../../src/engines/financial/selectors');
const x={cashflows:[-100,120],irr:.2,npv:8,leveredCashflows:[-40,50],leveredIRR:NaN,leveredNPV:4};
assert.deepEqual(selectFinancialResult(x),{cashflows:x.cashflows,irr:.2,npv:8});
assert.deepEqual(selectFinancialResult(x,true),{cashflows:x.leveredCashflows,irr:NaN,npv:4});
assert(verifyReturn([-100,...Array(11).fill(0),110],.1));
assert(!verifyReturn([-100,...Array(11).fill(0),110],.11));
assert(verifyReturn([-100,230,-132],null));
assert(!verifyReturn([-100,230,-132],.1));
assert(!verifyReturn([-100,-1],0));
for(const engine of ['land','whole','sensitivity','commercial','stress','grid','__proto__',...specialists.map(s=>'agent/'+s.id)]){
 const result=inspect({engine,input:{}});
 for(const k of ['productionAuthorized','externalProviderCallAuthorized','transactionAuthorized','independentlyVerified','readyForReview'])assert.equal(result[k],false);
}
for(const [id,name] of [['income','income-asset'],['geo','urban-growth'],['financing','quoted-financing']]){
 const input=require('../fixtures/synthetic-'+name).args();
 const r=inspect({engine:'agent/'+id,input});
 assert.equal(r.state,'ENGINE_RETURNED');
 assert.match(r.nativeStatus,/^READY_FOR_PROFESSIONAL/);
 assert.equal(r.readyForReview,false);
}
const image={tenantId:'tenant',caseId:'case',propertyRef:'private',gridRef:'grid',bandRef:'band',methodRef:'method',
 width:2,height:1,pixels:[20,30],localAnalysisPermitted:true,coregistrationReviewed:true,
 observedAt:'2025-01-01',knownAt:'2025-02-02',validUntil:'2026-01-01'};
const input={earlier:image,later:{...image,pixels:[40,31],observedAt:'2025-02-01'},mask:[1,1],minimumDelta:20,asOf:'2025-03-01'};
const result=inspect({engine:'grid',input});
assert.equal(result.changedPixels,1);
assert.equal(result.valuationInputEligible,false);
assert(!JSON.stringify(result).includes('private'));
for(const patch of [{pixels:[256,31]},{tenantId:'other'},{propertyRef:'other'},{localAnalysisPermitted:false},{knownAt:'2026-01-01'}])
 assert.equal(inspect({engine:'grid',input:{...input,later:{...input.later,...patch}}}).readyForReview,false);
console.log('Financial views, return ambiguity, 16 local routes, three native fixtures, grid and rejection boundaries verified.');
