'use strict';

const { validateValuationCaseExtension } = require('../valuation-intelligence');

const {
  valuationCaseFromSavedDeal: loadGovernedCase,
  withValuationCase,
  withGovernedDealDecision,
  governedDealDecisionFromSavedDeal,
  governedHumanReviewContextFromValuationCase,
  governedDecisionOperationalContextFromValuationCase,
  buildGovernedDecisionOperationalExportFromValuationCase,
} = require('./historical-review-bridge');

function clone(value) {
  if (Array.isArray(value)) return value.map(clone);
  if (!value || typeof value !== 'object') return value;
  return Object.fromEntries(Object.entries(value).map(([key, child]) => [key, clone(child)]));
}

function valuationCaseFromSavedDeal(record) {
  if (!record || typeof record !== 'object' || Array.isArray(record)) throw new TypeError('saved deal record must be an object');
  // Existing records without a decision retain the lightweight case-only contract.
  if (Object.hasOwn(record, 'governedDealDecision') || Object.hasOwn(record, 'governedHumanReview')) {
    return loadGovernedCase(record);
  }
  if (record.mode !== 'building') return null;
  if (!Object.prototype.hasOwnProperty.call(record, 'valuationCase')) return null;
  validateValuationCaseExtension(record.valuationCase);
  return clone(record.valuationCase);
}

module.exports = {
  valuationCaseFromSavedDeal,
  withValuationCase,
  withGovernedDealDecision,
  governedDealDecisionFromSavedDeal,
  governedHumanReviewContextFromValuationCase,
  governedDecisionOperationalContextFromValuationCase,
  buildGovernedDecisionOperationalExportFromValuationCase,
};
