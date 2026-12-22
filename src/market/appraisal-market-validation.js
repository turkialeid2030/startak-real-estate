'use strict';
// Strict historical holdout evaluation. No synthetic valuation report is a market sale label.
// Needs licensed transactions and independent verification OUTSIDE this library.
const {errorAt,summarize,segments,propertyKey}=require('./paired-errors');
const VERSION='STARTAK_INDEPENDENT_MARKET_HOLDOUT_V1';
const positive=n=>typeof n==='number'&&Number.isFinite(n)&&n>0&&n<=1e13;
const date=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&
 Number.isFinite(Date.parse(s+'T00:00:00Z'))&&new Date(s+'T00:00:00Z').toISOString().slice(0,10)===s;
const code=s=>typeof s==='string'&&s.trim().length>=2&&s.length<=120;
// Pure error arithmetic. The caller must distinguish synthetic mathematical labels
// from real transactions; this helper does NOT confer source authenticity.
function calculateResearchErrorMetrics(rows){
 if(!Array.isArray(rows)||rows.length===0)return null;
 if(rows.some(r=>!positive(r?.predictedValueSar)||!positive(r?.executedPriceSar)))
  throw Error('HOLDOUT_METRIC_VALUES_INVALID');
 return summarize(rows.map((r,i)=>errorAt(r.predictedValueSar,r.executedPriceSar,i)));
}
function validateIndependentHoldout({observations=[],trainingPropertyRefs=[],minimum=30}={}){
 const errors=[],valid=[],caseErrors=[],seen=new Set();
 if(!Array.isArray(observations)||observations.length>10000||!Array.isArray(trainingPropertyRefs)||trainingPropertyRefs.length>100000||
  trainingPropertyRefs.some(v=>typeof v!=='string'||!propertyKey(v))||
  !Number.isInteger(minimum)||minimum<30||minimum>10000)
   return {version:VERSION,status:'HOLD_INPUT_CONTRACT',errors:['INVALID_SAMPLE_OR_MINIMUM'],
    publishableAccuracyClaim:false,independentSourceVerificationPerformed:false,metrics:null};
 const training=new Set(trainingPropertyRefs.map(propertyKey));
 for(let i=0;i<observations.length;i++){
  const r=observations[i],reasons=[];
  if(!r||typeof r!=='object'||Array.isArray(r)){errors.push({row:i,reason:'MALFORMED'});continue;}
  if(!code(r.propertyRef)||!code(r.assetType)||!code(r.city)||!code(r.district))reasons.push('PROPERTY_AND_SEGMENT_REQUIRED');
  if(!positive(r.predictedValueSar)||!positive(r.executedPriceSar))reasons.push('VALUES_INVALID');
  if(!date(r.predictedAsOf)||!date(r.executionDate)||r.predictedAsOf>=r.executionDate)reasons.push('TIME_LEAKAGE_OR_INVALID_DATES');
  if(training.has(propertyKey(r.propertyRef)))reasons.push('PROPERTY_LEAKAGE_TRAIN_TO_HOLDOUT');
  if(r.executedTransactionConfirmed!==true||r.independentlyVerified!==true||
     r.reuseRightsVerified!==true||r.observationSourceType!=='EXECUTED_REAL_ESTATE_TRANSACTION')
    reasons.push('TRANSACTION_OR_SOURCE_RIGHTS_UNVERIFIED');
  const key=propertyKey(r.propertyRef);
  if(seen.has(key))reasons.push('DUPLICATE_PROPERTY_TRANSACTION');

  if(reasons.length){errors.push({row:i,reason:reasons.join('|')});continue;}
  seen.add(key);
  valid.push(r);caseErrors.push(errorAt(r.predictedValueSar,r.executedPriceSar,i));
 }
 const metric=calculateResearchErrorMetrics;
 const groups=Object.create(null);
 for(const r of valid){
  const k=[r.assetType,r.city].map(x=>x.replaceAll('%','%25').replaceAll('|','%7C')).join('|');
  (groups[k]??=[]).push(r);
 }
 const bySectorAndCity=Object.fromEntries(Object.entries(groups).map(([k,v])=>[k,{
  ...metric(v),sufficientCoverage:v.length>=minimum}]));
 const slices=segments(valid,caseErrors,minimum);
 const qualified=valid.length>=minimum&&errors.length===0;
 return {version:VERSION,status:qualified?'RESEARCH_HOLDOUT_CALCULATED_NOT_CERTIFIED':
   'HOLD_INSUFFICIENT_OR_UNVERIFIED_MARKET_EVIDENCE',
  validObservations:valid.length,rejectedObservations:errors.length,errors,
  coverage:{distinctProperties:seen.size,targetProperties:100,
   targetReached:qualified&&seen.size>=100,trainingInventoryProvided:training.size>0,
   allSegmentsSufficient:qualified&&slices.every(x=>x.sufficientCoverage)},
  caseErrors,segments:slices,overall:summarize(caseErrors),bySectorAndCity,minimumPerSegment:minimum,
  publishableAccuracyClaim:false,independentSourceVerificationPerformed:false,
  certifiedAppraisalAccuracy:false,trainedFromClientReports:false,
  externalReviewAndLegalDataRightsRequired:true};
}
module.exports={VERSION,calculateResearchErrorMetrics,validateIndependentHoldout};
