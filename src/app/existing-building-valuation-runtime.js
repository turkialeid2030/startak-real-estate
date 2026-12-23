'use strict';

const {
  SAVED_DEAL_VALUATION_MODE,
  validateValuationCaseExtension,
  createExistingBuildingValuationRequest,
  orchestrateValuationStage,
} = require('../valuation-intelligence');
const { createValuationPresentation } = require('./valuation-presentation');
const { assessInstitutionalValuationDecisionBoundary } = require('./institutional-valuation-decision-boundary');
const { specializeUnsupportedValuationCase } = require('./specialist-live-hold');

const VALUATION_RUNTIME_MODE = Object.freeze({
  LEGACY_ONLY: SAVED_DEAL_VALUATION_MODE.LEGACY_ONLY,
  VALUATION_V1: SAVED_DEAL_VALUATION_MODE.VALUATION_V1,
});

function requireObject(value, field) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new TypeError(`${field} must be an object`);
  return value;
}

function requiredString(value, field) {
  if (typeof value !== 'string' || value.trim() === '') throw new TypeError(`${field} must be a non-empty string`);
  return value.trim();
}

function evaluateExistingBuildingValuation({
  caseId,
  legacyInput,
  legacyResult,
  valuationCase = null,
} = {}) {
  const normalizedCaseId = requiredString(caseId, 'caseId');
  requireObject(legacyInput, 'legacyInput');
  requireObject(legacyResult, 'legacyResult');

  if (valuationCase === null || valuationCase === undefined) {
    return Object.freeze({
      schemaVersion: 1,
      mode: VALUATION_RUNTIME_MODE.LEGACY_ONLY,
      caseId: normalizedCaseId,
      projectId: null,
      stage: null,
      presentation: null,
      semantics: 'No valuationCase configuration is present. The existing-building legacy calculation remains the only active calculation path; no valuation configuration is inferred or migrated automatically.',
    });
  }

  validateValuationCaseExtension(valuationCase);

  // C69: hotel and industrial property interests cannot be calculated with
  // OFFICE/RETAIL/RESIDENTIAL lease-income adapters. A governed refusal is
  // better than a runtime crash or an invalid numeric indication.
  const specialist= specializeUnsupportedValuationCase(valuationCase,{caseId:normalizedCaseId});
  if(specialist){
    return Object.freeze({
      schemaVersion:1,mode:VALUATION_RUNTIME_MODE.VALUATION_V1,
      caseId:normalizedCaseId,projectId:valuationCase.projectId,
      stage:null,presentation:null,
      specialistRoute:specialist.specialistRoute,
      institutionalDecision:specialist.institutionalDecision,
      semantics:'Specialist asset classification is accepted for evidence-readiness intake only. No existing-building income, capitalization, cost, hotel business or industrial property value has been calculated or certified.',
    });
  }

  const request = createExistingBuildingValuationRequest({
    caseId: normalizedCaseId,
    projectId: valuationCase.projectId,
    classification: valuationCase.classification,
    legacyInput,
    legacyResult,
    incomePolicy: valuationCase.incomePolicy,
    propertyDcfInput: valuationCase.propertyDcfInput ?? null,
    marketComparableInput: valuationCase.marketComparableInput || null,
    costPolicy: valuationCase.costPolicy || null,
    evidence: valuationCase.evidence || {},
    evidencePolicy: valuationCase.evidencePolicy || null,
    criticalEvidenceRequirements: valuationCase.criticalEvidenceRequirements || {},
    singleMethodPolicy: valuationCase.singleMethodPolicy || null,
    reconciliationPolicy: valuationCase.reconciliationPolicy || null,
  });

  const stage = orchestrateValuationStage(request);
  const presentation = createValuationPresentation(stage);
  // The arithmetic stage remains a personal research indication; institutional
  // authority is separately evaluated on every configured runtime invocation.
  const institutionalDecision = assessInstitutionalValuationDecisionBoundary({
    request, stage, institutionalEvidence: valuationCase.institutionalEvidence || null,
  });

  return Object.freeze({
    schemaVersion: 1,
    mode: VALUATION_RUNTIME_MODE.VALUATION_V1,
    caseId: normalizedCaseId,
    projectId: valuationCase.projectId,
    stage,
    presentation,
    institutionalDecision,
    semantics: 'Valuation V1 is additive to the unchanged existing-building legacy calculation. It consumes the already-computed legacy result through a controlled adapter and does not replace or mutate the canonical legacy engine output.',
  });
}

module.exports = {
  VALUATION_RUNTIME_MODE,
  evaluateExistingBuildingValuation,
};
