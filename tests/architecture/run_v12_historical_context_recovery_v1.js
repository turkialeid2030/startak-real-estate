'use strict';
// Historical synthetic fixtures adapted to current explicit context and chronology.
// Original assertions and full historical artifacts remain in their original PRs.

// Historical PR #491 — scoped fixture replay
{
'use strict';

const assert = require('assert/strict');
const {
  MARKET_EVIDENCE_TYPE,
  MARKET_EVIDENCE_CLASS,
  MARKET_VERIFICATION_STATUS,
  MARKET_RESOLUTION_METHOD,
  MARKET_GATE_STATUS,
} = require('../../src/contracts/market-evidence');
const {
  evaluateMarketEvidenceBundle,
} = require('../../src/market/market-evidence-governance');
const {
  POLICY_VERSION,
  MARKET_INTERPRETATION_STATUS,
  MARKET_INTERPRETATION_DIMENSION,
  computeMarketEvidenceHash,
  computeMarketInterpretationPolicyHash,
  evaluateGovernedMarketInterpretation,
} = require('../../src/market/governed-market-interpretation');

const AS_OF = '2026-09-30T19:00:00.000Z';
const MARKET_CONTEXT_ID = 'c10-riyadh-office-market-001';
const GEOGRAPHY_KEY = 'SA-RIYADH-OLAYA';
const ASSET_TYPE = 'OFFICE';
const TRUSTED_VERIFIER = 'C10-TEST-VERIFIER';
const FRESHNESS_POLICY = 'C10-TEST-FRESHNESS';
const MINIMUM_POLICY = 'C10-TEST-MINIMUM';
const INTERPRETATION_POLICY = 'C10-TEST-INTERPRETATION-POLICY';

const GOVERNED_MINIMUM_POLICIES = Object.freeze({
  [MINIMUM_POLICY]: Object.freeze({
    [MARKET_EVIDENCE_TYPE.MARKET_LIQUIDITY_INDICATOR]: 1,
    [MARKET_EVIDENCE_TYPE.SALE_PRICE_INDEX]: 1,
  }),
});

function liquidityRecord(overrides = {}) {
  return {
    id: 'c10-liquidity-2026-q3',
    marketContextId: MARKET_CONTEXT_ID,
    geographyKey: GEOGRAPHY_KEY,
    assetType: ASSET_TYPE,
    evidenceType: MARKET_EVIDENCE_TYPE.MARKET_LIQUIDITY_INDICATOR,
    evidenceClass: MARKET_EVIDENCE_CLASS.AUTHORITATIVE_AGGREGATE,
    normalizedValue: { turnoverRatePct: 5, unit: 'PERCENT' },
    sourceId: 'REGA_REAL_ESTATE_INDICATORS',
    sourceReference: 'REGA-LIQUIDITY-2026-Q3',
    sourceUrl: 'https://rei.rega.gov.sa/ar',
    seriesKey: 'REGA-OFFICE-LIQUIDITY-RIYADH',
    periodKey: '2026-Q3',
    resolutionMethod: MARKET_RESOLUTION_METHOD.OFFICIAL_PUBLISHED_INDICATOR,
    verificationStatus: MARKET_VERIFICATION_STATUS.VERIFIED,
    verifiedBy: TRUSTED_VERIFIER,
    verificationReference: 'C10-VERIFY-LIQUIDITY-2026-Q3',
    freshnessPolicyId: FRESHNESS_POLICY,
    effectiveAt: '2026-09-29T10:00:00.000Z',
    observedAt: '2026-09-30T10:00:00.000Z',
    validUntil: '2026-10-31T23:59:59.000Z',
    ...overrides,
  };
}

function saleIndexRecord(overrides = {}) {
  return {
    id: 'c10-sale-index-2026-q3',
    marketContextId: MARKET_CONTEXT_ID,
    geographyKey: GEOGRAPHY_KEY,
    assetType: ASSET_TYPE,
    evidenceType: MARKET_EVIDENCE_TYPE.SALE_PRICE_INDEX,
    evidenceClass: MARKET_EVIDENCE_CLASS.AUTHORITATIVE_AGGREGATE,
    normalizedValue: { yearOnYearChangePct: 3.5, unit: 'PERCENT' },
    sourceId: 'GASTAT_REAL_ESTATE_INDICES',
    sourceReference: 'GASTAT-REPI-2026-Q3',
    sourceUrl: 'https://www.stats.gov.sa/',
    seriesKey: 'GASTAT-REPI-OFFICE-RIYADH',
    periodKey: '2026-Q3',
    resolutionMethod: MARKET_RESOLUTION_METHOD.OFFICIAL_PUBLISHED_INDICATOR,
    verificationStatus: MARKET_VERIFICATION_STATUS.VERIFIED,
    verifiedBy: TRUSTED_VERIFIER,
    verificationReference: 'C10-VERIFY-INDEX-2026-Q3',
    freshnessPolicyId: FRESHNESS_POLICY,
    effectiveAt: '2026-09-29T10:00:00.000Z',
    observedAt: '2026-09-30T10:00:00.000Z',
    validUntil: '2026-10-31T23:59:59.000Z',
    ...overrides,
  };
}

function askingRecord(overrides = {}) {
  return {
    id: 'c10-asking-1',
    marketContextId: MARKET_CONTEXT_ID,
    geographyKey: GEOGRAPHY_KEY,
    assetType: ASSET_TYPE,
    evidenceType: MARKET_EVIDENCE_TYPE.ASKING_SALE_LISTING,
    evidenceClass: MARKET_EVIDENCE_CLASS.SUPPLEMENTAL_ASKING,
    normalizedValue: { turnoverRatePct: 99, unit: 'PERCENT' },
    sourceId: 'COMMERCIAL-LISTING-SITE',
    sourceReference: 'LISTING-C10-1',
    sourceUrl: 'https://example.com/listing/c10-1',
    resolutionMethod: MARKET_RESOLUTION_METHOD.COMMERCIAL_LISTING,
    verificationStatus: MARKET_VERIFICATION_STATUS.UNVERIFIED,
    observedAt: '2026-09-30T10:00:00.000Z',
    ...overrides,
  };
}

function marketInput(evidenceRecords = [liquidityRecord(), saleIndexRecord()], overrides = {}) {
  return {
    marketContextId: MARKET_CONTEXT_ID,
    geographyKey: GEOGRAPHY_KEY,
    assetType: ASSET_TYPE,
    evidenceRecords,
    asOf: AS_OF,
    requiredEvidenceTypes: [
      MARKET_EVIDENCE_TYPE.MARKET_LIQUIDITY_INDICATOR,
      MARKET_EVIDENCE_TYPE.SALE_PRICE_INDEX,
    ],
    trustedVerifierIds: [TRUSTED_VERIFIER],
    governedFreshnessPolicyIds: [FRESHNESS_POLICY],
    minimumCountPolicyId: MINIMUM_POLICY,
    governedMinimumCountPolicies: GOVERNED_MINIMUM_POLICIES,
    ...overrides,
  };
}

function defaultRules() {
  return [
    {
      ruleId: 'LIQUIDITY-TURNOVER',
      dimension: MARKET_INTERPRETATION_DIMENSION.LIQUIDITY,
      evidenceId: 'c10-liquidity-2026-q3',
      evidenceType: MARKET_EVIDENCE_TYPE.MARKET_LIQUIDITY_INDICATOR,
      metricField: 'turnoverRatePct',
      unitField: 'unit',
      expectedUnit: 'PERCENT',
      bands: [
        { bandId: 'LOW', label: 'LOW_LIQUIDITY', minInclusive: null, maxExclusive: 5 },
        { bandId: 'BALANCED', label: 'BALANCED_LIQUIDITY', minInclusive: 5, maxExclusive: 10 },
        { bandId: 'HIGH', label: 'HIGH_LIQUIDITY', minInclusive: 10, maxExclusive: null },
      ],
    },
    {
      ruleId: 'SALE-YOY-MOVEMENT',
      dimension: MARKET_INTERPRETATION_DIMENSION.SALE_MARKET_MOVEMENT,
      evidenceId: 'c10-sale-index-2026-q3',
      evidenceType: MARKET_EVIDENCE_TYPE.SALE_PRICE_INDEX,
      metricField: 'yearOnYearChangePct',
      unitField: 'unit',
      expectedUnit: 'PERCENT',
      bands: [
        { bandId: 'DECLINING', label: 'DECLINING', minInclusive: null, maxExclusive: 0 },
        { bandId: 'STABLE_TO_GROWING', label: 'STABLE_TO_GROWING', minInclusive: 0, maxExclusive: 5 },
        { bandId: 'STRONG_GROWTH', label: 'STRONG_GROWTH', minInclusive: 5, maxExclusive: null },
      ],
    },
  ];
}

function buildPolicy(input = marketInput(), overrides = {}) {
  const upstream = evaluateMarketEvidenceBundle(input);
  assert.equal(upstream.status, MARKET_GATE_STATUS.READY, 'test policy requires C2-ready upstream evidence');
  const core = {
    version: POLICY_VERSION,
    policyId: INTERPRETATION_POLICY,
    marketContextId: MARKET_CONTEXT_ID,
    geographyKey: GEOGRAPHY_KEY,
    assetType: ASSET_TYPE,
    marketEvidenceHash: computeMarketEvidenceHash(upstream),
    reviewedBy: 'C10-TEST-PROFESSIONAL-REVIEWER',
    reviewReference: 'C10-POLICY-REVIEW-001',
    reviewedAt: '2026-09-30T18:00:00.000Z',
    rules: defaultRules(),
    ...overrides,
  };
  return { ...core, policyHash: computeMarketInterpretationPolicyHash(core) };
}

function evaluate(input = marketInput(), policy = buildPolicy(input), registryOverrides = null) {
  const registry = registryOverrides || { [INTERPRETATION_POLICY]: policy };
  return evaluateGovernedMarketInterpretation({ marketContextId: MARKET_CONTEXT_ID, geographyKey: GEOGRAPHY_KEY, assetType: ASSET_TYPE,
    marketEvidenceInput: input,
    interpretationPolicyId: INTERPRETATION_POLICY,
    governedInterpretationPolicies: registry,
  });
}

const baseInput = marketInput();
const basePolicy = buildPolicy(baseInput);
const ready = evaluate(baseInput, basePolicy);
assert.equal(ready.status, MARKET_INTERPRETATION_STATUS.READY_FOR_PROFESSIONAL_MARKET_REVIEW);
assert.equal(ready.interpretations.length,2);
assert.equal(ready.interpretations[0].classification,'BALANCED_LIQUIDITY');
assert.equal(ready.interpretations[0].value,5);
assert.equal(ready.interpretations[1].classification,'STABLE_TO_GROWING');
assert.equal(ready.transactionAuthorized,false);
const absent=evaluateGovernedMarketInterpretation({marketEvidenceInput:baseInput,interpretationPolicyId:INTERPRETATION_POLICY,governedInterpretationPolicies:{[INTERPRETATION_POLICY]:basePolicy}});
assert.ok(absent.blockers.includes('C10_MARKET_SCOPE_MISMATCH'));
console.log("V12_HISTORICAL_PR_491=PASS");
}

// Historical PR #493 — scoped fixture replay
{
'use strict';

const assert = require('assert/strict');
const {
  LEASE_EVIDENCE_SOURCE,
  LEASE_VERIFICATION_STATUS,
  ESCALATION_TYPE,
  RECOVERY_TYPE,
  createLeaseEvidenceRecord,
  createVerifiedRentRollSnapshot,
  reconcileLeaseIncomeEvidence,
} = require('../../src/market/lease-income-evidence');
const {
  POLICY_VERSION,
  INCOME_ASSET_STATUS,
  createGovernedTenantStrengthAssessment,
  tenantAssessmentBindings,
  computeIncomeAssetReviewPolicyHash,
  evaluateGovernedIncomeAssetIntelligence,
} = require('../../src/income/governed-income-asset-intelligence');

const CASE_ID = 'CASE-C11-001';
const PROPERTY_REF = 'PROPERTY-C11-001';
const AS_OF = '2026-09-07T00:00:00.000Z';
const POLICY_ID = 'C11-TEST-POLICY';

function verification(id) {
  return {
    status: LEASE_VERIFICATION_STATUS.VERIFIED,
    verifiedByRef: 'USER:C11-LEASE-REVIEWER',
    verifiedAt: '2026-09-06T10:00:00Z',
    evidenceRef: `verify://${id}`,
  };
}

function lease({
  leaseId,
  unitRef,
  tenantRef,
  areaSqm,
  annualRentSar,
  expiryDate,
  sourceHash,
} = {}) {
  return createLeaseEvidenceRecord({
    leaseId,
    caseId: CASE_ID,
    propertyRef: PROPERTY_REF,
    unitRef,
    tenantRef,
    leaseInterestRef: 'LEASEHOLD-OCCUPANCY',
    areaSqm,
    baseAnnualRentSar: annualRentSar,
    contractedAnnualRentSarAsOfDate: annualRentSar,
    startDate: '2025-01-01T00:00:00Z',
    expiryDate,
    escalation: { type: ESCALATION_TYPE.NONE },
    breakOptions: [],
    renewalOptions: [],
    incentives: [],
    recoveries: { type: RECOVERY_TYPE.NONE },
    sourceClass: LEASE_EVIDENCE_SOURCE.VERIFIED_EXECUTED_LEASE,
    sourceRef: `SOURCE-${leaseId}`,
    sourceDocumentHashSha256: sourceHash.repeat(64),
    verification: verification(leaseId),
    capturedAt: '2026-09-06T09:00:00Z',
  });
}

const l1 = lease({
  leaseId: 'L1', unitRef: 'U1', tenantRef: 'TENANT-A', areaSqm: 600,
  annualRentSar: 600000, expiryDate: '2027-09-07T00:00:00Z', sourceHash: 'a',
});
const l2 = lease({
  leaseId: 'L2', unitRef: 'U2', tenantRef: 'TENANT-B', areaSqm: 250,
  annualRentSar: 250000, expiryDate: '2030-12-31T23:59:59Z', sourceHash: 'b',
});
const l3 = lease({
  leaseId: 'L3', unitRef: 'U3', tenantRef: 'TENANT-B', areaSqm: 150,
  annualRentSar: 200000, expiryDate: '2031-12-31T23:59:59Z', sourceHash: 'c',
});

function rentRoll(overrides = {}) {
  return createVerifiedRentRollSnapshot({
    snapshotId: 'RR-C11-001',
    caseId: CASE_ID,
    propertyRef: PROPERTY_REF,
    asOfDate: AS_OF,
    totalLettableAreaSqm: 1200,
    occupiedAreaSqm: 1000,
    annualContractRentSar: 1050000,
    activeLeaseCount: 3,
    sourceRef: 'SOURCE-C11-RENT-ROLL',
    sourceDocumentHashSha256: 'd'.repeat(64),
    verification: verification('RR-C11'),
    capturedAt: '2026-09-06T09:00:00Z',
    ...overrides,
  });
}

function incomePacket(snapshot = rentRoll(), leaseRecords = [l1, l2, l3]) {
  return reconcileLeaseIncomeEvidence({
    caseId: CASE_ID,
    propertyRef: PROPERTY_REF,
    leaseRecords,
    rentRollSnapshot: snapshot,
    asOfDate: AS_OF,
    annualRentToleranceSar: 0,
    occupiedAreaToleranceSqm: 0,
  });
}

function assessment(tenantRef, band, hashChar) {
  return createGovernedTenantStrengthAssessment({
    assessmentId: `ASSESS-${tenantRef}`,
    caseId: CASE_ID,
    propertyRef: PROPERTY_REF,
    tenantRef,
    strengthBand: band,
    methodologyRef: 'METHOD:C11-PROFESSIONAL-TENANT-STRENGTH-V1',
    evidenceRefs: [`evidence://${tenantRef}/financials`, `evidence://${tenantRef}/review`],
    assessedByRef: 'USER:C11-CREDIT-REVIEWER',
    assessedAt: '2026-09-06T12:00:00Z',
    validUntil: '2027-09-06T23:59:59Z',
    reviewEvidenceRef: `review://${tenantRef}/${hashChar}`,
  });
}

const assessments = [
  assessment('TENANT-A', 'PROFESSIONALLY_REVIEWED_A', 'a'),
  assessment('TENANT-B', 'PROFESSIONALLY_REVIEWED_B', 'b'),
];

function policy(packet, snapshot, assessmentSet = assessments, overrides = {}) {
  const core = {
    version: POLICY_VERSION,
    policyId: POLICY_ID,
    caseId: CASE_ID,
    propertyRef: PROPERTY_REF,
    asOfDate: AS_OF,
    incomeEvidencePacketHashSha256: packet.incomeEvidencePacketHashSha256,
    rentRollHashSha256: snapshot.rentRollHashSha256,
    tenantAssessmentBindings: tenantAssessmentBindings(assessmentSet),
    minimumOccupancyRatio: 0.8,
    maximumTopTenantRentShare: 0.7,
    maximumTopThreeTenantRentShare: 1,
    expiryConcentrationRules: [
      { horizonMonths: 12, maximumRentShare: 0.6 },
      { horizonMonths: 60, maximumRentShare: 1 },
    ],
    reviewedByRef: 'USER:C11-ASSET-REVIEWER',
    reviewedAt: '2026-09-07T00:00:00Z',
    reviewEvidenceRef: 'review://c11/policy/001',
    ...overrides,
  };
  return { ...core, policyHashSha256: computeIncomeAssetReviewPolicyHash(core) };
}

function evaluate(packet, snapshot, assessmentSet, selectedPolicy) {
  return evaluateGovernedIncomeAssetIntelligence({ leaseRecords: [l1,l2,l3],
    incomeEvidencePacket: packet,
    rentRollSnapshot: snapshot,
    tenantStrengthAssessments: assessmentSet,
    reviewPolicyId: POLICY_ID,
    governedReviewPolicies: { [POLICY_ID]: selectedPolicy },
  });
}

const snapshot = rentRoll();
const packet = incomePacket(snapshot);
const basePolicy = policy(packet, snapshot);
const ready = evaluate(packet, snapshot, assessments, basePolicy);

assert.equal(ready.status,INCOME_ASSET_STATUS.READY_FOR_PROFESSIONAL_INCOME_ASSET_REVIEW,JSON.stringify(ready.blockers));
assert.equal(ready.metrics.annualContractRentSar,1050000);
assert.equal(ready.metrics.occupiedAreaSqm,1000);
assert.equal(ready.metrics.vacantAreaSqm,200);
assert.equal(ready.metrics.topTenantRentShare,600000/1050000);
assert.equal(ready.transactionAuthorized,false);
const late=evaluate(packet,snapshot,assessments,policy(packet,snapshot,assessments,{reviewedAt:'2026-09-07T12:00:00Z'}));
assert.ok(late.blockers.includes('C11_POLICY_REVIEW_AFTER_AS_OF'));
const absent=evaluateGovernedIncomeAssetIntelligence({incomeEvidencePacket:packet,rentRollSnapshot:snapshot,tenantStrengthAssessments:assessments,reviewPolicyId:POLICY_ID,governedReviewPolicies:{[POLICY_ID]:basePolicy}});
assert.ok(absent.blockers.includes('C11_ORIGINAL_LEASE_RECORDS_REQUIRED'));
console.log("V12_HISTORICAL_PR_493=PASS");
}

// Historical PR #514 — scoped fixture replay
{
'use strict';

const assert = require('assert');
const {
  MARKET_EVIDENCE_LEVEL,
  MARKET_TRANSACTION_TYPE,
  MARKET_VERIFICATION_STATUS,
  createComparableEvidenceRecord,
} = require('../../src/market/comparable-evidence');
const {
  REVIEW_STATUS,
  SHOCK_CLASS,
  EVIDENCE_STATE,
  IMPACT_ACTION,
  ADJUSTMENT_DIRECTION,
  ADJUSTMENT_METHOD,
  createPolicyShockEvidence,
  createProfessionalComparableImpact,
  createPolicyShockReviewPolicy,
  evaluateGovernedPolicyShockComparableImpact,
} = require('../../src/market/governed-policy-shock-comparable-impact');

const H = 'a'.repeat(64);
const AS_OF = '2026-10-01T08:00:00Z';

function comparable(id, unitValue, transactionDate = '2026-08-01T00:00:00Z') {
  return createComparableEvidenceRecord({
    comparableId: id,
    caseId: 'CASE-C19',
    sourcePropertyRef: `PROP-${id}`,
    assetType: 'LAND',
    transactionType: MARKET_TRANSACTION_TYPE.SALE,
    evidenceLevel: MARKET_EVIDENCE_LEVEL.OFFICIAL_REGISTERED_TRANSACTION,
    sourceName: 'OFFICIAL_SOURCE',
    sourceRef: `SRC-${id}`,
    sourceDate: '2026-08-02T00:00:00Z',
    transactionDate,
    location: { city: 'Riyadh', district: 'Test' },
    areaSqm: 1000,
    amountSar: unitValue * 1000,
    verification: {
      status: MARKET_VERIFICATION_STATUS.VERIFIED,
      verifiedByRef: 'VERIFY-1',
      verifiedAt: '2026-08-03T00:00:00Z',
      evidenceRef: `EV-${id}`,
    },
    capturedAt: '2026-08-04T00:00:00Z',
  });
}

function shock(id, shockClass = SHOCK_CLASS.TRANSFER_COST_TAX_OR_FEE, effectiveAt = '2026-11-01T00:00:00Z') {
  return createPolicyShockEvidence({
    shockEvidenceId: id,
    caseId: 'CASE-C19',
    marketScopeRef: 'RIYADH-LAND',
    shockClass,
    evidenceState: EVIDENCE_STATE.SATISFIED,
    sourceCapability: 'C2S_GOVERNED_SOURCE_INTELLIGENCE',
    sourceRecordId: `REC-${id}`,
    sourceRecordHashSha256: H,
    sourceStatus: 'VERIFIED_EXTERNAL_EVIDENCE',
    sourceReference: `REF-${id}`,
    knownAt: '2026-09-20T00:00:00Z',
    effectiveAt,
    reviewedByRef: 'PROF-1',
    reviewEvidenceRef: `REVIEW-${id}`,
    reviewedAt: '2026-09-21T00:00:00Z',
    validUntil: '2027-01-01T00:00:00Z',
  });
}

function impact(id, c, s, action, extra = {}) {
  return createProfessionalComparableImpact({
    impactId: id,
    caseId: 'CASE-C19',
    comparableId: c.comparableId,
    comparableHashSha256: c.comparableHashSha256,
    shockEvidenceHashSha256: s.shockEvidenceHashSha256,
    action,
    rationaleRef: `RATIONALE-${id}`,
    preparedByRef: 'ANALYST-1',
    preparedAt: '2026-09-22T00:00:00Z',
    reviewedByRef: 'PROF-1',
    reviewedAt: '2026-09-23T00:00:00Z',
    reviewEvidenceRef: `REVIEW-IMPACT-${id}`,
    validUntil: '2027-01-01T00:00:00Z',
    ...extra,
  });
}

function policy(comparables, shocks, impacts, overrides = {}) {
  return createPolicyShockReviewPolicy({
    policyId: 'POL-C19',
    caseId: 'CASE-C19',
    marketScopeRef: 'RIYADH-LAND',
    allowedShockClasses: [SHOCK_CLASS.TRANSFER_COST_TAX_OR_FEE, SHOCK_CLASS.RENTAL_REGULATION],
    allowedImpactActions: Object.values(IMPACT_ACTION),
    shockEvidenceHashesSha256: shocks.map((s) => s.shockEvidenceHashSha256),
    comparableHashesSha256: comparables.map((c) => c.comparableHashSha256),
    impactHashesSha256: impacts.map((i) => i.impactHashSha256),
    requireFullComparableShockMatrix: true,
    reviewedByRef: 'PROF-1',
    reviewEvidenceRef: 'POLICY-REVIEW-1',
    reviewedAt: '2026-09-24T00:00:00Z',
    validUntil: '2027-01-01T00:00:00Z',
    ...overrides,
  });
}

const c1 = comparable('C1', 1000);
const c2 = comparable('C2', 1200);
const s1 = shock('S1');
const i1 = impact('I1', c1, s1, IMPACT_ACTION.APPLY_SCENARIO_ADJUSTMENT, {
  adjustmentDirection: ADJUSTMENT_DIRECTION.DECREASE,
  adjustmentMethod: ADJUSTMENT_METHOD.PERCENT_OF_BASE,
  adjustmentMagnitude: 0.05,
});
const i2 = impact('I2', c2, s1, IMPACT_ACTION.NO_SCENARIO_ADJUSTMENT);
const p1 = policy([c1, c2], [s1], [i1, i2]);

const ready = evaluateGovernedPolicyShockComparableImpact({ caseId: 'CASE-C19', marketScopeRef: 'RIYADH-LAND', comparables: [c2, c1], shockEvidence: [s1], impacts: [i2, i1], reviewPolicy: p1, asOf: AS_OF });
assert.equal(ready.status,REVIEW_STATUS.READY_FOR_PROFESSIONAL_POLICY_SHOCK_REVIEW);
assert.equal(ready.scenarioImpacts.find(x=>x.impactId==='I1').scenarioUnitValueSarPerSqm,950);
assert.equal(ready.scenarioImpacts.find(x=>x.impactId==='I2').scenarioUnitValueSarPerSqm,1200);
assert.equal(ready.transactionAuthorized,false);
const absent=evaluateGovernedPolicyShockComparableImpact({comparables:[c2,c1],shockEvidence:[s1],impacts:[i2,i1],reviewPolicy:p1,asOf:AS_OF});
assert.ok(absent.blockers.includes('C19_CONTEXT_SCOPE_REQUIRED'));
console.log("V12_HISTORICAL_PR_514=PASS");
}

// Historical PR #516 — scoped fixture replay
{
'use strict';

const assert = require('assert');
const {
  POLICY_VERSION,
  REVIEW_STATUS,
  SIGNAL_CLASS,
  OBSERVATION_STATE,
  METRIC_TYPE,
  ANALYSIS_TYPE,
  SOURCE_TIER,
  createUrbanGrowthAccessibilityEvidence,
  computeEvidenceHash,
  verifyEvidenceIntegrity,
  createProfessionalUrbanGrowthAccessibilityPair,
  computePairHash,
  verifyComparisonPairIntegrity,
  createUrbanGrowthAccessibilityReviewPolicy,
  computePolicyHash,
  verifyReviewPolicyIntegrity,
  evaluateGovernedUrbanGrowthAccessibility,
} = require('../../src/market/governed-urban-growth-accessibility');

const AS_OF = '2026-10-01T12:00:00Z';
const H1 = '1'.repeat(64);
const H2 = '2'.repeat(64);
const H3 = '3'.repeat(64);
const H4 = '4'.repeat(64);
const H5 = '5'.repeat(64);

function makeEvidence(suffix, signalKey, signalClass, metricType, metricUnit, metricValue, referenceAt, overrides = {}) {
  return createUrbanGrowthAccessibilityEvidence({
    evidenceId: `EVID-${suffix}`,
    caseId: 'CASE-20',
    propertyRef: 'PROP-20',
    marketScopeRef: 'MARKET-20',
    signalKey,
    signalClass,
    observationState: OBSERVATION_STATE.OBSERVED_EXISTING,
    metricType,
    metricUnit,
    metricValue,
    sourceCapability: `UPSTREAM-${signalKey}`,
    sourceProvider: `SOURCE-${signalKey}`,
    sourceTier: SOURCE_TIER.A_OFFICIAL_AUTHORITATIVE,
    sourceRecordId: `RECORD-${suffix}`,
    sourceRecordHashSha256: H1,
    sourceStatus: 'GOVERNED_REVIEW_READY',
    sourceReference: `REF-${suffix}`,
    provenanceVerified: true,
    knownAt: '2026-09-29T08:00:00Z',
    referenceAt,
    reviewedByRef: `REVIEWER-${suffix}`,
    reviewEvidenceRef: `REVIEW-${suffix}`,
    reviewedAt: '2026-09-29T10:00:00Z',
    validUntil: '2026-10-15T00:00:00Z',
    ...overrides,
  });
}

function makePair(id, analysisType, signalKey, baseline, current, overrides = {}) {
  return createProfessionalUrbanGrowthAccessibilityPair({
    pairId: id,
    caseId: 'CASE-20',
    propertyRef: 'PROP-20',
    marketScopeRef: 'MARKET-20',
    signalKey,
    analysisType,
    baselineEvidenceHashSha256: baseline.evidenceHashSha256,
    currentEvidenceHashSha256: current.evidenceHashSha256,
    rationaleRef: `RATIONALE-${id}`,
    preparedByRef: `PREPARER-${id}`,
    preparedAt: '2026-09-29T10:30:00Z',
    reviewedByRef: `PAIR-REVIEWER-${id}`,
    reviewEvidenceRef: `PAIR-REVIEW-${id}`,
    reviewedAt: '2026-09-29T11:00:00Z',
    validUntil: '2026-10-15T00:00:00Z',
    ...overrides,
  });
}

function baseFixture() {
  const populationBase = makeEvidence('POP-BASE', 'POPULATION-SIGNAL', SIGNAL_CLASS.POPULATION_OR_HOUSEHOLD_GROWTH, METRIC_TYPE.COUNT, 'persons', 1000, '2025-09-01T00:00:00Z', { sourceRecordHashSha256: H1 });
  const populationCurrent = makeEvidence('POP-CURRENT', 'POPULATION-SIGNAL', SIGNAL_CLASS.POPULATION_OR_HOUSEHOLD_GROWTH, METRIC_TYPE.COUNT, 'persons', 1150, '2026-09-01T00:00:00Z', { sourceRecordHashSha256: H2 });
  const travelBase = makeEvidence('TRAVEL-BASE', 'CBD-TRAVEL-TIME', SIGNAL_CLASS.EMPLOYMENT_OR_ACTIVITY_CENTER_ACCESS, METRIC_TYPE.TRAVEL_TIME_MINUTES, 'minutes', 35, '2025-09-01T00:00:00Z', { sourceRecordHashSha256: H3 });
  const travelCurrent = makeEvidence('TRAVEL-CURRENT', 'CBD-TRAVEL-TIME', SIGNAL_CLASS.EMPLOYMENT_OR_ACTIVITY_CENTER_ACCESS, METRIC_TYPE.TRAVEL_TIME_MINUTES, 'minutes', 28, '2026-09-01T00:00:00Z', { sourceRecordHashSha256: H4 });
  const planned = makeEvidence('PLANNED-CORRIDOR', 'CORRIDOR-PLAN', SIGNAL_CLASS.PLANNED_INFRASTRUCTURE_OR_CORRIDOR, METRIC_TYPE.DISTANCE_METERS, 'meters', 2500, '2028-01-01T00:00:00Z', {
    observationState: OBSERVATION_STATE.PLANNED_COMMITTED_NOT_DELIVERED,
    nonExistingStateRationaleRef: 'OFFICIAL-PLAN-NOT-DELIVERED-20',
    knownAt: '2026-09-20T00:00:00Z',
    reviewedAt: '2026-09-29T10:00:00Z',
    sourceRecordHashSha256: H5,
  });
  const growthPair = makePair('PAIR-POPULATION', ANALYSIS_TYPE.GROWTH_DELTA, 'POPULATION-SIGNAL', populationBase, populationCurrent);
  const accessPair = makePair('PAIR-TRAVEL', ANALYSIS_TYPE.ACCESSIBILITY_DELTA, 'CBD-TRAVEL-TIME', travelBase, travelCurrent);
  const evidence = [populationBase, populationCurrent, travelBase, travelCurrent, planned];
  const pairs = [growthPair, accessPair];
  const policy = createUrbanGrowthAccessibilityReviewPolicy({
    policyId: 'POLICY-20',
    caseId: 'CASE-20',
    propertyRef: 'PROP-20',
    marketScopeRef: 'MARKET-20',
    allowedSignalClasses: Object.values(SIGNAL_CLASS),
    requiredSignalClasses: [
      SIGNAL_CLASS.POPULATION_OR_HOUSEHOLD_GROWTH,
      SIGNAL_CLASS.EMPLOYMENT_OR_ACTIVITY_CENTER_ACCESS,
      SIGNAL_CLASS.PLANNED_INFRASTRUCTURE_OR_CORRIDOR,
    ],
    allowedAnalysisTypes: Object.values(ANALYSIS_TYPE),
    allowedMetricTypes: Object.values(METRIC_TYPE),
    allowedSourceTiers: [SOURCE_TIER.A_OFFICIAL_AUTHORITATIVE, SOURCE_TIER.B_COMMERCIAL_CORROBORATION, SOURCE_TIER.D_LICENSED_PROFESSIONAL],
    allowNonObservedContextEvidence: true,
    evidenceHashesSha256: evidence.map((e) => e.evidenceHashSha256),
    pairHashesSha256: pairs.map((p) => p.pairHashSha256),
    reviewedByRef: 'GOVERNANCE-20',
    reviewEvidenceRef: 'POLICY-REVIEW-20',
    reviewedAt: '2026-09-29T11:30:00Z',
    validUntil: '2026-10-15T00:00:00Z',
  });
  return { evidence, pairs, policy, populationBase, populationCurrent, travelBase, travelCurrent, planned, growthPair, accessPair };
}

function makePolicy(fixture, overrides = {}) {
  return createUrbanGrowthAccessibilityReviewPolicy({
    policyId: overrides.policyId || 'POLICY-20-X',
    caseId: 'CASE-20',
    propertyRef: 'PROP-20',
    marketScopeRef: 'MARKET-20',
    allowedSignalClasses: overrides.allowedSignalClasses || Object.values(SIGNAL_CLASS),
    requiredSignalClasses: overrides.requiredSignalClasses || [SIGNAL_CLASS.POPULATION_OR_HOUSEHOLD_GROWTH],
    allowedAnalysisTypes: overrides.allowedAnalysisTypes || Object.values(ANALYSIS_TYPE),
    allowedMetricTypes: overrides.allowedMetricTypes || Object.values(METRIC_TYPE),
    allowedSourceTiers: overrides.allowedSourceTiers || [SOURCE_TIER.A_OFFICIAL_AUTHORITATIVE, SOURCE_TIER.B_COMMERCIAL_CORROBORATION, SOURCE_TIER.D_LICENSED_PROFESSIONAL],
    allowNonObservedContextEvidence: overrides.allowNonObservedContextEvidence == null ? true : overrides.allowNonObservedContextEvidence,
    evidenceHashesSha256: fixture.evidence.map((e) => e.evidenceHashSha256),
    pairHashesSha256: fixture.pairs.map((p) => p.pairHashSha256),
    reviewedByRef: 'GOVERNANCE-20-X',
    reviewEvidenceRef: 'POLICY-REVIEW-20-X',
    reviewedAt: overrides.reviewedAt || '2026-09-29T11:30:00Z',
    validUntil: overrides.validUntil || '2026-10-15T00:00:00Z',
  });
}

function evaluate(f = baseFixture(), asOf = AS_OF) {
  return evaluateGovernedUrbanGrowthAccessibility({ caseId: 'CASE-20', propertyRef: 'PROP-20', marketScopeRef: 'MARKET-20', evidence: f.evidence, pairs: f.pairs, reviewPolicy: f.policy, asOf });
}

const f = baseFixture();
for (const e of f.evidence) assert(verifyEvidenceIntegrity(e));
for (const p of f.pairs) assert(verifyComparisonPairIntegrity(p));
assert(verifyReviewPolicyIntegrity(f.policy));
assert.strictEqual(computeEvidenceHash(f.populationBase), f.populationBase.evidenceHashSha256);
assert.strictEqual(computePairHash(f.growthPair), f.growthPair.pairHashSha256);
assert.strictEqual(computePolicyHash(f.policy), f.policy.policyHashSha256);
assert.strictEqual(f.policy.version, POLICY_VERSION);

const ready = evaluate(f);
assert.equal(ready.status,REVIEW_STATUS.READY_FOR_PROFESSIONAL_URBAN_GROWTH_ACCESSIBILITY_REVIEW,JSON.stringify(ready.blockers));
assert.equal(ready.review.comparisons.find(x=>x.pairId==='PAIR-POPULATION').absoluteDelta,150);
assert.equal(ready.review.comparisons.find(x=>x.pairId==='PAIR-POPULATION').percentageDelta,15);
assert.equal(ready.review.comparisons.find(x=>x.pairId==='PAIR-TRAVEL').absoluteDelta,-7);
assert.equal(ready.review.comparisons.find(x=>x.pairId==='PAIR-TRAVEL').percentageDelta,-20);
assert.equal(ready.transactionAuthorized,false);
const absent=evaluateGovernedUrbanGrowthAccessibility({evidence:f.evidence,pairs:f.pairs,reviewPolicy:f.policy,asOf:AS_OF});
assert.ok(absent.blockers.includes('C20_CONTEXT_SCOPE_REQUIRED'));
console.log("V12_HISTORICAL_PR_516=PASS");
}

// Historical PR #518 — scoped fixture replay
{
'use strict';

const assert = require('assert');
const {
  REVIEW_STATUS,
  LISTING_STATUS,
  AMENITY_CLASS,
  AMENITY_STATE,
  AMENITY_METRIC_TYPE,
  createGovernedListingEvidence,
  verifyListingIntegrity,
  createGovernedAmenityEvidence,
  verifyAmenityIntegrity,
  createProfessionalAmenityUtilityAssessment,
  verifyUtilityAssessmentIntegrity,
  createGovernedListingAmenityReviewPolicy,
  verifyPolicyIntegrity,
  evaluateGovernedListingAmenityReview,
} = require('../../src/strategy/governed-listing-transparency-amenity-utility');

const AS_OF = '2026-10-01T12:00:00Z';
const H1 = '1'.repeat(64);
const H2 = '2'.repeat(64);
const H3 = '3'.repeat(64);

function listing(id, dedup, price, area, overrides = {}) {
  return createGovernedListingEvidence({
    listingEvidenceId: id,
    caseId: 'CASE-21',
    propertyRef: 'PROP-21',
    marketScopeRef: 'RIYADH-21',
    listingRef: `LISTING-${id}`,
    deduplicationKey: dedup,
    listingStatus: LISTING_STATUS.ACTIVE,
    askingPriceSar: price,
    areaSqm: area,
    sourceProviderId: 'BROKER-SOURCE-21',
    sourceTier: 'B_COMMERCIAL_CORROBORATION',
    sourceRecordId: `REC-${id}`,
    sourceRecordHashSha256: H1,
    sourceReference: `SOURCE-${id}`,
    provenanceVerified: true,
    publishedAt: '2026-09-29T08:00:00Z',
    observedAt: '2026-09-30T08:00:00Z',
    reviewedAt: '2026-09-30T10:00:00Z',
    validUntil: '2026-10-03T12:00:00Z',
    reviewedByRef: 'LISTING-REVIEWER-21',
    reviewEvidenceRef: `REVIEW-${id}`,
    ...overrides,
  });
}

function amenity(id, amenityClass, state, metricType, metricValue, overrides = {}) {
  return createGovernedAmenityEvidence({
    amenityEvidenceId: id,
    caseId: 'CASE-21',
    propertyRef: 'PROP-21',
    marketScopeRef: 'RIYADH-21',
    amenityRef: `AMENITY-${id}`,
    amenityClass,
    amenityState: state,
    metricType,
    metricValue,
    sourceProviderId: 'OFFICIAL-GEO-21',
    sourceTier: 'A_OFFICIAL_AUTHORITATIVE',
    sourceRecordId: `REC-${id}`,
    sourceRecordHashSha256: H2,
    sourceReference: `SOURCE-${id}`,
    provenanceVerified: true,
    observedAt: '2026-09-28T08:00:00Z',
    knownAt: '2026-09-29T08:00:00Z',
    reviewedAt: '2026-09-30T10:00:00Z',
    validUntil: '2026-10-03T12:00:00Z',
    reviewedByRef: 'AMENITY-REVIEWER-21',
    reviewEvidenceRef: `REVIEW-${id}`,
    ...overrides,
  });
}

function assessment(id, amenityRecord, score, weight, overrides = {}) {
  return createProfessionalAmenityUtilityAssessment({
    assessmentId: id,
    caseId: 'CASE-21',
    propertyRef: 'PROP-21',
    amenityEvidenceHashSha256: amenityRecord.amenityEvidenceHashSha256,
    utilityScore: score,
    importanceWeight: weight,
    rationaleRef: `RATIONALE-${id}`,
    preparedByRef: 'PROFESSIONAL-21',
    preparedAt: '2026-09-30T10:15:00Z',
    reviewedByRef: 'UTILITY-REVIEWER-21',
    reviewedAt: '2026-09-30T10:30:00Z',
    reviewEvidenceRef: `UTILITY-REVIEW-${id}`,
    validUntil: '2026-10-03T12:00:00Z',
    ...overrides,
  });
}

function policy(listings, amenities, assessments, overrides = {}) {
  return createGovernedListingAmenityReviewPolicy({
    policyId: 'POLICY-21',
    caseId: 'CASE-21',
    propertyRef: 'PROP-21',
    marketScopeRef: 'RIYADH-21',
    allowedListingSourceTiers: ['B_COMMERCIAL_CORROBORATION'],
    allowedAmenitySourceTiers: ['A_OFFICIAL_AUTHORITATIVE'],
    allowedListingStatuses: [LISTING_STATUS.ACTIVE, LISTING_STATUS.UNDER_OFFER],
    allowedAmenityClasses: [AMENITY_CLASS.EDUCATION, AMENITY_CLASS.HEALTHCARE, AMENITY_CLASS.PUBLIC_TRANSPORT],
    requiredAmenityClasses: [AMENITY_CLASS.EDUCATION, AMENITY_CLASS.HEALTHCARE],
    listingHashesSha256: listings.map((r) => r.listingEvidenceHashSha256),
    amenityHashesSha256: amenities.map((r) => r.amenityEvidenceHashSha256),
    utilityAssessmentHashesSha256: assessments.map((r) => r.utilityAssessmentHashSha256),
    allowPlannedProposedReviewContext: true,
    reviewedByRef: 'GOVERNANCE-21',
    reviewEvidenceRef: 'POLICY-REVIEW-21',
    reviewedAt: '2026-09-30T11:00:00Z',
    validUntil: '2026-10-03T12:00:00Z',
    ...overrides,
  });
}

function fixture() {
  const listings = [
    listing('L1', 'DEDUP-1', 1000000, 500),
    listing('L2', 'DEDUP-2', 1200000, 600),
  ];
  const education = amenity('A1', AMENITY_CLASS.EDUCATION, AMENITY_STATE.EXISTING_VERIFIED, AMENITY_METRIC_TYPE.DISTANCE_METERS_EXTERNAL, 800);
  const healthcare = amenity('A2', AMENITY_CLASS.HEALTHCARE, AMENITY_STATE.EXISTING_VERIFIED, AMENITY_METRIC_TYPE.DRIVE_TIME_MINUTES_EXTERNAL, 7);
  const plannedTransit = amenity('A3', AMENITY_CLASS.PUBLIC_TRANSPORT, AMENITY_STATE.PLANNED_NOT_DELIVERED, AMENITY_METRIC_TYPE.DISTANCE_METERS_EXTERNAL, 500);
  const amenities = [education, healthcare, plannedTransit];
  const assessments = [assessment('U1', education, 80, 0.6), assessment('U2', healthcare, 60, 0.4)];
  const reviewPolicy = policy(listings, amenities, assessments);
  return { listings, amenities, assessments, reviewPolicy };
}

const f = fixture();
for (const r of f.listings) assert(verifyListingIntegrity(r));
for (const r of f.amenities) assert(verifyAmenityIntegrity(r));
for (const r of f.assessments) assert(verifyUtilityAssessmentIntegrity(r));
assert(verifyPolicyIntegrity(f.reviewPolicy));

const ready = evaluateGovernedListingAmenityReview({ caseId: 'CASE-21', propertyRef: 'PROP-21', marketScopeRef: 'RIYADH-21',
  listings: f.listings,
  amenities: f.amenities,
  utilityAssessments: f.assessments,
  reviewPolicy: f.reviewPolicy,
  asOf: AS_OF,
});
assert.equal(ready.status,REVIEW_STATUS.READY_FOR_PROFESSIONAL_LISTING_AMENITY_REVIEW);
assert.equal(ready.review.listingTransparency.meanAskingPricePerSqmSar,2000);
assert.equal(ready.review.amenityUtility.weightedProfessionalUtilityScore,72);
assert.equal(ready.review.listingTransparency.closedTransactionEvidenceCount,0);
assert.equal(ready.transactionAuthorized,false);
const absent=evaluateGovernedListingAmenityReview({listings:f.listings,amenities:f.amenities,utilityAssessments:f.assessments,reviewPolicy:f.reviewPolicy,asOf:AS_OF});
assert.ok(absent.blockers.includes('C21_CONTEXT_EXPLICIT_SCOPE_REQUIRED'));
console.log("V12_HISTORICAL_PR_518=PASS");
}

// Historical PR #476 — scoped fixture replay
{
'use strict';

const assert = require('assert/strict');
const {
  SOURCE_TIER,
  SOURCE_PROVIDER_KIND,
  SOURCE_LICENSING_STATUS,
  SOURCE_USAGE_ROLE,
  SOURCE_PROVENANCE_GATE_STATUS,
  PROFESSIONAL_LICENSE_AUTHORITY,
} = require('../../src/contracts/source-intelligence');
const {
  evaluateSourceProvenanceBundle,
  hashValue,
} = require('../../src/source-intelligence/source-provenance-governance');

const AS_OF = '2026-09-30T07:00:00.000Z';
const TRUSTED_PROVENANCE_VERIFIER = 'C2S-PROVENANCE-VERIFIER';
const TRUSTED_LICENSE_VERIFIER = 'C2S-LICENSE-VERIFIER';

function payload(kind, value) {
  return { kind, value };
}

function provenanceVerificationFields(provenanceVerified, suffix) {
  return provenanceVerified === true ? {
    provenanceVerifiedBy: TRUSTED_PROVENANCE_VERIFIER,
    provenanceVerificationReference: `PROVENANCE-VERIFY-${suffix}`,
    provenanceVerifiedAt: '2026-09-30T06:30:00.000Z',
  } : {
    provenanceVerifiedBy: null,
    provenanceVerificationReference: null,
    provenanceVerifiedAt: null,
  };
}

function baseRecord(overrides = {}) {
  const evidencePayload = overrides.evidencePayload || payload('MARKET_EVIDENCE', { amountSar: 10000000 });
  const provenanceVerified = Object.prototype.hasOwnProperty.call(overrides, 'provenanceVerified')
    ? overrides.provenanceVerified
    : true;
  return {
    caseId: 'SYNTH-C2S', scopeRef: 'SYNTH-SCOPE',
    id: 'official-rega-1',
    sourceProvider: 'REGA_REAL_ESTATE_INDICATORS',
    underlyingAuthority: 'MINISTRY_OF_JUSTICE_REAL_ESTATE_TRANSACTIONS',
    provenanceVerified,
    ...provenanceVerificationFields(provenanceVerified, 'REGA-001'),
    sourceTier: SOURCE_TIER.A_OFFICIAL_AUTHORITATIVE,
    licensingStatus: SOURCE_LICENSING_STATUS.NOT_APPLICABLE_OFFICIAL,
    sourceUrl: 'https://rei.rega.gov.sa/ar/advanced-search/deals',
    retrievedAt: '2026-09-30T06:00:00.000Z',
    effectiveAt: '2026-09-29T12:00:00.000Z',
    validUntil: '2026-10-30T06:00:00.000Z',
    originalSourceReference: 'REGA-DEAL-001',
    methodologyVersion: 'REGA-METHOD-2026-09',
    corroboratedBy: [],
    evidencePayload,
    evidenceHashSha256: hashValue(evidencePayload),
    ...overrides,
  };
}

function statisticalOfficialRecord(overrides = {}) {
  const evidencePayload = overrides.evidencePayload || payload('OFFICIAL_STATISTICAL_INDEX', { index: 118.4 });
  const provenanceVerified = Object.prototype.hasOwnProperty.call(overrides, 'provenanceVerified')
    ? overrides.provenanceVerified
    : true;
  return {
    caseId: 'SYNTH-C2S', scopeRef: 'SYNTH-SCOPE',
    id: 'official-gastat-1',
    sourceProvider: 'GASTAT_REAL_ESTATE_INDICES',
    underlyingAuthority: 'GASTAT_REAL_ESTATE_INDICES',
    provenanceVerified,
    ...provenanceVerificationFields(provenanceVerified, 'GASTAT-001'),
    sourceTier: SOURCE_TIER.A_OFFICIAL_AUTHORITATIVE,
    licensingStatus: SOURCE_LICENSING_STATUS.NOT_APPLICABLE_OFFICIAL,
    sourceUrl: 'https://www.stats.gov.sa/',
    retrievedAt: '2026-09-30T06:05:00.000Z',
    effectiveAt: '2026-09-28T00:00:00.000Z',
    validUntil: '2026-10-30T06:05:00.000Z',
    originalSourceReference: 'GASTAT-INDEX-001',
    methodologyVersion: 'GASTAT-METHOD-2026-Q3',
    corroboratedBy: [],
    evidencePayload,
    evidenceHashSha256: hashValue(evidencePayload),
    ...overrides,
  };
}

function commercialRecord(overrides = {}) {
  const evidencePayload = overrides.evidencePayload || payload('COMMERCIAL_MARKET_VIEW', { pricePerSqmSar: 5100 });
  const provenanceVerified = Object.prototype.hasOwnProperty.call(overrides, 'provenanceVerified')
    ? overrides.provenanceVerified
    : false;
  return {
    caseId: 'SYNTH-C2S', scopeRef: 'SYNTH-SCOPE',
    id: 'earth-1',
    sourceProvider: 'EARTHAPP_COMMERCIAL_INTELLIGENCE',
    underlyingAuthority: null,
    provenanceVerified,
    ...provenanceVerificationFields(provenanceVerified, 'COMMERCIAL-001'),
    sourceTier: SOURCE_TIER.B_COMMERCIAL_CORROBORATION,
    licensingStatus: SOURCE_LICENSING_STATUS.TERMS_OR_LICENSE_NOT_VERIFIED,
    sourceUrl: 'https://map.earthapp.com.sa/',
    retrievedAt: '2026-09-30T06:10:00.000Z',
    effectiveAt: '2026-09-29T12:00:00.000Z',
    validUntil: '2026-10-30T06:10:00.000Z',
    originalSourceReference: 'EARTH-VIEW-001',
    methodologyVersion: 'UNVERIFIED_COMMERCIAL_METHOD',
    corroboratedBy: [],
    evidencePayload,
    evidenceHashSha256: hashValue(evidencePayload),
    ...overrides,
  };
}

function avmRecord(overrides = {}) {
  const evidencePayload = overrides.evidencePayload || payload('INDICATIVE_AVM', { valueSar: 12600000 });
  const provenanceVerified = Object.prototype.hasOwnProperty.call(overrides, 'provenanceVerified')
    ? overrides.provenanceVerified
    : false;
  return {
    caseId: 'SYNTH-C2S', scopeRef: 'SYNTH-SCOPE',
    id: 'tathmin-1',
    sourceProvider: 'TATHMIN_INDICATIVE_AVM',
    underlyingAuthority: null,
    provenanceVerified,
    ...provenanceVerificationFields(provenanceVerified, 'AVM-001'),
    sourceTier: SOURCE_TIER.C_INDICATIVE_AVM,
    licensingStatus: SOURCE_LICENSING_STATUS.TERMS_OR_LICENSE_NOT_VERIFIED,
    sourceUrl: 'https://tathmin.online/valuation',
    retrievedAt: '2026-09-30T06:15:00.000Z',
    effectiveAt: '2026-09-30T06:00:00.000Z',
    validUntil: '2026-10-07T06:15:00.000Z',
    originalSourceReference: 'TATHMIN-AVM-001',
    methodologyVersion: 'EXTERNAL_AVM_UNVERIFIED_METHOD',
    corroboratedBy: [],
    evidencePayload,
    evidenceHashSha256: hashValue(evidencePayload),
    ...overrides,
  };
}

const professionalProviders = {
  RIYADH_VALUER_EXAMPLE: {
    id: 'RIYADH_VALUER_EXAMPLE',
    organization: 'Riyadh Valuer Example LLC',
    sourceTier: SOURCE_TIER.D_LICENSED_PROFESSIONAL,
    providerKind: SOURCE_PROVIDER_KIND.LICENSED_PROFESSIONAL_FIRM,
    officialDomains: ['valuer.example.com'],
    licenseAuthority: PROFESSIONAL_LICENSE_AUTHORITY.TAQEEM_LICENSE_FRAMEWORK,
    productionAdapterEnabled: false,
  },
};

function professionalRecord(overrides = {}) {
  const evidencePayload = overrides.evidencePayload || payload('PROFESSIONAL_VALUATION_OPINION', { opinionSar: 12700000 });
  const provenanceVerified = Object.prototype.hasOwnProperty.call(overrides, 'provenanceVerified')
    ? overrides.provenanceVerified
    : true;
  return {
    caseId: 'SYNTH-C2S', scopeRef: 'SYNTH-SCOPE',
    id: 'professional-1',
    sourceProvider: 'RIYADH_VALUER_EXAMPLE',
    underlyingAuthority: PROFESSIONAL_LICENSE_AUTHORITY.TAQEEM_LICENSE_FRAMEWORK,
    provenanceVerified,
    ...provenanceVerificationFields(provenanceVerified, 'PROFESSIONAL-001'),
    sourceTier: SOURCE_TIER.D_LICENSED_PROFESSIONAL,
    licensingStatus: SOURCE_LICENSING_STATUS.PROFESSIONAL_LICENSE_VERIFIED,
    sourceUrl: 'https://valuer.example.com/report/001',
    retrievedAt: '2026-09-30T06:20:00.000Z',
    effectiveAt: '2026-09-30T05:00:00.000Z',
    validUntil: '2026-10-30T06:20:00.000Z',
    originalSourceReference: 'PRO-REPORT-001',
    methodologyVersion: 'PROFESSIONAL-REPORT-METHOD-1',
    corroboratedBy: [],
    evidencePayload,
    evidenceHashSha256: hashValue(evidencePayload),
    licenseVerification: {
      licenseAuthority: PROFESSIONAL_LICENSE_AUTHORITY.TAQEEM_LICENSE_FRAMEWORK,
      licenseId: 'TAQEEM-LICENSE-EXAMPLE-001',
      licensedEntity: 'Riyadh Valuer Example LLC',
      verifiedBy: TRUSTED_LICENSE_VERIFIER,
      verificationReference: 'LICENSE-VERIFY-001',
      verifiedAt: '2026-09-30T06:25:00.000Z',
      validUntil: '2027-09-30T00:00:00.000Z',
    },
    ...overrides,
  };
}

function evaluate(records, overrides = {}) {
  return evaluateSourceProvenanceBundle({ caseId: 'SYNTH-C2S', scopeRef: 'SYNTH-SCOPE',
    records,
    asOf: AS_OF,
    trustedProvenanceVerifierIds: [TRUSTED_PROVENANCE_VERIFIER],
    ...overrides,
  });
}

const official = baseRecord();
const validOfficial = evaluate([official]);
assert.equal(validOfficial.status,SOURCE_PROVENANCE_GATE_STATUS.READY,JSON.stringify(validOfficial.blockers));
assert.equal(validOfficial.authoritativeEvidenceReady,true);
assert.equal(validOfficial.authoritativeEvidence.length,1);
assert.equal(validOfficial.decisionReady,false);
assert.equal(validOfficial.transactionAuthorized,false);
const absent=evaluateSourceProvenanceBundle({records:[official],asOf:AS_OF,trustedProvenanceVerifierIds:[TRUSTED_PROVENANCE_VERIFIER]});
assert.ok(absent.blockers.includes('C2S_SCOPE_REQUIRED'));
console.log("V12_HISTORICAL_PR_476=PASS");
}

// Historical PR #471 — scoped fixture replay
{
'use strict';

const assert = require('assert/strict');
const {
  GEOSPATIAL_EVIDENCE_TYPE,
  GEOSPATIAL_VERIFICATION_STATUS,
  GEOSPATIAL_RESOLUTION_METHOD,
} = require('../../src/contracts/geospatial-evidence');
const {
  MARKET_EVIDENCE_TYPE,
  MARKET_EVIDENCE_CLASS,
  MARKET_VERIFICATION_STATUS,
  MARKET_RESOLUTION_METHOD,
} = require('../../src/contracts/market-evidence');
const {
  VALUATION_VALUE_SCOPE,
  RECONCILIATION_GATE_STATUS,
  RECONCILIATION_CONFIDENCE_CLASS,
} = require('../../src/contracts/valuation-reconciliation');
const {
  evaluateValuationReconciliation,
} = require('../../src/valuation-reconciliation/valuation-reconciliation-governance');

const AS_OF = '2026-09-29T19:30:00.000Z';
const PROPERTY_REF = 'property-001';
const VALUATION_DATE = '2026-09-29T00:00:00.000Z';
const VALUATION_SCOPE = VALUATION_VALUE_SCOPE.WHOLE_PROPERTY;
const GEO_VERIFIER = 'C3-GEO-VERIFIER';
const GEO_FRESHNESS = 'C3-GEO-FRESHNESS';
const MARKET_VERIFIER = 'C3-MARKET-VERIFIER';
const MARKET_FRESHNESS = 'C3-MARKET-FRESHNESS';
const MARKET_MIN_POLICY = 'C3-MARKET-MIN-3';
const MARKET_BINDER = 'C3-MARKET-CONTEXT-BINDER';
const METHOD_VERIFIER = 'C3-METHOD-VERIFIER';
const RECONCILER = 'C3-RECONCILER';
const RECON_POLICY = 'C3-WHOLE-PROPERTY-INCOME-COST-POLICY';
const MARKET_CONTEXT_ID = 'riyadh-office-market-001';
const GEOGRAPHY_KEY = 'SA-RIYADH-OLAYA';
const ASSET_TYPE = 'OFFICE';

function geospatialRecord(index, evidenceType, normalizedValue, sourceId, sourceUrl, resolutionMethod) {
  return {
    id: `geo-${index}`,
    subjectId: PROPERTY_REF,
    evidenceType,
    normalizedValue,
    sourceId,
    sourceReference: `GEO-REF-${index}`,
    sourceUrl,
    verificationStatus: GEOSPATIAL_VERIFICATION_STATUS.VERIFIED,
    verifiedBy: GEO_VERIFIER,
    verificationReference: `GEO-VERIFY-${index}`,
    resolutionMethod,
    observedAt: '2026-09-29T10:00:00.000Z',
    validUntil: '2026-10-29T10:00:00.000Z',
    freshnessPolicyId: GEO_FRESHNESS,
    critical: true,
  };
}

function geospatialEvidence() {
  return {
    subjectId: PROPERTY_REF,
    trustedVerifierIds: [GEO_VERIFIER],
    governedFreshnessPolicyIds: [GEO_FRESHNESS],
    evidenceRecords: [
      geospatialRecord(
        1,
        GEOSPATIAL_EVIDENCE_TYPE.PARCEL_IDENTITY,
        { parcelNumber: '101', planNumber: '202' },
        'REGA_GEOSPATIAL_REAL_ESTATE_PORTAL',
        'https://rega.gov.sa/rega-services/platforms/geospatial-real-estate-portal/',
        GEOSPATIAL_RESOLUTION_METHOD.OFFICIAL_MAP_QUERY,
      ),
      geospatialRecord(
        2,
        GEOSPATIAL_EVIDENCE_TYPE.LAND_USE,
        { useCode: 'OFFICE' },
        'BALADY_URBAN_MAPS',
        'https://www.balady.gov.sa/',
        GEOSPATIAL_RESOLUTION_METHOD.OFFICIAL_MAP_QUERY,
      ),
      geospatialRecord(
        3,
        GEOSPATIAL_EVIDENCE_TYPE.ZONING_BUILDABILITY,
        { zoningCode: 'OFFICE-C3', maxFloors: 8 },
        'BALADY_URBAN_MAPS',
        'https://www.balady.gov.sa/',
        GEOSPATIAL_RESOLUTION_METHOD.OFFICIAL_MAP_QUERY,
      ),
    ],
  };
}

function saleRecord(index, amountSar) {
  return {
    id: `market-sale-${index}`,
    marketContextId: MARKET_CONTEXT_ID,
    geographyKey: GEOGRAPHY_KEY,
    assetType: ASSET_TYPE,
    evidenceType: MARKET_EVIDENCE_TYPE.CLOSED_SALE_TRANSACTION,
    evidenceClass: MARKET_EVIDENCE_CLASS.AUTHORITATIVE_CLOSED_TRANSACTION,
    normalizedValue: { amountSar, areaSqm: 1000 },
    sourceId: 'REGA_REAL_ESTATE_INDICATORS',
    sourceReference: `REGA-C3-SALE-${index}`,
    sourceUrl: 'https://rei.rega.gov.sa/ar/advanced-search/deals',
    transactionKey: `C3-SALE-${index}`,
    resolutionMethod: MARKET_RESOLUTION_METHOD.OFFICIAL_TRANSACTION_RECORD,
    verificationStatus: MARKET_VERIFICATION_STATUS.VERIFIED,
    verifiedBy: MARKET_VERIFIER,
    verificationReference: `C3-MARKET-VERIFY-${index}`,
    freshnessPolicyId: MARKET_FRESHNESS,
    effectiveAt: `2026-09-${20 + index}T12:00:00.000Z`,
    observedAt: '2026-09-29T12:00:00.000Z',
    validUntil: '2026-10-29T12:00:00.000Z',
  };
}

function marketEvidence() {
  return {
    marketContextId: MARKET_CONTEXT_ID,
    geographyKey: GEOGRAPHY_KEY,
    assetType: ASSET_TYPE,
    evidenceRecords: [saleRecord(1, 9500000), saleRecord(2, 10000000), saleRecord(3, 10500000)],
    trustedVerifierIds: [MARKET_VERIFIER],
    governedFreshnessPolicyIds: [MARKET_FRESHNESS],
    minimumCountPolicyId: MARKET_MIN_POLICY,
    governedMinimumCountPolicies: {
      [MARKET_MIN_POLICY]: {
        [MARKET_EVIDENCE_TYPE.CLOSED_SALE_TRANSACTION]: 3,
      },
    },
  };
}

function marketContextBinding(overrides = {}) {
  return {
    bindingId: 'market-binding-001',
    propertyRef: PROPERTY_REF,
    marketContextId: MARKET_CONTEXT_ID,
    geographyKey: GEOGRAPHY_KEY,
    assetType: ASSET_TYPE,
    boundBy: MARKET_BINDER,
    bindingReference: 'C3-MARKET-BINDING-REF-001',
    boundAt: '2026-09-29T17:45:00.000Z',
    ...overrides,
  };
}

function sourceResult(modelVersion, valueSar, hashChar, overrides = {}) {
  const common = {
    modelVersion,
    propertyRef: PROPERTY_REF,
    valuationDate: VALUATION_DATE,
    calculationHashSha256: hashChar.repeat(64),
    finalValuationConclusionEstablished: false,
    certifiedValuationEstablished: false,
    transactionAuthorized: false,
  };
  if (modelVersion === 'LAND_SALES_COMPARISON_1.0') {
    return {
      ...common,
      status: 'LAND_VALUE_INDICATION_READY',
      indicationType: 'LAND_SALES_COMPARISON_VALUE_INDICATION',
      landValueIndicationSar: valueSar,
      ...overrides,
    };
  }
  if (modelVersion === 'DIRECT_CAPITALIZATION_1.0') {
    return {
      ...common,
      status: 'DIRECT_CAPITALIZATION_VALUE_INDICATION_READY',
      indicationType: 'DIRECT_CAPITALIZATION_VALUE_INDICATION',
      valueIndicationSar: valueSar,
      ...overrides,
    };
  }
  if (modelVersion === 'PROFESSIONAL_DCF_1.0') {
    return {
      ...common,
      status: 'DCF_VALUE_INDICATION_READY',
      indicationType: 'PROFESSIONAL_DCF_VALUE_INDICATION',
      valueIndicationSar: valueSar,
      ...overrides,
    };
  }
  if (modelVersion === 'COST_APPROACH_1.0') {
    return {
      ...common,
      status: 'VALUE_INDICATION_READY_FOR_RECONCILIATION',
      valueIndicationType: 'COST_APPROACH_VALUE_INDICATION',
      costApproachValueIndicationSar: valueSar,
      ...overrides,
    };
  }
  throw new Error(`unsupported fixture model ${modelVersion}`);
}

function method(id, modelVersion, valueSar, hashChar, overrides = {}) {
  return {
    id,
    sourceResult: sourceResult(modelVersion, valueSar, hashChar, overrides.sourceResult || {}),
    verifiedBy: overrides.verifiedBy || METHOD_VERIFIER,
    verificationReference: overrides.verificationReference || `METHOD-VERIFY-${id}`,
    verifiedAt: overrides.verifiedAt || '2026-09-29T18:00:00.000Z',
  };
}

function methods() {
  return [
    method('income-cap', 'DIRECT_CAPITALIZATION_1.0', 10000000, 'a'),
    method('income-dcf', 'PROFESSIONAL_DCF_1.0', 10400000, 'b'),
    method('cost-1', 'COST_APPROACH_1.0', 9600000, 'c'),
  ];
}

function governedPolicies(overrides = {}) {
  return {
    [RECON_POLICY]: {
      valuationScope: VALUATION_SCOPE,
      allowedModelVersions: [
        'DIRECT_CAPITALIZATION_1.0',
        'PROFESSIONAL_DCF_1.0',
        'COST_APPROACH_1.0',
      ],
      requiredApproachFamilies: ['INCOME', 'COST'],
      minimumMethodIndications: 3,
      minimumDistinctApproachFamilies: 2,
      maxSingleIndicationWeight: 0.5,
      maxSingleApproachWeight: 0.65,
      maxSpreadRatio: 0.25,
      confidenceSpreadThresholds: { highMax: 0.1, moderateMax: 0.2 },
      requireAllEligibleIndicationsWeighted: true,
      ...overrides,
    },
  };
}

function instruction(overrides = {}) {
  return {
    instructionId: 'recon-001',
    rationale: 'Two governed income indications and one governed cost indication are reconciled with explicit professional weights after evidence review.',
    reconciledBy: RECONCILER,
    reconciliationReference: 'C3-RECON-REF-001',
    reconciledAt: '2026-09-29T18:30:00.000Z',
    weightsByIndicationId: {
      'income-cap': 0.3,
      'income-dcf': 0.3,
      'cost-1': 0.4,
    },
    ...overrides,
  };
}

function evaluate(overrides = {}) {
  return evaluateValuationReconciliation({
    propertyRef: PROPERTY_REF,
    valuationDate: VALUATION_DATE,
    valuationScope: VALUATION_SCOPE,
    asOf: AS_OF,
    geospatialEvidence: geospatialEvidence(),
    marketEvidence: marketEvidence(),
    marketContextBinding: marketContextBinding(),
    trustedMarketContextBinderIds: [MARKET_BINDER],
    methodIndications: methods(),
    trustedMethodVerifierIds: [METHOD_VERIFIER],
    trustedReconcilerIds: [RECONCILER],
    reconciliationPolicyId: RECON_POLICY,
    governedReconciliationPolicies: governedPolicies(),
    reconciliationInstruction: instruction(),
    ...overrides,
  });
}

const ready = evaluate();
assert.equal(ready.status,RECONCILIATION_GATE_STATUS.HOLD_EVIDENCE);
assert.ok(ready.blockers.includes('C3_CANONICAL_METHOD_REPLAY_REQUIRED'));
assert.equal(ready.analyticalValueIndicationSar,null);
assert.equal(ready.transactionAuthorized,false);
// The historical fixture supplied asserted method outputs, not reproducible input packets.
const scoped=evaluate({caseId:'SYNTH-C3'});
assert.ok(scoped.blockers.includes('C3_REPLAY_COMPLETE_INPUTS_REQUIRED'));
assert.equal(scoped.analyticalValueIndicationSar,null);
console.log("V12_HISTORICAL_PR_471=PASS");
}

// Historical PR #477 — scoped fixture replay
{
'use strict';

const assert = require('assert/strict');
const {
  GEOSPATIAL_EVIDENCE_TYPE,
  GEOSPATIAL_VERIFICATION_STATUS,
  GEOSPATIAL_RESOLUTION_METHOD,
} = require('../../src/contracts/geospatial-evidence');
const {
  MARKET_EVIDENCE_TYPE,
  MARKET_EVIDENCE_CLASS,
  MARKET_VERIFICATION_STATUS,
  MARKET_RESOLUTION_METHOD,
} = require('../../src/contracts/market-evidence');
const {
  SOURCE_TIER,
  SOURCE_LICENSING_STATUS,
} = require('../../src/contracts/source-intelligence');
const {
  WHOLE_PROPERTY_UNIT_OF_COMPARISON,
  WHOLE_PROPERTY_ADJUSTMENT_DIRECTION,
  WHOLE_PROPERTY_ADJUSTMENT_METHOD,
  WHOLE_PROPERTY_ADJUSTMENT_FACTOR,
  WHOLE_PROPERTY_SALES_INPUT_STATUS,
  WHOLE_PROPERTY_SALES_RESULT_STATUS,
} = require('../../src/contracts/whole-property-sales-comparison');
const {
  VALUATION_VALUE_SCOPE,
  RECONCILIATION_GATE_STATUS,
  RECONCILIATION_CONFIDENCE_CLASS,
  RECOGNIZED_METHOD_MODELS_BY_VERSION,
} = require('../../src/contracts/valuation-reconciliation');
const {
  hashValue,
} = require('../../src/source-intelligence/source-provenance-governance');
const {
  buildWholePropertySalesComparisonInputPacket,
  verifyWholePropertySalesComparisonInputIntegrity,
} = require('../../src/valuation/whole-property-sales-comparison-input');
const {
  calculateWholePropertySalesComparisonIndication,
} = require('../../src/engines/valuation/whole-property-sales-comparison');
const {
  evaluateC3IC2SGovernedReconciliation,
} = require('../../src/valuation-reconciliation/c3i-c2s-governed-reconciliation');

const AS_OF = '2026-09-29T19:30:00.000Z';
const CASE_ID = 'case-c3i-c2s-001';
const PROPERTY_REF = 'property-c3i-c2s-001';
const VALUATION_DATE = '2026-09-29T00:00:00.000Z';
const VALUATION_SCOPE = VALUATION_VALUE_SCOPE.WHOLE_PROPERTY;
const GEO_VERIFIER = 'C3I-C2S-GEO-VERIFIER';
const GEO_FRESHNESS = 'C3I-C2S-GEO-FRESHNESS';
const MARKET_VERIFIER = 'C3I-C2S-MARKET-VERIFIER';
const MARKET_FRESHNESS = 'C3I-C2S-MARKET-FRESHNESS';
const MARKET_MIN_POLICY = 'C3I-C2S-MARKET-MIN-3';
const MARKET_BINDER = 'C3I-C2S-MARKET-CONTEXT-BINDER';
const METHOD_VERIFIER = 'C3I-C2S-METHOD-VERIFIER';
const RECONCILER = 'C3I-C2S-RECONCILER';
const RECON_POLICY = 'C3I-C2S-WHOLE-PROPERTY-MARKET-INCOME-COST-POLICY';
const MARKET_CONTEXT_ID = 'riyadh-office-c3i-c2s-001';
const GEOGRAPHY_KEY = 'SA-RIYADH-OLAYA';
const ASSET_TYPE = 'OFFICE';
const PROVENANCE_VERIFIER = 'C3I-C2S-PROVENANCE-VERIFIER';
const C3M_UNIT = WHOLE_PROPERTY_UNIT_OF_COMPARISON.GROSS_BUILDING_AREA_SQM;
const C3M_MEASUREMENT_VERIFIER = 'C3I-C2S-C3M-MEASUREMENT-VERIFIER';
const C3M_SELECTOR = 'C3I-C2S-C3M-SELECTOR';
const C3M_ADJUSTMENT_REVIEWER = 'C3I-C2S-C3M-ADJUSTMENT-REVIEWER';
const C3M_RECONCILER = 'C3I-C2S-C3M-RECONCILER';
const C3M_POLICY = 'C3I-C2S-C3M-OFFICE-GBA-POLICY';

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function geospatialRecord(index, evidenceType, normalizedValue, sourceId, sourceUrl, resolutionMethod) {
  return {
    id: `c3i-c2s-geo-${index}`,
    subjectId: PROPERTY_REF,
    evidenceType,
    normalizedValue,
    sourceId,
    sourceReference: `C3I-C2S-GEO-REF-${index}`,
    sourceUrl,
    verificationStatus: GEOSPATIAL_VERIFICATION_STATUS.VERIFIED,
    verifiedBy: GEO_VERIFIER,
    verificationReference: `C3I-C2S-GEO-VERIFY-${index}`,
    resolutionMethod,
    observedAt: '2026-09-29T10:00:00.000Z',
    validUntil: '2026-10-29T10:00:00.000Z',
    freshnessPolicyId: GEO_FRESHNESS,
    critical: true,
  };
}

function geospatialEvidence() {
  return {
    subjectId: PROPERTY_REF,
    trustedVerifierIds: [GEO_VERIFIER],
    governedFreshnessPolicyIds: [GEO_FRESHNESS],
    evidenceRecords: [
      geospatialRecord(
        1,
        GEOSPATIAL_EVIDENCE_TYPE.PARCEL_IDENTITY,
        { parcelNumber: 'C3I-C2S-101', planNumber: 'C3I-C2S-202' },
        'REGA_GEOSPATIAL_REAL_ESTATE_PORTAL',
        'https://rega.gov.sa/rega-services/platforms/geospatial-real-estate-portal/',
        GEOSPATIAL_RESOLUTION_METHOD.OFFICIAL_MAP_QUERY,
      ),
      geospatialRecord(
        2,
        GEOSPATIAL_EVIDENCE_TYPE.LAND_USE,
        { useCode: 'OFFICE' },
        'BALADY_URBAN_MAPS',
        'https://www.balady.gov.sa/',
        GEOSPATIAL_RESOLUTION_METHOD.OFFICIAL_MAP_QUERY,
      ),
      geospatialRecord(
        3,
        GEOSPATIAL_EVIDENCE_TYPE.ZONING_BUILDABILITY,
        { zoningCode: 'OFFICE-C3I-C2S', maxFloors: 12 },
        'BALADY_URBAN_MAPS',
        'https://www.balady.gov.sa/',
        GEOSPATIAL_RESOLUTION_METHOD.OFFICIAL_MAP_QUERY,
      ),
    ],
  };
}

function saleRecord(index, amountSar, overrides = {}) {
  return {
    id: `c3i-c2s-market-sale-${index}`,
    marketContextId: MARKET_CONTEXT_ID,
    geographyKey: GEOGRAPHY_KEY,
    assetType: ASSET_TYPE,
    evidenceType: MARKET_EVIDENCE_TYPE.CLOSED_SALE_TRANSACTION,
    evidenceClass: MARKET_EVIDENCE_CLASS.AUTHORITATIVE_CLOSED_TRANSACTION,
    normalizedValue: { amountSar, areaSqm: 2000 },
    sourceId: 'REGA_REAL_ESTATE_INDICATORS',
    sourceReference: `REGA-C3I-C2S-SALE-${index}`,
    sourceUrl: 'https://rei.rega.gov.sa/ar/advanced-search/deals',
    transactionKey: `C3I-C2S-SALE-${index}`,
    resolutionMethod: MARKET_RESOLUTION_METHOD.OFFICIAL_TRANSACTION_RECORD,
    verificationStatus: MARKET_VERIFICATION_STATUS.VERIFIED,
    verifiedBy: MARKET_VERIFIER,
    verificationReference: `C3I-C2S-MARKET-VERIFY-${index}`,
    freshnessPolicyId: MARKET_FRESHNESS,
    effectiveAt: `2026-09-${20 + index}T12:00:00.000Z`,
    observedAt: '2026-09-29T12:00:00.000Z',
    validUntil: '2026-10-29T12:00:00.000Z',
    ...overrides,
  };
}

function marketEvidence(records = null) {
  return {
    marketContextId: MARKET_CONTEXT_ID,
    geographyKey: GEOGRAPHY_KEY,
    assetType: ASSET_TYPE,
    evidenceRecords: records || [saleRecord(1, 10000000), saleRecord(2, 9600000), saleRecord(3, 10200000)],
    trustedVerifierIds: [MARKET_VERIFIER],
    governedFreshnessPolicyIds: [MARKET_FRESHNESS],
    minimumCountPolicyId: MARKET_MIN_POLICY,
    governedMinimumCountPolicies: {
      [MARKET_MIN_POLICY]: {
        [MARKET_EVIDENCE_TYPE.CLOSED_SALE_TRANSACTION]: 3,
      },
    },
  };
}

function marketContextBinding(overrides = {}) {
  return {
    bindingId: 'c3i-c2s-market-binding-001',
    propertyRef: PROPERTY_REF,
    marketContextId: MARKET_CONTEXT_ID,
    geographyKey: GEOGRAPHY_KEY,
    assetType: ASSET_TYPE,
    boundBy: MARKET_BINDER,
    bindingReference: 'C3I-C2S-MARKET-BINDING-REF-001',
    boundAt: '2026-09-29T17:45:00.000Z',
    ...overrides,
  };
}

function propertyEvidencePacket() {
  const measurement = {
    class: 'PROFESSIONAL_MEASUREMENT',
    measurementId: 'subject-gba-c3i-c2s-001',
    type: 'GROSS_BUILDING_AREA',
    value: 2500,
    unit: 'sqm',
    source: 'PROFESSIONAL_INSPECTION',
    sourceEvidenceRef: 'C3I-C2S-SUBJECT-MEASURE-001',
    measurementStandardRef: 'C3I-C2S-MEASUREMENT-STANDARD-001',
    measurementMethod: 'FIELD_AND_DOCUMENT_RECONCILIATION',
    measuredByRef: 'C3I-C2S-SUBJECT-MEASURER',
    measuredAt: '2026-09-29T10:00:00.000Z',
    measurementHashSha256: 'd'.repeat(64),
  };
  const core = {
    schemaVersion: 1,
    caseId: CASE_ID,
    propertyRef: PROPERTY_REF,
    assignmentRef: 'ASSIGNMENT-C3I-C2S-001',
    assignmentHashSha256: '1'.repeat(64),
    inspectionId: 'INSPECTION-C3I-C2S-001',
    inspectionHashSha256: '2'.repeat(64),
    valuationDate: VALUATION_DATE,
    reportDate: '2026-09-29T19:00:00.000Z',
    jurisdiction: 'SA',
    assetType: ASSET_TYPE,
    assetLocation: 'Riyadh',
    valuedRights: 'FULL_INTEREST',
    basisOfValue: 'MARKET_VALUE',
    purpose: 'INTERNAL_DECISION_SUPPORT',
    evidenceFacts: [],
    measurements: [measurement],
    propertyDataGateStatus: 'CLEAR',
    measurementGateStatus: 'CLEAR',
  };
  return {
    ...core,
    packetHashSha256: hashValue(core),
    status: 'READY_FOR_PROFESSIONAL_VALUATION_WORKFLOW',
    reasons: [],
    professionalValuationWorkflowReady: true,
    automaticUnderwritingAdoption: false,
    financialEngineInputsWritten: false,
    certifiedValuationEstablished: false,
    transactionAuthorized: false,
  };
}

function comparableMeasurements() {
  return [1, 2, 3].map((index) => ({
    comparableId: `comp-${index}`,
    transactionKey: `C3I-C2S-SALE-${index}`,
    sourcePropertyRef: `c3i-c2s-source-property-${index}`,
    assetType: ASSET_TYPE,
    unitOfComparison: C3M_UNIT,
    basisQuantity: 2000,
    sourceRef: `C3I-C2S-COMP-MEASURE-SOURCE-${index}`,
    effectiveAt: `2026-09-${20 + index}T12:00:00.000Z`,
    validUntil: '2026-10-30T00:00:00.000Z',
    verifiedBy: C3M_MEASUREMENT_VERIFIER,
    verificationReference: `C3I-C2S-COMP-MEASURE-VERIFY-${index}`,
    verifiedAt: '2026-09-29T17:15:00.000Z',
  }));
}

function noneAdjustment(comparableId, index) {
  return {
    adjustmentId: `adj-${comparableId}-none`,
    comparableId,
    factor: WHOLE_PROPERTY_ADJUSTMENT_FACTOR.OTHER,
    factorLabel: 'NO_MATERIAL_ADJUSTMENT',
    direction: WHOLE_PROPERTY_ADJUSTMENT_DIRECTION.NONE,
    method: WHOLE_PROPERTY_ADJUSTMENT_METHOD.PERCENT_OF_BASE,
    magnitude: 0,
    rationale: 'Reviewed evidence supports no material adjustment.',
    evidenceRefs: [`C3I-C2S-ADJ-EVIDENCE-NONE-${index}`],
    reviewedBy: C3M_ADJUSTMENT_REVIEWER,
    reviewReference: `C3I-C2S-ADJ-REVIEW-NONE-${index}`,
    reviewedAt: '2026-09-29T17:40:00.000Z',
  };
}

function c3mAdjustmentRecords() {
  return [
    noneAdjustment('comp-1', 1),
    {
      adjustmentId: 'adj-comp-2-location',
      comparableId: 'comp-2',
      factor: WHOLE_PROPERTY_ADJUSTMENT_FACTOR.LOCATION,
      direction: WHOLE_PROPERTY_ADJUSTMENT_DIRECTION.INCREASE,
      method: WHOLE_PROPERTY_ADJUSTMENT_METHOD.PERCENT_OF_BASE,
      magnitude: 0.05,
      rationale: 'Comparable location is reviewed as inferior to the subject.',
      evidenceRefs: ['C3I-C2S-ADJ-EVIDENCE-LOCATION-001'],
      reviewedBy: C3M_ADJUSTMENT_REVIEWER,
      reviewReference: 'C3I-C2S-ADJ-REVIEW-LOCATION-001',
      reviewedAt: '2026-09-29T17:40:00.000Z',
    },
    noneAdjustment('comp-3', 3),
  ];
}

function c3mPolicy() {
  return {
    [C3M_POLICY]: {
      allowedUnitsOfComparison: [C3M_UNIT],
      allowedAssetTypes: [ASSET_TYPE],
      minimumComparableCount: 3,
      maxMeasurementTransactionDateGapDays: 30,
      maxSingleComparableWeight: 0.5,
      maxSingleAdjustmentPercent: 0.2,
      maxNetAdjustmentPercent: 0.25,
      maxGrossAdjustmentPercent: 0.4,
      maxAdjustedUnitSpreadRatio: 0.2,
      requireAllSelectedWeighted: true,
      requireAdjustmentDisposition: true,
    },
  };
}

function wholePropertyMarketInputDraft(overrides = {}) {
  return {
    packetId: 'c3i-c2s-c3m-input-001',
    caseId: CASE_ID,
    unitOfComparison: C3M_UNIT,
    subjectMeasurementId: 'subject-gba-c3i-c2s-001',
    subjectPropertyEvidencePacket: propertyEvidencePacket(),
    comparableMeasurements: comparableMeasurements(),
    trustedMeasurementVerifierIds: [C3M_MEASUREMENT_VERIFIER],
    selectedComparableIds: ['comp-1', 'comp-2', 'comp-3'],
    selectionRationales: {
      'comp-1': 'Same asset class and governed market context.',
      'comp-2': 'Same asset class with reviewed location adjustment.',
      'comp-3': 'Same asset class and comparable physical basis.',
    },
    selectedBy: C3M_SELECTOR,
    selectionReference: 'C3I-C2S-C3M-SELECTION-REF-001',
    selectedAt: '2026-09-29T17:30:00.000Z',
    trustedComparableSelectorIds: [C3M_SELECTOR],
    adjustmentRecords: c3mAdjustmentRecords(),
    trustedAdjustmentReviewerIds: [C3M_ADJUSTMENT_REVIEWER],
    reconciliationPolicyId: C3M_POLICY,
    governedReconciliationPolicies: c3mPolicy(),
    weightsByComparableId: { 'comp-1': 0.4, 'comp-2': 0.3, 'comp-3': 0.3 },
    weightRationales: {
      'comp-1': 'Highest similarity after review.',
      'comp-2': 'Useful after explicit location adjustment.',
      'comp-3': 'Corroborating whole-property transaction.',
    },
    reconciledBy: C3M_RECONCILER,
    reconciliationReference: 'C3I-C2S-C3M-RECON-REF-001',
    reconciledAt: '2026-09-29T18:00:00.000Z',
    trustedReconcilerIds: [C3M_RECONCILER],
    ...overrides,
  };
}

const draft=wholePropertyMarketInputDraft();
const inputs={...draft,propertyRef:PROPERTY_REF,valuationDate:VALUATION_DATE,asOf:AS_OF,marketEvidence:marketEvidence(),trustedMarketContextBinderIds:[MARKET_BINDER]};
const legacy=buildWholePropertySalesComparisonInputPacket({...inputs,marketContextBinding:marketContextBinding()});
assert.ok(legacy.blockers.includes('C3M_SELECTION_BEFORE_MARKET_BINDING'));
const corrected=buildWholePropertySalesComparisonInputPacket({...inputs,marketContextBinding:marketContextBinding({boundAt:'2026-09-29T17:20:00.000Z'})});
assert.equal(corrected.status,WHOLE_PROPERTY_SALES_INPUT_STATUS.READY_FOR_CANONICAL_WHOLE_PROPERTY_SALES_CALCULATION,JSON.stringify(corrected.blockers));
assert.equal(verifyWholePropertySalesComparisonInputIntegrity(corrected),true);
const result=calculateWholePropertySalesComparisonIndication(corrected);
assert.equal(result.status,WHOLE_PROPERTY_SALES_RESULT_STATUS.WHOLE_PROPERTY_MARKET_VALUE_INDICATION_READY,JSON.stringify(result.blockers));
assert.equal(result.transactionAuthorized,false);
console.log("V12_HISTORICAL_PR_477=PASS");
}
