'use strict';

const assert = require('assert/strict');
const {
  UI_MODE,
  createUiWorkspace,
  hydrateUiDeal,
  calculateUiInvestmentState,
  buildUiDisclosureViewModel,
} = require('../../src/assumptions/ui-integration-controller');
const {
  ASSUMPTION_MODEL_VERSION,
  V2_CANONICAL_ASSUMPTIONS,
} = require('../../src/assumptions/assumption-model');
const gold = require(require('../config/paths').getGoldBaselinePath());

const goldInputs = gold['RE-GOLD-002_existing_building'].inputs;
const governedInputs = {
  ...goldInputs,
  leaseYears: goldInputs.holdPeriod + 1,
  exitCapRate: 0.07,
  exitTransferFeeRate: 0.05,
  leverageEnabled: false,
};

function overrideRecord({ complete = true } = {}) {
  const record = {
    id: 'maintenanceRate',
    value: 0.06,
    unit: 'ratio',
    critical: true,
    override: true,
    overrideReason: 'P25 UI governance regression',
    sourceType: 'INTERNAL_APPROVED_EVIDENCE',
    sourceReference: 'P25-UI-SOURCE-001',
    sourceDate: '2026-09-29T00:00:00.000Z',
    evidenceCount: 1,
    confidence: 'HIGH',
    owner: 'investment-team',
    reviewer: 'model-risk',
    approver: 'investment-committee',
    approvalReference: 'P25-UI-APPROVAL-001',
    approvedAt: '2026-09-29T01:00:00.000Z',
    approvalStatus: 'APPROVED',
    expiresAt: '2099-12-31T00:00:00.000Z',
  };
  if (!complete) {
    delete record.sourceReference;
    delete record.approver;
    delete record.approvalReference;
    delete record.approvedAt;
    record.approvalStatus = 'PENDING';
  }
  return record;
}

// Fresh V2 UI state must not fabricate provenance or approval evidence.
const fresh = createUiWorkspace({ mode: UI_MODE.BUILDING, defaultInputs: governedInputs });
assert.equal(fresh.assumptionModelVersion, ASSUMPTION_MODEL_VERSION.V2);
assert.equal(fresh.assumptionRegistry, undefined);
assert.equal(fresh.transactionAuthorized, false);
assert.equal(fresh.inputs.maintenanceRate, V2_CANONICAL_ASSUMPTIONS.maintenanceRate);
assert.equal(Object.prototype.hasOwnProperty.call(fresh.inputs, 'exitCapRate'), false,
  'fresh building workspace must still require explicit exit-cap evidence');
assert.equal(Object.prototype.hasOwnProperty.call(fresh.inputs, 'exitTransferFeeRate'), false,
  'fresh building workspace must still require explicit exit-cost evidence');

const { withAssumptionRegistry } = require('../../src/assumptions/saved-deal-assumption-registry');
for (const complete of [true, false]) {
  const registry = [overrideRecord({ complete })];
  const saved = withAssumptionRegistry({
    id: 'p25-ui', name: 'P25 UI', mode: UI_MODE.BUILDING, inputs: governedInputs,
    assumptionModelVersion: ASSUMPTION_MODEL_VERSION.V2,
  }, registry);
  const restored = hydrateUiDeal({ record: JSON.parse(JSON.stringify(saved)), defaultInputs: goldInputs });
  assert.deepEqual(restored.assumptionRegistry, registry);
  assert.equal(restored.transactionAuthorized, false);
  const state = calculateUiInvestmentState({ ...restored, includePurchaseAlternative: true });
  assert.equal(state.assumptionOverrideHold, true);
  assert.equal(state.transactionAuthorized, false);
  assert.equal(state.results.decisionStatus, 'INCOMPLETE_INPUTS');
  assert.equal(state.results.appliedCriticalAssumptionOverrides, false);
  for (const field of ['purchasePriceQualification', 'purchaseAlternative', 'purchaseCeilingCertificate']) {
    assert.equal(state.results[field], null);
  }
  for (const locale of ['ar-SA', 'en']) {
    const view = buildUiDisclosureViewModel({ governance: state.governance, locale });
    assert.equal(view.criticalOverrideHold, true);
    assert.equal(view.criticalOverrideIndependentlyApproved, false);
    assert.equal(view.userApprovedAssumptions, false);
    assert.equal(view.canonicalDefaultsAreApprovalEvidence, false);
    assert.equal(view.transactionAuthorized, false);
    assert.equal(view.sensitivityReady, false);
    assert.ok(view.criticalOverrideNotice.includes(locale === 'en' ? 'not qualified' : 'غير مؤهل'));
  }
}
console.log('CRITICAL_ASSUMPTION_OVERRIDE_UI_GOVERNANCE_P25=PASS');
