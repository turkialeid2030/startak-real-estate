'use strict';
const assert=require('node:assert/strict');
const {reviewLeasePeriod}=require('../../src/income/lease-period-review');
const {periodFixture}=require('../fixtures/synthetic-lease-period');
const {calculateReceivablesLedger}=require('../../src/residential-income-acquisition/receivables-ledger');
const {calculateReceivablesPeriodReconciliation}=require('../../src/residential-income-acquisition/receivables-period-reconciliation');
const {row,asOfDate,periodStart,payload}=periodFixture();
const run=(p=payload,first=periodStart,last=asOfDate,r=row)=>reviewLeasePeriod(r,asOfDate,first,last,JSON.stringify(p));
const out=run();
assert.equal(out.documents,'RECONCILED');
assert.equal(out.bank,'MOVEMENTS_AND_BALANCES');
assert.equal(out.days,16);
assert.equal(out.accrualMinor,1290323);
assert.deepEqual(out.ledger.cash,{received:1200050,returned:100050,net:1100000});
assert.deepEqual(out.ledger.opening,{outstandingMinor:2500000,unallocatedMinor:0});
assert.deepEqual(out.ledger.closing,{outstandingMinor:1500000,unallocatedMinor:150000});
assert.ok(!out.coverageComplete&&!out.sourceIndependentlyVerified&&!out.transactionAuthorized&&!out.financialEngineUpdated);
const native={caseId:row.caseId,asOfDate,leases:[{leaseId:row.leaseId,startDate:row.start,endDate:'2027-11-01'}],
 receivablesLedger:payload.receivablesLedger,bankRentStatement:payload.bankRentStatement};
const bridge=calculateReceivablesPeriodReconciliation(native);
assert.deepEqual(out.ledger.opening,bridge.openingMinor);
assert.deepEqual(out.ledger.closing,bridge.closingMinor);
assert.equal(calculateReceivablesLedger(native).totalsMinor.netReceived,out.ledger.cash.net);
const estimate=(a,b,r=row)=>reviewLeasePeriod(r,asOfDate,a,b);
assert.equal(estimate(periodStart,asOfDate).ledger,null);
assert.equal(estimate(periodStart,asOfDate).documents,'ABSENT');
assert.equal(run(payload,periodStart,asOfDate,{...row,fixedRent:false}).accrualMinor,null);
assert.equal(run(payload,periodStart,asOfDate,{...row,fixedRent:false}).ledger.cash.net,1100000);
for(const [first,last] of [['2026-02-29',asOfDate],['2024-12-31',asOfDate],[asOfDate,periodStart],[periodStart,'2026-11-01']])
 assert.throws(()=>estimate(first,last),/DATES/);
const odd={...row,start:'2024-01-01',annualRent:111111.11,terms:{...row.terms,baseAnnualRentSar:111111.11}};
let summed=0;
for(let t=Date.parse(odd.start);t<Date.parse('2025-01-01');t+=86400000){
 const d=new Date(t).toISOString().slice(0,10);
 summed+=estimate(d,d,odd).accrualMinor;
}
assert.equal(summed,11111111);
assert.equal(estimate('2024-02-01','2024-02-29',odd).days,29);
assert.equal(estimate('2024-12-31','2025-01-01',odd).days,2);
for(const key of ['leaseId','caseId','tenantId','propertyRef','leaseEvidenceHashSha256','asOfDate','currency','scope'])
 assert.equal(run({...payload,[key]:'wrong'}).documents,'IDENTITY');
function changed(change){
 const p=structuredClone(payload);change(p.receivablesLedger.events,p.bankRentStatement,p);
 return run(p);
}
for(const fn of [
 events=>events[0].leaseId='L1',events=>events[1].amountMinor=1.5,events=>events[2].amountMinor=1200051,
 events=>events[2].date='2026-10-15',events=>events[1].date='2026-11-01',
 events=>events[1].purpose='DEPOSIT',events=>events[0].periodEndExclusive='2027-11-02',
 events=>events.push({...events[1],id:'r2',reference:' tx-١\u200F۲ '}),
 events=>events[1].reviewRef=events[1].sourceRef.toLowerCase(),events=>events.length=0,
 (e,b,p)=>p.transactionAuthorized=true
]){
 const held=changed(fn);assert.equal(held.documents,'REVIEW');assert.equal(held.ledger,null);assert.equal(held.accrualMinor,out.accrualMinor);
}
for(const fn of [
 b=>b.entries[0].amountMinor++,b=>b.entries[1].direction='CREDIT',b=>b.entries[0].date='2026-10-18',
 b=>b.entries.pop(),b=>b.periodStart='2026-10-15',b=>b.balances.closingMinor++,
 b=>b.entries[1].ledgerEventId='r',b=>b.entries[1].reference=b.entries[0].reference.toLowerCase()
]){
 const held=changed((_,b)=>fn(b));assert.equal(held.bank,'REVIEW');assert.deepEqual(held.ledger,out.ledger);
}
assert.equal(changed((_,b)=>delete b.balances).bank,'MOVEMENTS');
assert.equal(run({...payload,bankRentStatement:undefined}).bank,'ABSENT');
assert.equal(run(payload,'2026-10-01','2026-10-15').ledger.cash,null);
const reversed=structuredClone(payload);
reversed.receivablesLedger.events.push({caseId:row.caseId,id:'rv',type:'REVERSAL',targetId:'a',
 sourceRef:'SYNTH-RV',reviewRef:'SYNTH-REVIEW',date:asOfDate,reason:'synthetic correction'});
const before=run(reversed,periodStart,'2026-10-30').ledger;
assert.equal(before.corrections,1);
assert.equal(before.closing.outstandingMinor,1550000);
assert.equal(run(reversed).ledger.closing.outstandingMinor,2450000);
assert.equal(run(reversed).ledger.cash.net,out.ledger.cash.net);
assert.equal(run(payload,periodStart,asOfDate,{...row,expiry:asOfDate}).documents,'RECONCILED');
console.log('Synthetic C11 calendar split, ledger parity, allocation, reversal, refund, bank and isolation checks passed');
