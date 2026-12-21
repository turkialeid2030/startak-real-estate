'use strict';

const { evaluateGuidedDecisionFlow } = require('./guided-decision-flow');

function hasEvidence(valuationCase) {
  const evidence = valuationCase && valuationCase.evidence;
  return Boolean(evidence && typeof evidence === 'object' && !Array.isArray(evidence) && Object.keys(evidence).length > 0);
}

function buildGuidedUiStatus({ runtime = null, valuationCase = null, financialResultPresent = false } = {}) {
  const hasFinancialResult = financialResultPresent === true;
  const stage = runtime && runtime.stage && typeof runtime.stage === 'object' ? runtime.stage : null;
  const evidenceComplete = Boolean(
    stage
    && hasEvidence(valuationCase)
    && Array.isArray(stage.evidenceGaps)
    && stage.evidenceGaps.length === 0,
  );

  const flow = evaluateGuidedDecisionFlow({
    // A caller must explicitly establish the financial input boundary.
    // These milestones do not represent independent due diligence.
    asset: hasFinancialResult ? { financialInputBoundaryReached: true } : null,
    price: hasFinancialResult ? { financialInputBoundaryReached: true } : null,
    income: hasFinancialResult ? { financialInputBoundaryReached: true } : null,
    expenses: hasFinancialResult ? { financialInputBoundaryReached: true } : null,
    assumptions: hasFinancialResult ? { financialInputBoundaryReached: true } : null,
    financing: hasFinancialResult ? { financialInputBoundaryReached: true } : null,
    valuation: stage && stage.readyForDecisionControl === true ? { status: stage.status } : null,
    evidence: evidenceComplete ? { evidenceCount: Object.keys(valuationCase.evidence).length } : null,
    risksReviewed: false,
    financialResult: hasFinancialResult ? { present: true } : null,
    dueDiligence: null,
    overallDecision: null,
  });

  return Object.freeze({
    ...flow,
    valuationStageStatus: stage ? stage.status || null : null,
    valuationReadyForDecisionControl: Boolean(stage && stage.readyForDecisionControl === true),
    evidenceComplete,
    financialResultPresent: hasFinancialResult,
    semantics: 'Guided status is sequencing metadata only. It never grants investment approval or transaction authority.',
  });
}

module.exports = { buildGuidedUiStatus };
