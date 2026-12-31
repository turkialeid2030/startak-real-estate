'use strict';

const assert = require('assert/strict');
const { calculateInvestmentCase, STUDY_TYPE } = require('../../src/engines');
const { ASSUMPTION_MODEL_VERSION } = require('../../src/assumptions/assumption-model');
const {
  buildCriticalAssumptionOverrideGovernance,
} = require('../../src/assumptions/critical-assumption-override-governance');
const gold = require(require('../config/paths').getGoldBaselinePath());

const goldInputs = gold['RE-GOLD-002_existing_building'].inputs;
const baseInputs = {
  ...goldInputs,
  leaseYears: goldInputs.holdPeriod + 1,
  exitCapRate: 0.07,
  exitTransferFeeRate: 0.05,
  leverageEnabled: false,
};

function completeOverride() {
  return [{
    id: 'maintenanceRate',
    value: 0.06,
    unit: 'ratio',
    critical: true,
    override: true,
    overrideReason: 'P25 temporal-governance regression',
    sourceType: 'INTERNAL_APPROVED_EVIDENCE',
    sourceReference: 'P25-TEMPORAL-SOURCE-001',
    sourceDate: '2020-01-01T00:00:00.000Z',
    evidenceCount: 1,
    confidence: 'HIGH',
    owner: 'investment-team',
    reviewer: 'model-risk',
    approver: 'investment-committee',
    approvalReference: 'P25-TEMPORAL-APPROVAL-001',
    approvedAt: '2020-01-02T00:00:00.000Z',
    approvalStatus: 'APPROVED',
    expiresAt: '2099-12-31T00:00:00.000Z',
  }];
}

function runV2(registry) {
  return calculateInvestmentCase({
    studyType: STUDY_TYPE.EXISTING_BUILDING,
    inputs: baseInputs,
    leverageEnabled: false,
    assumptionModelVersion: ASSUMPTION_MODEL_VERSION.V2,
    assumptionRegistry: registry,
  });
}

const { evaluateP25FinancialWhatIf, P25_WHAT_IF_STATUS } = require('../../src/engines');
const baseline = runV2(undefined);
const asOf = '2026-09-29T00:00:00.000Z';
for (const [patch, reason] of [
  [{}, null],
  [{ expiresAt: asOf }, null],
  [{ expiresAt: '2026-09-28T23:59:59.999Z' }, 'EXPIRED'],
  [{ expiresAt: '2026-02-30' }, 'EXPIRY_DATE_INVALID'],
  [{ approvedAt: '2026-09-29T00:00:00.001Z' }, 'APPROVAL_DATE_IN_FUTURE'],
  [{ sourceDate: '2026-09-29T00:00:00.001Z' }, 'SOURCE_DATE_IN_FUTURE'],
]) {
  const assumptionRegistry = [{ ...completeOverride()[0], ...patch }];
  const result = runV2(assumptionRegistry);
  assert.equal(result.decisionStatus, 'INCOMPLETE_INPUTS');
  assert.equal(result.appliedCriticalAssumptionOverrides, false);
  for (const key of ['NOI', 'npv', 'irr']) assert.equal(result[key], baseline[key]);
  const scenario = evaluateP25FinancialWhatIf({
    studyType: STUDY_TYPE.EXISTING_BUILDING, inputs: baseInputs, leverageEnabled: false,
    assumptionModelVersion: ASSUMPTION_MODEL_VERSION.V2, assumptionRegistry, asOf,
  });
  assert.equal(scenario.transactionAuthorized, false);
  if (reason) {
    assert.equal(scenario.status, P25_WHAT_IF_STATUS.INVALID);
    assert.equal(scenario.whatIf, null);
    assert.ok(scenario.reasonCodes.includes('CRITICAL_OVERRIDE_' + reason + ':maintenanceRate'));
  } else {
    assert.equal(scenario.status, P25_WHAT_IF_STATUS.ANALYTICAL_HOLD);
    assert.ok(scenario.whatIf.NOI < baseline.NOI);
  }
}

// The lower-level governance helper supports a deterministic as-of boundary for
// audit/replay tests; callers cannot turn invalid temporal evidence into READY.
const deterministicExpired = completeOverride();
deterministicExpired[0].expiresAt = '2026-09-28T23:59:59.000Z';
const deterministicGovernance = buildCriticalAssumptionOverrideGovernance({
  assumptionModelVersion: ASSUMPTION_MODEL_VERSION.V2,
  assumptionRegistry: deterministicExpired,
  asOf: '2026-09-29T00:00:00.000Z',
});
assert.equal(deterministicGovernance.decisionReady, false);
assert.ok(deterministicGovernance.blockers.includes('CRITICAL_OVERRIDE_EXPIRED:maintenanceRate'));

assert.throws(() => buildCriticalAssumptionOverrideGovernance({
  assumptionModelVersion: ASSUMPTION_MODEL_VERSION.V2,
  assumptionRegistry: completeOverride(),
  asOf: 'invalid-as-of',
}), /asOf must be a valid date/);

console.log('CRITICAL_ASSUMPTION_OVERRIDE_TEMPORAL_GOVERNANCE_P25=PASS');
