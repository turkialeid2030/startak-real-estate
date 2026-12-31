'use strict';
const assert = require('node:assert/strict');
const {assessTenant} = require('../../src/tenant-intelligence');
const plan = {leaseId:'local',currency:'SAR',start:'2025-12-01',grossSAR:115000,taxSAR:15000,
  rows:[
    {number:1,due:'2026-11-30',netSAR:20000,taxSAR:3000,grossSAR:23000},
    {number:2,due:'2026-12-01',netSAR:80000,taxSAR:12000,grossSAR:92000}
  ]};
const run = paymentPlan => assessTenant({tenantId:'sample',facts:[],annualRent:100000,
  lease:{profile:'REFERENCE_V3',leaseId:'local',asOf:'2025-12-01',years:2,graceYears:1,paymentPlan}});
const result=run(plan);
assert.deepEqual(result.leaseReview.schedule.map(r=>[r.annualSAR,r.cashDue.netSAR,r.cashDue.grossSAR]),
  [[0,20000,23000],[100000,80000,92000]]);
assert.equal(result.score,null);
assert.equal(result.transactionAuthorized,false);
assert.ok(result.evidenceGaps.some(e=>e.code==='SUPPLIED_CASH_PROJECTION_ONLY'));
for (const patch of [{leaseId:'other'},{currency:'USD'},{taxSAR:0},{grossSAR:0},{rows:[]},
  {start:'2025-02-29'}]) assert.throws(()=>run({...plan,...patch}),RangeError);
for (const patch of [{number:1},{due:'2026-11-30'},{due:'2027-12-01'},{due:'2026-02-30'},
  {taxSAR:-1},{netSAR:79999},{grossSAR:92000.1}])
  assert.throws(()=>run({...plan,rows:[plan.rows[0],{...plan.rows[1],...patch}]}),RangeError);
console.log('17 timing assertions passed');
