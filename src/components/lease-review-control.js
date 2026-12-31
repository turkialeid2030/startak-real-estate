'use strict';
const {assessTenant,createTenantEvidenceFact}=require('../tenant-intelligence');
const {assertPlainJson}=require('../validation/plain-json-boundary');
const {MAX_BYTES}=require('../income/local-income-asset-review');
const check=value=>{if(!value)throw Error('LEASE_INPUT_HELD');};

// Only resolve individual contracts from the exact, already reconciled C11 review.
// Aggregate tenant income must never become a single lease's instalment basis.
function activeLeases(text,result){
 try{
  check(result?.status==='READY_FOR_PROFESSIONAL_INCOME_ASSET_REVIEW'&&typeof text==='string'&&text.length<=MAX_BYTES);
  const {leaseRecords}=JSON.parse(text);
  const keyed=new Map(leaseRecords.map(row=>[row.leaseId,row]));
  check(keyed.size===leaseRecords.length);
  return result.tenants.flatMap(t=>t.leaseIds.map(id=>{
   const r=keyed.get(id);
   check(r&&r.tenantRef===t.tenantRef&&t.leaseEvidenceHashes.includes(r.leaseEvidenceHashSha256));
   return {leaseId:id,unitRef:r.unitRef,areaSqm:r.areaSqm,tenantId:r.tenantRef,propertyRef:r.propertyRef,caseId:r.caseId,
    leaseEvidenceHashSha256:r.leaseEvidenceHashSha256,
    terms:{baseAnnualRentSar:r.baseAnnualRentSar,sourceRef:r.sourceRef,escalation:r.escalation,
     breakOptions:r.breakOptions,renewalOptions:r.renewalOptions,incentives:r.incentives,recoveries:r.recoveries},
    fixedRent:r.escalation?.type==='NONE'&&r.incentives?.length===0&&r.breakOptions?.length===0&&
     r.recoveries?.type==='NONE'&&r.baseAnnualRentSar===r.contractedAnnualRentSarAsOfDate,
    annualRent:r.contractedAnnualRentSarAsOfDate,start:r.startDate.slice(0,10),expiry:r.expiryDate.slice(0,10)};
  }));
 }catch{return [];}
}
const allowed=['caseId','propertyRef','tenantId','leaseId','annualRevenue','tenantClass','facts','openingSettlement',
 'paymentPlan','reportedFixedSAR','unresolvedVariableBasis','reportedPoints','itemPoints'];
function reviewSelectedLease(row,asOf,inputs){
 check(row&&typeof inputs.evidence==='string'&&inputs.evidence.length<=131072);
 const data=inputs.evidence.trim()?assertPlainJson(JSON.parse(inputs.evidence),{maxDepth:10,maxNodes:16000}):null;
 if(data!==null||inputs.evidence.trim()){
  check(data&&Object.keys(data).every(k=>allowed.includes(k)));
  check(['caseId','propertyRef','tenantId','leaseId'].every(k=>data[k]===row[k]));
  check(Array.isArray(data.facts)&&data.facts.length<=200);
  if(data.paymentPlan!==undefined){
   check(data.paymentPlan.start===row.start&&Array.isArray(data.paymentPlan.rows)&&
    data.paymentPlan.rows.every(r=>r.due<=row.expiry));
  }
 }
 const integer=k=>{const v=inputs[k];check(typeof v==='string'&&/^\d+$/.test(v));return Number(v);};
 const discount=inputs.discount;
 check(discount===''||(/^\d+(\.\d+)?$/.test(discount)&&data?.paymentPlan));
 return assessTenant({tenantId:row.tenantId,annualRent:row.annualRent,tenantClass:data?.tenantClass,
  annualRevenue:data?.annualRevenue,facts:(data?.facts??[]).map(createTenantEvidenceFact),
  lease:{profile:'REFERENCE_V3',leaseId:row.leaseId,asOf,years:integer('years'),graceYears:integer('grace'),
   stepSAR:integer('step'),stepEveryYears:integer('interval'),discountRate:discount===''?null:Number(discount)/100,
   limits:inputs.cap||inputs.term?{maxTotalSAR:integer('cap'),maxYears:integer('term')}:null,
   paymentPlan:data?.paymentPlan,reportedFixedSAR:data?.reportedFixedSAR,unresolvedVariableBasis:data?.unresolvedVariableBasis,
   openingSettlement:data?.openingSettlement,reportedPoints:data?.reportedPoints,itemPoints:data?.itemPoints}});
}
module.exports={activeLeases,reviewSelectedLease};
