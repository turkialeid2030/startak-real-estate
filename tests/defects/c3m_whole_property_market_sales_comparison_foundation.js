'use strict';

const assert = require('assert/strict');
const crypto = require('crypto');
const {
  MARKET_EVIDENCE_TYPE,
  MARKET_EVIDENCE_CLASS,
  MARKET_VERIFICATION_STATUS,
  MARKET_RESOLUTION_METHOD,
} = require('../../src/contracts/market-evidence');
const {
  WHOLE_PROPERTY_UNIT_OF_COMPARISON,
  WHOLE_PROPERTY_ADJUSTMENT_DIRECTION,
  WHOLE_PROPERTY_ADJUSTMENT_METHOD,
  WHOLE_PROPERTY_ADJUSTMENT_FACTOR,
  WHOLE_PROPERTY_SALES_INPUT_STATUS,
  WHOLE_PROPERTY_SALES_RESULT_STATUS,
} = require('../../src/contracts/whole-property-sales-comparison');
const {
  buildWholePropertySalesComparisonInputPacket,
  verifyWholePropertySalesComparisonInputIntegrity,
} = require('../../src/valuation/whole-property-sales-comparison-input');
const {
  calculateWholePropertySalesComparisonIndication,
} = require('../../src/engines/valuation/whole-property-sales-comparison');

const AS_OF = '2026-09-29T19:30:00.000Z';
const CASE_ID = 'case-c3m-001';
const PROPERTY_REF = 'property-c3m-001';
const VALUATION_DATE = '2026-09-29T00:00:00.000Z';
const ASSET_TYPE = 'OFFICE';
const MARKET_CONTEXT_ID = 'riyadh-office-c3m-001';
const GEOGRAPHY_KEY = 'SA-RIYADH-OLAYA';
const UNIT = WHOLE_PROPERTY_UNIT_OF_COMPARISON.GROSS_BUILDING_AREA_SQM;
const MARKET_VERIFIER = 'C3M-MARKET-VERIFIER';
const MARKET_FRESHNESS = 'C3M-MARKET-FRESHNESS';
const MARKET_MIN_POLICY = 'C3M-C2-MIN-3';
const MARKET_BINDER = 'C3M-MARKET-BINDER';
const MEASUREMENT_VERIFIER = 'C3M-MEASUREMENT-VERIFIER';
const SELECTOR = 'C3M-COMPARABLE-SELECTOR';
const ADJUSTMENT_REVIEWER = 'C3M-ADJUSTMENT-REVIEWER';
const RECONCILER = 'C3M-RECONCILER';
const RECON_POLICY = 'C3M-OFFICE-GBA-POLICY';

function stableClone(value) {
  if (Array.isArray(value)) return value.map(stableClone);
  if (!value || typeof value !== 'object') return value;
  return Object.keys(value).sort().reduce((out, key) => {
    out[key] = stableClone(value[key]);
    return out;
  }, Object.create(null));
}
function sha256(value) {
  return crypto.createHash('sha256').update(JSON.stringify(stableClone(value))).digest('hex');
}

function propertyEvidencePacket() {
  const measurement = {
    class: 'PROFESSIONAL_MEASUREMENT',
    measurementId: 'subject-gba-001',
    type: 'GROSS_BUILDING_AREA',
    value: 2500,
    unit: 'sqm',
    source: 'PROFESSIONAL_INSPECTION',
    sourceEvidenceRef: 'MEASURE-SUBJECT-001',
    measurementStandardRef: 'MEASUREMENT-STANDARD-001',
    measurementMethod: 'FIELD_AND_DOCUMENT_RECONCILIATION',
    measuredByRef: 'SUBJECT-MEASURER',
    measuredAt: '2026-09-29T10:00:00.000Z',
    measurementHashSha256: 'd'.repeat(64),
  };
  const core = {
    schemaVersion: 1,
    caseId: CASE_ID,
    propertyRef: PROPERTY_REF,
    assignmentRef: 'ASSIGNMENT-C3M-001',
    assignmentHashSha256: '1'.repeat(64),
    inspectionId: 'INSPECTION-C3M-001',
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
    packetHashSha256: sha256(core),
    status: 'READY_FOR_PROFESSIONAL_VALUATION_WORKFLOW',
    reasons: [],
    professionalValuationWorkflowReady: true,
    automaticUnderwritingAdoption: false,
    financialEngineInputsWritten: false,
    certifiedValuationEstablished: false,
    transactionAuthorized: false,
  };
}

function saleRecord(index, amountSar, overrides = {}) {
  return {
    id: `c3m-sale-${index}`,
    marketContextId: MARKET_CONTEXT_ID,
    geographyKey: GEOGRAPHY_KEY,
    assetType: ASSET_TYPE,
    evidenceType: MARKET_EVIDENCE_TYPE.CLOSED_SALE_TRANSACTION,
    evidenceClass: MARKET_EVIDENCE_CLASS.AUTHORITATIVE_CLOSED_TRANSACTION,
    normalizedValue: { amountSar, areaSqm: 1000 },
    sourceId: 'REGA_REAL_ESTATE_INDICATORS',
    sourceReference: `REGA-C3M-${index}`,
    sourceUrl: 'https://rei.rega.gov.sa/ar/advanced-search/deals',
    transactionKey: `C3M-TX-${index}`,
    resolutionMethod: MARKET_RESOLUTION_METHOD.OFFICIAL_TRANSACTION_RECORD,
    verificationStatus: MARKET_VERIFICATION_STATUS.VERIFIED,
    verifiedBy: MARKET_VERIFIER,
    verificationReference: `C3M-MARKET-VERIFY-${index}`,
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
      [MARKET_MIN_POLICY]: { [MARKET_EVIDENCE_TYPE.CLOSED_SALE_TRANSACTION]: 3 },
    },
  };
}

function marketContextBinding(overrides = {}) {
  return {
    bindingId: 'c3m-market-binding-001',
    propertyRef: PROPERTY_REF,
    marketContextId: MARKET_CONTEXT_ID,
    geographyKey: GEOGRAPHY_KEY,
    assetType: ASSET_TYPE,
    boundBy: MARKET_BINDER,
    bindingReference: 'C3M-MARKET-BINDING-REF-001',
    boundAt: '2026-09-29T17:00:00.000Z',
    ...overrides,
  };
}

function comparableMeasurements(overrides = {}) {
  const rows = [1, 2, 3].map((index) => ({
    comparableId: `comp-${index}`,
    transactionKey: `C3M-TX-${index}`,
    sourcePropertyRef: `source-property-${index}`,
    assetType: ASSET_TYPE,
    unitOfComparison: UNIT,
    basisQuantity: 2000,
    sourceRef: `MEASUREMENT-SOURCE-${index}`,
    effectiveAt: `2026-09-${20 + index}T12:00:00.000Z`,
    validUntil: '2026-10-30T00:00:00.000Z',
    verifiedBy: MEASUREMENT_VERIFIER,
    verificationReference: `MEASUREMENT-VERIFY-${index}`,
    verifiedAt: '2026-09-29T17:15:00.000Z',
  }));
  for (const [index, patch] of Object.entries(overrides)) rows[Number(index)] = { ...rows[Number(index)], ...patch };
  return rows;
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
    rationale: 'Professional review found no material adjustment supported by the reviewed evidence.',
    evidenceRefs: [`ADJ-EVIDENCE-NONE-${index}`],
    reviewedBy: ADJUSTMENT_REVIEWER,
    reviewReference: `ADJ-REVIEW-NONE-${index}`,
    reviewedAt: '2026-09-29T17:40:00.000Z',
  };
}

function adjustmentRecords(overrides = {}) {
  const rows = [
    noneAdjustment('comp-1', 1),
    {
      adjustmentId: 'adj-comp-2-location',
      comparableId: 'comp-2',
      factor: WHOLE_PROPERTY_ADJUSTMENT_FACTOR.LOCATION,
      direction: WHOLE_PROPERTY_ADJUSTMENT_DIRECTION.INCREASE,
      method: WHOLE_PROPERTY_ADJUSTMENT_METHOD.PERCENT_OF_BASE,
      magnitude: 0.05,
      rationale: 'Comparable location is professionally assessed as inferior to the subject.',
      evidenceRefs: ['ADJ-EVIDENCE-LOCATION-001'],
      reviewedBy: ADJUSTMENT_REVIEWER,
      reviewReference: 'ADJ-REVIEW-001',
      reviewedAt: '2026-09-29T17:40:00.000Z',
    },
    noneAdjustment('comp-3', 3),
  ];
  for (const [index, patch] of Object.entries(overrides)) rows[Number(index)] = { ...rows[Number(index)], ...patch };
  return rows;
}

function policy(overrides = {}) {
  return {
    [RECON_POLICY]: {
      allowedUnitsOfComparison: [UNIT],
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
      ...overrides,
    },
  };
}

function buildDraft(overrides = {}) {
  return {
    packetId: 'c3m-input-001',
    caseId: CASE_ID,
    propertyRef: PROPERTY_REF,
    valuationDate: VALUATION_DATE,
    asOf: AS_OF,
    unitOfComparison: UNIT,
    subjectMeasurementId: 'subject-gba-001',
    subjectPropertyEvidencePacket: propertyEvidencePacket(),
    marketEvidence: marketEvidence(),
    marketContextBinding: marketContextBinding(),
    trustedMarketContextBinderIds: [MARKET_BINDER],
    comparableMeasurements: comparableMeasurements(),
    trustedMeasurementVerifierIds: [MEASUREMENT_VERIFIER],
    selectedComparableIds: ['comp-1', 'comp-2', 'comp-3'],
    selectionRationales: {
      'comp-1': 'Same asset class and governed market context.',
      'comp-2': 'Same asset class; location difference is explicitly adjusted.',
      'comp-3': 'Same asset class and similar physical basis.',
    },
    selectedBy: SELECTOR,
    selectionReference: 'C3M-SELECTION-REF-001',
    selectedAt: '2026-09-29T17:30:00.000Z',
    trustedComparableSelectorIds: [SELECTOR],
    adjustmentRecords: adjustmentRecords(),
    trustedAdjustmentReviewerIds: [ADJUSTMENT_REVIEWER],
    reconciliationPolicyId: RECON_POLICY,
    governedReconciliationPolicies: policy(),
    weightsByComparableId: { 'comp-1': 0.4, 'comp-2': 0.3, 'comp-3': 0.3 },
    weightRationales: {
      'comp-1': 'Highest similarity after review.',
      'comp-2': 'Useful but adjusted for location.',
      'comp-3': 'Corroborating whole-property sale.',
    },
    reconciledBy: RECONCILER,
    reconciliationReference: 'C3M-RECON-REF-001',
    reconciledAt: '2026-09-29T18:00:00.000Z',
    trustedReconcilerIds: [RECONCILER],
    ...overrides,
  };
}
function build(overrides = {}) {
  return buildWholePropertySalesComparisonInputPacket(buildDraft(overrides));
}

const readyPacket = build();
assert.equal(readyPacket.status, WHOLE_PROPERTY_SALES_INPUT_STATUS.READY_FOR_CANONICAL_WHOLE_PROPERTY_SALES_CALCULATION);
assert.equal(readyPacket.readyForCanonicalWholePropertySalesCalculation, true);
assert.equal(readyPacket.valueScope, 'WHOLE_PROPERTY');
assert.equal(readyPacket.unitOfComparison, UNIT);
assert.equal(readyPacket.c2MarketEvidenceReevaluatedInternally, true);
assert.equal(readyPacket.transactionDateLookAheadBlocked, true);
assert.equal(readyPacket.comparableMeasurementTemporalGovernanceRequired, true);
assert.equal(readyPacket.trustedAdjustmentDispositionRequiredForEverySelectedComparable, true);
assert.equal(readyPacket.automaticComparableSelection, false);
assert.equal(readyPacket.automaticAdjustmentEstimated, false);
assert.equal(readyPacket.automaticComparableWeighting, false);
assert.equal(verifyWholePropertySalesComparisonInputIntegrity(readyPacket), true);
assert.equal(readyPacket.indications[0].baseUnitValueSar, 5000);
assert.equal(readyPacket.indications[0].explicitNoAdjustmentDisposition, true);
assert.equal(readyPacket.indications[1].baseUnitValueSar, 4800);
assert.equal(readyPacket.indications[1].adjustedUnitValueSar, 5040);
assert.equal(readyPacket.indications[2].adjustedUnitValueSar, 5100);
assert.equal(readyPacket.indications[2].explicitNoAdjustmentDisposition, true);

const result = calculateWholePropertySalesComparisonIndication(readyPacket);
require('node:assert/strict').equal(require('../../tools/review-property-engines.cjs').inspect({
  engine:'whole',input:JSON.parse(JSON.stringify(readyPacket))
}).readyForReview,true);
assert.equal(result.status, WHOLE_PROPERTY_SALES_RESULT_STATUS.WHOLE_PROPERTY_MARKET_VALUE_INDICATION_READY);
assert.equal(result.modelVersion, 'WHOLE_PROPERTY_SALES_COMPARISON_1.0');
assert.equal(result.approachFamily, 'MARKET');
assert.equal(result.valueScope, 'WHOLE_PROPERTY');
assert.equal(result.reconciledUnitValueSar, 5042);
assert.equal(result.subjectBasisQuantity, 2500);
assert.equal(result.valueIndicationSar, 12605000);
assert.equal(result.finalValuationConclusionEstablished, false);
assert.equal(result.certifiedValuationEstablished, false);
assert.equal(result.transactionAuthorized, false);
assert.equal(result.publicAiAuthorized, false);
assert.match(result.calculationHashSha256, /^[a-f0-9]{64}$/);

const tamperedProperty = propertyEvidencePacket();
tamperedProperty.measurements = [{ ...tamperedProperty.measurements[0], value: 9999 }];
const propertyHeld = build({ subjectPropertyEvidencePacket: tamperedProperty });
assert.equal(propertyHeld.status, WHOLE_PROPERTY_SALES_INPUT_STATUS.HOLD_PROPERTY_EVIDENCE);
assert.ok(propertyHeld.blockers.includes('C3M_PROPERTY_EVIDENCE_PACKET_INTEGRITY_FAILED'));

const thinMarketHeld = build({ marketEvidence: marketEvidence([saleRecord(1, 10000000), saleRecord(2, 9600000)]) });
assert.equal(thinMarketHeld.status, WHOLE_PROPERTY_SALES_INPUT_STATUS.HOLD_MARKET_EVIDENCE);
assert.ok(thinMarketHeld.blockers.includes('C3M_MARKET_EVIDENCE_NOT_READY'));

const priceOnlyRecords = [saleRecord(1, 10000000), saleRecord(2, 9600000, { normalizedValue: { pricePerSqmSar: 4800 } }), saleRecord(3, 10200000)];
const amountHeld = build({ marketEvidence: marketEvidence(priceOnlyRecords) });
assert.equal(amountHeld.status, WHOLE_PROPERTY_SALES_INPUT_STATUS.HOLD_MARKET_EVIDENCE);
assert.ok(amountHeld.blockers.includes('C3M_C2_TOTAL_SALE_AMOUNT_REQUIRED:comp-2:C3M-TX-2'));

const postValuationSaleRecords = [
  saleRecord(1, 10000000), saleRecord(2, 9600000),
  saleRecord(3, 10200000, { effectiveAt: '2026-09-29T12:00:00.000Z' }),
];
const lookAheadHeld = build({ marketEvidence: marketEvidence(postValuationSaleRecords) });
assert.equal(lookAheadHeld.status, WHOLE_PROPERTY_SALES_INPUT_STATUS.HOLD_MARKET_EVIDENCE);
assert.ok(lookAheadHeld.blockers.includes('C3M_POST_VALUATION_DATE_SALE_NOT_ELIGIBLE:comp-3:C3M-TX-3'));

const contextHeld = build({ marketContextBinding: marketContextBinding({ marketContextId: 'unrelated-market-context' }) });
assert.equal(contextHeld.status, WHOLE_PROPERTY_SALES_INPUT_STATUS.HOLD_MARKET_CONTEXT_BINDING);
assert.ok(contextHeld.blockers.includes('C3M_MARKET_CONTEXT_ID_MISMATCH'));

const basisMismatchHeld = build({ comparableMeasurements: comparableMeasurements({ 1: { unitOfComparison: WHOLE_PROPERTY_UNIT_OF_COMPARISON.NET_LEASABLE_AREA_SQM } }) });
assert.equal(basisMismatchHeld.status, WHOLE_PROPERTY_SALES_INPUT_STATUS.HOLD_COMPARABLE_MEASUREMENT);
assert.ok(basisMismatchHeld.blockers.includes('C3M_COMPARABLE_UNIT_BASIS_MISMATCH:comp-2'));

const untrustedMeasurementHeld = build({ comparableMeasurements: comparableMeasurements({ 0: { verifiedBy: 'CALLER-INVENTED-MEASURER' } }) });
assert.equal(untrustedMeasurementHeld.status, WHOLE_PROPERTY_SALES_INPUT_STATUS.HOLD_COMPARABLE_MEASUREMENT);
assert.ok(untrustedMeasurementHeld.blockers.includes('C3M_COMPARABLE_MEASUREMENT_VERIFIER_UNTRUSTED:comp-1'));

const staleMeasurementHeld = build({ comparableMeasurements: comparableMeasurements({ 0: { validUntil: '2026-09-28T23:00:00.000Z' } }) });
assert.equal(staleMeasurementHeld.status, WHOLE_PROPERTY_SALES_INPUT_STATUS.HOLD_COMPARABLE_MEASUREMENT);
assert.ok(staleMeasurementHeld.blockers.includes('C3M_COMPARABLE_MEASUREMENT_STALE:comp-1'));

const measurementDateGapHeld = build({ comparableMeasurements: comparableMeasurements({ 1: { effectiveAt: '2026-06-01T12:00:00.000Z' } }) });
assert.equal(measurementDateGapHeld.status, WHOLE_PROPERTY_SALES_INPUT_STATUS.HOLD_MARKET_EVIDENCE);
assert.ok(measurementDateGapHeld.blockers.includes('C3M_MEASUREMENT_TRANSACTION_DATE_GAP_EXCEEDS_POLICY:comp-2'));

const untrustedSelectorHeld = build({ selectedBy: 'CALLER-INVENTED-SELECTOR' });
assert.equal(untrustedSelectorHeld.status, WHOLE_PROPERTY_SALES_INPUT_STATUS.HOLD_SELECTION);
assert.ok(untrustedSelectorHeld.blockers.includes('C3M_COMPARABLE_SELECTOR_UNTRUSTED:CALLER-INVENTED-SELECTOR'));

const missingDispositionHeld = build({ adjustmentRecords: adjustmentRecords().slice(0, 2) });
assert.equal(missingDispositionHeld.status, WHOLE_PROPERTY_SALES_INPUT_STATUS.HOLD_ADJUSTMENT);
assert.ok(missingDispositionHeld.blockers.includes('C3M_TRUSTED_ADJUSTMENT_DISPOSITION_REQUIRED:comp-3'));

const untrustedNoAdjustmentHeld = build({ adjustmentRecords: adjustmentRecords({ 0: { reviewedBy: 'CALLER-INVENTED-REVIEWER' } }) });
assert.equal(untrustedNoAdjustmentHeld.status, WHOLE_PROPERTY_SALES_INPUT_STATUS.HOLD_ADJUSTMENT);
assert.ok(untrustedNoAdjustmentHeld.blockers.includes('C3M_ADJUSTMENT_REVIEWER_UNTRUSTED:adj-comp-1-none'));

const untrustedAdjustmentHeld = build({ adjustmentRecords: adjustmentRecords({ 1: { reviewedBy: 'CALLER-INVENTED-REVIEWER' } }) });
assert.equal(untrustedAdjustmentHeld.status, WHOLE_PROPERTY_SALES_INPUT_STATUS.HOLD_ADJUSTMENT);
assert.ok(untrustedAdjustmentHeld.blockers.includes('C3M_ADJUSTMENT_REVIEWER_UNTRUSTED:adj-comp-2-location'));

const excessiveAdjustmentHeld = build({ adjustmentRecords: adjustmentRecords({ 1: { magnitude: 0.25 } }) });
assert.equal(excessiveAdjustmentHeld.status, WHOLE_PROPERTY_SALES_INPUT_STATUS.HOLD_ADJUSTMENT);
assert.ok(excessiveAdjustmentHeld.blockers.includes('C3M_SINGLE_ADJUSTMENT_EXCEEDS_POLICY:adj-comp-2-location'));

const weakenedPolicyHeld = build({ governedReconciliationPolicies: policy({ requireAdjustmentDisposition: false }) });
assert.equal(weakenedPolicyHeld.status, WHOLE_PROPERTY_SALES_INPUT_STATUS.HOLD_RECONCILIATION);
assert.ok(weakenedPolicyHeld.blockers.includes('C3M_POLICY_REQUIRE_ADJUSTMENT_DISPOSITION_MUST_BE_TRUE'));

const infeasiblePolicyHeld = build({ governedReconciliationPolicies: policy({ maxSingleComparableWeight: 0.3 }) });
assert.equal(infeasiblePolicyHeld.status, WHOLE_PROPERTY_SALES_INPUT_STATUS.HOLD_RECONCILIATION);
assert.ok(infeasiblePolicyHeld.blockers.includes('C3M_POLICY_WEIGHT_CAP_INFEASIBLE'));

const overweightHeld = build({ weightsByComparableId: { 'comp-1': 0.6, 'comp-2': 0.2, 'comp-3': 0.2 } });
assert.equal(overweightHeld.status, WHOLE_PROPERTY_SALES_INPUT_STATUS.HOLD_RECONCILIATION);
assert.ok(overweightHeld.blockers.includes('C3M_WEIGHT_EXCEEDS_POLICY:comp-1'));

const divergentMarket = marketEvidence([saleRecord(1, 10000000), saleRecord(2, 9600000), saleRecord(3, 20000000)]);
const divergenceHeld = build({ marketEvidence: divergentMarket });
assert.equal(divergenceHeld.status, WHOLE_PROPERTY_SALES_INPUT_STATUS.HOLD_RECONCILIATION);
assert.ok(divergenceHeld.blockers.some((code) => code.startsWith('C3M_ADJUSTED_UNIT_SPREAD_EXCEEDS_POLICY:')));

const invalidUnitHeld = build({ unitOfComparison: 'LAND_AREA_SQM' });
assert.equal(invalidUnitHeld.status, WHOLE_PROPERTY_SALES_INPUT_STATUS.HOLD_INTEGRITY);
assert.ok(invalidUnitHeld.blockers.includes('C3M_UNIT_OF_COMPARISON_INVALID:LAND_AREA_SQM'));

const mutatedPacket = { ...readyPacket, indications: readyPacket.indications.map((item, index) => index === 0 ? { ...item, adjustedUnitValueSar: 9000 } : item) };
assert.equal(verifyWholePropertySalesComparisonInputIntegrity(mutatedPacket), false);
const engineHeld = calculateWholePropertySalesComparisonIndication(mutatedPacket);
assert.equal(engineHeld.status, WHOLE_PROPERTY_SALES_RESULT_STATUS.INVALID_INPUT_PACKET);
assert.equal(engineHeld.valueIndicationSar, null);

// V6.57 direct C3M input boundary and chronology, including legacy date API.
const lateBinding57=build({marketContextBinding:marketContextBinding({boundAt:'2026-09-29T17:35:00Z'})});
assert.ok(lateBinding57.blockers.includes('C3M_SELECTION_BEFORE_MARKET_BINDING'));
const lateMeasurement57=build({comparableMeasurements:comparableMeasurements({0:{verifiedAt:'2026-09-29T17:35:00Z'}})});
assert.ok(lateMeasurement57.blockers.includes('C3M_SELECTION_BEFORE_MEASUREMENT_VERIFICATION:comp-1'));
const lateSale57=build({marketEvidence:marketEvidence([saleRecord(1,10000000,{observedAt:'2026-09-29T17:35:00Z'}),saleRecord(2,9600000),saleRecord(3,10200000)])});
assert.ok(lateSale57.blockers.includes('C3M_SELECTION_BEFORE_SALE_OBSERVATION:comp-1'));
assert.ok(build({adjustmentRecords:adjustmentRecords({0:{reviewedAt:'2026-09-29T17:20:00Z'}})}).blockers.includes('C3M_ADJUSTMENT_REVIEW_BEFORE_SELECTION:adj-comp-1-none'));
assert.ok(build({reconciledAt:'2026-09-29T17:35:00Z'}).blockers.includes('C3M_RECONCILED_BEFORE_COMPLETED_REVIEW'));
assert.ok(build({asOf:'2099-01-01'}).blockers.includes('C3M_AS_OF_INVALID_OR_FUTURE'));
assert.ok(build({asOf:'2026-02-30'}).blockers.includes('C3M_AS_OF_INVALID_OR_FUTURE'));
assert.equal(build({asOf:new Date(AS_OF)}).wholePropertySalesComparisonInputHashSha256,readyPacket.wholePropertySalesComparisonInputHashSha256);
let reads57=0;const getter57=Object.defineProperty({},'packetId',{enumerable:true,get(){reads57++;return 'X';}});
assert.ok(buildWholePropertySalesComparisonInputPacket(getter57).blockers.includes('C3M_INPUT_JSON_INVALID'));assert.equal(reads57,0);
assert.equal(verifyWholePropertySalesComparisonInputIntegrity(getter57),false);assert.equal(reads57,0);
console.log('C3M_WHOLE_PROPERTY_MARKET_SALES_COMPARISON_FOUNDATION=PASS');

// C3I: reuse the existing synthetic market fixture to exercise the actual
// C2S -> evidence binding -> C3M canonical replay -> C3 source-replay boundary.
// This is not a complete three-approach fixture or independent source approval.
const {hashValue: c3iHash}=require('../../src/source-intelligence/source-provenance-governance');
const {evaluateC3IC2SGovernedReconciliation: c3iEvaluate}=require('../../src/valuation-reconciliation/c3i-c2s-governed-reconciliation');
const {evaluateCanonicalMethodReplay: c3iArithmetic}=require('../../src/valuation-reconciliation/canonical-method-replay');
const c3iMarket=marketEvidence();
const c3iRecords=c3iMarket.evidenceRecords.map(record=>({
  id:'SYNTH-C3I-'+record.id,caseId:CASE_ID,scopeRef:PROPERTY_REF,
  sourceProvider:record.sourceId,sourceTier:'A_OFFICIAL_AUTHORITATIVE',
  licensingStatus:'NOT_APPLICABLE_OFFICIAL',sourceUrl:record.sourceUrl,
  originalSourceReference:record.sourceReference,methodologyVersion:'SYNTH-C3I-V1',
  retrievedAt:record.observedAt,effectiveAt:record.effectiveAt,validUntil:record.validUntil,
  underlyingAuthority:record.sourceId,provenanceVerified:true,
  provenanceVerifiedBy:'SYNTH-C3I-REVIEWER',provenanceVerificationReference:'SYNTH-REVIEW-'+record.id,
  provenanceVerifiedAt:'2026-09-29T17:10:00.000Z',corroboratedBy:[],
  evidencePayload:record,evidenceHashSha256:c3iHash(record),
}));
const c3iBindings=c3iMarket.evidenceRecords.map(record=>({
  evidenceDomain:'MARKET',evidenceRecordId:record.id,sourceRecordId:'SYNTH-C3I-'+record.id,
}));
const c3iBase={
  caseId:CASE_ID,propertyRef:PROPERTY_REF,valuationDate:VALUATION_DATE,asOf:AS_OF,
  valuationScope:'WHOLE_PROPERTY',
  geospatialEvidence:{evidenceRecords:[]},marketEvidence:c3iMarket,
  marketContextBinding:marketContextBinding(),trustedMarketContextBinderIds:[MARKET_BINDER],
  sourceProvenance:{records:c3iRecords,trustedProvenanceVerifierIds:['SYNTH-C3I-REVIEWER']},
  sourceProvenanceBindings:c3iBindings,
  methodIndications:[{id:'MARKET',sourceResult:result}],
  methodInputPacketsByIndicationId:{MARKET:readyPacket},
  wholePropertyMarketInputsByIndicationId:{MARKET:buildDraft()},
};
const c3iClone=x=>JSON.parse(JSON.stringify(x));
function c3iHeld(out) {
  assert.equal(out.decisionReady,false);
  assert.equal(out.transactionAuthorized,false);
  assert.equal(out.certifiedValuationEstablished,false);
  assert.equal(out.publicAiAuthorized,false);
  assert.equal(out.sourceAuthenticityIndependentlyVerified,false);
  assert.equal(out.originalSourceInputsIndependentlyRebuilt,false);
  assert.equal(out.analyticalValueIndicationSar,null);
  assert.equal(out.candidateWeightedValueSar,null);
  assert.equal(out.hypotheticalWeightedValueSar??null,null);
}
const c3iReplay=c3iArithmetic(c3iBase);
assert.equal(c3iReplay.status,'READY_FOR_ARITHMETIC_REPLAY_REVIEW',JSON.stringify(c3iReplay.blockers));
assert.equal(c3iReplay.traces.length,1);
assert.equal(c3iReplay.traces[0].valueSar,12605000);
const c3iPositive=c3iEvaluate(c3iBase);
assert.equal(c3iPositive.structuralSourceProvenanceReady,true,JSON.stringify(c3iPositive.blockers));
assert.equal(c3iPositive.sourceProvenanceBindingEvaluation.status,'READY');
assert.equal(c3iPositive.sourceProvenanceBindingEvaluation.boundEvidenceCount,3);
assert.equal(c3iPositive.wholePropertyMarketMethodEvaluation.status,'READY');
assert.equal(c3iPositive.wholePropertyMarketMethodEvaluation.verifiedMethodCount,1);
assert.equal(c3iPositive.wholePropertyMarketMethodEvaluation.traces[0].valueIndicationSar,12605000);
assert.equal(c3iPositive.methodReplay.status,'READY_FOR_ARITHMETIC_REPLAY_REVIEW');
assert.equal(c3iPositive.status,'HOLD_EVIDENCE');
assert.ok(c3iPositive.blockers.includes('C3_SOURCE_INPUT_REPLAY_REQUIRED'));
assert.equal(c3iPositive.sourceProvenanceReady,false);
c3iHeld(c3iPositive);
const c3iNegativeCases=[
  ['wrong case',x=>{x.caseId='SYNTH-OTHER'},'C3I_C2S_SOURCE_PROVENANCE_NOT_READY'],
  ['missing evidence binding',x=>{x.sourceProvenanceBindings.pop()},'C3I_C2S_SOURCE_PROVENANCE_BINDING_NOT_READY'],
  ['duplicate evidence binding',x=>{x.sourceProvenanceBindings.push(x.sourceProvenanceBindings[0])},'C3I_C2S_SOURCE_PROVENANCE_BINDING_NOT_READY'],
  ['reused provenance',x=>{x.sourceProvenanceBindings[1].sourceRecordId=x.sourceProvenanceBindings[0].sourceRecordId},'C3I_C2S_SOURCE_PROVENANCE_BINDING_NOT_READY'],
  ['changed market fact',x=>{x.marketEvidence.evidenceRecords[0].normalizedValue.amountSar+=1000},'C3I_C2S_SOURCE_PROVENANCE_BINDING_NOT_READY'],
  ['changed claimed provenance digest',x=>{x.sourceProvenance.records[0].evidenceHashSha256='0'.repeat(64)},'C3I_C2S_SOURCE_PROVENANCE_NOT_READY'],
  ['changed market result',x=>{x.methodIndications[0].sourceResult.valueIndicationSar+=1},'C3I_C2S_C3M_METHOD_BINDING_NOT_READY'],
  ['orphan draft',x=>{x.wholePropertyMarketInputsByIndicationId.ORPHAN={}},'C3I_C2S_C3M_METHOD_BINDING_NOT_READY'],
  ['changed canonical packet',x=>{x.methodInputPacketsByIndicationId.MARKET.indications[0].adjustedUnitValueSar+=1},'C3_CANONICAL_METHOD_REPLAY_REQUIRED'],
];
for(const [name,mutate,blocker] of c3iNegativeCases){
  const input=c3iClone(c3iBase);mutate(input);
  const out=c3iEvaluate(input);
  c3iHeld(out);
  assert.ok(out.blockers.includes(blocker),name+': '+JSON.stringify(out.blockers));
}
assert.equal(c3iEvaluate(c3iBase).wholePropertyMarketMethodEvaluation.status,'READY');
console.log('C3I_MARKET_PROVENANCE_CANONICAL_REPLAY=PASS positive=1 negative='+c3iNegativeCases.length+' synthetic=true source_rebuild=HOLD authority=false');

// Three-approach arithmetic replay on one synthetic case. The income and
// cost fixtures derive from the established Wave12B and Wave11A suites.
// Their supplied packets are not original-source authentication.
{
  const {RATE_INPUT_TYPE,createProfessionalRateInput}=require('../../src/valuation/professional-method-input-provenance');
  const {PROFESSIONAL_NOI_MODEL_VERSION,PROFESSIONAL_NOI_RESULT_STATUS}=require('../../src/engines/valuation/professional-income-noi');
  const {DIRECT_CAP_NOI_BASIS,buildDirectCapitalizationInputPacket}=require('../../src/valuation/direct-capitalization-input');
  const {calculateDirectCapitalizationIndication}=require('../../src/engines/valuation/direct-capitalization');
  const {COST_BASIS,COST_COMPONENT_CLASS,COST_SOURCE_CLASS,COST_VERIFICATION_STATUS,LAND_VALUE_METHOD_REFERENCE,DEPRECIATION_TYPE,DEPRECIATION_METHOD,createCostComponentRecord,createProfessionalLandValueInput,createDepreciationRecord,buildCostApproachInputPacket}=require('../../src/cost');
  const {calculateCostApproachIndication}=require('../../src/engines/valuation/cost-approach');
  const caseId=CASE_ID,propertyRef=PROPERTY_REF,valuationDate=VALUATION_DATE,inputPreparedAt='2026-09-29T19:10:00.000Z';
  const propertyPacket=propertyEvidencePacket();
function makeNoiResult(stabilizedNoiSar = 800000, overrides = {}) {
  const periodResults = [{
    periodId: 'STABILIZED', periodIndex: 1, label: 'Stabilized', startDate: valuationDate,
    endDate: '2027-09-29T00:00:00.000Z', isStabilized: true,
    potentialGrossIncomeSar: 1000000, vacancyCollectionLossSar: 50000, effectiveGrossIncomeSar: 950000,
    operatingExpensesBeforeReserveSar: 950000-stabilizedNoiSar, replacementReserveSar: 20000,
    noiBeforeReplacementReserveSar: stabilizedNoiSar, noiAfterReplacementReserveSar: stabilizedNoiSar - 20000,
    selectedNoiConvention: 'BEFORE_REPLACEMENT_RESERVE', selectedNoiSar: stabilizedNoiSar,
    incomeTrace:[{lineId:'INCOME-'+'STABILIZED',type:'OTHER_PROPERTY_INCOME',amountSar:1000000,source:'PROFESSIONAL_JUDGMENT',evidenceRefs:['SYNTHETIC-INCOME'],incomeForecastLineHashSha256:'a'.repeat(64)}],
    vacancyCollectionLossTrace:{assumptionId:'LOSS-'+'STABILIZED',method:'AMOUNT_SAR',inputValue:50000,calculatedAmountSar:50000,source:'PROFESSIONAL_JUDGMENT',evidenceRefs:['SYNTHETIC-LOSS'],vacancyCollectionLossHashSha256:'b'.repeat(64)},
    operatingExpenseTrace:[{expenseId:'OPEX-'+'STABILIZED',category:'OTHER_OPERATING_EXPENSE',method:'AMOUNT_SAR',inputValue:950000-stabilizedNoiSar,calculatedAmountSar:950000-stabilizedNoiSar,source:'PROFESSIONAL_JUDGMENT',evidenceRefs:['SYNTHETIC-OPEX'],operatingExpenseLineHashSha256:'c'.repeat(64)},{expenseId:'RESERVE-'+'STABILIZED',category:'REPLACEMENT_RESERVE',method:'AMOUNT_SAR',inputValue:20000,calculatedAmountSar:20000,source:'PROFESSIONAL_JUDGMENT',evidenceRefs:['SYNTHETIC-RESERVE'],operatingExpenseLineHashSha256:'d'.repeat(64)}],
    reviewFlags:[...(stabilizedNoiSar<=0?['NON_POSITIVE_NOI_REVIEW_REQUIRED']:[]),...(stabilizedNoiSar<0?['OPERATING_EXPENSES_EXCEED_EGI_REVIEW_REQUIRED']:[])], annualizedAmounts: true,
    automaticLeaseOptionExercise: false, automaticMarketRentApplied: false,
  }];
  const core = {
    schemaVersion: 1,
    modelVersion: PROFESSIONAL_NOI_MODEL_VERSION,
    caseId,
    propertyRef,
    valuationDate,
    inputPacketHashSha256: 'a'.repeat(64),
    incomeEvidencePacketHashSha256: 'b'.repeat(64),
    noiConvention: 'BEFORE_REPLACEMENT_RESERVE',
    baselineAnnualContractRentSar: 900000,
    baselineOccupiedAreaSqm: 1000,
    baselineActiveLeaseCount: 3,
    periodResults,
    firstForecastPeriodNoiSar: stabilizedNoiSar,
    stabilizedPeriodIndex: 1,
    stabilizedNoiSar,
    ...overrides,
  };
  return {
    ...core,
    calculationHashSha256: sha256(core),
    status: PROFESSIONAL_NOI_RESULT_STATUS.PROFESSIONAL_NOI_READY,
    canonicalCalculationEngine: true,
    finalValuationConclusionEstablished: false,
    certifiedValuationEstablished: false,
    transactionAuthorized: false,
  };
}

function makeRate({ id = 'CAP-001', type = RATE_INPUT_TYPE.MARKET_CAP_RATE, value = 0.08, asOfDate = '2026-09-20T00:00:00.000Z', preparedAt = '2026-09-25T09:00:00.000Z', reviewedAt = '2026-09-26T10:00:00.000Z' } = {}) {
  return createProfessionalRateInput({
    rateId: id, caseId, propertyRef, type, value,
    source: 'VERIFIED_MARKET_ANALYSIS', sourceLabel: null,
    rationale: `Reviewed market capitalization rate ${id}`,
    evidenceRefs: [`EVID-${id}`], asOfDate,
    preparedByRef: 'VALUER-001', preparedAt,
    reviewedByRef: 'REVIEWER-001', reviewedAt,
    reviewEvidenceRef: `REVIEW-${id}`, confidence: 'HIGH',
  });
}

function build(noi, rate, maxAge = 20, preparedAt = inputPreparedAt, id = 'DIRECT-CAP-INPUT-001') {
  return buildDirectCapitalizationInputPacket({
    packetId: id, caseId, propertyRef, valuationDate,
    professionalNoiResult: noi, marketCapRateInput: rate,
    maximumRateAgeDays: maxAge, selectedNoiBasis: DIRECT_CAP_NOI_BASIS.STABILIZED_NOI,
    preparedByRef: 'VALUATION-TEAM', preparedAt, evidenceRef: `EVID-${id}`,
  });
}
function component(id, componentClass, quantity, unit, unitCostSar, overrides = {}) {
  return createCostComponentRecord({
    componentId: id, caseId: overrides.caseId || CASE_ID, propertyRef: PROPERTY_REF,
    componentClass, description: `Synthetic ${id}`, quantity, unit, unitCostSar,
    costBasis: overrides.costBasis || COST_BASIS.REPLACEMENT_COST_NEW,
    sourceClass: overrides.sourceClass || COST_SOURCE_CLASS.VERIFIED_QUANTITY_SURVEY,
    sourceName: 'SYNTHETIC COST SOURCE', sourceRef: `source://${id}`,
    sourceDate: overrides.sourceDate || '2026-08-01T00:00:00Z',
    verification: overrides.verified === false
      ? { status: COST_VERIFICATION_STATUS.NOT_VERIFIED }
      : { status: COST_VERIFICATION_STATUS.VERIFIED, verifiedByRef: 'USER:COST-REVIEWER', verifiedAt: '2026-08-03T10:00:00Z', verificationEvidenceRef: `review://${id}` },
    capturedAt: '2026-08-03T09:00:00Z',
  });
}
function land(overrides = {}) {
  return createProfessionalLandValueInput({
    landValueId: overrides.landValueId || 'LAND-001', caseId: CASE_ID, propertyRef: PROPERTY_REF,
    valueSar: overrides.valueSar || 10000000, methodReference: LAND_VALUE_METHOD_REFERENCE.SALES_COMPARISON,
    rationale: 'Synthetic reviewed land-value indication.', evidenceRefs: ['market://land-analysis'],
    valuationDate: overrides.valuationDate || VALUATION_DATE,
    preparedByRef: 'USER:LAND-ANALYST', preparedAt: '2026-09-29T15:00:00Z',
    reviewedByRef: 'USER:LAND-REVIEWER', reviewedAt: '2026-09-29T16:00:00Z', reviewEvidenceRef: 'review://land',
  });
}
function dep(id, type, method, magnitude) {
  return createDepreciationRecord({
    depreciationId: id, caseId: CASE_ID, propertyRef: PROPERTY_REF, type, method, magnitude,
    rationale: `Synthetic ${type} judgment`, evidenceRefs: [`evidence://${id}`],
    preparedByRef: 'USER:COST-ANALYST', preparedAt: '2026-09-29T15:00:00Z',
    reviewedByRef: 'USER:COST-REVIEWER', reviewedAt: '2026-09-29T16:00:00Z', reviewEvidenceRef: `review://${id}`,
  });
}
function packet(overrides = {}) {
  return buildCostApproachInputPacket({
    packetId: overrides.packetId || 'PACKET-001', caseId: CASE_ID, propertyRef: PROPERTY_REF, valuationDate: VALUATION_DATE,
    propertyEvidencePacket: overrides.propertyEvidencePacket || propertyPacket,
    costComponents: overrides.costComponents || components,
    landValueInput: overrides.landValueInput || landValue,
    depreciationRecords: overrides.depreciationRecords === undefined ? depreciationRecords : overrides.depreciationRecords,
    allowedCostSourceClasses: overrides.allowedCostSourceClasses || [COST_SOURCE_CLASS.OFFICIAL_COST_INDEX, COST_SOURCE_CLASS.VERIFIED_QUANTITY_SURVEY, COST_SOURCE_CLASS.VERIFIED_CONTRACTOR_QUOTE],
    maxCostSourceAgeDays: overrides.maxCostSourceAgeDays === undefined ? 365 : overrides.maxCostSourceAgeDays,
    preparedByRef: 'USER:COST-VALUER', preparedAt: '2026-09-29T19:10:00Z', packetEvidenceRef: `packet://${overrides.packetId || '001'}`,
  });
}

const components = [
  component('STRUCTURE', COST_COMPONENT_CLASS.STRUCTURE, 1000, 'sqm', 5000),
  component('MEP', COST_COMPONENT_CLASS.MEP, 1000, 'sqm', 1000),
  component('SITE', COST_COMPONENT_CLASS.SITE_IMPROVEMENT, 1, 'lump_sum', 500000),
];
const landValue = land();
const depreciationRecords = [
  dep('DEP-PHYSICAL', DEPRECIATION_TYPE.PHYSICAL_INCURABLE, DEPRECIATION_METHOD.PERCENT_OF_IMPROVEMENT_COST_NEW, 0.05),
  dep('DEP-EXTERNAL', DEPRECIATION_TYPE.EXTERNAL_OBSOLESCENCE, DEPRECIATION_METHOD.AMOUNT_SAR, 100000),
];

  const incomePacket=build(makeNoiResult(),makeRate());
  const incomeResult=calculateDirectCapitalizationIndication(incomePacket);
  assert.equal(incomeResult.status,'DIRECT_CAPITALIZATION_VALUE_INDICATION_READY',JSON.stringify(incomePacket.blockers));
  assert.equal(incomeResult.valueIndicationSar,10000000);
  const costPacket=packet();
  const costResult=calculateCostApproachIndication(costPacket);
  assert.equal(costResult.status,'VALUE_INDICATION_READY_FOR_RECONCILIATION',JSON.stringify(costPacket.blockers));
  assert.equal(costResult.costApproachValueIndicationSar,16075000);
  const all={...c3iBase,methodIndications:[
    ...c3iBase.methodIndications,{id:'INCOME',sourceResult:incomeResult},{id:'COST',sourceResult:costResult}],
    methodInputPacketsByIndicationId:{...c3iBase.methodInputPacketsByIndicationId,INCOME:incomePacket,COST:costPacket}};
  const replay=c3iArithmetic(all);
  assert.equal(replay.status,'READY_FOR_ARITHMETIC_REPLAY_REVIEW',JSON.stringify(replay.blockers));
  assert.deepEqual(replay.traces.map(t=>[t.indicationId,t.valueSar]),[['MARKET',12605000],['INCOME',10000000],['COST',16075000]]);
  const held=c3iEvaluate(all);
  assert.equal(held.methodReplay.status,'READY_FOR_ARITHMETIC_REPLAY_REVIEW');
  assert.equal(held.methodReplay.traces.length,3);
  assert.ok(held.blockers.includes('C3_SOURCE_INPUT_REPLAY_REQUIRED'));
  c3iHeld(held);
  let rejected=0;
  for (const [mutate,code] of [
    [x=>{x.methodInputPacketsByIndicationId.EXTRA=x.methodInputPacketsByIndicationId.MARKET}, "C3_REPLAY_ORPHANED_PACKET"],
    [x=>x.methodIndications.push(x.methodIndications[0]), "C3_REPLAY_DUPLICATE_OR_INVALID_ID"],
  ]) {
    const altered=c3iClone(all); mutate(altered);
    const replay=c3iArithmetic(altered);
    assert.ok(replay.blockers.includes(code));
    assert.deepEqual(replay.traces,[]);
    c3iHeld(c3iEvaluate(altered)); rejected++;
  }
  for(const [id,valueKey] of [['MARKET','valueIndicationSar'],['INCOME','valueIndicationSar'],['COST','costApproachValueIndicationSar']]){
    for(const patch of [{[valueKey]:1},{propertyRef:'SYNTH-OTHER'},{caseId:'SYNTH-OTHER'},{valuationDate:'2026-09-28T00:00:00Z'},{transactionAuthorized:true}]){
      const altered=c3iClone(all);Object.assign(altered.methodIndications.find(m=>m.id===id).sourceResult,patch);
      const out=c3iArithmetic(altered);assert.equal(out.status,'HOLD_METHOD_REPLAY',id+': '+JSON.stringify(patch));assert.deepEqual(out.traces,[]);c3iHeld(c3iEvaluate(altered));rejected++;
    }
    const missing=c3iClone(all);delete missing.methodInputPacketsByIndicationId[id];assert.equal(c3iArithmetic(missing).status,'HOLD_METHOD_REPLAY');c3iHeld(c3iEvaluate(missing));rejected++;
  }
  // B12: a complete arithmetic replay never substitutes for the original source drafts.
  const {evaluateSourceInputReplay}=require('../../src/valuation-reconciliation/source-input-replay');
  const sourceScope={caseId:CASE_ID,propertyRef:PROPERTY_REF,valuationDate:VALUATION_DATE};
  let sourceCases=0;
  const requireSourceHold=(drafts,expected)=>{
    const supplied={...all,sourceRebuildsByIndicationId:drafts};
    const source=evaluateSourceInputReplay(supplied);
    assert.equal(source.status,'HOLD_SOURCE_INPUT_REPLAY',JSON.stringify(source.blockers));
    assert.ok(source.blockers.includes(expected),JSON.stringify(source.blockers));
    assert.deepEqual(source.traces,[]);
    for(const key of ['suppliedSourceInputsRebuilt','originalSourceInputsIndependentlyRebuilt','sourceAuthenticityIndependentlyVerified','sourceRightsIndependentlyAuthenticated','decisionReady','transactionAuthorized','certifiedValuationEstablished']) assert.equal(source[key],false,key);
    c3iHeld(c3iEvaluate(supplied));
    sourceCases++;
  };
  const freshDrafts=()=>Object.fromEntries(['MARKET','INCOME','COST'].map(id=>[id,{methodInputDraft:{...sourceScope}}]));
  for(const id of ['MARKET','INCOME','COST']){
    const missing=freshDrafts();delete missing[id];
    requireSourceHold(missing,'SOURCE_REPLAY:'+id+':SOURCE_REBUILD_REQUIRED');
    for(const patch of [{caseId:'SYNTH-WRONG-CASE'},{propertyRef:'SYNTH-WRONG-PROPERTY'},{valuationDate:'2026-09-28T00:00:00Z'}]){
      const scoped=freshDrafts();Object.assign(scoped[id].methodInputDraft,patch);
      requireSourceHold(scoped,'SOURCE_REPLAY:'+id+':SOURCE_DRAFT_SCOPE_INVALID');
    }
  }
  const injected=freshDrafts();injected.INCOME.methodInputDraft.professionalNoiResult={};
  requireSourceHold(injected,'SOURCE_REPLAY:INCOME:SOURCE_DRAFT_MUST_NOT_SUPPLY_DERIVED_NOI');
  requireSourceHold(freshDrafts(),'SOURCE_REPLAY:MARKET:MARKET_DRAFT_AS_OF_MISMATCH');
  requireSourceHold(freshDrafts(),'SOURCE_REPLAY:INCOME:INCOME_LEASE_RECORDS_REQUIRED');
  requireSourceHold(freshDrafts(),'SOURCE_REPLAY:COST:COST_PREPARATION_WINDOW_INVALID');
  const orphan=freshDrafts();orphan.ORPHAN={methodInputDraft:sourceScope};
  requireSourceHold(orphan,'SOURCE_REPLAY_ORPHANED_DRAFT');
  console.log('B12_THREE_APPROACH_SOURCE_REPLAY_FAIL_CLOSED=PASS negative='+sourceCases+' synthetic=true independent_source_authentication=false');
  console.log('C3I_THREE_APPROACH_ARITHMETIC_REPLAY=PASS methods=3 negative='+rejected+' synthetic=true source_rebuild=HOLD authority=false');
}
