'use strict';
const assert=require('node:assert/strict');
const fixture=require('../fixtures/synthetic-income-asset');
const {activeLeases,reviewSelectedLease}=require('../../src/components/lease-review-control');
const source=fixture.args(),text=JSON.stringify(source),result=fixture.evaluate(source);
const leases=activeLeases(text,result);
assert.deepEqual(leases.map(l=>[l.leaseId,l.annualRent]),[['L1',600000],['L2',100000],['L3',300000]]);
assert.deepEqual(activeLeases(text,{...result,status:'HOLD'}),[]);
assert.deepEqual(activeLeases(text.replace(source.leaseRecords[0].leaseEvidenceHashSha256,'missing'),result),[]);
const row=leases[2],{caseId,propertyRef,tenantId,leaseId}=row;
const paymentPlan={start:row.start,leaseId,currency:'SAR',grossSAR:345000,taxSAR:45000,
 rows:[{number:1,due:row.start,netSAR:100000,taxSAR:15000,grossSAR:115000},
       {number:2,due:'2026-01-01',netSAR:200000,taxSAR:30000,grossSAR:230000}]};
const evidence={caseId,propertyRef,tenantId,leaseId,paymentPlan,facts:[]};
const run=(patch={},options={})=>reviewSelectedLease(row,fixture.asOfDate,{
 years:'2',interval:'1',step:'0',grace:'1',discount:'10',cap:'299999',term:'1',
 evidence:JSON.stringify({...evidence,...patch}),...options});
const r=run(),l=r.leaseReview;
assert.deepEqual(l.schedule.map(y=>[y.annualSAR,y.cashDue.netSAR]),[[0,100000],[300000,200000]]);
assert.equal(l.delegation.status,'ESCALATE');
assert.equal(l.timing.collectionAuthorized,false);
assert.equal(r.transactionAuthorized,false);
assert.equal(r.score,null);
assert.equal(l.ratios,null);
const expected=100000+200000/1.1**(365/365.2425);
assert.ok(Math.abs(l.timing.presentValue.netSAR-expected)<1e-6);
assert.ok(Math.abs(l.timing.presentValue.grossSAR-1.15*expected)<1e-6);
assert.equal(run({},{discount:''}).leaseReview.timing.presentValue,null);
assert.equal(run({},{discount:'0'}).leaseReview.timing.presentValue.netSAR,300000);
for(const k of ['caseId','propertyRef','tenantId','leaseId'])assert.throws(()=>run({[k]:'other'}));
for(const patch of [{paymentPlan:undefined},{paymentPlan:{...paymentPlan,start:'2024-01-01'}},
 {paymentPlan:{...paymentPlan,rows:[paymentPlan.rows[0],{...paymentPlan.rows[1],due:'2027-11-01'}]}},
 {transactionAuthorized:true},{facts:[{key:'tenantClass',tenantId,value:'A',observedAt:'2026-02-30',
  status:'VERIFIED',sourceRef:'fixture',sourceType:'fixture'}]}])assert.throws(()=>run(patch,{years:'3',grace:'2'}));
for(const options of [{discount:'-2'},{cap:''},{evidence:'null'},{years:'1.5'}])assert.throws(()=>run({},options));
console.log('C11 lease isolation, PV, evidence cutoffs and authority checks passed',l.timing.presentValue);
