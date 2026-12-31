'use strict';

const assert = require('assert/strict');
const { calculateInvestmentCase, STUDY_TYPE } = require('../../src/engines');
const {
  ASSUMPTION_MODEL_VERSION,
  V2_CANONICAL_ASSUMPTIONS,
} = require('../../src/assumptions/assumption-model');
const {
  buildCriticalAssumptionOverrideGovernance,
} = require('../../src/assumptions/critical-assumption-override-governance');
const {
  withAssumptionRegistry,
  evaluateSavedDealAssumptionRegistry,
} = require('../../src/assumptions/saved-deal-assumption-registry');
const { validateSavedDealRecord } = require('../../src/validation/saved-deal-schema');
const gold = require(require('../config/paths').getGoldBaselinePath());

const goldInputs = gold['RE-GOLD-002_existing_building'].inputs;
const baseInputs = {
  ...goldInputs,
  // Independent P22/P23 preconditions so P25 is the only decision-governance
  // variable under test.
  leaseYears: goldInputs.holdPeriod + 1,
  exitCapRate: 0.07,
  exitTransferFeeRate: 0.05,
  leverageEnabled: false,
};

function runV2(assumptionRegistry) {
  return calculateInvestmentCase({
    studyType: STUDY_TYPE.EXISTING_BUILDING,
    inputs: baseInputs,
    leverageEnabled: false,
    assumptionModelVersion: ASSUMPTION_MODEL_VERSION.V2,
    assumptionRegistry,
  });
}

function completeOverride(value = 0.06) {
  return [{
    id: 'maintenanceRate',
    value,
    unit: 'ratio',
    critical: true,
    override: true,
    overrideReason: 'P25 deterministic test override',
    sourceType: 'INTERNAL_APPROVED_EVIDENCE',
    sourceReference: 'P25-TEST-SOURCE-001',
    sourceDate: '2026-09-29T00:00:00.000Z',
    evidenceCount: 1,
    confidence: 'HIGH',
    owner: 'investment-team',
    reviewer: 'model-risk',
    approver: 'investment-committee',
    approvalReference: 'P25-TEST-APPROVAL-001',
    approvedAt: '2026-09-29T01:00:00.000Z',
    approvalStatus: 'APPROVED',
    expiresAt: '2099-12-31T00:00:00.000Z',
  }];
}

const baseline = runV2(undefined);
assert.equal(baseline.criticalAssumptionOverrideGovernance.status, 'NO_OVERRIDES');
assert.equal(baseline.criticalAssumptionOverrideGovernance.decisionReady, true);
assert.equal(baseline.assumptionModelDisclosure.userApprovedAssumptions, false,
  'canonical V2 baseline must not be represented as user approval evidence');

const { evaluateP25FinancialWhatIf, P25_WHAT_IF_STATUS } = require('../../src/engines');
const terms = {
  studyType: STUDY_TYPE.EXISTING_BUILDING, inputs: baseInputs, leverageEnabled: false,
  asOf: '2026-11-27T00:00:00.000Z', assumptionModelVersion: ASSUMPTION_MODEL_VERSION.V2,
};
function checkIsolation(assumptionRegistry) {
  const result = runV2(assumptionRegistry);
  assert.equal(result.decisionStatus, 'INCOMPLETE_INPUTS');
  assert.equal(result.criticalAssumptionOverrideGovernance.status, 'HOLD_UNSUPPORTED_OVERRIDE_PATH');
  assert.equal(result.appliedCriticalAssumptionOverrides, false);
  assert.equal(result.analyticalResultsOnly, true);
  for (const key of ['NOI', 'npv', 'irr']) assert.equal(result[key], baseline[key]);
  const scenario = evaluateP25FinancialWhatIf({ ...terms, assumptionRegistry });
  assert.equal(scenario.financialDecisionAuthorized, false);
  assert.equal(scenario.transactionAuthorized, false);
  assert.equal(scenario.independentApprovalVerified, false);
  return scenario;
}
const approved = completeOverride();
const review = buildCriticalAssumptionOverrideGovernance({ ...terms, assumptionRegistry: approved });
assert.equal(review.status, 'READY');
assert.equal(review.resolvedOverrides.maintenanceRate, 0.06);
assert.equal(review.overrides[0].baselineValue, V2_CANONICAL_ASSUMPTIONS.maintenanceRate);
assert.ok(Math.abs(review.overrides[0].absoluteDelta - 0.01) < 1e-12);
assert.ok(Math.abs(review.overrides[0].percentDelta - 0.2) < 1e-12);
const analysis = checkIsolation(approved);
assert.equal(analysis.status, P25_WHAT_IF_STATUS.ANALYTICAL_HOLD);
assert.ok(analysis.whatIf.NOI < baseline.NOI);
for (const key of ['NOI', 'npv', 'irr']) {
  assert.equal(analysis.baseline[key], baseline[key]);
  assert.ok(Number.isFinite(analysis.whatIf[key]));
  assert.equal(analysis.deltas[key], analysis.whatIf[key] - baseline[key]);
}
for (const [patch, reasons] of [
  [{ sourceReference: null }, ['SOURCE_EVIDENCE_REQUIRED']],
  [{ approver: null, approvalReference: null, approvedAt: null, approvalStatus: 'PENDING' },
    ['APPROVER_REQUIRED', 'APPROVAL_REFERENCE_REQUIRED', 'APPROVAL_DATE_REQUIRED', 'APPROVAL_STATUS_REQUIRED']],
  [{ value: '0.06' }, ['NUMERIC_VALUE_REQUIRED']],
]) {
  const rejected = checkIsolation([{ ...approved[0], ...patch }]);
  assert.equal(rejected.status, P25_WHAT_IF_STATUS.INVALID);
  assert.equal(rejected.whatIf, null);
  for (const reason of reasons) assert.ok(rejected.reasonCodes.includes('CRITICAL_OVERRIDE_' + reason + ':maintenanceRate'));
}

// A raw input value is still unable to bypass the V2 canonical baseline.
const rawInputAttempt = calculateInvestmentCase({
  studyType: STUDY_TYPE.EXISTING_BUILDING,
  inputs: { ...baseInputs, maintenanceRate: 0.50 },
  leverageEnabled: false,
  assumptionModelVersion: ASSUMPTION_MODEL_VERSION.V2,
});
assert.equal(rawInputAttempt.NOI, baseline.NOI,
  'top-level raw economic input cannot masquerade as an approved V2 critical override');

// P25 hardening: a serialized payload must not be able to forge the former
// string transport key used internally for resolved overrides. The canonical
// entry point must either reject the unknown field or ignore it economically.
let serializedTransportSpoofBlocked = false;
try {
  const serializedTransportSpoof = calculateInvestmentCase({
    studyType: STUDY_TYPE.EXISTING_BUILDING,
    inputs: {
      ...baseInputs,
      __p25CriticalAssumptionOverrides: { maintenanceRate: 0.99 },
    },
    leverageEnabled: false,
    assumptionModelVersion: ASSUMPTION_MODEL_VERSION.V2,
  });
  serializedTransportSpoofBlocked = serializedTransportSpoof.NOI === baseline.NOI
    && serializedTransportSpoof.criticalAssumptionOverrideGovernance.status === 'NO_OVERRIDES';
} catch (error) {
  serializedTransportSpoofBlocked = true;
}
assert.equal(serializedTransportSpoofBlocked, true,
  'serialized/raw payload must not forge the internal critical-override transport capability');

// Duplicate critical overrides are ambiguous: do not choose one silently.
const duplicateGovernance = buildCriticalAssumptionOverrideGovernance({
  assumptionModelVersion: ASSUMPTION_MODEL_VERSION.V2,
  assumptionRegistry: [...completeOverride(0.06), ...completeOverride(0.07)],
});
assert.equal(duplicateGovernance.decisionReady, false);
assert.equal(duplicateGovernance.resolvedOverrides.maintenanceRate, undefined);
assert.ok(duplicateGovernance.blockers.includes('DUPLICATE_CRITICAL_OVERRIDE:maintenanceRate'));

// Persistence is structural, not an approval factory. Incomplete evidence must
// remain loadable for remediation, then evaluate to HOLD.
const savedBase = {
  id: 'p25-saved',
  name: 'P25 Saved Deal',
  mode: 'building',
  inputs: baseInputs,
  savedAt: '2026-09-29T00:00:00.000Z',
  assumptionModelVersion: ASSUMPTION_MODEL_VERSION.V2,
};
const persistableIncomplete = [{
  id: 'maintenanceRate',
  value: 0.06,
  critical: true,
  override: true,
  owner: 'investment-team',
  confidence: 'MEDIUM',
}];
assert.throws(() => withAssumptionRegistry(savedBase, persistableIncomplete),
  error => error.reasonCode === 'OVERRIDE_REASON_REQUIRED');
persistableIncomplete[0].overrideReason = 'Review maintenance budget';
const savedIncomplete = withAssumptionRegistry(savedBase, persistableIncomplete);
assert.doesNotThrow(() => validateSavedDealRecord(savedIncomplete));
const evaluatedIncomplete = evaluateSavedDealAssumptionRegistry(savedIncomplete, {
  asOf: '2026-09-29T00:00:00.000Z',
});
assert.equal(evaluatedIncomplete.status, 'HOLD');
assert.equal(evaluatedIncomplete.assumptions[0].approver, null);
assert.equal(evaluatedIncomplete.assumptions[0].approvalReference, null);
assert.equal(evaluatedIncomplete.assumptions[0].approvedAt, null);
assert.equal(evaluatedIncomplete.assumptions[0].approvalStatus, null);

// LEGACY is compatibility-only and P25 override metadata must not alter its
// economics or create an artificial approval path.
const legacyNoRegistry = calculateInvestmentCase({
  studyType: STUDY_TYPE.EXISTING_BUILDING,
  inputs: baseInputs,
  leverageEnabled: false,
  assumptionModelVersion: ASSUMPTION_MODEL_VERSION.LEGACY,
});
const legacyWithRegistry = calculateInvestmentCase({
  studyType: STUDY_TYPE.EXISTING_BUILDING,
  inputs: baseInputs,
  leverageEnabled: false,
  assumptionModelVersion: ASSUMPTION_MODEL_VERSION.LEGACY,
  assumptionRegistry: completeOverride(0.06),
});
assert.equal(legacyWithRegistry.NOI, legacyNoRegistry.NOI);
assert.equal(legacyWithRegistry.npv, legacyNoRegistry.npv);
assert.equal(legacyWithRegistry.criticalAssumptionOverrideGovernance.status, 'HOLD_UNSUPPORTED_OVERRIDE_PATH');

console.log('CRITICAL_ASSUMPTION_OVERRIDE_GOVERNANCE_P25=PASS');
