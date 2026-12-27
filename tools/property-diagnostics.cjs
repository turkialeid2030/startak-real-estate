'use strict';
// Private CLI only. A diagnostic never returns the source packet, exports a report,
// invokes a provider, unblinds outcomes or takes an operator key from the caller.
const routes = Object.freeze({
  'geospatial/geospatial-evidence-governance': require('../src/geospatial/geospatial-evidence-governance').evaluateGeospatialEvidenceBundle,
  'geospatial/sandbox-evidence-draft': require('../src/geospatial/sandbox-evidence-draft').createSandboxGeospatialEvidenceDraft,
  'market-evidence/market-evidence-qualification': require('../src/market-evidence/market-evidence-qualification').qualifyMarketEvidence,
  'market/frozen-cohort-review': require('../src/market/frozen-cohort-review').freezeCohort,
  'market/governed-market-interpretation': require('../src/market/governed-market-interpretation').evaluateGovernedMarketInterpretation,
  'market/governed-policy-shock-comparable-impact': require('../src/market/governed-policy-shock-comparable-impact').evaluateGovernedPolicyShockComparableImpact,
  'market/governed-urban-growth-accessibility': require('../src/market/governed-urban-growth-accessibility').evaluateGovernedUrbanGrowthAccessibility,
  'market/market-indicator-policy-review': require('../src/market/market-indicator-policy-review').evaluateGovernedMarketInterpretation,
  'market/policy-shock-scenario-review': require('../src/market/policy-shock-scenario-review').evaluateGovernedPolicyShockComparableImpact,
  'market/sandbox-market-evidence-draft': require('../src/market/sandbox-market-evidence-draft').createSandboxMarketEvidenceDraft,
  'simulation/governed-shadow-simulation': require('../src/simulation/governed-shadow-simulation').evaluateShadowCampaign,
  'uncertainty/correlated-monte-carlo-governance': require('../src/uncertainty/correlated-monte-carlo-governance').verifyGovernedCorrelatedMonteCarloResult,
  'uncertainty/monte-carlo-governance': require('../src/uncertainty/monte-carlo-governance').verifyGovernedMonteCarloResult,
  'uncertainty/tail-risk-thresholds': require('../src/uncertainty/tail-risk-thresholds').verifyThresholdAnalyticsResult,
  'validation/independent-pre-registration-witness': require('../src/validation/independent-pre-registration-witness').verifyIndependentPreRegistration,
  'validation/server-external-three-gates-readiness': require('../src/validation/server-external-three-gates-readiness').evaluateServerExternalQualification,
  'validation/time-forward-valuation-holdout': require('../src/validation/time-forward-valuation-holdout').evaluateTimeForwardHoldout,
  'valuation-reconciliation/c3i-c2s-governed-reconciliation': require('../src/valuation-reconciliation/c3i-c2s-governed-reconciliation').evaluateC3IC2SGovernedReconciliation,
  'valuation-reconciliation/canonical-method-replay': require('../src/valuation-reconciliation/canonical-method-replay').evaluateCanonicalMethodReplay,
  'valuation-reconciliation/sandbox-valuation-reconciliation-draft': require('../src/valuation-reconciliation/sandbox-valuation-reconciliation-draft').previewSandboxReconciliation,
  'valuation-reconciliation/source-input-replay': require('../src/valuation-reconciliation/source-input-replay').evaluateSourceInputReplay,
  'valuation-reconciliation/valuation-reconciliation-governance': require('../src/valuation-reconciliation/valuation-reconciliation-governance').evaluateValuationReconciliation,
  'valuation/sandbox-whole-property-sales-comparison-draft': require('../src/valuation/sandbox-whole-property-sales-comparison-draft').createSandboxWholePropertyComparableDraft,
  'components/CapabilityInspector': require('../src/components/CapabilityInspector').getCapabilityView,
  'decision-actions/due-diligence-bridge': require('../src/decision-actions/due-diligence-bridge').buildDueDiligenceActionRegister,
  'decision-governance/audit-trail': require('../src/decision-governance/audit-trail').validateAuditEvent,
  'decision-governance/guided-decision-flow': require('../src/decision-governance/guided-decision-flow').evaluateGuidedDecisionFlow,
  'decision-governance/guided-ui-status': require('../src/decision-governance/guided-ui-status').buildGuidedUiStatus,
  'decision-governance/report-governance': require('../src/decision-governance/report-governance').createGovernedReportPayload,
  'decision-governance/valuation-report-export': require('../src/decision-governance/valuation-report-export').evaluateGovernedValuationReportReadiness,
  'decision-intelligence': require('../src/decision-intelligence/index').summarizeScenarioRisk,
  'decision-quality/change-release-governance-handoff': require('../src/decision-quality/change-release-governance-handoff').buildChangeReleaseGovernanceHandoff,
  'decision-quality/professional-review-matrix': require('../src/decision-quality/professional-review-matrix').evaluateProfessionalReviewNeeds,
  'operator/governed-operator-workspace': require('../src/operator/governed-operator-workspace').evaluateOperatorWorkspaceAction,
  'orchestration/governed-case-property-orchestrator': require('../src/orchestration/governed-case-property-orchestrator').evaluateCaseOrchestration,
  'presentation/integrated-case-review': require('../src/presentation/integrated-case-review').validateIntegratedReviewBundle,
  'reporting': require('../src/reporting/index').assessProfessionalReportQa,
  'reporting/taqeem-minimum-report-requirements-map': require('../src/reporting/taqeem-minimum-report-requirements-map').assessTaqeemMinimumReportRequirementsMap,
  'vertical-slice': require('../src/vertical-slice/index').buildAnalyticalVerticalSlice,
  'closing/governed-encumbrance-mortgage-closing': require('../src/closing/governed-encumbrance-mortgage-closing').evaluateGovernedClosingIntelligence,
  'commercial/commercial-method-readiness': require('../src/commercial/commercial-method-readiness').buildCommercialMethodReadinessPacket,
  'cost/component-depreciation-review': require('../src/cost/component-depreciation-review').assessCostDepreciationAttribution,
  'cost/governed-regulatory-carry-cost': require('../src/cost/governed-regulatory-carry-cost').evaluateGovernedRegulatoryCarryCost,
  'decision-thresholds': require('../src/decision-thresholds/index').evaluateConstraintSet,
  'esg/esg-evidence': require('../src/esg/esg-evidence').buildEsgValuationConsiderationPacket,
  'financing/governed-financing-optimization': require('../src/financing/governed-financing-optimization').evaluateGovernedFinancingOptions,
  'income/governed-income-asset-intelligence': require('../src/income/governed-income-asset-intelligence').evaluateGovernedIncomeAssetIntelligence,
  'planning/guarded-plot-envelope': require('../src/planning/guarded-plot-envelope').assessGuardedPlotEnvelope,
  'planning/reviewed-plot-envelope': require('../src/planning/reviewed-plot-envelope').evaluateReviewedPlotProfile,
  'portfolio-intelligence': require('../src/portfolio-intelligence/index').buildPortfolioIntelligence,
  'specialized-assets/heritage-constraints': require('../src/specialized-assets/heritage-constraints').buildHeritageConstraintPacket,
  'specialized-assets/leisure-operating-metrics': require('../src/specialized-assets/leisure-operating-metrics').buildLeisureOperatingMetricsPacket,
  'strategy/governed-listing-transparency-amenity-utility': require('../src/strategy/governed-listing-transparency-amenity-utility').evaluateGovernedListingAmenityReview,
  'strategy/governed-raw-land-strategic-optionality': require('../src/strategy/governed-raw-land-strategic-optionality').evaluateGovernedRawLandStrategicOptionality,
  'strategy/governed-subdivision-merge-review': require('../src/strategy/governed-subdivision-merge-review').evaluateGovernedSubdivisionMergeReview,
});
const { validateConstraints } = require('../src/decision-thresholds/index');
const { GUIDED_SEQUENCE } = require('../src/decision-governance/guided-decision-flow');
const { strictCalendarDateMs } = require('../src/validation/strict-calendar-instant');
const { STATUS } = require('../src/validation/time-forward-valuation-holdout');

function only(input, fields) {
  if (Object.keys(input).some(key => !fields.includes(key))) throw Error();
}

async function diagnose(key, input) {
  if (key === 'case') return reviewCase(input);
  if (!Object.hasOwn(routes,key) || !Object.keys(input).length) throw Error();
  const run = routes[key];
  switch (key) {
    case 'validation/time-forward-valuation-holdout': {
      only(input,['protocol']);
      const r = run({protocol:input.protocol,observations:[]});
      return { protocolRejected:r.status === STATUS.HOLD_PROTOCOL, outcomesRead:false };
    }
    case 'validation/independent-pre-registration-witness':
      only(input,['protocol','witness']);
      // No trusted operator configuration exists at this boundary.
      run(input);
      return { operatorTrustAvailable:false };
    case 'validation/server-external-three-gates-readiness':
      only(input,['compliance','ai']);
      return summarize(run(input));
    case 'market/frozen-cohort-review':
      only(input,['revision','rows','trainingRefs','closedRefs']);
      run(input);
      return { blindManifestChecked:true, outcomesRead:false };
    case 'components/CapabilityInspector': {
      if (typeof input.capabilityId !== 'string') throw Error();
      return { registered: Boolean(run(input.capabilityId)) };
    }
    case 'decision-governance/audit-trail':
      run(input);
      return { localHistoryShapeChecked:true };
    case 'decision-governance/guided-decision-flow':
    case 'decision-governance/guided-ui-status': {
      const result = run(input);
      return { nextStep:GUIDED_SEQUENCE.includes(result.nextStep) ? result.nextStep : null };
    }
    case 'decision-governance/report-governance': {
      const at = strictCalendarDateMs(input.generatedAt);
      if (!Number.isFinite(at) || !Array.isArray(input.dataSources) || !input.dataSources.length ||
          !input.dataSources.every(s => typeof s?.sourceName === 'string' && s.sourceName.trim() &&
            strictCalendarDateMs(s.sourceDate) <= at)) throw Error();
      run(input);
      return { payloadShapeChecked:true };
    }
    case 'decision-governance/valuation-report-export': {
      if (typeof input.asOf !== 'string' || !Number.isFinite(strictCalendarDateMs(input.asOf))) throw Error();
      const r = run(input);
      return { readinessBlocked:r.ready !== true,
        caseMismatch:r.reasonCode === 'REPORT_CASE_BINDING_MISMATCH' };
    }
    case 'decision-intelligence': {
      only(input,['scenarioResults','riskFlags','sensitivity']);
      if (!Array.isArray(input.riskFlags) || !Array.isArray(input.scenarioResults) ||
          !input.riskFlags.every(f => ['LOW','MEDIUM','HIGH','CRITICAL'].includes(f?.severity)) ||
          !input.scenarioResults.every(s => typeof s?.kind === 'string' && s.kind.trim())) throw Error();
      const r = run(input);
      return { downside:r.downsideScenarioCount, severe:r.highOrCriticalRiskCount,
        critical:r.criticalRiskCount };
    }
    case 'decision-thresholds': {
      const {constraints,result} = input;
      if (!Array.isArray(constraints) || !constraints.length || !result ||
          !constraints.every(c => typeof c?.id === 'string' && c.id.trim() &&
            typeof c.metric === 'string' && Object.hasOwn(result,c.metric) &&
            Number.isFinite(c.threshold)) ||
          new Set(constraints.map(c=>c.id.trim())).size !== constraints.length) throw Error();
      const r = run(result,validateConstraints(constraints));
      return { evaluated:r.evaluations.length, unmet:r.evaluations.filter(c=>!c.passed).length };
    }
    case 'portfolio-intelligence': {
      if (!Array.isArray(input.holdings) || !input.holdings.every(h =>
          Number.isFinite(h?.exposure) && h.exposure >= 0)) throw Error();
      const holdings = input.holdings.map(h => ({...h,evidenceReady:h.evidenceReady === true}));
      const r = run({...input,holdings});
      if (!Number.isFinite(r.totalExposure)) throw Error();
      return { holdings:r.holdingCount, evidenceGaps:holdings.filter(h=>!h.evidenceReady).length };
    }
    case 'planning/reviewed-plot-envelope':
      return summarize(run(input.input,input.profile));
    case 'presentation/integrated-case-review':
      return summarize(await run(input.bundle,input.asOf));
    default:
      return summarize(run(input));
  }
}

// Do not combine diagnostics across different projects, dates or tenant scopes.
async function reviewCase(input) {
  only(input,['runtime','valuationCase','analysis']);
  const {runtime,valuationCase,analysis} = input;
  for (const field of ['caseId','projectId','tenantId','asOf','organizationId']) {
    const value = runtime[field];
    if (field === 'organizationId' && [runtime,valuationCase,analysis].every(p => !Object.hasOwn(p,field))) continue;
    if (typeof value !== 'string' || !value.trim() || value.trim() !== value ||
        valuationCase[field] !== value || analysis[field] !== value) throw Error();
  }
  const {asOf,result,constraints,riskFlags,scenarioResults} = analysis;
  if (!Number.isFinite(strictCalendarDateMs(asOf)) || !runtime.stage ||
      !result || Array.isArray(result) || result.financialModelStatus !== 'VALID') throw Error();
  const thresholds = await diagnose('decision-thresholds',{result,constraints});
  const risk = await diagnose('decision-intelligence',{riskFlags,scenarioResults});
  const report = await diagnose('decision-governance/valuation-report-export',{runtime,valuationCase,asOf});
  const guidance = await diagnose('decision-governance/guided-ui-status',
    {runtime,valuationCase,financialResultPresent:true});
  return {thresholds,risk,report,guidance,requiresHumanReview:true};
}

function summarize(r) {
  if (!r || typeof r !== 'object' || Array.isArray(r) || r.then) throw Error();
  // Never reflect arbitrary strings, amounts, evidence IDs or approval flags.
  const result = { signalsOnly:true };
  for (const key of ['issues','errors','reasonCodes','reasons','blockers','gaps','missing','warnings','findings']) {
    if (Array.isArray(r[key])) result[key] = r[key].length;
  }
  if (typeof r.valid === 'boolean') result.validationRejected = !r.valid;
  if (typeof r.status === 'string') {
    result.holdReported = /HOLD|BLOCK|INVALID|REJECT|INCOMPLETE|MISSING|FAILED/.test(r.status);
  }
  return result;
}
module.exports = { diagnose, keys:Object.freeze(Object.keys(routes)) };
