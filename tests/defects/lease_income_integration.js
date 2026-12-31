'use strict';
const assert=require('node:assert/strict');
const {incomeFixture}=require('../fixtures/synthetic-lease-income');
const {reviewLeasePeriod}=require('../../src/income/lease-period-review');
const source=incomeFixture();
function run(change=()=>{}){
 const f=structuredClone(source);change(f,f.row.terms,f.extra.termsReview,f.extra.incomeReview);
 return reviewLeasePeriod(f.row,f.asOfDate,f.periodStart,f.asOfDate,JSON.stringify(f.ledger),JSON.stringify(f.extra));
}
const result=run();
assert.equal(result.terms.optionsExercised,false);
assert.equal(result.transactionAuthorized,false);
assert.equal(result.financialEngineUpdated,false);
assert.deepEqual(result.terms.segments.map(s=>s.amountMinor),[2000000,0,25000000]);
assert.equal(result.accrualMinor,27000000);
assert.equal(result.terms.options[0].noticeBy,'2027-03-02');
assert.equal(result.terms.options[0].rentForgoneMinor,17500000);
assert.equal(result.terms.options[1].renewal.from,'2027-11-01');
assert.equal(result.terms.options[1].renewal.totalMinor,33000000);
assert.equal(result.income.period.before,22500000);
assert.equal(result.income.period.after,21000000);
assert.equal(result.income.period.cashAfterCosts,20500000);
assert.equal(result.income.indication.selectedNoi,24000000);
assert.equal(result.income.indication.valueMinor,300000000);
assert.equal(result.income.indication.certifiedValuationEstablished,false);
assert.equal(run((f,t,r,i)=>i.stabilization.basis='BEFORE_RESERVE').income.indication.valueMinor,318750000);
for(const change of [
 (f,t,r)=>r.rentFree=[],
 (f,t,r)=>r.rentFree[0].start='2025-02-29',
 (f,t,r)=>{t.incentives.push({...t.incentives[0],evidenceRef:'OTHER'});r.rentFree.push({...r.rentFree[0],evidenceRef:'OTHER'});},
 (f,t)=>t.escalation.schedule.push(t.escalation.schedule[0]),
 (f,t)=>t.escalation.schedule[0].annualRentSar++,
 (f,t)=>t.incentives[0].amountSar=100,
 (f,t)=>t.breakOptions[0].optionDate='2025-12-15',
 (f,t)=>t.recoveries.type='OTHER',
 f=>f.extra.leaseId='L1'
]){
 const x=run(change);assert.equal(x.accrualMinor,null);assert.equal(x.income.indication,null);
 assert.deepEqual(x.ledger,result.ledger);
}
const past=run((f,t,r)=>{t.breakOptions[0].optionDate='2025-12-15';r.unexercisedBreakRefs=['BREAK-1'];r.reviewRef='SYNTH-NOTICE';});
assert.equal(past.accrualMinor,result.accrualMinor);
assert.equal(past.terms.options[0].rentForgoneMinor,undefined);
const wrong=run((f,t,r)=>r.renewalScenario.evidenceRef='UNRELATED');
assert.equal(wrong.terms.renewalHeld,true);
assert.equal(wrong.accrualMinor,result.accrualMinor);
for(const e of [{type:'PERCENT',rate:0.25},{type:'FIXED_AMOUNT',amountSar:60000}]){
 const x=run((f,t)=>t.escalation={...e,intervalMonths:12,evidenceRef:'STEP'});
 assert.equal(x.accrualMinor,result.accrualMinor);
}
const anchor=run((f,t,r)=>{
 f.row.start='2025-12-31';f.periodStart=f.row.start;f.row.annualRent=300000;
 t.escalation={type:'FIXED_AMOUNT',amountSar:6000,intervalMonths:1,evidenceRef:'STEP'};
 t.incentives=[];r.rentFree=[];
});
assert.deepEqual(anchor.terms.segments.slice(1,4).map(s=>s.start),['2026-01-31','2026-02-28','2026-03-31']);
for(const change of [
 (f,t,r,i)=>i.stabilization.cashAdjustmentMinor--,
 (f,t,r,i)=>i.stabilization.rateRef='',
 (f,t,r,i)=>i.stabilization.asOfDate='2026-11-01',
 (f,t,r,i)=>i.stabilization.capRateBps=0,
 (f,t,r,i)=>i.stabilization.basis='UNSPECIFIED',
 (f,t,r,i)=>delete i.stabilization,
 (f,t,r,i)=>{i.periodStart=f.periodStart=f.ledger.bankRentStatement.periodStart='2026-01-01';},
 f=>f.ledger.receivablesLedger.events.pop()
]){
 const x=run(change);assert.ok(x.income.period);assert.equal(x.income.indication,null);
}
for(const change of [
 (f,t,r,i)=>i.netReceivedMinor++,
 (f,t,r,i)=>i.debtServiceMinor=1000,
 (f,t,r,i)=>i.reserveMinor=-1,
 (f,t,r,i)=>i.reviewRef=i.expenseRef,
 f=>delete f.ledger.bankRentStatement.balances,
 f=>f.ledger.bankRentStatement.entries[0].amountMinor++
]){
 const x=run(change);assert.equal(x.income.period,null);assert.equal(x.income.indication,null);
 assert.equal(x.accrualMinor,result.accrualMinor);
}
console.log('Synthetic lease changes, exemptions, notices, conditional NOI and capitalization checks passed');
