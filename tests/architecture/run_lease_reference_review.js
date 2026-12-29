'use strict';
const assert = require('node:assert/strict');
const { assessTenant, createTenantEvidenceFact } = require('../../src/tenant-intelligence');
const lease = {profile:'REFERENCE_V3',asOf:'2026-06-01',years:4,
  limits:{maxTotalSAR:4000000,maxYears:4}};
const test = (options={}, facts=[], extra={}) => assessTenant({tenantId:'A',annualRent:1000000,
  lease:{...lease,...options},facts,...extra});
const base = test();
assert.equal(base.leaseReview.delegation.status,'OTHER_LIMITS_UNCHECKED');
assert.equal(base.score,null);
assert.equal(base.transactionAuthorized,false);
assert.equal(base.leaseReview.ratios,null);
assert.deepEqual(base.axes.map(a=>a.policyWeight),[40,20,15,15,10]);
assert.deepEqual(test({years:5}).leaseReview.delegation.reasons,['TOTAL','TERM']);
assert.deepEqual(test({years:5},[],{annualRent:500000}).leaseReview.delegation.reasons,['TERM']);
assert.deepEqual(test({stepEveryYears:3,stepSAR:1}).leaseReview.delegation.reasons,['TOTAL']);
assert.equal(test({limits:null}).leaseReview.delegation.status,'LIMITS_REQUIRED');
assert.throws(()=>test({limits:{maxYears:1,maxTotalSAR:-1}}));
assert.throws(()=>test({asOf:'2026-02-29'}));
const periodEnd = '2025-12-31';
const make = (key,value,score=null)=>createTenantEvidenceFact({key,value,score,tenantId:'A',
  sourceType:'synthetic',sourceRef:'fixture',observedAt:'2026-04-01',status:'VERIFIED',
  provenance:[{months:12,currency:'SAR',periodEnd}]});
const metrics = {annualRevenue:8000000,tenantClass:'LARGE'};
const evidence = Object.entries({...metrics,entityConfirmed:true,termsConfirmed:true,
  guaranteesConfirmed:true,cashAvailableBeforeSubjectRentSAR:950000,
  annualStatementSAR:{periodEnd,revenue:8000000,netIncome:800000,ebit:1000000,interestExpense:500000,
    currentAssets:3000000,currentLiabilities:2000000,totalDebt:1000000,equity:2000000}})
  .map(([k,v])=>make(k,v));
const facts = evidence.concat(base.axes.flatMap(a=>a.items.map(i=>make(i.key,
  !['enforcementCases','bankruptcyProceedings'].includes(i.key),0.75))));
const full=test({},facts,metrics);
assert.equal(full.score,75);
assert.equal(full.status,'HOLD_POLICY');
assert.equal(full.transactionAuthorized,false);
assert.deepEqual(full.leaseReview.warnings,['CASH_SHORTFALL','STRESS_BREACH']);
assert.equal(full.leaseReview.ratios.currentRatio,1.5);
assert.throws(()=>test({asOf:'2026-03-31'},facts,metrics));
const mixed=test({},facts.map(f=>f.key==='annualRevenue'?{...f,provenance:[]}:f),metrics);
assert.equal(mixed.score,null);
assert.equal(mixed.leaseReview.schedule[0].cashCoverage,null);
assert.equal(mixed.leaseReview.ratios,null);
console.log('Reference review controls passed');
