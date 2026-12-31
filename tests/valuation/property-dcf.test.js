'use strict';
const assert = require('node:assert/strict');
const { propertyFixture, observed } = require('./property-dcf-fixture');
const { createProjectProfile } = require('../../src/project-model/project-profile');
const { createValuationRequest, orchestrateValuationStage } = require('../../src/valuation-intelligence');
const profile = createProjectProfile({
  projectId: 'PROJECT-DCF', assetClasses: ['OFFICE'], lifecycleStage: 'STABILIZED',
  investmentStrategy: 'CORE_INCOME', incomeModel: 'LEASE_INCOME',
});
const evidencePolicy = { minEvidenceCount: 5, maxLowGradeRatio: 1, maxAssumptionBurdenRatio: 0 };
function run(overrides, options = {}) {
  const stage = orchestrateValuationStage(createValuationRequest({
    caseId: 'CASE-DCF', projectId: profile.projectId, projectProfile: profile, evidencePolicy,
    methodInputs: { INCOME_DCF: propertyFixture(overrides) }, ...options,
  }));
  return { stage, method: stage.methods.find(m => m.method === 'INCOME_DCF') };
}
const { stage, method } = run();
assert.equal(method.state, 'AVAILABLE', JSON.stringify(method));
assert.equal(method.indication.evidence.length, 5);
assert.equal(method.indication.components.calculation.xirr, null);
assert.ok(Math.abs(method.indication.value - 1374000 / Math.pow(1.1, 365 / 365.2425)) < 1e-7);
assert.equal(stage.finalValue, null);
assert.equal(run({}, { evidencePolicy: null }).method.state, 'HOLD');
assert.equal(run({}, { methodInputs: {} }).method.state, 'UNAVAILABLE');
for (const override of [
  { projectId: 'OTHER' }, { caseId: 'OTHER' }, { currency: 'USD' }, { basis: 'MARKET_RENT' },
  { assetClass: 'RETAIL' }, { propertyRef: '' }, { cashflowBasis: 'ENTERPRISE' },
  { terminalDate: '2027-01-02' }, { valuationDate: '2025-01-01' }, { terminalNoiSar: 0 },
  { exitCapRate: 0.05 }, { terminalEvidence: null }, { terminalSellingCostsRate: -1 },
  { cashflowEvidence: { ...observed('rent'), status: 'CONFLICT' } },
  { entryEvidence: { ...observed('entry'), observedAt: '2026-01-02' } },
  { cashflows: [{ date: '2026-01-01', amount: -50000 }, propertyFixture().cashflows[1]] },
  { cashflows: [...propertyFixture().cashflows, propertyFixture().cashflows[1]] },
]) {
  assert.equal(run(override).method.state, 'HOLD', JSON.stringify(override));
  assert.equal(run(override).stage.finalValue, null);
}
console.log('Property DCF scope, arithmetic and holds passed');
