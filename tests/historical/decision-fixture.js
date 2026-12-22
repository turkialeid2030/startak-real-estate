'use strict';
const {
  C4_REVIEW_RECOMMENDATION,
  C4_REPORT_CLASSIFICATION,
} = require('../../src/contracts/governed-deal-decision');
const {
  C3_VALUATION_RECONCILIATION_SCHEMA_VERSION,
  RECONCILIATION_GATE_STATUS,
  VALUATION_VALUE_SCOPE,
} = require('../../src/contracts/valuation-reconciliation');
const {
  computeC3ResultHash,
  buildGovernedDealDecision,
} = require('../../src/decision-intelligence/governed-deal-decision');
function hash(char) {
  return char.repeat(64);
}

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function minimalReconciliation() {
  const method = {
    id: 'market-c5',
    approachFamily: 'MARKET',
    valueScope: 'WHOLE_PROPERTY',
    modelVersion: 'WHOLE_PROPERTY_SALES_COMPARISON_1.0',
    sourceStatus: 'WHOLE_PROPERTY_MARKET_VALUE_INDICATION_READY',
    propertyRef: 'PROPERTY-C5-001',
    valuationDate: '2026-09-29T00:00:00.000Z',
    valueSar: 11200000,
    calculationHashSha256: hash('1'),
    sourceResultHashSha256: hash('2'),
    verifiedBy: 'reviewer-c5',
    verificationReference: 'VERIFY-C5',
    verifiedAt: '2026-09-30T07:00:00.000Z',
    blockers: [],
  };
  const core = {
    version: 'C3_VALUATION_RECONCILIATION_GOVERNANCE_V1',
    schemaVersion: C3_VALUATION_RECONCILIATION_SCHEMA_VERSION,
    propertyRef: 'PROPERTY-C5-001',
    valuationDate: '2026-09-29T00:00:00.000Z',
    valuationScope: VALUATION_VALUE_SCOPE.WHOLE_PROPERTY,
    asOf: '2026-09-30T08:00:00.000Z',
    status: RECONCILIATION_GATE_STATUS.READY,
    decisionReady: true,
    reconciliationPolicyId: 'C5-FIXTURE-POLICY',
    dependencyStatus: { c1: 'READY', c2: 'READY' },
    marketContextBinding: { bindingId: 'C5-MARKET-CONTEXT' },
    methodCoverage: {
      eligibleMethodCount: 1,
      eligibleApproachFamilies: ['MARKET'],
      requiredApproachFamilies: ['MARKET'],
      requiredFamilyCoverageRatio: 1,
    },
    eligibleMethodIndications: [method],
    reconciliationInstruction: { instructionId: 'C5-REC' },
    weightedTrace: [],
    candidateWeightedValueSar: 11200000,
    analyticalRangeLowSar: 10800000,
    analyticalRangeHighSar: 11600000,
    spreadRatio: 800000 / 11200000,
    analyticalConfidenceClass: 'MODERATE',
    analyticalValueIndicationSar: 11200000,
    blockers: [],
    warnings: [],
  };
  return {
    ...core,
    resultHashSha256: computeC3ResultHash(core),
    c1ReevaluatedInternally: true,
    c2ReevaluatedInternally: true,
    marketContextBindingRequired: true,
    valuationScopeEnforced: true,
    professionalReconciliationInstructionUsed: true,
    automaticMethodSelection: false,
    automaticReconciliationWeightsGenerated: false,
    statisticalConfidenceClaimed: false,
    finalValuationConclusionEstablished: false,
    certifiedValuationEstablished: false,
    transactionAuthorized: false,
    publicAiAuthorized: false,
    semantics: 'C5 regression fixture',
  };
}

function governedDecision(reviewed=true) {
  const reconciliation = minimalReconciliation();
  return buildGovernedDealDecision({
    caseId: 'CASE-C5-001',
    projectId: 'PROJECT-C5-001',
    propertyRef: 'PROPERTY-C5-001',
    valuationDate: '2026-09-29T00:00:00.000Z',
    reconciliation,
    evidenceLineage: {
      c1ResultHashSha256: hash('a'),
      c2ResultHashSha256: hash('b'),
      reconciliationResultHashSha256: reconciliation.resultHashSha256,
      sourceEvidenceHashes: [hash('c')],
      methodSourceResultHashesById: {
        'market-c5': hash('2'),
      },
    },
    generatedAt: '2026-09-30T09:00:00.000Z',
    maxReconciliationAgeHours: 24,
    humanReview: reviewed ? {
      reviewerId: 'investment-reviewer-c5',
      recommendation: C4_REVIEW_RECOMMENDATION.CONTINUE_DUE_DILIGENCE,
      rationale: 'Continue governed diligence; separate approval authority remains required.',
      reviewedAt: '2026-09-30T08:30:00.000Z',
    } : undefined,
  });
}

function savedDeal(overrides = {}) {
  return {
    id: 'DEAL-C5-001',
    name: 'C5 governed saved deal',
    mode: 'building',
    inputs: { buildingPrice: 12000000, rentPerSqm: 1500 },
    savedAt: '2026-09-30T09:05:00.000Z',
    valuationCase: {
      schemaVersion: 1,
      projectId: 'PROJECT-C5-001',
      classification: {},
      incomePolicy: {},
    },
    governedDealDecision: governedDecision(),
    ...overrides,
  };
}

module.exports={hash,clone,minimalReconciliation,governedDecision,savedDeal};
