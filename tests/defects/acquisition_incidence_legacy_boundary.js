'use strict';
const assert=require('node:assert/strict');
const {calculateInvestmentCase,STUDY_TYPE}=require('../../src/engines');
const {validateEngineInputs}=require('../../src/validation/numeric-safety');
let checks=0;
const legacyFields={
 rettRate:.05,rettAmount:7000000,rettStatutoryLiableParty:'SELLER',rettEconomicBearer:'SELLER',
 rettBuyerShare:0,rettIncludedInAcquisitionBasis:false,brokerageRate:.025,
 brokerageAmount:3500000,brokeragePayer:'SELLER',brokerageBuyerShare:0,
 brokerageIncludedInAcquisitionBasis:false
};
for(const [id,studyType] of [['RE-GOLD-002-U',STUDY_TYPE.EXISTING_BUILDING],['RE-GOLD-001-U',STUDY_TYPE.LAND_DEVELOPMENT]]){
 const inputs=require('../characterization/fixtures/'+id+'.json').input_set;
 const run=i=>calculateInvestmentCase({studyType,inputs:i,leverageEnabled:false,assumptionModelVersion:'LEGACY'});
 const baseline=run(inputs);
 assert.ok(Number.isFinite(baseline.npv));checks++;
 for(const [field,value] of Object.entries(legacyFields)){
  const invalid={...inputs,[field]:value};
  const expected=e=>e.code==='ACQUISITION_INCIDENCE_MIGRATION_REQUIRED'&&e.field===field;
  assert.throws(()=>validateEngineInputs(invalid,{studyType}),expected);checks++;
  assert.throws(()=>run(invalid),expected);checks++;
 }
 for(const value of [null,undefined,'UNKNOWN','SHARED']){
  assert.throws(()=>run({...inputs,rettEconomicBearer:value}),{code:'ACQUISITION_INCIDENCE_MIGRATION_REQUIRED'});checks++;
 }
 const noBuyerCosts=studyType===STUDY_TYPE.EXISTING_BUILDING
  ? {...inputs,transferFeeRate:0,commissionRate:0}
  : {...inputs,landTransferFeeRate:0,landCommissionRate:0};
 const explicit=run(noBuyerCosts);
 const key=studyType===STUDY_TYPE.EXISTING_BUILDING?'totalPurchaseCost':'totalLandAcquisitionCost';
 const tax=studyType===STUDY_TYPE.EXISTING_BUILDING?baseline.transferFeeAmount:baseline.landTransferFee;
 const brokerage=studyType===STUDY_TYPE.EXISTING_BUILDING?baseline.commissionAmount:baseline.landCommission;
 assert.ok(Math.abs(baseline[key]-explicit[key]-tax-brokerage)<.01);checks++;
 assert.deepEqual(run(inputs),baseline);checks++;
}
console.log('ACQUISITION_INCIDENCE_LEGACY_BOUNDARY=PASS checks='+checks+' migrationImplemented=false legalAuthority=false');
