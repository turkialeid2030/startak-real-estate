'use strict';
const assert = require('node:assert/strict');
const {assessTenant} = require('../../src/tenant-intelligence');
const openingSettlement = {firstInstalmentSAR:300000, creditSAR:35000, depositSAR:85000};
const run = changes => assessTenant({tenantId:'test', facts:[], annualRent:600000,
  lease:{profile:'REFERENCE_V3',asOf:'2026-01-01',years:7, graceYears:2,stepEveryYears:2,
    stepSAR:15000,limits:{maxYears:5,maxTotalSAR:3100000},openingSettlement,...changes}});
const r = run({reportedFixedSAR:3060000}).leaseReview;
assert.deepEqual(r.schedule.map(x=>x.annualSAR),[0,0,600000,600000,615000,615000,630000]);
assert.equal(r.nominalSAR,3060000);
assert.deepEqual(r.delegation.reasons,['TERM']);
assert.equal(r.schedule[0].cashCoverage,null);
assert.equal(r.opening.originalMatched,false);
assert.equal(r.opening.supported,false);
assert.equal(r.opening.collectionAuthorized,false);
assert.deepEqual(r.opening.receiptChecks,{priorCreditReceipt:"UNCONFIRMED",advanceReceipt:"UNCONFIRMED",securityReceipt:"UNCONFIRMED"});
assert.deepEqual(r.opening.scenarioOnly,{balanceSAR:265000,dueWithDepositSAR:350000,includingPriorCreditSAR:385000});
assert.throws(()=>run({graceYears:7}));
assert.throws(()=>run({graceYears:0.5}));
assert.throws(()=>run({openingSettlement:{...openingSettlement,creditSAR:300001}}));
const held=run({reportedFixedSAR:1, unresolvedVariableBasis:true,
  openingSettlement:{...openingSettlement,alternateDueSAR:300000}});
assert.deepEqual(held.conflicts.map(x=>x.code),['ADVANCE_RECONCILIATION_REQUIRED','VARIABLE_BASIS_UNRESOLVED','FIXED_TOTAL_MISMATCH']);
assert.equal(held.score,null);
assert.equal(held.transactionAuthorized,false);
console.log('Opening scenarios, receipt holds and grace checks passed');
