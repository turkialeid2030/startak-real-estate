'use strict';
const t=require('./synthetic-income-asset');
const {activeLeases}=require('../../src/components/lease-review-control');
const {binding}=require('../../src/income/lease-period-review');
const {reconcileLeaseIncomeEvidence}=require('../../src/market/lease-income-evidence');
function incomeFixture(){
 const {caseId,propertyRef,asOfDate,rentRollSnapshot}=t;
 const leaseId='L3',periodStart='2025-11-01',periodEndExclusive='2026-11-01';
 const lease=t.makeLease(leaseId,'B',300,300000,'2027-10-31',{
  baseAnnualRentSar:240000,
  escalation:{type:'STEP_SCHEDULE',evidenceRef:'STEP',schedule:[{effectiveAt:'2026-01-01',annualRentSar:300000,evidenceRef:'INC'}]},
  incentives:[{type:'RENT_FREE',months:1,evidenceRef:'FREE'}],
  breakOptions:[{optionDate:'2027-04-01',noticeDays:30,evidenceRef:'BREAK-1'}],
  renewalOptions:[{optionDate:'2027-10-31',noticeDays:60,evidenceRef:'RENEW-1'}]});
 const leaseRecords=[...t.leaseRecords.slice(0,2),lease];
 const incomeEvidencePacket=reconcileLeaseIncomeEvidence({caseId,propertyRef,asOfDate,rentRollSnapshot,leaseRecords});
 const input=t.args({leaseRecords,incomeEvidencePacket});
 const row=activeLeases(JSON.stringify(input),t.evaluate(input)).find(r=>r.leaseId===leaseId);
 const identity=binding(row,asOfDate);
 const event=(type,id,data)=>({type,id,caseId,date:asOfDate,amountMinor:26500000,
  sourceRef:'SYNTH-'+id,reviewRef:'REVIEW-'+id,...data});
 const ledger={...identity,receivablesLedger:{caseId,schemaVersion:1,events:[
  event('CHARGE','c',{leaseId,periodStart,periodEndExclusive,dueDate:asOfDate,reference:'SYNTH-C'}),
  event('RECEIPT','r',{leaseId,reference:'SYNTH-R'}),
  event('ALLOCATION','a',{receiptId:'r',chargeId:'c'})
 ]},bankRentStatement:{caseId,schemaVersion:1,currency:'SAR',periodStart,periodEndExclusive,
  sourceRef:'SYNTH-STMT',reviewRef:'REVIEW-STMT',accountRef:'SYNTH-ACCOUNT',
  entries:[{id:'e',reference:'SYNTH-ENTRY',date:asOfDate,direction:'CREDIT',amountMinor:26500000,ledgerEventId:'r'}],
  balances:{openingMinor:0,closingMinor:26500000}}};
 const extra={...identity,termsReview:{
  rentFree:[{evidenceRef:'FREE',start:'2025-12-01',dateSourceRef:'SYNTH-DATE'}],
  renewalScenario:{evidenceRef:'RENEW-1',months:12,annualRentSar:330000,quoteRef:'SYNTH-QUOTE'}},
  incomeReview:{periodStart,periodEndExclusive,netReceivedMinor:26500000,expenseMinor:4500000,reserveMinor:1500000,
   expenseRef:'SYNTH-EXPENSE',reviewRef:'SYNTH-REVIEW',
   stabilization:{asOfDate,effectiveRentMinor:30000000,cashAdjustmentMinor:3500000,basis:'AFTER_RESERVE',capRateBps:800,
    incomeRef:'SYNTH-STABLE',rateRef:'SYNTH-RATE'}}};
 return {input,row,asOfDate,periodStart,ledger,extra};
}
module.exports={incomeFixture};
