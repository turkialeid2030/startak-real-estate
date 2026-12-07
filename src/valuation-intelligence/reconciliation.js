'use strict';

const { INDICATION_STATUS, INPUT_STATUS, VALUATION_METHOD, BASIS_OF_VALUE, weakestEvidenceGrade } = require('./contracts');
const {strictCalendarDateMs}=require('../validation/strict-calendar-instant');
const {assertPlainJson}=require('../validation/plain-json-boundary');

const RECONCILIATION_STATUS = Object.freeze({
  QUALIFIED: 'QUALIFIED',
  HOLD_POLICY_REQUIRED: 'HOLD_POLICY_REQUIRED',
  HOLD_INPUT_METHOD: 'HOLD_INPUT_METHOD',
  HOLD_BASIS_MISMATCH: 'HOLD_BASIS_MISMATCH',
  HOLD_CURRENCY_MISMATCH: 'HOLD_CURRENCY_MISMATCH',
  HOLD_DATE_MISMATCH: 'HOLD_DATE_MISMATCH',
  HOLD_DISPERSION: 'HOLD_DISPERSION',
});

function baseResult(status, payload = {}) {
  return Object.freeze({
    schemaVersion: 1,
    status,
    ...payload,
    semantics: 'Reconciliation is a controlled valuation judgement layer, not an automatic investment recommendation.',
  });
}

function reconcileValuationIndications({
  indications,
  methodWeights = null,
  dispersionThreshold = null,
}) {
  if (!Array.isArray(indications) || indications.length < 2) throw new TypeError('at least two valuation indications are required');
  try { assertPlainJson(indications, {maxNodes:500000}); }
  catch (_) { return baseResult(RECONCILIATION_STATUS.HOLD_INPUT_METHOD, {reconciledValue:null}); }
  if (indications.some((item) => !item || item.status !== INDICATION_STATUS.QUALIFIED
      || !Object.values(VALUATION_METHOD).includes(item.method)
      || !Object.values(BASIS_OF_VALUE).includes(item.basis)
      || typeof item.value !== 'number' || !Number.isFinite(item.value)
      || typeof item.currency !== 'string' || !item.currency.trim()
      || !Array.isArray(item.evidence)
      || item.evidence.some(e=>!e || typeof e!=='object' || !Object.values(INPUT_STATUS).includes(e.status) || e.status===INPUT_STATUS.CONFLICT))) {
    return baseResult(RECONCILIATION_STATUS.HOLD_INPUT_METHOD, { reconciledValue: null });
  }

  const basisSet = new Set(indications.map((item) => item.basis));
  if (basisSet.size !== 1) return baseResult(RECONCILIATION_STATUS.HOLD_BASIS_MISMATCH, { reconciledValue: null });
  const currencySet = new Set(indications.map((item) => item.currency));
  if (currencySet.size !== 1) return baseResult(RECONCILIATION_STATUS.HOLD_CURRENCY_MISMATCH, { reconciledValue: null });
  const dates = indications.map(item=>item.valuationDate);
  // Preserve legacy all-undated diagnostic compatibility, but never mix
  // dated and undated methods or accept unequal/invalid valuation instants.
  if (!dates.every(d=>d===null)) {
    const instants=dates.map(strictCalendarDateMs);
    if (instants.some(d=>!Number.isFinite(d)) || new Set(instants).size!==1)
      return baseResult(RECONCILIATION_STATUS.HOLD_DATE_MISMATCH, {reconciledValue:null});
  }

  const values = indications.map((item) => item.value);
  const minimum = Math.min(...values);
  const maximum = Math.max(...values);

  if (!methodWeights || typeof methodWeights !== 'object' || Array.isArray(methodWeights) || dispersionThreshold === null) {
    return baseResult(RECONCILIATION_STATUS.HOLD_POLICY_REQUIRED, {
      reconciledValue: null,
      methodCount: indications.length,
      minimum,
      maximum,
      absoluteRange: maximum - minimum,
      requiredPolicy: ['methodWeights', 'dispersionThreshold'],
    });
  }

  if (typeof dispersionThreshold !== 'number' || !Number.isFinite(dispersionThreshold) || dispersionThreshold < 0) {
    throw new TypeError('dispersionThreshold must be a finite number >= 0');
  }

  try { assertPlainJson(methodWeights); }
  catch (_) { return baseResult(RECONCILIATION_STATUS.HOLD_POLICY_REQUIRED, {reconciledValue:null}); }
  const expectedMethods = new Set(indications.map(item=>item.method));
  if (Object.keys(methodWeights).length !== expectedMethods.size
      || Object.keys(methodWeights).some(key=>!expectedMethods.has(key)))
    return baseResult(RECONCILIATION_STATUS.HOLD_POLICY_REQUIRED, {reconciledValue:null});
  const seenMethods = new Set();
  let weightSum = 0;
  let weightedValue = 0;
  for (const indication of indications) {
    if (seenMethods.has(indication.method)) throw new TypeError(`duplicate method in reconciliation: ${indication.method}`);
    seenMethods.add(indication.method);
    const weight = methodWeights[indication.method];
    if (typeof weight !== 'number' || !Number.isFinite(weight) || weight <= 0 || weight > 1) {
      throw new TypeError(`methodWeights.${indication.method} must be in (0,1]`);
    }
    weightSum += weight;
    weightedValue += indication.value * weight;
  }
  if (Math.abs(weightSum - 1) > 1e-9) throw new RangeError(`method weights must sum to 1; got ${weightSum}`);

  const denominator = Math.abs(weightedValue) > 1e-12 ? Math.abs(weightedValue) : 1;
  const dispersion = (maximum - minimum) / denominator;
  if (![weightedValue, maximum-minimum, dispersion].every(Number.isFinite))
    return baseResult(RECONCILIATION_STATUS.HOLD_INPUT_METHOD, {reconciledValue:null});
  const evidence = indications.flatMap((item) => item.evidence || []);
  const methodBreakdown = indications.map((item) => Object.freeze({
    method: item.method,
    value: item.value,
    weight: methodWeights[item.method],
    weightedContribution: item.value * methodWeights[item.method],
    weakestEvidenceGrade: item.weakestEvidenceGrade,
  }));

  if (dispersion > dispersionThreshold) {
    return baseResult(RECONCILIATION_STATUS.HOLD_DISPERSION, {
      reconciledValue: null,
      provisionalWeightedValue: weightedValue,
      minimum,
      maximum,
      absoluteRange: maximum - minimum,
      dispersion,
      dispersionThreshold,
      weakestEvidenceGrade: weakestEvidenceGrade(evidence),
      methodBreakdown,
    });
  }

  return baseResult(RECONCILIATION_STATUS.QUALIFIED, {
    reconciledValue: weightedValue,
    basis: indications[0].basis,
    currency: indications[0].currency,
    valuationDate: dates[0] || null,
    minimum,
    maximum,
    absoluteRange: maximum - minimum,
    dispersion,
    dispersionThreshold,
    weakestEvidenceGrade: weakestEvidenceGrade(evidence),
    methodBreakdown,
  });
}

module.exports = {
  RECONCILIATION_STATUS,
  reconcileValuationIndications,
};
