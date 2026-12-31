'use strict';

const assert = require('assert');
const {
  TRUTH_STATUS,
  VERIFICATION_STATUS,
} = require('../../src/document-intelligence/contracts');
const {
  EVIDENCE_SOURCE_ROLE,
  EVIDENCE_SENSITIVITY_CLASS,
  EXTRACTOR_TYPE,
  PROFESSIONAL_REVIEW_OUTCOME,
  createProfessionalEvidenceChainRecord,
  recordProfessionalEvidenceReview,
  validateProfessionalEvidenceChainIntegrity,
} = require('../../src/document-intelligence/professional-evidence-chain');
const {
  TITLE_SURVEY_VERIFICATION_STATUS,
  PROPERTY_EVIDENCE_CLASS,
  verifyGovernedTitleSurveyPropertyEvidence,
} = require('../../src/property/governed-title-survey-verification');

let checks = 0;
function check(condition, message) {
  assert.ok(condition, message);
  checks += 1;
}

const {CASE_ID,PROPERTY_REF,AS_OF,DEFAULT_VERIFIED_AT,KEY,policy,reviewedEvidence,buildGoodEvidence,verify}=require('./title-fixture');
const good = buildGoodEvidence();
const ready = verify(good);
check(ready.status === TITLE_SURVEY_VERIFICATION_STATUS.READY_FOR_PROFESSIONAL_REVIEW, 'complete governed title/survey evidence is ready for professional review');
check(ready.professionalReviewReady === true, 'ready state is limited to professional review readiness');
check(ready.legalTitleValidityEstablished === false && ready.transactionAuthorized === false, 'C8 never establishes legal title validity or transaction authority');
check(ready.automaticUnderwritingAdoption === false && ready.financialEngineInputsWritten === false, 'C8 never writes financial-engine inputs');
check(/^[a-f0-9]{64}$/.test(ready.resultHashSha256), 'C8 result is hash-bound');
check(ready.findings.some((item) => item.evidenceClass === PROPERTY_EVIDENCE_CLASS.ENCUMBRANCE && item.normalizedValue === 'NONE'), 'encumbrance evidence is surfaced with provenance');
check(ready.reconciliationChecks.find((item) => item.key === KEY.AREA).status === 'AGREEMENT', 'area values inside explicit tolerance reconcile');

const reversed = verify([...good].reverse());
check(reversed.resultHashSha256 === ready.resultHashSha256, 'canonical sorting makes result deterministic across evidence input order');

const noSurvey = verify(good.filter((record) => record.sourceRole !== EVIDENCE_SOURCE_ROLE.SURVEY));
check(noSurvey.status === TITLE_SURVEY_VERIFICATION_STATUS.HOLD_EVIDENCE, 'missing required survey source fails closed');
check(noSurvey.reasons.some((reason) => reason === `REQUIRED_SOURCE_ROLE_MISSING:${EVIDENCE_SOURCE_ROLE.SURVEY}`), 'missing required source role is explicit');

const noPlan = verify(good.filter((record) => record.fact.key !== KEY.PLAN));
check(noPlan.status === TITLE_SURVEY_VERIFICATION_STATUS.HOLD_EVIDENCE, 'missing required plan key fails closed');
check(noPlan.reasons.some((reason) => reason === `REQUIRED_PROPERTY_KEY_MISSING:${KEY.PLAN}`), 'missing material key is explicit');

const ownerMismatchEvidence = good.filter((record) => record.recordId !== 'CHAIN-OWNER-REG');
ownerMismatchEvidence.push(reviewedEvidence({ id: 'OWNER-REG-BAD', key: KEY.OWNER, value: 'OWNER-999', sourceRole: EVIDENCE_SOURCE_ROLE.REAL_ESTATE_REGISTRY }));
const ownerMismatch = verify(ownerMismatchEvidence);
check(ownerMismatch.status === TITLE_SURVEY_VERIFICATION_STATUS.MATERIAL_PROPERTY_DATA_CONFLICT, 'owner disagreement blocks C8');
check(ownerMismatch.reasons.includes(`OWNER_MISMATCH:${KEY.OWNER}`), 'owner mismatch has explicit reason code');

const areaMismatchEvidence = good.filter((record) => record.recordId !== 'CHAIN-AREA-SURVEY');
areaMismatchEvidence.push(reviewedEvidence({ id: 'AREA-SURVEY-BAD', key: KEY.AREA, value: 1005, unit: 'sqm', valueType: 'NUMBER', sourceRole: EVIDENCE_SOURCE_ROLE.SURVEY }));
const areaMismatch = verify(areaMismatchEvidence);
check(areaMismatch.status === TITLE_SURVEY_VERIFICATION_STATUS.MATERIAL_PROPERTY_DATA_CONFLICT, 'area outside explicit tolerance blocks C8');
check(areaMismatch.reasons.includes(`LAND_AREA_MISMATCH:${KEY.AREA}`), 'area mismatch has explicit reason code');

const areaUnitEvidence = good.filter((record) => record.recordId !== 'CHAIN-AREA-SURVEY');
areaUnitEvidence.push(reviewedEvidence({ id: 'AREA-SURVEY-UNIT', key: KEY.AREA, value: 1001, unit: 'sqft', valueType: 'NUMBER', sourceRole: EVIDENCE_SOURCE_ROLE.SURVEY }));
const areaUnitMismatch = verify(areaUnitEvidence);
check(areaUnitMismatch.reasons.includes(`LAND_AREA_UNIT_MISMATCH:${KEY.AREA}`), 'C8 does not silently convert area units');

const staleEvidence = good.filter((record) => record.recordId !== 'CHAIN-OWNER-REG');
staleEvidence.push(reviewedEvidence({ id: 'OWNER-REG-STALE', key: KEY.OWNER, value: 'OWNER-001', sourceRole: EVIDENCE_SOURCE_ROLE.REAL_ESTATE_REGISTRY, verifiedAt: '2026-08-01T12:00:00Z' }));
const stale = verify(staleEvidence);
check(stale.status === TITLE_SURVEY_VERIFICATION_STATUS.HOLD_FRESHNESS, 'stale evidence fails closed under supplied max-age policy');
check(stale.reasons.some((reason) => reason.startsWith('EVIDENCE_STALE:')), 'staleness reason is explicit');

const futureEvidence = good.filter((record) => record.recordId !== 'CHAIN-OWNER-REG');
futureEvidence.push(reviewedEvidence({ id: 'OWNER-REG-FUTURE', key: KEY.OWNER, value: 'OWNER-001', sourceRole: EVIDENCE_SOURCE_ROLE.REAL_ESTATE_REGISTRY, verifiedAt: '2026-10-01T12:00:00Z' }));
const future = verify(futureEvidence);
check(future.status === TITLE_SURVEY_VERIFICATION_STATUS.HOLD_FRESHNESS, 'future verification timestamp fails closed');
check(future.reasons.some((reason) => reason.startsWith('EVIDENCE_VERIFICATION_TIMESTAMP_IN_FUTURE:')), 'future timestamp reason is explicit');

const missingTimestampEvidence = good.filter((record) => record.recordId !== 'CHAIN-OWNER-REG');
missingTimestampEvidence.push(reviewedEvidence({ id: 'OWNER-REG-NO-TIME', key: KEY.OWNER, value: 'OWNER-001', sourceRole: EVIDENCE_SOURCE_ROLE.REAL_ESTATE_REGISTRY, verifiedAt: null }));
const missingTimestamp = verify(missingTimestampEvidence);
check(missingTimestamp.status === TITLE_SURVEY_VERIFICATION_STATUS.HOLD_FRESHNESS, 'missing verification timestamp fails closed');

const unverifiedEvidence = good.filter((record) => record.recordId !== 'CHAIN-OWNER-REG');
unverifiedEvidence.push(reviewedEvidence({ id: 'OWNER-REG-UNVERIFIED', key: KEY.OWNER, value: 'OWNER-001', sourceRole: EVIDENCE_SOURCE_ROLE.REAL_ESTATE_REGISTRY, verified: false }));
const unverified = verify(unverifiedEvidence);
check(unverified.status === TITLE_SURVEY_VERIFICATION_STATUS.HOLD_EVIDENCE, 'unverified critical evidence is inadmissible');

const tamperTarget = good[0];
const tampered = {
  ...tamperTarget,
  fact: { ...tamperTarget.fact, normalizedValue: 'OWNER-TAMPERED' },
};
check(validateProfessionalEvidenceChainIntegrity(tampered) === false, 'current evidence chain rejects replaced fact payload');
const tamperedEvidence = [tampered, ...good.slice(1)];
const tamperResult = verify(tamperedEvidence);
check(tamperResult.status === TITLE_SURVEY_VERIFICATION_STATUS.HOLD_INTEGRITY, 'C8 closes fact/projection tamper gap and fails closed');
check(tamperResult.reasons.some((reason) => reason.startsWith('EVIDENCE_CHAIN_OR_FACT_BINDING_FAILED:')), 'fact/projection binding failure is explicit');

const policyWithoutAreaTolerance = policy({ numericToleranceByKey: {} });
const noTolerance = verify(good, policyWithoutAreaTolerance);
check(noTolerance.status === TITLE_SURVEY_VERIFICATION_STATUS.HOLD_POLICY, 'land-area verification requires explicit tolerance policy');

const activeEncumbranceEvidence = good.filter((record) => record.recordId !== 'CHAIN-ENC-REG');
activeEncumbranceEvidence.push(reviewedEvidence({ id: 'ENC-REG-ACTIVE', key: KEY.ENCUMBRANCE, value: 'ACTIVE', sourceRole: EVIDENCE_SOURCE_ROLE.REAL_ESTATE_REGISTRY }));
const blockedFinding = verify(activeEncumbranceEvidence);
check(blockedFinding.status === TITLE_SURVEY_VERIFICATION_STATUS.HOLD_MATERIAL_FINDING, 'policy-declared blocking encumbrance value holds C8');
check(blockedFinding.findings.some((item) => item.normalizedValue === 'ACTIVE'), 'blocking finding remains visible with provenance');

const nonBlockingPolicy = policy({ blockingFindingValuesByKey: {} });
const surfacedOnly = verify(activeEncumbranceEvidence, nonBlockingPolicy);
check(surfacedOnly.status === TITLE_SURVEY_VERIFICATION_STATUS.READY_FOR_PROFESSIONAL_REVIEW, 'material finding does not become a hard gate unless policy explicitly says so');
check(surfacedOnly.findings.some((item) => item.normalizedValue === 'ACTIVE'), 'non-blocking finding is still surfaced');

const incompleteFreshnessPolicy = policy({
  maxAgeDaysBySourceRole: {
    [EVIDENCE_SOURCE_ROLE.TITLE_DEED]: 60,
    [EVIDENCE_SOURCE_ROLE.SURVEY]: 60,
  },
});
const policyHold = verify(good, incompleteFreshnessPolicy);
check(policyHold.status === TITLE_SURVEY_VERIFICATION_STATUS.HOLD_POLICY, 'missing required-role freshness policy fails closed');

console.log(`C8_GOVERNED_TITLE_SURVEY_PROPERTY_EVIDENCE=PASS checks=${checks}`);
