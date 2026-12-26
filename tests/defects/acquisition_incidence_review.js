'use strict';
const assert=require('node:assert/strict');
const {prepareAcquisitionIncidenceReview:prepare}=require('../../src/migrations/acquisition-incidence-review');
const {calculateInvestmentCase,STUDY_TYPE}=require('../../src/engines');
const {provenanceForInputs,validateInputProvenance}=require('../../src/app/input-provenance');
const evidence={sourceReference:'synthetic documented allocation',sourceDate:'2026-11-30',documentDigestSha256:'a'.repeat(64),location:'synthetic',reviewerRef:'synthetic-reviewer'};
const ctx={evidenceByCost:{rett:evidence,brokerage:evidence},asOf:'2026-12-04',recordedAt:'2026-12-04T12:00:00Z'};
let checks=0;
const ok=(v,label)=>{assert.ok(v,label);checks++};
const eq=(a,b)=>{assert.deepEqual(a,b);checks++};
for(const mode of ['building','land']){
 const fixture=require('../characterization/fixtures/'+(mode==='building'?'RE-GOLD-002-U':'RE-GOLD-001-U')+'.json');
 const st=mode==='building'?STUDY_TYPE.EXISTING_BUILDING:STUDY_TYPE.LAND_DEVELOPMENT;
 const tax=mode==='building'?'transferFeeRate':'landTransferFeeRate',broker=mode==='building'?'commissionRate':'landCommissionRate';
 const record={id:'synthetic',name:'synthetic',mode,savedAt:'2026-12-04T12:00:00Z',inputs:{...fixture.input_set,...(mode==='building'?{exitTransferFeeRate:.05}:{}),rettRate:.05,rettEconomicBearer:'SELLER',brokerageRate:.025,brokeragePayer:'SHARED',brokerageBuyerShare:.4}};
 const original=JSON.stringify(record),r=prepare({...ctx,record});
 if(mode==='land'){
  const {landLength,landWidth,landPricePerSqm}=record.inputs;
  const price=landLength*landWidth*landPricePerSqm;
  const proposal=landMarketValue=>prepare({...ctx,record:{...record,inputs:{...record.inputs,landMarketValue}}});
  for(const v of [null,0,price-.01,price+.01,price/2]){
   assert.throws(()=>proposal(v),{code:'INCIDENCE_LAND_BASIS_CONFLICT'});checks++;
  }
  eq(proposal(price).allocations,r.allocations);
  eq(proposal(price+.001).allocations,r.allocations);
  eq(JSON.stringify(record),original);
 }
 for(const recordedAt of ['2027-02-29T00:00:00Z','2026-12-04T12:00:00','2026-12-04T00:10:00+03:00','2026-12-04T12:00:00+14:30']){
  assert.throws(()=>prepare({...ctx,record,recordedAt}),{code:'INCIDENCE_REVIEW_DATE_INVALID'});checks++;
 }
 eq(prepare({...ctx,record,recordedAt:'2026-12-04T03:00:00+03:00'}).status,'REVIEW_REQUIRED');
 eq(prepare({...ctx,record,recordedAt:'2028-02-29T00:00:00Z'}).status,'REVIEW_REQUIRED');
 assert.throws(()=>prepare({...ctx,record,evidenceByCost:{rett:{...evidence,documentDigestSha256:['a'.repeat(64)]},brokerage:evidence}}),{code:'INCIDENCE_EVIDENCE_REQUIRED'});checks++;
 for(const field of ['documentDigestSha256','valueFingerprintSha256','recordedAt']){
  const provenance=structuredClone(r.proposedRecord.inputProvenance);
  const entry=provenance.entries[tax];
  entry[field]=field==='recordedAt'?'2027-02-29T12:00:00Z':[entry[field]];
  assert.throws(()=>validateInputProvenance(provenance),{code:'INVALID_INPUT_PROVENANCE'});checks++;
 }
 eq(JSON.stringify(record),original);eq(r.status,'REVIEW_REQUIRED');eq(r.proposedRecord.inputs[tax],0);ok(Math.abs(r.proposedRecord.inputs[broker]-.01)<1e-12);
 eq(r.proposedRecord.id,record.id);ok(!r.transactionAuthorized&&!r.legalAuthorityVerified&&!r.automaticallyPersisted&&!r.sourceVerifiedIndependently);
 const run=i=>calculateInvestmentCase({studyType:st,inputs:i,leverageEnabled:false,assumptionModelVersion:'LEGACY'});
 const result=run(r.proposedRecord.inputs),expected=run({...fixture.input_set,...(mode==='building'?{exitTransferFeeRate:.05}:{}),[tax]:0,[broker]:.025*.4});
 eq(result,expected);
 if(mode==='building'){
  eq(result.exitTransactionCostRate,.05);
  const missing={...record,inputs:{...record.inputs}};delete missing.inputs.exitTransferFeeRate;
  assert.throws(()=>prepare({...ctx,record:missing}),{code:'INCIDENCE_EXPLICIT_EXIT_RATE_REQUIRED'});checks++;
  const zero=prepare({...ctx,record:{...record,inputs:{...record.inputs,exitTransferFeeRate:0}}});
  eq(run(zero.proposedRecord.inputs).exitTransactionCostRate,0);
 }
 // Fixed historical monetary liability cannot be silently converted to
 // a variable rate. Preserve zero buyer cost and explicit proportional rates.
 const amountOnly={...record,inputs:{...record.inputs,brokerageAmount:10000}};
 delete amountOnly.inputs.brokerageRate;
 assert.throws(()=>prepare({...ctx,record:amountOnly}),{code:'INCIDENCE_FIXED_BUYER_COST_REQUIRES_REVIEW'});checks++;
 const sellerOnly=prepare({...ctx,record:{...amountOnly,inputs:{...amountOnly.inputs,brokeragePayer:'SELLER',brokerageBuyerShare:0}}});
 eq(sellerOnly.proposedRecord.inputs[broker],0);
 const zeroAmount=prepare({...ctx,record:{...amountOnly,inputs:{...amountOnly.inputs,brokerageAmount:0}}});
 eq(zeroAmount.proposedRecord.inputs[broker],0);
 const price=mode==='building'?record.inputs.buildingPrice:record.inputs.landLength*record.inputs.landWidth*record.inputs.landPricePerSqm;
 const rounded=prepare({...ctx,record:{...record,inputs:{...record.inputs,brokerageAmount:price*.025+.005}}});
 eq(rounded.proposedRecord.inputs[broker],.025*.4);
 eq(run(rounded.proposedRecord.inputs),result);
 const fixedTax={...record,inputs:{...record.inputs,rettAmount:10000,rettEconomicBearer:'BUYER'}};
 delete fixedTax.inputs.rettRate;
 assert.throws(()=>prepare({...ctx,record:fixedTax}),{code:'INCIDENCE_FIXED_BUYER_COST_REQUIRES_REVIEW'});checks++;
 const sellerTax=prepare({...ctx,record:{...fixedTax,inputs:{...fixedTax.inputs,rettEconomicBearer:'SELLER'}}});
 eq(sellerTax.proposedRecord.inputs[tax],0);
 for(const field of ['documentDigestSha256','valueFingerprintSha256','recordedAt']){
  const provenance=structuredClone(r.proposedRecord.inputProvenance);
  const entry=provenance.entries[tax];
  entry[field]=field==='recordedAt'?'2027-02-29T12:00:00Z':[entry[field]];
  assert.throws(()=>validateInputProvenance(provenance),{code:'INVALID_INPUT_PROVENANCE'});checks++;
 }
 eq(JSON.stringify(record),original);
 const restored=JSON.parse(JSON.stringify(r.proposedRecord));
 eq(run(restored.inputs),result);
 for(const f of [tax,broker]){const p=provenanceForInputs(mode,restored.inputs,restored.inputProvenance)[f];eq(p.status,'USER_SUPPLIED_UNVERIFIED');eq(p.authorityVerified,false);}
 for(const [patch,code] of [
  [{rettEconomicBearer:'UNKNOWN'},'INCIDENCE_BEARER_UNRESOLVED'],
  [{rettEconomicBearer:'SHARED'},'INCIDENCE_BEARER_UNRESOLVED'],
  [{rettAmount:1},'INCIDENCE_RATE_AMOUNT_CONFLICT'],
  [{rettBuyerShare:1},'INCIDENCE_SHARE_CONFLICT'],
  [{brokerageBuyerShare:1.01},'INCIDENCE_BEARER_UNRESOLVED'],
  [{brokerageIncludedInAcquisitionBasis:false},'INCIDENCE_EXCLUDED_BUYER_COST_UNRESOLVED'],
  [{rettRate:'0.05'},'INCIDENCE_AMOUNT_OR_RATE_REQUIRED'],
  [{rettIncludedInAcquisitionBasis:'false'},'INCIDENCE_INCLUSION_INVALID']
 ]){assert.throws(()=>prepare({...ctx,record:{...record,inputs:{...record.inputs,...patch}}}),{code});checks++;}
 assert.throws(()=>prepare({...ctx,record,evidenceByCost:{rett:{...evidence,sourceDate:'2027-01-01'},brokerage:evidence}}),{code:'INCIDENCE_EVIDENCE_DATE_INVALID'});checks++;
 assert.throws(()=>prepare({...ctx,record,evidenceByCost:{rett:{...evidence,documentDigestSha256:'bad'},brokerage:evidence}}),{code:'INCIDENCE_EVIDENCE_REQUIRED'});checks++;
}
console.log('ACQUISITION_INCIDENCE_REVIEW=PASS checks='+checks+' automaticMigration=false legalAuthority=false');
