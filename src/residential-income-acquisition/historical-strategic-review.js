'use strict';

// Opt-in historical contract. Keep current underwriting and exit views separate.
const contracts = require('./contracts');
const profile = require('./historical-strategic-profile');
const intelligence = require('./strategic-asset-intelligence');
const snapshot = require('./operating-case-snapshot');

function rebuild(record, factory, fields) {
  if (record?.schemaVersion !== 1) throw new TypeError('INVALID_STRATEGIC_RECORD_VERSION');
  const inputs = { ...record };
  for (const field of fields) {
    if (record[field]?.schemaVersion !== 1) throw new TypeError('INVALID_STRATEGIC_INPUT_VERSION');
    inputs[field] = contracts.createEvidenceAwareValue(record[field]);
  }
  return factory(inputs);
}

function restore(record, source) {
  if (source == null) return record;
  if (source.schemaVersion !== 1) throw new TypeError('INVALID_STRATEGIC_PROFILE_VERSION');
  const restored = profile.createStrategicAssetProfile({
    ...source,
    lifecycleAssessment: rebuild(source.lifecycleAssessment, profile.createAssetLifecycleAssessment, ['classification']),
    locationFactors: source.locationFactors.map(item => rebuild(item, profile.createLocationFactor, ['score', 'weight'])),
    upsideCatalysts: source.upsideCatalysts.map(item => rebuild(item, profile.createUpsideCatalyst,
      ['assessmentStatus', 'impactScore', 'executionReadinessScore'])),
    subdivisionChecks: source.subdivisionChecks.map(item => rebuild(item, profile.createSubdivisionCheck, ['outcome'])),
  });
  return profile.createHistoricalOperatingCase({ ...record, strategicAssetProfile: restored });
}

function buildResidentialIncomeOperatingCaseEnvelope(input) {
  const envelope = snapshot.buildResidentialIncomeOperatingCaseEnvelope(input);
  envelope.operatingCase = restore(envelope.operatingCase, input.strategicAssetProfile);
  return envelope;
}

function parseResidentialIncomeOperatingCaseEnvelope(text) {
  // Validate the entire original string (size, depth, keys, format, scope)
  // before reading the extension omitted by the modern snapshot contract.
  const record = snapshot.parseResidentialIncomeOperatingCaseEnvelope(text);
  return restore(record, JSON.parse(text).operatingCase.strategicAssetProfile);
}

function createResidentialIncomeAcquisitionViewModel(input) {
  const record = snapshot.hydrateResidentialIncomeOperatingCaseSnapshot(input);
  const result = intelligence.calculateStrategicAssetIntelligence(restore(record, input.strategicAssetProfile));
  return contracts.deepFreeze({
    capabilityStatus: 'STRATEGIC_ASSET_INTELLIGENCE_V1',
    strategicAssetIntelligenceCalculated: result.strategicAssetIntelligenceCalculated,
    strategicAssetIntelligence: result,
    investmentDecision: null,
    transactionAuthorized: false,
  });
}

module.exports = {
  ...contracts, ...profile, ...intelligence,
  createResidentialIncomeOperatingCase: profile.createHistoricalOperatingCase,
  createResidentialIncomeAcquisitionViewModel,
  buildResidentialIncomeOperatingCaseEnvelope,
  parseResidentialIncomeOperatingCaseEnvelope,
};
