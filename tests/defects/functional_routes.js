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

async function diagnosticChecks(){
 const {inspectLocal}=require('../../tools/review-property-engines.cjs');
 const {keys}=require('../../tools/property-diagnostics.cjs');
 const check=async (key,input)=>{
  const r=await inspectLocal({engine:'review/'+key,input});
  for(const k of ['readyForReview','productionAuthorized','externalProviderCallAuthorized',
   'transactionAuthorized','independentlyVerified','reportExportAuthorized'])assert.equal(r[k],false);
  assert(!JSON.stringify(r).includes('PRIVATE_REF'));
  return r.diagnostic;
 };
 assert.equal(new Set(keys).size,55);
 for(const key of keys)assert.equal(await check(key,{}),undefined);
 assert.equal(await check('unknown',{id:'PRIVATE_REF'}),undefined);
 assert.deepEqual(await check('decision-intelligence',{riskFlags:[{severity:'CRITICAL'},{severity:'HIGH'}],
   scenarioResults:[{kind:'DOWNSIDE'}]}),{downside:1,severe:2,critical:1});
 const c={id:'PRIVATE_REF',metric:'npv',operator:'GTE',threshold:0};
 const threshold=(npv,rule=c)=>check('decision-thresholds',{constraints:[rule],result:{npv}});
 assert.equal((await threshold(0)).unmet,0);
 assert.equal((await threshold(-0.01)).unmet,1);
 assert.equal(await threshold(0,{...c,threshold:null}),undefined);
 const scope={caseId:'PRIVATE_REF',projectId:'P',tenantId:'SYN',asOf:'2026-01-01'};
 const packet={runtime:{...scope,stage:{}},valuationCase:{...scope},analysis:{...scope,
  result:{financialModelStatus:'VALID',npv:-1},constraints:[c],riskFlags:[{severity:'CRITICAL'}],scenarioResults:[]}};
 const combined=await check('case',packet);
 assert.equal(combined.thresholds.unmet,1);
 assert.equal(combined.risk.critical,1);
 assert.equal(combined.report.readinessBlocked,true);
 assert.equal(combined.requiresHumanReview,true);
 for(const key of [...Object.keys(scope),'organizationId'])
  assert.equal(await check('case',{...packet,analysis:{...packet.analysis,[key]:'other'}}),undefined);
 assert.equal(await check('decision-governance/valuation-report-export',{asOf:'2026-02-30'}),undefined);
 const h={holdingId:'PRIVATE_REF',projectId:'P',exposure:100};
 const portfolio=holdings=>check('portfolio-intelligence',{portfolioId:'SYN',holdings});
 assert.deepEqual(await portfolio([h]),{holdings:1,evidenceGaps:1});
 assert.equal(await portfolio([h,h]),undefined);
 assert.equal(await portfolio([{...h,exposure:null}]),undefined);
 assert.equal((await check('decision-governance/valuation-report-export',{asOf:'2026-01-01',
   runtime:{stage:{},caseId:'PRIVATE_REF'},valuationCase:{caseId:'OTHER'}})).caseMismatch,true);
 assert.equal((await check('presentation/integrated-case-review',{bundle:null})).validationRejected,true);
 assert.equal((await check('validation/time-forward-valuation-holdout',{protocol:{}})).protocolRejected,true);
 assert.equal(await check('validation/time-forward-valuation-holdout',{observations:[]}),undefined);
 assert.equal(await check('validation/independent-pre-registration-witness',{operatorTrust:{}}),undefined);
 assert.equal(await check('validation/server-external-three-gates-readiness',{market:{}}),undefined);
 console.log('Local diagnostics: limits, risk counts, threshold boundary, evidence gaps, report isolation and custody verified.');
}
diagnosticChecks().catch(e=>{console.error(e);process.exitCode=1;});
