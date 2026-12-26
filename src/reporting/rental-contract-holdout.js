'use strict';
// Evaluation only: supplied holdout observations are not authenticated by this module.
const {errorAt,summarize,segments,propertyKey}=require('../market/paired-errors');
const {KINDS}=require('./saudi-rental-intelligence');
const day=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x;
const ref=x=>typeof x==='string'&&x.trim()&&x.length<=200&&!/[\x00-\x1f]/.test(x);
const amount=x=>typeof x==='number'&&Number.isFinite(x)&&x>0&&x<=1e12;
const round=x=>Math.round(x*100)/100;
function evaluateContractHoldout(x){
 if(!x||!ref(x.modelRef)||!day(x.trainingCutoff)||!day(x.asOf)||x.trainingCutoff>=x.asOf||!Array.isArray(x.trainingPropertyRefs)||!x.trainingPropertyRefs.length||x.trainingPropertyRefs.length>100000||x.trainingPropertyRefs.some(r=>!ref(r))||!Array.isArray(x.rows)||!x.rows.length||x.rows.length>10000)throw Error('HOLDOUT_SCOPE');
 const train=new Set(x.trainingPropertyRefs.map(propertyKey)),contracts=new Set(),properties=new Set(),groups=new Map();
 for(const r of x.rows){
  if(!r||!ref(r.contractRef)||!ref(r.propertyRef)||!ref(r.sourceRef)||!ref(r.predictionRef)||!KINDS.includes(r.kind)||!day(r.predictedAt)||!day(r.executedAt)||r.predictedAt<x.trainingCutoff||r.predictedAt>=r.executedAt||r.executedAt>x.asOf||r.status!=='EXECUTED'||r.measure!=='ANNUAL_PROPERTY_RENT_EX_VAT_SAR'||!amount(r.actual)||!amount(r.predicted))throw Error('HOLDOUT_ROW');
  if(train.has(propertyKey(r.propertyRef)))throw Error('HOLDOUT_TRAINING_LEAKAGE');
  if(contracts.has(propertyKey(r.contractRef))||properties.has(propertyKey(r.propertyRef)))throw Error('HOLDOUT_DUPLICATE');
  contracts.add(propertyKey(r.contractRef));properties.add(propertyKey(r.propertyRef));
  if(!groups.has(r.kind))groups.set(r.kind,[]);groups.get(r.kind).push(r);
 }
 const caseErrors=x.rows.map((r,i)=>errorAt(r.predicted,r.actual,i));
 const metrics=rows=>{
  const stats=summarize(rows.map((r,i)=>errorAt(r.predicted,r.actual,i)));
  return {...stats,n:rows.length,maeSar:round(stats.maeSar),biasSar:round(stats.biasSar),
   mapePct:round(stats.mapePct),within20Pct:round(stats.within20Pct)};
 };
 return {version:1,modelRef:x.modelRef,trainingCutoff:x.trainingCutoff,asOf:x.asOf,status:'DECLARED_HOLDOUT_DIAGNOSTIC_ONLY',caseErrors,segments:segments(x.rows,caseErrors,30),overall:metrics(x.rows),byKind:[...groups].map(([kind,rows])=>({kind,...metrics(rows)})),sourceAuthenticated:false,predictionTimestampIndependentlyVerified:false,independentReview:false,propertyAvmQualified:false,financialInputEligible:false};
}
module.exports={evaluateContractHoldout};
