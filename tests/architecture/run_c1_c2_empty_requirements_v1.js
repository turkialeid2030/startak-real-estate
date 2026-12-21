'use strict';
const assert=require('node:assert/strict');
const {evaluateGeospatialEvidenceBundle:g}=require('../../src/geospatial/geospatial-evidence-governance');
const {evaluateMarketEvidenceBundle:m}=require('../../src/market/market-evidence-governance');
const asOf='2026-09-29';
const geo={subjectId:'S',asOf,evidenceRecords:[],requiredEvidenceTypes:[]};
const market={marketContextId:'M',geographyKey:'G',assetType:'LAND',asOf,evidenceRecords:[],requiredEvidenceTypes:[],minimumCountPolicyId:'P',governedMinimumCountPolicies:{P:{}}};
let checks=0;
for(const [fn,base,prefix] of [[g,geo,'C1'],[m,market,'C2']]){
 for(const evidenceRecords of [[],[{id:'unverified'}]]){
  const result=fn({...base,evidenceRecords});
  assert.equal(result.decisionReady,false);
  assert.ok(result.blockers.includes(prefix+'_REQUIRED_EVIDENCE_TYPES_EMPTY'));
  assert.equal(result.transactionAuthorized,false);
  assert.equal(result.publicAiAuthorized,false);
  checks+=4;
 }
}
console.log('C1_C2_EMPTY_REQUIREMENTS=PASS checks='+checks);
