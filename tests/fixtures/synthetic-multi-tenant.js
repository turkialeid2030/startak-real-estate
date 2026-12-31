'use strict';
const defaultAsset=require('./synthetic-income-asset');
const {activeLeases}=require('../../src/components/lease-review-control');
const {propertyTemplate}=require('../../src/income/multi-tenant-review');
function multiFixture(t=defaultAsset){
 const {asOfDate,caseId}=t,input=t.args(),result=t.evaluate(input);
 const rows=activeLeases(JSON.stringify(input),result);
 const payload=propertyTemplate(rows,result,asOfDate);
 const periodStart='2025-11-01',periodEndExclusive='2026-11-01';
 Object.assign(payload,{periodStart,sourceRef:'SYNTHETIC-REGISTER',reviewRef:'REVIEW-REGISTER'});
 payload.costs=[{kind:'OPERATING',leaseId:null,amountMinor:10000001,ref:'SHARED'},
  {kind:'OPERATING',leaseId:'L1',amountMinor:5000000,ref:'DIRECT-L1'},
  {kind:'RESERVE',leaseId:null,amountMinor:5000000,ref:'RESERVE'}];
 const events=payload.receivablesLedger.events,entries=payload.bankRentStatement.entries;
 let closingMinor=0;
 for(const {leaseId,annualRent} of rows){
  const received=annualRent*100-(leaseId==='L2'?1000000:0);
  const event=(type,id,amountMinor,fields)=>({id,caseId,type,date:asOfDate,amountMinor,
   sourceRef:'SYNTH-'+id,reviewRef:'REVIEW-'+id,...fields});
  events.push(event('CHARGE','C'+leaseId,annualRent*100,{leaseId,periodStart,periodEndExclusive,dueDate:'2026-10-01',reference:'C-'+leaseId}),
   event('RECEIPT','R'+leaseId,received,{leaseId,reference:'R-'+leaseId}),
   event('ALLOCATION','A'+leaseId,received,{chargeId:'C'+leaseId,receiptId:'R'+leaseId}));
  entries.push({id:'B'+leaseId,reference:'SYNTH-BANK-'+leaseId,direction:'CREDIT',amountMinor:received,date:asOfDate,ledgerEventId:'R'+leaseId});
  closingMinor+=received;
 }
 Object.assign(payload.bankRentStatement,{periodStart,accountRef:t===defaultAsset?'TEST':t.propertyRef,sourceRef:'SYNTH-BANK',reviewRef:'REVIEW-BANK',balances:{openingMinor:0,closingMinor}});
 const year={marketRentPerSqmMinor:100000,vacancyBps:1000,collectionLossBps:500,operatingMinor:15000000,reserveMinor:5000000,capexMinor:2000000};
 const potential={potentialMinor:100000000,vacancyBps:1000,collectionLossBps:500,operatingMinor:15000000,reserveMinor:5000000};
 payload.forecast={asOfDate,marketRef:'SYNTH-MARKET',reviewRef:'REVIEW-FORECAST',contractBasis:'THROUGH_EXPIRY_NO_RENEWAL',
  discountBps:1000,targetBps:1200,capBps:800,exitBps:850,saleCostBps:200,buyCostBps:500,fixedBuyMinor:1000000,
  offerMinor:700000000,vacancyShockBps:500,exitShockBps:100,
  years:[1,2,3].map(i=>({...year,sourceRef:'SYNTH-Y'+i})),
  stabilized:{...potential,sourceRef:'SYNTH-STABLE'},exit:{...potential,sourceRef:'SYNTH-EXIT'}};
 return {rows,result,asOfDate,payload,input};
}
module.exports={multiFixture};
