'use strict';
// Only these native outcomes can enter a local narrative review. None grants authority.
const {createHash}=require('node:crypto');
const {review}=require('./specialist-review');
const {assertPlainJson}=require('../validation/plain-json-boundary');
const eligible=Object.freeze({
  valuation:'DIRECT_CAPITALIZATION_VALUE_INDICATION_READY',
  market:'QUALIFIED_FOR_PROFESSIONAL_SELECTION',
  investment:'INVESTMENT_FINANCING_METRICS_READY',
  development:'RESIDUAL_LAND_VALUE_INDICATION_READY',
  hbu:'HBU_CONCLUSION_RECORDED',
  planning:'READY_FOR_PROFESSIONAL_PLOT_REVIEW',
  auction:'READY_FOR_PROFESSIONAL_AUCTION_REVIEW',
  title:'CANDIDATE_FOR_INDEPENDENT_REVIEW',
  contracts:'READY_FOR_PROFESSIONAL_RENTAL_REGULATION_REVIEW',
  income:'READY_FOR_PROFESSIONAL_INCOME_ASSET_REVIEW',
  portfolio:'READY_FOR_IC_EVIDENCE_ASSEMBLY',
  financing:'READY_FOR_PROFESSIONAL_FINANCING_REVIEW',
  risk:'QUALIFIED',
  geo:'READY_FOR_PROFESSIONAL_URBAN_GROWTH_ACCESSIBILITY_REVIEW',
  audit:'READY_FOR_OFFICIAL_STANDARDS_REVIEW',
  report:'READY_FOR_REPORT_DRAFT',
});

function hash(value){
  assertPlainJson(value);
  const json=JSON.stringify(value,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)
    ?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);
  return createHash('sha256').update(json).digest('hex');
}

function nativeBinding(scope,context){
  const {tenantId,caseId,projectId,propertyRef,specialistId,contextVersionId,asOf}=scope;
  const {nativePacket,query,dossier,decisionQuality,financialModelStatus}=context;
  if(![tenantId,caseId,projectId,propertyRef,specialistId,contextVersionId,asOf,query].every(
    v=>typeof v==='string'&&v.trim().length>0)||financialModelStatus!=='VALID'||
    ![dossier,decisionQuality].every(r=>r.caseId===caseId&&r.projectId===projectId)||
    dossier.dossierStatus!=='READY_ANALYTICAL_CASE'||decisionQuality.status!=='READY_FOR_HUMAN_REVIEW')
    throw Error('NATIVE_CONTEXT_REQUIRED');
  // The portfolio engine otherwise uses the wall clock to create its snapshot.
  if(specialistId==='portfolio'&&!nativePacket.createdAt)throw Error('PORTFOLIO_TIMESTAMP_REQUIRED');
  const {engine,result,state,nativeStatus}=review(specialistId,nativePacket);
  if(state!=='ENGINE_RETURNED'||nativeStatus!==eligible[specialistId]||
    result.blockers?.length||result.blockingCodes?.length)throw Error('NATIVE_ENGINE_HELD');

  // Some calculators have no intrinsic property identity. Bind their input
  // to the host's authorized context and never infer a new property from it.
  const subject=specialistId==='audit'?nativePacket.report:
    specialistId==='geo'?nativePacket.reviewPolicy:result;
  if(specialistId==='portfolio'){
    if(subject.portfolioId!==propertyRef)throw Error('PORTFOLIO_SCOPE_MISMATCH');
  }else if(specialistId!=='risk'){
    if(subject.caseId!==caseId||(specialistId!=='market'&&
      (specialistId==='title'?subject.propertyId:subject.propertyRef)!==propertyRef))
      throw Error('NATIVE_SCOPE_MISMATCH');
  }
  return hash({schema:'STARTAK_LOCAL_NATIVE_REVIEW_V1',tenantId,caseId,projectId,propertyRef,
    specialistId,contextVersionId,asOf,engine,query,dossier,decisionQuality,financialModelStatus,
    nativePacket,result});
}
module.exports={nativeBinding};
