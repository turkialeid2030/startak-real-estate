'use strict';

const { calculateGovernedDcf, GOVERNED_DCF_STATUS } = require('../governed-dcf');
const { createEvidenceRecord, createValuationIndication, VALUATION_METHOD, INPUT_STATUS, BASIS_OF_VALUE } = require('../contracts');
const { ASSET_CLASS, INCOME_MODEL } = require('../../project-model/project-profile');
const { strictCalendarDateMs } = require('../../validation/strict-calendar-instant');
const { assertPlainJson } = require('../../validation/plain-json-boundary');
const {
  verifySpecializedInterestSeparationPacketIntegrity, requiredComponents, premiseConflict,
  SPECIALIZED_INTEREST_SEPARATION_STATUS, SPECIALIZED_VALUATION_PREMISE,
} = require('../../specialized-assets/specialized-interest-separation');

const fields = Object.freeze([
  'caseId', 'projectId', 'assetClass', 'propertyRef', 'basis', 'currency', 'valuationDate',
  'cashflowBasis', 'cashflows', 'cashflowEvidence', 'discountRate', 'discountRateEvidence',
  'entryCapRate', 'entryEvidence', 'exitCapRate', 'exitEvidence', 'terminalNoiSar',
  'terminalEvidence', 'terminalDate', 'terminalSellingCostsRate',
]);

function requireCondition(valid, code) {
  if (!valid) throw new Error(code);
}

// A hotel forecast includes business income. Only a separately reviewed property
// allocation may enter the same reconciliation as a real-estate comparable.
function checkHotelAllocation(input) {
  const p = input.separationPacket;
  requireCondition(input.assetClass === ASSET_CLASS.HOSPITALITY
    && ['HOTEL_FULL_SERVICE', 'HOTEL_LIMITED_SERVICE'].includes(p.assetClass)
    && verifySpecializedInterestSeparationPacketIntegrity(p)
    && p.status === SPECIALIZED_INTEREST_SEPARATION_STATUS.READY_FOR_SPECIALIZED_VALUATION_PREMISE_REVIEW
    && p.valuationPremise === SPECIALIZED_VALUATION_PREMISE.REAL_PROPERTY_ONLY
    && p.professionalAllocationRequired === false && p.separateReviewComponents.length === 0
    && p.caseId === input.caseId && p.propertyRef === input.propertyRef
    && strictCalendarDateMs(p.valuationDate) === strictCalendarDateMs(input.valuationDate),
  'PROPERTY_SEPARATION_REQUIRED');
  const treatments = new Map(p.componentTreatments.map(t => [t.component, t]));
  requireCondition(treatments.size === p.componentTreatments.length
    && requiredComponents(p.assetClass, p.operatingModel).every(key => treatments.has(key))
    && p.componentTreatments.every(t => t.caseId === p.caseId && t.propertyRef === p.propertyRef
      && ['VERIFIED', 'PROFESSIONAL_REVIEWED'].includes(t.evidenceStatus))
    && !premiseConflict(p.valuationPremise, treatments).length
    && input.allocationEvidence.status === INPUT_STATUS.VERIFIED
    && input.allocationEvidence.separationHash === p.specializedInterestSeparationHashSha256,
  'REVIEWED_PROPERTY_ALLOCATION_REQUIRED');

  // Reconcile reviewed allocations in integer halalas. Excluded amounts include
  // business, brand, operator and equipment interests, never property rent.
  const { periods, terminal } = input.allocationEvidence;
  function reconciles(row, amount) {
    return row && Number.isSafeInteger(row.totalHalalas) && Number.isSafeInteger(row.excludedHalalas)
      && Number.isSafeInteger(row.totalHalalas - row.excludedHalalas)
      && (row.totalHalalas - row.excludedHalalas) / 100 === amount;
  }
  requireCondition(Array.isArray(periods) && periods.length === input.cashflows.length - 1
    && periods.every((row, i) => row.date === input.cashflows[i + 1].date
      && reconciles(row, input.cashflows[i + 1].amount))
    && reconciles(terminal, input.terminalNoiSar), 'PROPERTY_ALLOCATION_MISMATCH');
}

function propertyDcf(input, request, method) {
  assertPlainJson(input);
  const hotel = method === VALUATION_METHOD.INCOME_OPERATING_BUSINESS;
  const profile = request.projectProfile;
  requireCondition(input.caseId === request.caseId && input.projectId === request.projectId
    && typeof input.propertyRef === 'string' && input.propertyRef.trim()
    && profile.assetClasses.length === 1 && input.assetClass === profile.assetClasses[0]
    && !profile.traits.multiAssetOrMixedUse && !profile.traits.landOnly
    && profile.incomeModel === (hotel ? INCOME_MODEL.OPERATING_BUSINESS : INCOME_MODEL.LEASE_INCOME)
    && input.cashflowBasis === 'UNLEVERED_REAL_PROPERTY_ONLY' && input.currency === 'SAR'
    && [BASIS_OF_VALUE.MARKET_VALUE, BASIS_OF_VALUE.INVESTMENT_VALUE].includes(input.basis),
  'PROPERTY_DCF_SCOPE_MISMATCH');
  if (hotel) checkHotelAllocation(input);

  // The initial acquisition price belongs to investor NPV, not property value.
  const rows = input.cashflows;
  requireCondition(Array.isArray(rows) && rows.length >= 2 && rows[0].date === input.valuationDate
    && rows[0].amount === 0 && rows.every((r, i) => !i || r.date > rows[i - 1].date)
    && rows.at(-1).date === input.terminalDate, 'PROPERTY_DCF_TIMELINE_INVALID');

  const result = calculateGovernedDcf(input);
  // Positive property receipts with no purchase outflow have no XIRR.
  // Preserve that diagnostic and never accept a rate or evidence warning.
  const noYield = result.status === GOVERNED_DCF_STATUS.REVIEW_REQUIRED
    && result.warnings.length === 1 && result.warnings[0] === 'XIRR_CASHFLOW_SIGN_CHANGE_REQUIRED';
  requireCondition((result.status === GOVERNED_DCF_STATUS.QUALIFIED || noYield)
    && Number.isFinite(result.valuationIndicationSar) && result.valuationIndicationSar > 0,
  'PROPERTY_DCF_REVIEW_REQUIRED');
  const evidence = [
    result.discountRateEvidence, ...result.capRateGovernance.evidence,
    createEvidenceRecord({ ...input.cashflowEvidence, field: 'cashflows' }),
    createEvidenceRecord({ ...input.terminalEvidence, field: 'terminalNoiSar' }),
  ];
  if (hotel) evidence.push(createEvidenceRecord({ ...input.allocationEvidence, field: 'propertyAllocation' }));
  requireCondition(evidence.every(e => [INPUT_STATUS.OBSERVED, INPUT_STATUS.VERIFIED].includes(e.status)
    && e.sourceRef && strictCalendarDateMs(e.observedAt) <= strictCalendarDateMs(input.valuationDate)),
  'PROPERTY_DCF_EVIDENCE_REQUIRED');
  return createValuationIndication({
    method, basis: input.basis, value: result.valuationIndicationSar, currency: input.currency,
    valuationDate: input.valuationDate, evidence, warnings: result.warnings,
    assumptions: result.capRateGovernance.assumptions,
    components: {
      propertyRef: input.propertyRef, propertyOnly: true, enterpriseValueCalculated: false,
      separationHash: hotel ? input.separationPacket.specializedInterestSeparationHashSha256 : null,
      cashflows: rows, calculation: result,
    },
  });
}

module.exports = { propertyDcf, fields };
