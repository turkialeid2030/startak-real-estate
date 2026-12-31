'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {calculateResearchErrorMetrics:measure,validateIndependentHoldout:sales}=require('../../src/market/appraisal-market-validation');
const {evaluateContractHoldout:rents}=require('../../src/reporting/rental-contract-holdout');
const {evaluateChallengers:benchmark}=require('../../src/market/challenger-benchmark-research');
const row=i=>({propertyRef:'PROP-'+i,assetType:'OFFICE',city:'Riyadh',district:'District',rightType:'OWNERSHIP',
 predictedAsOf:'2026-02-01',executionDate:'2026-03-01',executedPriceSar:100,predictedValueSar:i?120:100,
 executedTransactionConfirmed:true,independentlyVerified:true,reuseRightsVerified:true,observationSourceType:'EXECUTED_REAL_ESTATE_TRANSACTION'});
test('median averages both middle observations and preserves signed misses',()=>{
 const m=measure([row(0),row(1)]);assert.equal(m.medianApePct,10);assert.equal(m.biasSar,10);
 assert.equal(m.within10Pct,50);assert.equal(m.outside10Count,1);
 const b=measure([0.27,0.33,0.34].map(predictedValueSar=>({predictedValueSar,executedPriceSar:0.30})));
 assert.equal(b.within10Count,2);assert.equal(b.medianApePct,10);
});
test('reject same-day predictions, repeated properties and normalized training overlap',()=>{
 const observations=[row(1),{...row(1),executionDate:'2026-04-02'}, {...row(2),executionDate:'2026-02-01'},row(3)];
 const r=sales({observations,trainingPropertyRefs:[' prop-3 ']});
 assert.equal(r.validObservations,1);assert.equal(r.rejectedObservations,3);
 assert.equal(r.caseErrors[0].row,0);assert.equal(r.publishableAccuracyClaim,false);
});
test('thin segments stay visible even at 100 properties',()=>{
 const r=sales({observations:Array.from({length:100},(_,i)=>({...row(i),city:i?'Riyadh':'Jeddah'}))});
 assert.equal(r.segments.length,2);assert.equal(r.coverage.allSegmentsSufficient,false);
 assert.equal(r.coverage.distinctProperties,100);assert.equal(r.overall.outside10Count,99);
 assert.equal(r.caseErrors[99].signedErrorSar,20);assert.equal(r.certifiedAppraisalAccuracy,false);
});
test('rental applies the same ten percent target while preserving twenty percent diagnostics',()=>{
 const rows=[90,121].map((predicted,i)=>({contractRef:'C'+i,propertyRef:'P'+i,sourceRef:'S',predictionRef:'R'+i,kind:'OFFICE',predictedAt:'2026-01-01',executedAt:'2026-02-01',status:'EXECUTED',measure:'ANNUAL_PROPERTY_RENT_EX_VAT_SAR',actual:100,predicted}));
 const args={modelRef:'demo',trainingCutoff:'2025-12-31',asOf:'2026-03-01',trainingPropertyRefs:['X'],rows};
 const r=rents(args);assert.equal(r.overall.medianApePct,15.5);assert.equal(r.overall.within10Pct,50);
 assert.equal(r.overall.within20Pct,50);assert.equal(r.caseErrors[0].signedErrorSar,-10);
 assert.equal(r.propertyAvmQualified,false);assert.equal(r.segments[0].sufficientCoverage,false);
 assert.throws(()=>rents({...args,trainingPropertyRefs:[' p0 ']}),/LEAKAGE/);
 assert.throws(()=>rents({...args,trainingPropertyRefs:['P٠']}),/LEAKAGE/);
});
test('model comparison must hold on malformed inputs and return misses by anonymous case index',()=>{
 const observations=Array.from({length:30},(_,i)=>['STARTAK','GREM_AI'].map(modelId=>({...row(i),modelId}))).flat();
 const r=benchmark({observations});
 assert.equal(r.metricsByModel.STARTAK.caseErrors.length,30);assert.equal(r.metricsByModel.STARTAK.outside10Count,29);
 assert.ok(!JSON.stringify(r.metricsByModel).includes('PROP-'));
 for(const bad of [null,{...observations[0],predictedValueSar:1e14},{...observations[0],predictedAsOf:'2026-03-01'}]){
  assert.match(benchmark({observations:[bad,...observations.slice(1)]}).status,/^HOLD/);
 }
});
test('holdout separates training inventory, numeric aliases, rights and target coverage',()=>{
 const observations=Array.from({length:100},(_,i)=>row(i));
 const sample=sales({observations});
 assert.equal(sample.coverage.trainingInventoryProvided,false);
 assert.equal(sample.coverage.targetReached,true);
 for(const alias of ['PROP-١','PROP-۱','ＰＲＯＰ-１']){
  const r=sales({observations,trainingPropertyRefs:[alias]});
  assert.equal(r.coverage.trainingInventoryProvided,true);
  assert.equal(r.coverage.targetReached,false);
  assert.equal(r.validObservations,99);
  assert.match(r.errors[0].reason,/LEAKAGE/);
 }
 assert.equal(sales({observations,trainingPropertyRefs:[null]}).status,'HOLD_INPUT_CONTRACT');
 const pairs=observations.flatMap(o=>['STARTAK','GREM_AI'].map(modelId=>({...o,modelId})));
 assert.match(benchmark({observations:pairs,trainingPropertyRefs:['PROP-١']}).status,/^HOLD/);
 pairs[0].rightType='LEASEHOLD';
 assert.ok(benchmark({observations:pairs}).reasons.some(r=>r.code==='PROPERTY_IDENTITY_DRIFT'));
});
