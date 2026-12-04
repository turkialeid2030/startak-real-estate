'use strict';
const {createRentalRegulationCore}=require('./governed-rental-regulation-core');
const {createLeaseEvidenceCore}=require('../market/lease-income-evidence-core');
const {assertPlainJson}=require('../validation/plain-json-boundary');
const {strictCalendarDateMs}=require('../validation/strict-calendar-instant');
const MAX_BYTES=2*1024*1024;
const hold=code=>({status:'HOLD_LOCAL_RENTAL_REGULATION',blockers:[code],reviews:[],riskFlags:[],professionalRentalRegulationReviewReady:false,legalComplianceDetermined:false,legalApplicabilityDetermined:false,transactionAuthorized:false,approvalAuthorized:false,sourceAuthenticityIndependentlyVerified:false});
function stable(v){if(Array.isArray(v))return v.map(stable);if(!v||typeof v!=='object')return v;return Object.fromEntries(Object.keys(v).sort().map(k=>[k,stable(v[k])]));}
function payload(v,k){if(!v||typeof v!=='object'||Array.isArray(v))throw Error('invalid record');const x={...v};delete x[k];return JSON.stringify(stable(x));}
async function reviewLocalRentalRegulation({text,expectedCaseId,expectedPropertyRef,asOfDate}={}){
 try{
  if(typeof text!=='string'||new TextEncoder().encode(text).length>MAX_BYTES)return hold('C15_FILE_LIMIT');
  if(!globalThis.crypto?.subtle)return hold('C15_NATIVE_WEB_CRYPTO_REQUIRED');
  const x=JSON.parse(text);assertPlainJson(x,{maxNodes:500000});
  const p=x.incomeEvidencePacket,s=x.rentRollSnapshot,l=x.leaseRecords,r=x.regulationEvidence,q=x.proposals;
  if(typeof expectedCaseId!=='string'||!expectedCaseId.trim()||typeof expectedPropertyRef!=='string'||!expectedPropertyRef.trim()||typeof asOfDate!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(asOfDate)||!Number.isFinite(strictCalendarDateMs(asOfDate))||p?.caseId!==expectedCaseId||p?.propertyRef!==expectedPropertyRef||strictCalendarDateMs(p?.asOfDate)!==strictCalendarDateMs(asOfDate))return hold('C15_EXPECTED_SCOPE_OR_DATE_MISMATCH');
  if(!Array.isArray(l)||l.length<1||l.length>5000||!Array.isArray(r)||!r.length||r.length>500||!Array.isArray(q)||!q.length||q.length>500)return hold('C15_RECORD_LIMIT');
  if(typeof x.reviewPolicyId!=='string'||!x.governedReviewPolicies||!Object.hasOwn(x.governedReviewPolicies,x.reviewPolicyId))return hold('C15_POLICY_REQUIRED');
  const policy=x.governedReviewPolicies[x.reviewPolicyId];
  const strings=[payload(p,'incomeEvidencePacketHashSha256'),payload(s,'rentRollHashSha256'),...l.map(v=>payload(v,'leaseEvidenceHashSha256')),...r.map(v=>payload(v,'regulationEvidenceHashSha256')),...q.map(v=>payload(v,'proposalHashSha256')),payload(policy,'policyHashSha256')];
  const cache=new Map(),unique=[...new Set(strings)],enc=new TextEncoder();
  for(let i=0;i<unique.length;i+=64)await Promise.all(unique.slice(i,i+64).map(async value=>{
    const digest=await globalThis.crypto.subtle.digest('SHA-256',enc.encode(value));
    cache.set(value,Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join(''));
  }));
  const digest=value=>{if(!cache.has(value))throw Error('canonical replay differs from original evidence');return cache.get(value);};
  const result=createRentalRegulationCore(digest,createLeaseEvidenceCore(digest)).evaluateGovernedRentalRegulation({incomeEvidencePacket:p,rentRollSnapshot:s,leaseRecords:l,regulationEvidence:r,proposals:q,reviewPolicyId:x.reviewPolicyId,governedReviewPolicies:{[x.reviewPolicyId]:policy}});
  return {...result,localResearchOnly:true,sourceAuthenticityIndependentlyVerified:false,transactionAuthorized:false,approvalAuthorized:false};
 }catch{return hold('C15_LOCAL_REVIEW_FAILED');}
}
module.exports={reviewLocalRentalRegulation,MAX_BYTES};
