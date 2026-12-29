'use strict';
const fixture=require('./synthetic-income-asset');
const {activeLeases}=require('../../src/components/lease-review-control');
const {binding}=require('../../src/income/lease-period-review');
function periodFixture(){
 const {caseId,asOfDate}=fixture;
 const input=fixture.args(),row=activeLeases(JSON.stringify(input),fixture.evaluate(input))[2];
 const leaseId=row.leaseId,periodStart='2026-10-16',periodEndExclusive='2026-11-01';
 const event=(id,type,date,amountMinor,fields)=>({caseId,id,type,date,amountMinor,
  sourceRef:'SYNTH-DOC-'+id,reviewRef:'SYNTH-REVIEW-'+id,...fields});
 const events=[
  event('c','CHARGE','2026-10-01',2500000,{leaseId,reference:'C',periodStart:'2026-10-01',periodEndExclusive,dueDate:'2026-10-01'}),
  event('r','RECEIPT',periodStart,1200050,{leaseId,reference:'TX-12'}),
  event('a','ALLOCATION','2026-10-17',950000,{receiptId:'r',chargeId:'c'}),
  event('f','REFUND',asOfDate,100050,{receiptId:'r',reference:'F',reason:'fixture'}),
  event('k','CREDIT',asOfDate,50000,{chargeId:'c',reference:'K',reason:'fixture'})
 ];
 const entries=[events[1],events[3]].map(({id,date,amountMinor},i)=>({
  id:'SYNTH-B'+id,date,reference:'SYNTH-BANK-'+id,direction:i?'DEBIT':'CREDIT',amountMinor,ledgerEventId:id}));
 const bankRentStatement={caseId,schemaVersion:1,currency:'SAR',accountRef:'SYNTH-ACCOUNT',
  periodStart,periodEndExclusive,entries,sourceRef:'SYNTH-BANK',reviewRef:'SYNTH-REVIEW',
  balances:{openingMinor:500000,closingMinor:1600000}};
 return {row,asOfDate,periodStart,payload:{...binding(row,asOfDate),
  receivablesLedger:{schemaVersion:1,caseId,events},bankRentStatement}};
}
module.exports={periodFixture};
