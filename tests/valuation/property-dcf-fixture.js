'use strict';

const { EVIDENCE_GRADE } = require('../../src/valuation-intelligence/contracts');
function observed(sourceRef) {
  return { sourceRef, sourceType: 'SYNTHETIC', status: 'OBSERVED', observedAt: '2025-12-31',
    grade: EVIDENCE_GRADE.E_MARKET_OBSERVATION };
}
function propertyFixture(overrides = {}) {
  return {
    caseId: 'CASE-DCF', projectId: 'PROJECT-DCF', propertyRef: 'BUILDING-01', assetClass: 'OFFICE',
    currency: 'SAR', basis: 'MARKET_VALUE', valuationDate: '2026-01-01',
    cashflowBasis: 'UNLEVERED_REAL_PROPERTY_ONLY',
    cashflows: [{ date: '2026-01-01', amount: 0 }, { date: '2027-01-01', amount: 100000 }],
    discountRate: 0.1, entryCapRate: 0.07, exitCapRate: 0.08, terminalNoiSar: 104000,
    terminalSellingCostsRate: 0.02, terminalDate: '2027-01-01',
    cashflowEvidence: observed('rents'), discountRateEvidence: observed('discount'),
    entryEvidence: observed('entry'), exitEvidence: observed('exit'), terminalEvidence: observed('terminal'),
    ...overrides,
  };
}
module.exports = { propertyFixture, observed };
