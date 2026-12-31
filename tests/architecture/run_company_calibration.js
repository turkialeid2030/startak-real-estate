'use strict';
// Synthetic unit fixtures only. "REAL_LEASE_RECORDS" exercises the admission
// schema; NONE of these records is an actual tenant or an empirical validation.
const assert=require('node:assert/strict');
const crypto=require('node:crypto');
const {fitCompanyCalibration,assessTenant,getLeaseCalibrationReadiness,DEFAULT_REFERENCE_POLICY}=require('../../src/tenant-intelligence');
const {fitBands,classify,CLASSES}=require('../../src/tenant-intelligence/company-calibration');
const {predictHoldout}=require('../../src/tenant-intelligence/blind-evaluation');
const h=x=>crypto.createHash('sha256').update('synthetic-unit-'+x).digest('hex');
const date='2025-12-01', period='2024-12-31';
function row(i,k) {
 const tenantHash=h('tenant'+i), sourceRef=h('doc'+i);
 const fact=(key,value,score=null)=>({tenantId:tenantHash,key,value,score,status:'VERIFIED',sourceType:'SYNTHETIC_TEST_ONLY',sourceRef,
   observedAt:'2025-06-01',provenance:[{periodEnd:period,currency:'SAR',months:12}]});
 const keys=[...new Set(Object.values(DEFAULT_REFERENCE_POLICY.axes).flatMap(a=>a.items.map(x=>x.key)).concat('rentCoverage'))];
 const facts=keys.map(key=>fact(key,['enforcementCases','bankruptcyProceedings'].includes(key)?false:1,[0.2,0.5,0.8][k]));
 facts.push(fact('annualRevenue',20000000),fact('tenantClass','LARGE'),fact('entityConfirmed',true),
   fact('guaranteesConfirmed',true),fact('termsConfirmed',true),fact('cashAvailableBeforeSubjectRentSAR',4000000),
   fact('annualStatementSAR',{periodEnd:period,revenue:20000000,currentAssets:10,currentLiabilities:5,
      totalDebt:5,equity:10,ebit:5,interestExpense:1,netIncome:2}));
 const auditEvidence=[2022,2023,2024].map(y=>({entityHash:tenantHash,periodEnd:y+'-12-31',issuedOn:(y+1)+'-03-01',
   statementHash:y===2024?sourceRef:h('statement'+i+'-'+y),auditorReportHash:h('opinion'+i+'-'+y),auditorIdHash:h('test-auditor'),
   reviewerHash:h('test-reviewer'),opinionCode:'UNMODIFIED',scope:'STANDALONE_LEGAL_ENTITY'}));
 const documentHashes=[...new Set(auditEvidence.flatMap(a=>[a.statementHash,a.auditorReportHash]))];
 return {caseId:h('case'+i),tenantHash,groupHash:h('group'+i),sourceClass:'REAL_LEASE_RECORDS',auditEvidence,
   referenceEvidenceHash:h('ref'+i),documentHashes,referenceDate:date,observedThrough:date,
   referenceClass:CLASSES[k],input:{tenantId:tenantHash,facts,annualRent:500000,annualRevenue:20000000,
     tenantClass:'LARGE',lease:{profile:'REFERENCE_V3',asOf:date,years:1,limits:{maxYears:5,maxTotalSAR:10000000}}}};
}
function runCalibrationAssertions(){
const training=Array.from({length:30},(_,i)=>row(i,i%3));
const validation=Array.from({length:30},(_,i)=>row(i+30,i%3));
const args={training,validation,referenceDefinitionHash:h('definition'),referenceCustodianHash:h('custodian')};
const profile=fitCompanyCalibration(args);
assert.equal(profile.trainingMetrics.correct,30);
assert.equal(profile.validationMetrics.correct,30);
assert.equal(profile.predictiveReady,true);
assert.equal(profile.accepted,false);
assert.equal(profile.independentlyVerified,false);
assert.equal(profile.excludedGroups.length,60);
assert.equal(getLeaseCalibrationReadiness(profile).predictiveReady,true);
assert.equal(getLeaseCalibrationReadiness({...profile}).predictiveReady,false);
assert.equal(getLeaseCalibrationReadiness().predictiveReady,false);
for(const r of validation) {
 const result=assessTenant({...r.input,calibration:profile});
 assert.equal(result.calibratedClass,r.referenceClass);
 assert.equal(result.status,'HOLD_POLICY');
 assert.equal(result.transactionAuthorized,false);
}
const incomplete=assessTenant({...validation[0].input,facts:[],calibration:profile});
assert.equal(incomplete.calibratedClass,undefined);
assert.equal(incomplete.status,'HOLD_EVIDENCE');
assert.throws(()=>fitCompanyCalibration({...args,validation:[training[0],...validation.slice(1)]}),/OVERLAP/);
assert.throws(()=>fitCompanyCalibration({...args,validation:validation.map(r=>({...r,referenceClass:CLASSES[0]}))}),/CLASS_MISSING/);
assert.throws(()=>fitCompanyCalibration({...args,training:training.slice(0,3)}),/MINIMUM/);
assert.throws(()=>fitCompanyCalibration({...args,validation:[{...validation[0],referenceDate:'2024-01-01'},...validation.slice(1)]}),/UNQUALIFIED/);
assert.throws(()=>fitCompanyCalibration({...args,validation:[{...validation[0],input:{...validation[0].input,facts:[]}},...validation.slice(1)]}),/UNQUALIFIED/);
const weak=fitCompanyCalibration({...args,validation:validation.map((r,i)=>({...r,referenceClass:CLASSES[(i+1)%3]}))});
assert.equal(weak.predictiveReady,false);
assert.equal(weak.validationMetrics.correct,0);
assert.equal(getLeaseCalibrationReadiness(weak).predictiveReady,false);
assert.deepEqual(weak.bands,profile.bands);
assert.equal(predictHoldout({frozenCalibrationHash:h('wrong')},profile).eligible,false);
assert.equal(classify(profile.bands.lower,profile.bands),CLASSES[1]);
assert.equal(classify(profile.bands.upper,profile.bands),CLASSES[2]);
assert.throws(()=>fitBands([{score:1,referenceClass:CLASSES[0]}]),/INVALID/);
console.log('Synthetic calibration controls passed: disjoint training/validation, fit, leakage rejection, weak validation rejection, boundary and governance isolation. No real cases tested.');
}
if(require.main===module) runCalibrationAssertions();
module.exports={row,h};
