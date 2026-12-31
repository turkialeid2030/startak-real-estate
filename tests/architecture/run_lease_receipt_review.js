'use strict';
const assert = require('node:assert/strict');
const {assessTenant,createTenantEvidenceFact} = require('../../src/tenant-intelligence');
const tenantId='fixture', leaseId='sample', currency='SAR';
const openingSettlement={firstInstalmentSAR:90000,creditSAR:10000,depositSAR:20000};
const originalLeaseSchedule={leaseId,currency,years:3,graceYears:0,annualRent:180000,stepSAR:0,stepEveryYears:1,...openingSettlement};
const receipts={originalLeaseSchedule};
for (const [purpose,amountSAR] of Object.entries({priorCreditReceipt:10000,advanceReceipt:80000,securityReceipt:20000}))
  receipts[purpose]={leaseId,currency,transactionRef:'tx-'+purpose,purpose,amountSAR,paidOn:'2025-01-05'};
function check(overrides={},alt) {
  const facts=Object.entries({...receipts,...overrides}).filter(([,v])=>v).map(([key,value])=>
    createTenantEvidenceFact({tenantId,key,value,status:'VERIFIED',observedAt:'2025-01-06',sourceType:'fixture',sourceRef:key}));
  return assessTenant({tenantId,facts,annualRent:180000,lease:{leaseId,profile:'REFERENCE_V3',years:3,
    asOf:'2025-01-08',openingSettlement:{...openingSettlement,alternateDueSAR:alt}}});
}
const opening = r=>r.leaseReview.opening;
assert.equal(opening(check()).supported,true);
assert.equal(opening(check()).collectionAuthorized,false);
assert.equal(opening(check({originalLeaseSchedule:null})).supported,false);
assert.equal(opening(check({priorCreditReceipt:null})).supported,false);
assert.equal(opening(check({},90000)).supported,false);
assert.equal(opening(check({originalLeaseSchedule:{...originalLeaseSchedule,annualRent:170000}})).originalMatched,false);
for (const change of [{transactionRef:'tx-advanceReceipt'},{currency:'USD'},{leaseId:'other'},
  {amountSAR:19999},{purpose:'advanceReceipt'},{paidOn:'2025-01-07'},{paidOn:'2025-02-30'}]){
  const result=check({securityReceipt:{...receipts.securityReceipt,...change}});
  assert.equal(opening(result).supported,false);
  assert.equal(result.score,null);
}
const repeated=check({advanceReceipt:{...receipts.advanceReceipt,transactionRef:'Tx-123'},
  securityReceipt:{...receipts.securityReceipt,transactionRef:' TX-١\u200F۲٣ '}});
assert.equal(opening(repeated).supported,false);
assert.ok(repeated.conflicts.some(c=>c.code==='DUPLICATE_RECEIPT'));
console.log('Receipt consistency and normalized reference checks passed');
