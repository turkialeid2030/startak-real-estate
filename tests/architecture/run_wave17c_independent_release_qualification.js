'use strict';

const assert = require('assert');
const crypto = require('crypto');
const q = require('../../src/qualification/independent-release-qualification.js');

let checks = 0;
function check(fn) { fn(); checks += 1; }
function sha(value) { return crypto.createHash('sha256').update(String(value)).digest('hex'); }
function expectThrow(fn, pattern) { check(() => assert.throws(fn, pattern)); }

const COMMIT = 'e'.repeat(40);
const OTHER_COMMIT = 'f'.repeat(40);

function releaseEvidence(overrides = {}) {
  return q.createCanonicalReleaseEvidence({
    releaseEvidenceId: overrides.releaseEvidenceId || 'REL-E-1',
    exactCommitSha: overrides.exactCommitSha || COMMIT,
    workflowRunRef: overrides.workflowRunRef || 'GITHUB-ACTIONS-RELEASE-VERIFY-TEST',
    workflowArtifactHashSha256: overrides.workflowArtifactHashSha256 || sha('release-artifact'),
    regressionTotal: overrides.regressionTotal ?? 290,
    regressionPassed: overrides.regressionPassed ?? 290,
    testDiscoveryAndRegressionPass: overrides.testDiscoveryAndRegressionPass ?? true,
    productionBuildPass: overrides.productionBuildPass ?? true,
    packageVerificationPass: overrides.packageVerificationPass ?? true,
    auditThresholdPass: overrides.auditThresholdPass ?? true,
    canonicalSourceHashVerificationPass: overrides.canonicalSourceHashVerificationPass ?? true,
    releaseVerifyPass: overrides.releaseVerifyPass ?? true,
    testedAt: overrides.testedAt || '2026-09-08T06:00:00Z',
    preparedBy: overrides.preparedBy || 'RELEASE-ENGINEER',
    reviewedBy: overrides.reviewedBy || 'RELEASE-REVIEWER',
    reviewedAt: overrides.reviewedAt || '2026-09-08T07:00:00Z',
    evidenceRefs: overrides.evidenceRefs || ['REL-TRACE-1'],
  });
}

function independentReview(overrides = {}) {
  return q.createIndependentReviewRecord({
    reviewId: overrides.reviewId || 'IND-REV-1',
    exactCommitSha: overrides.exactCommitSha || COMMIT,
    reviewerRef: overrides.reviewerRef || 'REVIEWER-REF-1',
    reviewerOrganizationRef: overrides.reviewerOrganizationRef || 'INDEPENDENT-REVIEW-ORG',
    independenceType: overrides.independenceType || q.INDEPENDENCE_TYPE.INTERNAL_INDEPENDENT,
    independenceAttestedByReviewer: overrides.independenceAttestedByReviewer ?? true,
    conflictDeclared: overrides.conflictDeclared ?? false,
    reviewedScope: overrides.reviewedScope || ['SECURITY', 'PERFORMANCE_RESILIENCE', 'RELEASE_REGRESSION'],
    reviewReportRef: overrides.reviewReportRef || 'INDEPENDENT-REVIEW-REPORT-1',
    reviewReportHashSha256: overrides.reviewReportHashSha256 || sha('independent-review-report'),
    reviewedSecurityQualificationHashSha256: overrides.reviewedSecurityQualificationHashSha256 ?? sha('security-qualification'),
    reviewedPerformanceQualificationHashSha256: overrides.reviewedPerformanceQualificationHashSha256 ?? sha('performance-qualification'),
    reviewedReleaseEvidenceHashSha256: overrides.reviewedReleaseEvidenceHashSha256 ?? releaseEvidence().releaseEvidenceHashSha256,
    decision: overrides.decision || q.REVIEW_DECISION.PASS,
    materialOpenFindings: overrides.materialOpenFindings ?? 0,
    findingRefs: overrides.findingRefs || [],
    reviewedAt: overrides.reviewedAt || '2026-09-08T08:00:00Z',
  });
}

function qualification(rel, rev, overrides = {}) {
  return q.buildIndependentReleaseQualification({
    qualificationId: overrides.qualificationId || 'W17C-Q-1',
    exactCommitSha: overrides.exactCommitSha || COMMIT,
    securityQualificationRef: overrides.securityQualificationRef || 'W17A-SECURITY-QUALIFICATION',
    securityQualificationHashSha256: overrides.securityQualificationHashSha256 || sha('security-qualification'),
    securityQualificationStatus: overrides.securityQualificationStatus || q.SECURITY_READY,
    performanceQualificationRef: overrides.performanceQualificationRef || 'W17B-PERFORMANCE-QUALIFICATION',
    performanceQualificationHashSha256: overrides.performanceQualificationHashSha256 || sha('performance-qualification'),
    performanceQualificationStatus: overrides.performanceQualificationStatus || q.PERFORMANCE_READY,
    releaseEvidence: rel,
    independentReview: rev,
  });
}

[
  'createCanonicalReleaseEvidence', 'verifyCanonicalReleaseEvidence',
  'createIndependentReviewRecord', 'verifyIndependentReviewRecord',
  'buildIndependentReleaseQualification', 'verifyIndependentReleaseQualification',
].forEach((name) => check(() => assert.strictEqual(typeof q[name], 'function', `${name} missing`)));
check(() => assert.deepStrictEqual(Object.values(q.INDEPENDENCE_TYPE), ['INTERNAL_INDEPENDENT', 'EXTERNAL_THIRD_PARTY']));
check(() => assert.deepStrictEqual(Object.values(q.REVIEW_DECISION), ['PASS', 'HOLD']));
check(() => assert.strictEqual(q.SECURITY_READY, 'READY_FOR_INDEPENDENT_SECURITY_VALIDATION'));
check(() => assert.strictEqual(q.PERFORMANCE_READY, 'READY_FOR_INDEPENDENT_PERFORMANCE_VALIDATION'));

const rel = releaseEvidence();
const rev = independentReview();
check(() => assert.strictEqual(q.verifyCanonicalReleaseEvidence(rel).valid, true));
check(() => assert.strictEqual(q.verifyIndependentReviewRecord(rev).valid, true));
check(() => assert.strictEqual(rel.releaseAuthorized, false));
check(() => assert.strictEqual(rel.deploymentAuthorized, false));
check(() => assert.strictEqual(rev.reviewerCredentialsVerifiedByThisModule, false));
check(() => assert.strictEqual(rev.reviewerIndependenceVerifiedByThisModule, false));
check(() => assert.strictEqual(rev.releaseAuthorized, false));

const ready = qualification(rel, rev);
check(() => assert.strictEqual(ready.status, q.RELEASE_QUALIFICATION_STATUS.READY_FOR_RELEASE_AUTHORITY_REVIEW));
check(() => assert.strictEqual(q.verifyIndependentReleaseQualification(ready).valid, true));
check(() => assert.strictEqual(ready.independentEngineeringReviewRecorded, true));
check(() => assert.strictEqual(ready.reviewerCredentialsVerifiedByThisModule, false));
check(() => assert.strictEqual(ready.reviewerIndependenceVerifiedByThisModule, false));
check(() => assert.strictEqual(ready.productionSecurityValidated, false));
check(() => assert.strictEqual(ready.productionPerformanceValidated, false));
check(() => assert.strictEqual(ready.pdplComplianceEstablished, false));
check(() => assert.strictEqual(ready.certifiedValuationAuthorityEstablished, false));
check(() => assert.strictEqual(ready.releaseAuthorized, false));
check(() => assert.strictEqual(ready.mergeAuthorized, false));
check(() => assert.strictEqual(ready.deploymentAuthorized, false));
check(() => assert.strictEqual(ready.humanReleaseAuthorityApprovalRequired, true));
check(() => assert.strictEqual(ready.transactionAuthorized, false));

// Upstream qualification statuses are mandatory and are never inferred.
const securityHold = qualification(rel, rev, { securityQualificationStatus: 'HOLD_REQUIRED_CONTROLS' });
check(() => assert.strictEqual(securityHold.status, q.RELEASE_QUALIFICATION_STATUS.HOLD_SECURITY_QUALIFICATION));
check(() => assert.strictEqual(securityHold.independentEngineeringReviewRecorded, false));
const perfHold = qualification(rel, rev, { performanceQualificationStatus: 'HOLD_PERFORMANCE_SLO' });
check(() => assert.strictEqual(perfHold.status, q.RELEASE_QUALIFICATION_STATUS.HOLD_PERFORMANCE_QUALIFICATION));

// Canonical release verification must be an all-pass, exact-regression record.
const partialRegression = releaseEvidence({ regressionPassed: 289 });
const partialQ = qualification(partialRegression, rev);
check(() => assert.strictEqual(partialQ.status, q.RELEASE_QUALIFICATION_STATUS.HOLD_RELEASE_VERIFICATION));
const buildFail = qualification(releaseEvidence({ productionBuildPass: false }), rev);
check(() => assert.strictEqual(buildFail.status, q.RELEASE_QUALIFICATION_STATUS.HOLD_RELEASE_VERIFICATION));
const packageFail = qualification(releaseEvidence({ packageVerificationPass: false }), rev);
check(() => assert.strictEqual(packageFail.status, q.RELEASE_QUALIFICATION_STATUS.HOLD_RELEASE_VERIFICATION));
const auditFail = qualification(releaseEvidence({ auditThresholdPass: false }), rev);
check(() => assert.strictEqual(auditFail.status, q.RELEASE_QUALIFICATION_STATUS.HOLD_RELEASE_VERIFICATION));
const releaseFail = qualification(releaseEvidence({ releaseVerifyPass: false }), rev);
check(() => assert.strictEqual(releaseFail.status, q.RELEASE_QUALIFICATION_STATUS.HOLD_RELEASE_VERIFICATION));
const sameReviewer = qualification(releaseEvidence({ preparedBy: 'SAME', reviewedBy: 'SAME' }), rev);
check(() => assert.strictEqual(sameReviewer.status, q.RELEASE_QUALIFICATION_STATUS.HOLD_RELEASE_VERIFICATION));

// Independent review governance is fail-closed, but credentials/independence are not externally verified here.
const reviewHold = qualification(rel, independentReview({ decision: q.REVIEW_DECISION.HOLD }));
check(() => assert.strictEqual(reviewHold.status, q.RELEASE_QUALIFICATION_STATUS.HOLD_INDEPENDENT_REVIEW));
const materialFinding = qualification(rel, independentReview({ materialOpenFindings: 1, findingRefs: ['FINDING-1'] }));
check(() => assert.strictEqual(materialFinding.status, q.RELEASE_QUALIFICATION_STATUS.HOLD_INDEPENDENT_REVIEW));
const conflict = qualification(rel, independentReview({ conflictDeclared: true }));
check(() => assert.strictEqual(conflict.status, q.RELEASE_QUALIFICATION_STATUS.HOLD_INDEPENDENT_REVIEW));
const noAttestation = qualification(rel, independentReview({ independenceAttestedByReviewer: false }));
check(() => assert.strictEqual(noAttestation.status, q.RELEASE_QUALIFICATION_STATUS.HOLD_INDEPENDENT_REVIEW));

// Exact commit binding cannot be crossed.
const wrongReleaseCommit = qualification(releaseEvidence({ exactCommitSha: OTHER_COMMIT }), rev);
check(() => assert.strictEqual(wrongReleaseCommit.status, q.RELEASE_QUALIFICATION_STATUS.HOLD_SCOPE_MISMATCH));
const wrongReviewCommit = qualification(rel, independentReview({ exactCommitSha: OTHER_COMMIT }));
check(() => assert.strictEqual(wrongReviewCommit.status, q.RELEASE_QUALIFICATION_STATUS.HOLD_SCOPE_MISMATCH));

// External-third-party review is accepted only as caller-supplied evidence; authority remains unchanged.
const externalReview = independentReview({ independenceType: q.INDEPENDENCE_TYPE.EXTERNAL_THIRD_PARTY, reviewerOrganizationRef: 'THIRD-PARTY-ORG' });
const externalQ = qualification(rel, externalReview, { qualificationId: 'W17C-Q-EXTERNAL' });
check(() => assert.strictEqual(externalQ.status, q.RELEASE_QUALIFICATION_STATUS.READY_FOR_RELEASE_AUTHORITY_REVIEW));
check(() => assert.strictEqual(externalQ.reviewerCredentialsVerifiedByThisModule, false));
check(() => assert.strictEqual(externalQ.releaseAuthorized, false));
check(() => assert.strictEqual(externalQ.deploymentAuthorized, false));

// Content addressing detects mutation.
const tamperedRel = { ...rel, regressionPassed: 1 };
check(() => assert.strictEqual(q.verifyCanonicalReleaseEvidence(tamperedRel).valid, false));
const tamperedReview = { ...rev, decision: q.REVIEW_DECISION.HOLD };
check(() => assert.strictEqual(q.verifyIndependentReviewRecord(tamperedReview).valid, false));
const tamperedQ = { ...ready, status: q.RELEASE_QUALIFICATION_STATUS.HOLD_INDEPENDENT_REVIEW };
check(() => assert.strictEqual(q.verifyIndependentReleaseQualification(tamperedQ).valid, false));

// Schema and temporal invariants.
expectThrow(() => releaseEvidence({ exactCommitSha: 'bad' }), /git commit SHA/);
expectThrow(() => releaseEvidence({ workflowArtifactHashSha256: 'bad' }), /SHA-256/);
expectThrow(() => releaseEvidence({ regressionTotal: 10, regressionPassed: 11 }), /cannot exceed/);
expectThrow(() => releaseEvidence({ testedAt: '2026-09-08T08:00:00Z', reviewedAt: '2026-09-08T07:00:00Z' }), /reviewedAt must be on or after testedAt/);
expectThrow(() => independentReview({ independenceType: 'UNKNOWN' }), /unsupported/);
expectThrow(() => independentReview({ decision: 'UNKNOWN' }), /unsupported/);
expectThrow(() => independentReview({ materialOpenFindings: -1 }), /non-negative integer/);
expectThrow(() => qualification(rel, rev, { exactCommitSha: 'bad' }), /git commit SHA/);

// Empty regressions and incomplete or premature reviews must never qualify.
check(()=>assert.strictEqual(qualification(releaseEvidence({regressionTotal:0,regressionPassed:0}),rev).status,q.RELEASE_QUALIFICATION_STATUS.HOLD_RELEASE_VERIFICATION));
expectThrow(()=>releaseEvidence({regressionTotal:Number.MAX_SAFE_INTEGER+1}),/non-negative integer/);
for(const patch of [
 {reviewedScope:['SECURITY']},
 {reviewedScope:['SECURITY','PERFORMANCE_RESILIENCE','RELEASE_REGRESSION','SECURITY']},
 {reviewedAt:'2026-09-08T06:59:59Z'},
 {reviewerRef:rel.preparedBy}
]){
 const out=qualification(rel,independentReview(patch));
 check(()=>assert.strictEqual(out.status,q.RELEASE_QUALIFICATION_STATUS.HOLD_INDEPENDENT_REVIEW));
 check(()=>assert.strictEqual(out.releaseAuthorized,false));
}
check(()=>assert.strictEqual(q.verifyCanonicalReleaseEvidence({...rel,releaseAuthorized:true}).valid,false));
check(()=>assert.strictEqual(q.verifyIndependentReviewRecord({...rev,reviewerCredentialsVerifiedByThisModule:true}).valid,false));
check(()=>assert.strictEqual(q.verifyIndependentReleaseQualification({...ready,deploymentAuthorized:true}).valid,false));
check(()=>assert.strictEqual(q.verifyIndependentReleaseQualification({...ready,issues:{}}).valid,false));
check(()=>assert.strictEqual(q.verifyIndependentReleaseQualification({...ready,independentEngineeringReviewRecorded:false}).valid,false));
// Calendar boundaries for independent review and canonical release evidence.
for(const date of ['2026-02-30T00:00:00Z','2026-04-31T00:00:00Z','2026-02-28T24:00:00Z','2026-02-28T00:00:00','2026-02-28T00:00:00+15:00','02/28/2026']){
 expectThrow(()=>releaseEvidence({testedAt:date}),/ISO-compatible timestamp/);
 expectThrow(()=>releaseEvidence({reviewedAt:date}),/ISO-compatible timestamp/);
 expectThrow(()=>independentReview({reviewedAt:date}),/ISO-compatible timestamp/);
 check(()=>assert.strictEqual(q.verifyCanonicalReleaseEvidence({...rel,testedAt:date}).valid,false));
 check(()=>assert.strictEqual(q.verifyIndependentReviewRecord({...rev,reviewedAt:date}).valid,false));
}
check(()=>assert.strictEqual(q.verifyIndependentReviewRecord(independentReview({reviewedAt:'2026-09-08T11:00:00+03:00'})).valid,true));

const beforeExact=checks;
const selfRelease=releaseEvidence({preparedBy:'SAME',reviewedBy:'SAME'});
const releaseAlias={...selfRelease,reviewedBy:'SAME '};
const selfReview=independentReview({reviewerRef:rel.preparedBy});
const reviewAlias={...selfReview,reviewerRef:rel.preparedBy+' '};
check(()=>assert.strictEqual(qualification(selfRelease,rev).status,q.RELEASE_QUALIFICATION_STATUS.HOLD_RELEASE_VERIFICATION));
check(()=>assert.strictEqual(q.verifyCanonicalReleaseEvidence(releaseAlias).valid,false));
check(()=>assert.strictEqual(qualification(releaseAlias,rev).status,q.RELEASE_QUALIFICATION_STATUS.HOLD_EVIDENCE_INTEGRITY));
check(()=>assert.strictEqual(qualification(rel,selfReview).status,q.RELEASE_QUALIFICATION_STATUS.HOLD_INDEPENDENT_REVIEW));
check(()=>assert.strictEqual(q.verifyIndependentReviewRecord(reviewAlias).valid,false));
check(()=>assert.strictEqual(qualification(rel,reviewAlias).status,q.RELEASE_QUALIFICATION_STATUS.HOLD_EVIDENCE_INTEGRITY));
for(const [record,verify] of [[rel,q.verifyCanonicalReleaseEvidence],[rev,q.verifyIndependentReviewRecord],[ready,q.verifyIndependentReleaseQualification]]){
 for(const key of ['commercialGoLiveAuthorized','productionAuthorized','arbitraryExtension']){
  check(()=>assert.strictEqual(verify({...record,[key]:true}).valid,false));
 }
 const injected=JSON.parse(JSON.stringify(record));Object.defineProperty(injected,'__proto__',{value:{synthetic:true},enumerable:true});
 check(()=>assert.strictEqual(verify(injected).valid,false));
 check(()=>assert.strictEqual(verify(JSON.parse(JSON.stringify(record))).valid,true));
}
check(()=>assert.strictEqual(q.verifyIndependentReleaseQualification({...ready,semantics:'AUTHORIZED'}).valid,false));
check(()=>assert.strictEqual(q.verifyIndependentReleaseQualification(securityHold).valid,true));
console.log('W17C_EXACT_RELEASE_BINDING=PASS checks='+(checks-beforeExact)+' synthetic_only=true');
const beforeReviewBinding=checks;
const replacement=releaseEvidence({releaseEvidenceId:'REPLACEMENT',workflowRunRef:'DIFFERENT-WORKFLOW'});
const newSecurity=sha('replacement-security'),newPerformance=sha('replacement-performance');
for(const result of [qualification(replacement,rev),qualification(rel,rev,{securityQualificationHashSha256:newSecurity}),qualification(rel,rev,{performanceQualificationHashSha256:newPerformance})]){
 check(()=>assert.strictEqual(result.status,q.RELEASE_QUALIFICATION_STATUS.HOLD_INDEPENDENT_REVIEW));
 check(()=>assert.ok(result.issues.includes('INDEPENDENT_REVIEW_EVIDENCE_BINDING_MISMATCH')));
 check(()=>assert.strictEqual(result.releaseAuthorized,false));
 check(()=>assert.strictEqual(q.verifyIndependentReleaseQualification(result).valid,true));
}
for(const key of ['reviewedSecurityQualificationHashSha256','reviewedPerformanceQualificationHashSha256','reviewedReleaseEvidenceHashSha256']){
 const missing={...rev};delete missing[key];
 check(()=>assert.strictEqual(q.verifyIndependentReviewRecord(missing).valid,false));
 check(()=>assert.strictEqual(q.verifyIndependentReviewRecord({...rev,[key]:sha('altered')}).valid,false));
 expectThrow(()=>independentReview({[key]:'bad'}),/SHA-256/);
}
const rebound=independentReview({reviewId:'NEW-REVIEW',reviewedSecurityQualificationHashSha256:newSecurity,reviewedPerformanceQualificationHashSha256:newPerformance,reviewedReleaseEvidenceHashSha256:replacement.releaseEvidenceHashSha256});
const reboundQ=qualification(replacement,rebound,{securityQualificationHashSha256:newSecurity,performanceQualificationHashSha256:newPerformance});
check(()=>assert.strictEqual(reboundQ.status,q.RELEASE_QUALIFICATION_STATUS.READY_FOR_RELEASE_AUTHORITY_REVIEW));
check(()=>assert.strictEqual(reboundQ.releaseAuthorized,false));
check(()=>assert.strictEqual(q.verifyIndependentReleaseQualification(reboundQ).valid,true));
console.log('W17C_REVIEW_EVIDENCE_BINDING=PASS checks='+(checks-beforeReviewBinding)+' synthetic_only=true');
console.log(`WAVE_17C_INDEPENDENT_RELEASE_QUALIFICATION=PASS checks=${checks}`);
