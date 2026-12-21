'use strict';

const assert = require('assert');
const crypto = require('crypto');
const security = require('../../src/security/security-qualification-evidence.js');

let checks = 0;
function check(fn) { fn(); checks += 1; }
function sha(value) { return crypto.createHash('sha256').update(String(value)).digest('hex'); }
function expectThrow(fn, pattern) { check(() => assert.throws(fn, pattern)); }

const COMMIT = 'a'.repeat(40);
const OTHER_COMMIT = 'b'.repeat(40);
const ASSESSED_AT = '2026-09-08T08:00:00Z';
const CONTROLS = Object.values(security.SECURITY_CONTROL_CLASS);

function sourceKindFor(control) {
  const map = {
    [security.SECURITY_CONTROL_CLASS.IDENTITY_AUTHENTICATION]: security.SECURITY_EVIDENCE_SOURCE_KIND.RUNTIME_ATTESTATION,
    [security.SECURITY_CONTROL_CLASS.AUTHORIZATION_TENANT_ISOLATION]: security.SECURITY_EVIDENCE_SOURCE_KIND.RUNTIME_ATTESTATION,
    [security.SECURITY_CONTROL_CLASS.RLS_DATABASE]: security.SECURITY_EVIDENCE_SOURCE_KIND.DATABASE_RUNTIME_TEST,
    [security.SECURITY_CONTROL_CLASS.AUDIT_LOGGING]: security.SECURITY_EVIDENCE_SOURCE_KIND.RUNTIME_ATTESTATION,
    [security.SECURITY_CONTROL_CLASS.STORAGE_INTEGRITY]: security.SECURITY_EVIDENCE_SOURCE_KIND.CONFIGURATION_SNAPSHOT,
    [security.SECURITY_CONTROL_CLASS.SECRET_KEY_MANAGEMENT]: security.SECURITY_EVIDENCE_SOURCE_KIND.MANUAL_REVIEW,
    [security.SECURITY_CONTROL_CLASS.REPLAY_IDEMPOTENCY]: security.SECURITY_EVIDENCE_SOURCE_KIND.CI_RUN,
    [security.SECURITY_CONTROL_CLASS.INCIDENT_BREAK_GLASS]: security.SECURITY_EVIDENCE_SOURCE_KIND.MANUAL_REVIEW,
    [security.SECURITY_CONTROL_CLASS.VULNERABILITY_DEPENDENCY]: security.SECURITY_EVIDENCE_SOURCE_KIND.DEPENDENCY_SCAN,
    [security.SECURITY_CONTROL_CLASS.APPLICATION_RUNTIME]: security.SECURITY_EVIDENCE_SOURCE_KIND.CI_RUN,
    [security.SECURITY_CONTROL_CLASS.BACKUP_RECOVERY]: security.SECURITY_EVIDENCE_SOURCE_KIND.MANUAL_REVIEW,
  };
  return map[control];
}

function evidence(control, overrides = {}) {
  const id = overrides.evidenceId || `E-${control}`;
  return security.createSecurityQualificationEvidence({
    evidenceId: id,
    controlClass: control,
    environment: overrides.environment || security.SECURITY_EVIDENCE_ENVIRONMENT.CI_TEST,
    targetRef: overrides.targetRef || 'STARTAK-W17A-CANDIDATE',
    exactCommitSha: overrides.exactCommitSha || COMMIT,
    sourceKind: overrides.sourceKind || sourceKindFor(control),
    sourceArtifactId: overrides.sourceArtifactId || `ART-${control}`,
    sourceArtifactHashSha256: overrides.sourceArtifactHashSha256 || sha(`artifact-${control}`),
    evidenceRef: overrides.evidenceRef || `REF-${control}`,
    evidenceContentHashSha256: overrides.evidenceContentHashSha256 || sha(`evidence-${control}`),
    outcome: overrides.outcome || security.SECURITY_EVIDENCE_OUTCOME.PASS,
    issuerRef: overrides.issuerRef || 'GITHUB-ACTIONS-AND-REVIEW-EVIDENCE',
    verificationMethod: overrides.verificationMethod || 'Deterministic evidence verification for Wave 17A regression.',
    observedAt: overrides.observedAt || '2026-09-08T05:00:00Z',
    verifiedAt: overrides.verifiedAt || '2026-09-08T06:00:00Z',
    reviewedAt: overrides.reviewedAt || '2026-09-08T07:00:00Z',
    preparedBy: overrides.preparedBy || 'SECURITY-ENGINEER',
    reviewedBy: overrides.reviewedBy || 'SECURITY-REVIEWER',
    evidenceRefs: overrides.evidenceRefs || [`TRACE-${control}`],
    notes: overrides.notes === undefined ? 'Non-production qualification evidence.' : overrides.notes,
  });
}

function agePolicy(days = 7) {
  return Object.fromEntries(CONTROLS.map((control) => [control, days]));
}

function envelope(records, overrides = {}) {
  return security.buildSecurityQualificationEnvelope({
    qualificationId: overrides.qualificationId || 'W17A-Q-1',
    expectedEnvironment: overrides.expectedEnvironment || security.SECURITY_EVIDENCE_ENVIRONMENT.CI_TEST,
    expectedTargetRef: overrides.expectedTargetRef ?? 'STARTAK-W17A-CANDIDATE',
    exactCommitSha: overrides.exactCommitSha || COMMIT,
    upstreamSecurityAssessmentRef: overrides.upstreamSecurityAssessmentRef || 'SECURITY-TRUST-GATE-REF',
    upstreamSecurityAssessmentHashSha256: overrides.upstreamSecurityAssessmentHashSha256 || sha('upstream-security-assessment'),
    upstreamSecurityAssessmentStatus: overrides.upstreamSecurityAssessmentStatus || security.READY_UPSTREAM_STATUS,
    assessedAt: overrides.assessedAt || ASSESSED_AT,
    requiredControlClasses: overrides.requiredControlClasses || CONTROLS,
    maximumEvidenceAgeDaysByControl: overrides.maximumEvidenceAgeDaysByControl || agePolicy(),
    evidenceRecords: records,
  });
}

// Export surface and classification vocabulary.
[
  'createSecurityQualificationEvidence',
  'verifySecurityQualificationEvidence',
  'buildSecurityQualificationEnvelope',
  'verifySecurityQualificationEnvelope',
].forEach((name) => check(() => assert.strictEqual(typeof security[name], 'function', `${name} missing`)));
check(() => assert.deepStrictEqual(Object.values(security.SECURITY_EVIDENCE_ENVIRONMENT), ['CI_TEST', 'STAGING', 'PRODUCTION']));
check(() => assert.strictEqual(CONTROLS.length, 11));
check(() => assert.strictEqual(security.READY_UPSTREAM_STATUS, 'READY_FOR_INDEPENDENT_SECURITY_REVIEW'));

const records = CONTROLS.map((control) => evidence(control));
records.forEach((record) => check(() => assert.strictEqual(security.verifySecurityQualificationEvidence(record).valid, true)));
check(() => assert.strictEqual(records.every((record) => /^[a-f0-9]{64}$/.test(record.evidenceHashSha256)), true));
check(() => assert.strictEqual(records.every((record) => record.productionSecurityValidated === false), true));
check(() => assert.strictEqual(records.every((record) => record.deploymentAuthorized === false), true));

const ready = envelope(records);
check(() => assert.strictEqual(ready.status, security.SECURITY_QUALIFICATION_STATUS.READY_FOR_INDEPENDENT_SECURITY_VALIDATION));
check(() => assert.strictEqual(security.verifySecurityQualificationEnvelope(ready).valid, true));
check(() => assert.strictEqual(ready.controlSummaries.length, CONTROLS.length));
check(() => assert.strictEqual(ready.controlSummaries.every((item) => item.passingEvidenceIds.length === 1), true));
check(() => assert.strictEqual(ready.evidenceEnvironmentIsExplicit, true));
check(() => assert.strictEqual(ready.testEvidenceCanQualifyProductionScope, false));
check(() => assert.strictEqual(ready.productionSecurityValidated, false));
check(() => assert.strictEqual(ready.pdplComplianceEstablished, false));
check(() => assert.strictEqual(ready.externalPenetrationTestEstablished, false));
check(() => assert.strictEqual(ready.certifiedSecurityEstablished, false));
check(() => assert.strictEqual(ready.independentSecurityValidationRequired, true));
check(() => assert.strictEqual(ready.humanSecurityApprovalRequired, true));
check(() => assert.strictEqual(ready.mergeAuthorized, false));
check(() => assert.strictEqual(ready.deploymentAuthorized, false));
check(() => assert.strictEqual(ready.transactionAuthorized, false));

// Exact content addressing must detect mutation.
const tamperedRecord = { ...records[0], verificationMethod: 'tampered' };
check(() => assert.strictEqual(security.verifySecurityQualificationEvidence(tamperedRecord).valid, false));
check(() => assert.strictEqual(security.verifySecurityQualificationEvidence(tamperedRecord).reasonCode, 'EVIDENCE_HASH_MISMATCH'));
const tamperedEnvelope = { ...ready, assessedAt: '2026-09-08T09:00:00Z' };
check(() => assert.strictEqual(security.verifySecurityQualificationEnvelope(tamperedEnvelope).valid, false));
check(() => assert.strictEqual(security.verifySecurityQualificationEnvelope(tamperedEnvelope).reasonCode, 'QUALIFICATION_HASH_MISMATCH'));

// Missing a mandatory control holds qualification.
const missing = envelope(records.slice(1));
check(() => assert.strictEqual(missing.status, security.SECURITY_QUALIFICATION_STATUS.HOLD_REQUIRED_CONTROLS));
check(() => assert.strictEqual(missing.issues.includes(`MISSING_REQUIRED_CONTROL:${CONTROLS[0]}`), true));

// Failed evidence does not qualify a control.
const failed = records.map((record, index) => index === 0 ? evidence(record.controlClass, { outcome: security.SECURITY_EVIDENCE_OUTCOME.FAIL }) : record);
const failedResult = envelope(failed);
check(() => assert.strictEqual(failedResult.status, security.SECURITY_QUALIFICATION_STATUS.HOLD_CONTROL_FAILURE));
check(() => assert.strictEqual(failedResult.issues[0], `NO_PASSING_EVIDENCE:${CONTROLS[0]}`));

// Stale and future verification evidence both fail freshness.
const stale = records.map((record, index) => index === 0 ? evidence(record.controlClass, { observedAt: '2026-08-01T05:00:00Z', verifiedAt: '2026-08-01T06:00:00Z', reviewedAt: '2026-08-01T07:00:00Z' }) : record);
const staleResult = envelope(stale, { maximumEvidenceAgeDaysByControl: agePolicy(1) });
check(() => assert.strictEqual(staleResult.status, security.SECURITY_QUALIFICATION_STATUS.HOLD_STALE_EVIDENCE));
const future = records.map((record, index) => index === 0 ? evidence(record.controlClass, { observedAt: '2026-09-09T05:00:00Z', verifiedAt: '2026-09-09T06:00:00Z', reviewedAt: '2026-09-09T07:00:00Z' }) : record);
const futureResult = envelope(future);
check(() => assert.strictEqual(futureResult.status, security.SECURITY_QUALIFICATION_STATUS.HOLD_STALE_EVIDENCE));

// Same-person preparation/review cannot satisfy the independent-review requirement.
const selfReviewed = records.map((record, index) => index === 0 ? evidence(record.controlClass, { preparedBy: 'SAME-REVIEWER', reviewedBy: 'SAME-REVIEWER' }) : record);
const selfReviewedResult = envelope(selfReviewed);
check(() => assert.strictEqual(selfReviewedResult.status, security.SECURITY_QUALIFICATION_STATUS.HOLD_REVIEW_EVIDENCE));

// CI evidence cannot be relabelled as production evidence; exact commit is also fail-closed.
const wrongEnvironment = envelope(records, { expectedEnvironment: security.SECURITY_EVIDENCE_ENVIRONMENT.PRODUCTION });
check(() => assert.strictEqual(wrongEnvironment.status, security.SECURITY_QUALIFICATION_STATUS.HOLD_SCOPE_MISMATCH));
check(() => assert.strictEqual(wrongEnvironment.productionSecurityValidated, false));
const wrongCommit = records.map((record, index) => index === 0 ? evidence(record.controlClass, { exactCommitSha: OTHER_COMMIT }) : record);
const wrongCommitResult = envelope(wrongCommit);
check(() => assert.strictEqual(wrongCommitResult.status, security.SECURITY_QUALIFICATION_STATUS.HOLD_SCOPE_MISMATCH));

// A production-labelled set may reach only independent validation readiness, never production-security certification.
const productionRecords = CONTROLS.map((control) => evidence(control, { environment: security.SECURITY_EVIDENCE_ENVIRONMENT.PRODUCTION }));
const productionEnvelope = envelope(productionRecords, { expectedEnvironment: security.SECURITY_EVIDENCE_ENVIRONMENT.PRODUCTION, qualificationId: 'W17A-PROD-Q' });
check(() => assert.strictEqual(productionEnvelope.status, security.SECURITY_QUALIFICATION_STATUS.READY_FOR_INDEPENDENT_SECURITY_VALIDATION));
check(() => assert.strictEqual(productionEnvelope.productionSecurityValidated, false));
check(() => assert.strictEqual(productionEnvelope.externalPenetrationTestEstablished, false));
check(() => assert.strictEqual(productionEnvelope.deploymentAuthorized, false));

// Caller-supplied upstream readiness remains mandatory and cannot be inferred by this module.
const upstreamHold = envelope(records, { upstreamSecurityAssessmentStatus: 'HOLD_RLS_EVIDENCE' });
check(() => assert.strictEqual(upstreamHold.status, security.SECURITY_QUALIFICATION_STATUS.HOLD_UPSTREAM_SECURITY_READINESS));
check(() => assert.strictEqual(upstreamHold.independentSecurityValidationRequired, true));

// Duplicate evidence IDs and schema/timing errors fail closed.
const duplicate = [...records, evidence(CONTROLS[1], { evidenceId: records[0].evidenceId })];
const duplicateResult = envelope(duplicate);
check(() => assert.strictEqual(duplicateResult.status, security.SECURITY_QUALIFICATION_STATUS.HOLD_EVIDENCE_INTEGRITY));
expectThrow(() => evidence(CONTROLS[0], { exactCommitSha: 'short' }), /git commit SHA/);
expectThrow(() => evidence(CONTROLS[0], { sourceArtifactHashSha256: 'bad' }), /SHA-256/);
expectThrow(() => security.createSecurityQualificationEvidence({}), /evidenceId|observedAt/);
expectThrow(() => evidence(CONTROLS[0], { observedAt: '2026-09-08T07:00:00Z', verifiedAt: '2026-09-08T06:00:00Z' }), /verifiedAt must be on or after observedAt/);
expectThrow(() => evidence(CONTROLS[0], { reviewedAt: '2026-09-08T05:00:00Z' }), /reviewedAt must be on or after verifiedAt/);
expectThrow(() => envelope(records, { requiredControlClasses: [CONTROLS[0], CONTROLS[0]] }), /must not contain duplicates/);
expectThrow(() => envelope(records, { maximumEvidenceAgeDaysByControl: { [CONTROLS[0]]: 1 } }), /finite non-negative number/);

// Strict calendar and review cutoff regression.
const futureReview=records.map((record,index)=>index===0?evidence(record.controlClass,{reviewedAt:'2026-09-09T07:00:00Z'}):record);
check(()=>assert.strictEqual(envelope(futureReview).status,security.SECURITY_QUALIFICATION_STATUS.HOLD_REVIEW_EVIDENCE));
for(const field of ['observedAt','verifiedAt','reviewedAt']){
 for(const invalid of ['2026-02-30T00:00:00Z','2026-04-31T00:00:00Z','2026-09-08T06:00:00']){
  expectThrow(()=>evidence(CONTROLS[0],{[field]:invalid}),/ISO-compatible timestamp/);
 }
}
check(()=>assert.strictEqual(envelope(records).status,security.SECURITY_QUALIFICATION_STATUS.READY_FOR_INDEPENDENT_SECURITY_VALIDATION));

// Derived authority flags are not authenticated by a content hash.
for(const key of ['cryptographicSignatureVerifiedByThisModule','externalSystemQueriedByThisModule','productionSecurityValidated','pdplComplianceEstablished','penetrationTestEstablished','certifiedSecurityEstablished','mergeAuthorized','deploymentAuthorized','transactionAuthorized']){
 check(()=>assert.strictEqual(security.verifySecurityQualificationEvidence({...records[0],[key]:!records[0][key]}).valid,false));
}
for(const key of ['evidenceEnvironmentIsExplicit','testEvidenceCanQualifyProductionScope','productionSecurityValidated','pdplComplianceEstablished','externalPenetrationTestEstablished','certifiedSecurityEstablished','independentSecurityValidationRequired','humanSecurityApprovalRequired','mergeAuthorized','deploymentAuthorized','transactionAuthorized']){
 check(()=>assert.strictEqual(security.verifySecurityQualificationEnvelope({...ready,[key]:!ready[key]}).valid,false));
}
const absentFlag={...ready};delete absentFlag.mergeAuthorized;
check(()=>assert.strictEqual(security.verifySecurityQualificationEnvelope(absentFlag).valid,false));
let getterCalled=false;
const accessorFlag={...ready};Object.defineProperty(accessorFlag,'deploymentAuthorized',{get(){getterCalled=true;return false;}});
check(()=>assert.strictEqual(security.verifySecurityQualificationEnvelope(accessorFlag).valid,false));
check(()=>assert.strictEqual(getterCalled,false));
const envelopeKeys=['qualificationId','expectedEnvironment','expectedTargetRef','exactCommitSha','upstreamSecurityAssessmentRef','upstreamSecurityAssessmentHashSha256','upstreamSecurityAssessmentStatus','assessedAt','requiredControlClasses','maximumEvidenceAgeDaysByControl','evidenceHashesSha256','controlSummaries','status','issues'];
const envelopeCanonical=v=>Array.isArray(v)?v.map(envelopeCanonical):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,envelopeCanonical(v[k])])):v;
for(const patch of [{status:'UNKNOWN'},{requiredControlClasses:['UNKNOWN']},{requiredControlClasses:[CONTROLS[0],CONTROLS[0]]},{maximumEvidenceAgeDaysByControl:{}},{evidenceHashesSha256:[]},{evidenceHashesSha256:ready.evidenceHashesSha256.map(()=> 'a'.repeat(64))},{evidenceHashesSha256:ready.evidenceHashesSha256.map(()=>null)},{issues:['UNRESOLVED']},{upstreamSecurityAssessmentStatus:'HOLD'}]){
 const modified={...ready,...patch};
 modified.qualificationHashSha256=sha(JSON.stringify(envelopeCanonical(Object.fromEntries(envelopeKeys.map(k=>[k,modified[k]])))));
 check(()=>assert.strictEqual(security.verifySecurityQualificationEnvelope(modified).valid,false));
}
check(()=>assert.strictEqual(security.verifySecurityQualificationEnvelope(JSON.parse(JSON.stringify(ready))).valid,true));

const beforeExact=checks;
const alias={...selfReviewed[0],reviewedBy:'SAME-REVIEWER '};
check(()=>assert.strictEqual(security.verifySecurityQualificationEvidence(alias).valid,false));
check(()=>assert.strictEqual(envelope([alias,...records.slice(1)]).status,security.SECURITY_QUALIFICATION_STATUS.HOLD_EVIDENCE_INTEGRITY));
const extraFail=evidence(CONTROLS[0],{evidenceId:'SYNTHETIC-FAIL',outcome:'FAIL'});
for(const set of [[...records,extraFail],[extraFail,...records]]){
 const conflict=envelope(set);
 check(()=>assert.strictEqual(conflict.status,security.SECURITY_QUALIFICATION_STATUS.HOLD_CONTROL_FAILURE));
 check(()=>assert.ok(conflict.issues.includes('CONFLICTING_CONTROL_EVIDENCE:'+CONTROLS[0])));
 check(()=>assert.strictEqual(security.verifySecurityQualificationEnvelope(conflict).valid,true));
}
for(const [record,verify] of [[records[0],security.verifySecurityQualificationEvidence],[ready,security.verifySecurityQualificationEnvelope]]){
 for(const key of ['commercialGoLiveAuthorized','productionAuthorized','arbitraryExtension']){
  check(()=>assert.strictEqual(verify({...record,[key]:true}).valid,false));
 }
 const injected=JSON.parse(JSON.stringify(record));Object.defineProperty(injected,'__proto__',{value:{synthetic:true},enumerable:true});
 check(()=>assert.strictEqual(verify(injected).valid,false));
 check(()=>assert.strictEqual(verify(JSON.parse(JSON.stringify(record))).valid,true));
}
for(const mutate of [
 x=>x.controlSummaries.pop(),
 x=>x.controlSummaries[0].passingEvidenceIds=[],
 x=>x.controlSummaries[0].evidenceIds=['OTHER'],
 x=>x.controlSummaries[0].maximumEvidenceAgeDays=999,
 x=>x.controlSummaries[0].controlClass=CONTROLS[1],
 x=>x.controlSummaries[0].arbitraryExtension=true,
]){
 const altered=JSON.parse(JSON.stringify(ready));mutate(altered);
 check(()=>assert.strictEqual(security.verifySecurityQualificationEnvelope(altered).valid,false));
 altered.qualificationHashSha256=sha(JSON.stringify(envelopeCanonical(Object.fromEntries(envelopeKeys.map(k=>[k,altered[k]])))));
 check(()=>assert.strictEqual(security.verifySecurityQualificationEnvelope(altered).valid,false));
}
check(()=>assert.strictEqual(security.verifySecurityQualificationEnvelope({...ready,semantics:'AUTHORIZED'}).valid,false));
check(()=>assert.strictEqual(security.verifySecurityQualificationEnvelope(missing).valid,true));
console.log('W17A_EXACT_SECURITY_BINDING=PASS checks='+(checks-beforeExact)+' synthetic_only=true');
const beforeScopeAge=checks;
const mixedTarget=[evidence(CONTROLS[0],{targetRef:'OTHER-SYNTHETIC-TARGET'}),...records.slice(1)];
for(const set of [mixedTarget,[...mixedTarget].reverse()]){
 const out=envelope(set);
 check(()=>assert.strictEqual(out.status,security.SECURITY_QUALIFICATION_STATUS.HOLD_SCOPE_MISMATCH));
 check(()=>assert.ok(out.issues.includes('EVIDENCE_SCOPE_MISMATCH:'+mixedTarget[0].evidenceId)));
 check(()=>assert.strictEqual(security.verifySecurityQualificationEnvelope(out).valid,true));
}
check(()=>assert.strictEqual(envelope(records,{expectedTargetRef:'OTHER-SYNTHETIC-TARGET'}).status,security.SECURITY_QUALIFICATION_STATUS.HOLD_SCOPE_MISMATCH));
expectThrow(()=>envelope(records,{expectedTargetRef:''}),/expectedTargetRef/);
check(()=>assert.strictEqual(ready.expectedTargetRef,'STARTAK-W17A-CANDIDATE'));
check(()=>assert.strictEqual(security.verifySecurityQualificationEnvelope({...ready,expectedTargetRef:'OTHER-SYNTHETIC-TARGET'}).valid,false));
const withoutTarget={...ready};delete withoutTarget.expectedTargetRef;
check(()=>assert.strictEqual(security.verifySecurityQualificationEnvelope(withoutTarget).valid,false));
const staleObservation=[evidence(CONTROLS[0],{observedAt:'2026-07-01T05:00:00Z'}),...records.slice(1)];
check(()=>assert.strictEqual(envelope(staleObservation).status,security.SECURITY_QUALIFICATION_STATUS.HOLD_STALE_EVIDENCE));
const cutoff=[evidence(CONTROLS[0],{observedAt:'2026-09-01T08:00:00Z'}),...records.slice(1)];
check(()=>assert.strictEqual(envelope(cutoff).status,security.SECURITY_QUALIFICATION_STATUS.READY_FOR_INDEPENDENT_SECURITY_VALIDATION));
const beforeCutoff=[evidence(CONTROLS[0],{observedAt:'2026-09-01T07:59:59.999Z'}),...records.slice(1)];
check(()=>assert.strictEqual(envelope(beforeCutoff).status,security.SECURITY_QUALIFICATION_STATUS.HOLD_STALE_EVIDENCE));
const sameOtherTarget=CONTROLS.map(control=>evidence(control,{targetRef:'OTHER-SYNTHETIC-TARGET'}));
const scoped=envelope(sameOtherTarget,{expectedTargetRef:'OTHER-SYNTHETIC-TARGET'});
check(()=>assert.strictEqual(scoped.status,security.SECURITY_QUALIFICATION_STATUS.READY_FOR_INDEPENDENT_SECURITY_VALIDATION));
check(()=>assert.strictEqual(security.verifySecurityQualificationEnvelope(scoped).valid,true));
check(()=>assert.strictEqual(scoped.deploymentAuthorized,false));
console.log('W17A_TARGET_OBSERVATION_BINDING=PASS checks='+(checks-beforeScopeAge)+' synthetic_only=true');
console.log(`WAVE_17A_SECURITY_QUALIFICATION_EVIDENCE=PASS checks=${checks}`);
