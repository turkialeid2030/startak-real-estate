'use strict';
const assert=require('node:assert/strict');
const test=require('node:test');
const {createPerformanceEvidence:create,buildPerformanceResilienceQualification:build,
 verifyPerformanceResilienceQualification:verify,PERFORMANCE_EVIDENCE_CLASS:classes,
 PERFORMANCE_QUALIFICATION_STATUS:S}=require('../../src/qualification/performance-resilience');
const scope={environmentRef:'synthetic',exactCommitSha:'a'.repeat(40)};
const measurement={...scope,evidenceId:'measurement',evidenceClass:'RECOVERY',metricName:'restore',unit:'s',
 thresholdDirection:'MAX',thresholdSourceRef:'fixture',thresholdValue:5,observedValue:5,artifactId:'sample',
 artifactHashSha256:'b'.repeat(64),observedAt:'2026-01-01T00:00:00Z',reviewedAt:'2026-01-01T00:00:59Z',reviewerRef:'review'};
const input={...scope,qualificationId:'offline',requiredEvidenceClasses:['RECOVERY'],evidence:[create(measurement)],
 maximumEvidenceAgeSeconds:60,assessedAt:'2026-01-01T00:01:00Z',preparedBy:'author',reviewedBy:'review'};
test('LEG-026 measures age from observation and binds scope without authorizing release',()=>{
 const check=(patch,status)=>{
  const q=build({...input,...patch});
  assert.equal(q.status,status);
  assert(verify(q).valid);
  assert(Object.isFrozen(q.evidenceHashesSha256));
  for(const key of ['deploymentAuthorized','productionCapacityEstablished','mergeAuthorized','disasterRecoveryCertified'])assert.equal(q[key],false);
 };
 for(const evidenceClass of Object.values(classes))for(const thresholdDirection of ['MIN','MAX']){
  const evidence=[create({...measurement,evidenceClass,thresholdDirection})];
  check({evidence,requiredEvidenceClasses:[evidenceClass]},S.READY_FOR_INDEPENDENT_RELEASE_QUALIFICATION);
 }
 check({maximumEvidenceAgeSeconds:59},S.HOLD_STALE_EVIDENCE);
 check({environmentRef:'other'},S.HOLD_SCOPE_MISMATCH);
 check({exactCommitSha:'b'.repeat(40)},S.HOLD_SCOPE_MISMATCH);
 check({evidence:[create({...measurement,observedValue:6})]},S.HOLD_THRESHOLD_BREACH);
 check({evidence:[{...input.evidence[0],observedValue:1}]},S.HOLD_INTEGRITY);
 check({requiredEvidenceClasses:['RECOVERY','LATENCY']},S.HOLD_MISSING_EVIDENCE);
 check({evidence:[...input.evidence,...input.evidence]},S.HOLD_MISSING_EVIDENCE);
 assert.throws(()=>build({...input,reviewedBy:'author'}));
 assert.throws(()=>create({...measurement,observedAt:'2025-02-29T00:00:00Z'}));
});
