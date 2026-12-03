'use strict';

const {
  computeNPV,
  computeIRR,
  sizeDebtByLtvAndDscr,
  classifyFinancingModel,
  sizeConstructionFacilityByLtcAndDscr,
  buildAnnualConstructionDebtDraws,
} = require('../financial');
const { tierVerdict } = require('../recommendation');
const { STUDY_TYPE } = require('../../contracts/study-type');

const BUILDING_FINANCING_ENGINE_VERSION = 'MONTHLY_DSCR_WAVE_B_1.0';
const LAND_FINANCING_ENGINE_VERSION = 'CONSTRUCTION_MONTHLY_DSCR_WAVE_B_2.0';
const CAPITALIZED_INTEREST_TREATMENT = Object.freeze({
  EXCLUDED_FROM_PRINCIPAL_LTC_CAP: 'EXCLUDED_FROM_PRINCIPAL_LTC_CAP',
});

function getRemainingBalanceAtYear(plan, year) {
  if (!plan || !Array.isArray(plan.annualSchedule) || year <= 0) return 0;
  const row = plan.annualSchedule[year - 1];
  if (row) return row.balance;
  return 0;
}

function buildAnnualNoiForDebtSizing(baseResult, inputs) {
  const tenorYears = Math.max(1, Math.ceil(inputs.loanTenor));
  const source = Array.isArray(baseResult.paybackNoiCashflows) && baseResult.paybackNoiCashflows.length
    ? baseResult.paybackNoiCashflows
    : baseResult.operatingNoiCashflows;
  if (!Array.isArray(source) || source.length === 0) return [];
  const out = source.slice(0, tenorYears);
  while (out.length < tenorYears) out.push(out[out.length - 1]);
  return out;
}

function updateDecisionForFinancing(baseResult, dscrMet, leveredNpvMet) {
  const criteria = (baseResult.criteriaDetail || []).map((item) => {
    if (item.code === 'DSCR_MINIMUM') return { ...item, met: dscrMet };
    if (item.code === 'LEVERED_NPV_NON_NEGATIVE') return { ...item, met: leveredNpvMet };
    return { ...item };
  });
  const verdictResult = tierVerdict(criteria);
  return { criteria, verdictResult };
}

function commonFinancingOptions(inputs) {
  return {
    gracePeriodMonths: inputs.gracePeriodMonths == null ? 0 : inputs.gracePeriodMonths,
    graceType: inputs.graceType || 'INTEREST_ONLY',
    balloonPct: inputs.balloonPct == null ? 0 : inputs.balloonPct,
  };
}

function commonFinancingEvidence(inputs, plan, classification) {
  return {
    financingModelType: classification.modelType,
    financingModelBoundary: classification.boundary,
    exactContractModel: classification.exactContractModel,
    tenorMonths: plan.tenorMonths,
    gracePeriodMonths: inputs.gracePeriodMonths == null ? 0 : inputs.gracePeriodMonths,
    graceType: inputs.graceType || 'INTEREST_ONLY',
    balloonPct: inputs.balloonPct == null ? 0 : inputs.balloonPct,
    balloonAmount: plan.balloonAmount,
    scheduledMonthlyPayment: plan.scheduledMonthlyPayment,
    annualDebtService: plan.annualDebtService,
    annualDebtSchedule: plan.annualSchedule,
    debtService: plan.annualDebtService[0] || 0,
    debtServiceBasis: 'YEAR_1_ACTUAL',
    debtServicePeak: plan.annualDebtService.length ? Math.max(...plan.annualDebtService) : 0,
  };
}

function applyExistingBuildingFinancing(inputs, baseResult) {
  const annualNoi = Array.isArray(baseResult.paybackNoiCashflows) && baseResult.paybackNoiCashflows.length
    ? baseResult.paybackNoiCashflows : baseResult.operatingNoiCashflows;
  const options = commonFinancingOptions(inputs);
  const financingClassification = classifyFinancingModel(inputs.financingStructureLabel);

  // P16 / F-002: the historical input is named `ltv`, but this path sizes the
  // requested debt ratio against TOTAL acquisition cost, not raw purchase price
  // and not an independently appraised market value. Preserve the numerical
  // method while exposing the true denominator and canonical LTC semantics.
  const financingRatioDenominatorSar = baseResult.totalPurchaseCost;
  const sizing = sizeDebtByLtvAndDscr({
    costBase: financingRatioDenominatorSar,
    ltv: inputs.ltv,
    annualNoi,
    minDscrThreshold: inputs.minDscrThreshold,
    annualRate: inputs.loanRate,
    tenorYears: inputs.loanTenor,
    allowNoiExtension: true,
    options,
  });

  const loanAmount = sizing.loanAmount;
  const equityRequired = baseResult.totalPurchaseCost - loanAmount;
  const holdYears = Math.max(1, Math.round(inputs.holdPeriod));
  const leveredCashflows = [-equityRequired];

  for (let year = 1; year <= holdYears; year += 1) {
    const noi = baseResult.operatingNoiCashflows[year - 1] ?? 0;
    const debtService = sizing.plan.annualDebtService[year - 1] || 0;
    if (year < holdYears) {
      leveredCashflows.push(noi - debtService);
    } else {
      const remainingBalance = getRemainingBalanceAtYear(sizing.plan, year);
      leveredCashflows.push(noi - debtService + baseResult.terminalNetSaleProceeds - remainingBalance);
    }
  }

  const leveredIRR = computeIRR(leveredCashflows);
  const equityDiscountRate = inputs.discountRate + inputs.equityRiskSpread;
  const leveredNPV = computeNPV(equityDiscountRate, leveredCashflows);
  const dscrMin = sizing.dscrAtLoanAmount;
  const c5 = dscrMin !== null && dscrMin >= inputs.minDscrThreshold;
  const c7 = Number.isFinite(leveredNPV) && leveredNPV >= 0;
  const { criteria, verdictResult } = updateDecisionForFinancing(baseResult, c5, c7);

  const canonicalBindingConstraint = sizing.bindingConstraint === 'LTV' ? 'LTC' : sizing.bindingConstraint;
  const actualDebtToBasisRatio = financingRatioDenominatorSar > 0
    ? loanAmount / financingRatioDenominatorSar
    : 0;
  const actualDebtToBasePurchasePriceRatio = Number.isFinite(inputs.buildingPrice) && inputs.buildingPrice > 0
    ? loanAmount / inputs.buildingPrice
    : null;

  return {
    ...baseResult,
    financingEngineVersion: BUILDING_FINANCING_ENGINE_VERSION,
    ...commonFinancingEvidence(inputs, sizing.plan, financingClassification),
    financingRatioBasis: 'TOTAL_ACQUISITION_COST',
    financingRatioDenominatorSar,
    requestedDebtRatio: inputs.ltv,
    requestedDebtLimitSar: sizing.ltvLimit,
    actualDebtToBasisRatio,
    actualDebtToBasePurchasePriceRatio,
    legacyLoanSizingConstraint: sizing.bindingConstraint,
    loanSizingConstraint: canonicalBindingConstraint,
    // Retained for API compatibility. The field name is historical; the
    // denominator is documented by financingRatioBasis/DenominatorSar above.
    ltvLoanLimit: sizing.ltvLimit,
    dscrLoanLimit: sizing.dscrLimit,
    loanAmount,
    equityRequired,
    dscrMin,
    debtSizingNoiCoverage: sizing.noiCoverage,
    leveredCashflows,
    leveredIRR,
    leveredNPV,
    equityDiscountRate,
    c5,
    c7,
    criteriaDetail: criteria,
    metCount: verdictResult.met,
    totalCriteria: verdictResult.total,
    verdict: verdictResult.verdict,
    decisionStatus: verdictResult.decisionStatus,
    failedHardGates: verdictResult.failedHardGates,
    failedSoftCriteria: verdictResult.failedSoftCriteria,
  };
}

function applyLandDevelopmentFinancing(inputs, baseResult) {
  const options = commonFinancingOptions(inputs);
  const financingClassification = classifyFinancingModel(inputs.financingStructureLabel);
  const financingRatioDenominatorSar = baseResult.totalProjectCost;
  const sizing = sizeConstructionFacilityByLtcAndDscr({
    landCost: baseResult.totalLandAcquisitionCost,
    constructionCost: baseResult.totalConstructionCost,
    maxDebtFraction: inputs.ltv,
    annualRate: inputs.loanRate,
    constructionYears: inputs.constructionPeriod,
    termTenorYears: inputs.loanTenor,
    annualNoi: baseResult.operatingNoiCashflows,
    minDscrThreshold: inputs.minDscrThreshold,
    termOptions: options,
  });

  const facility = sizing.facility;
  const termPlan = sizing.termPlan;
  const constructionYears = Math.max(1, Math.round(inputs.constructionPeriod));
  const operatingYears = Math.max(1, Math.round(inputs.operatingPeriod));
  const debtFraction = sizing.debtFraction;

  // Actual principal draws, not the nominal financing fraction, fund costs.
  const initialLandEquity = baseResult.totalLandAcquisitionCost - facility.landDebtDraw;
  const totalConstructionEquity = baseResult.totalConstructionCost - facility.constructionDebtPrincipal;
  const perYearConstructionEquity = totalConstructionEquity / constructionYears;
  const equityRequired = initialLandEquity + totalConstructionEquity;
  const leveredCashflows = [-initialLandEquity];
  for (let year = 0; year < constructionYears; year += 1) {
    leveredCashflows.push(-perYearConstructionEquity);
  }

  for (let year = 1; year <= operatingYears; year += 1) {
    const noi = baseResult.operatingNoiCashflows[year - 1] ?? 0;
    const debtService = termPlan.annualDebtService[year - 1] || 0;
    if (year < operatingYears) {
      leveredCashflows.push(noi - debtService);
    } else {
      const remainingBalance = getRemainingBalanceAtYear(termPlan, year);
      leveredCashflows.push(noi - debtService + baseResult.terminalNetExitValue - remainingBalance);
    }
  }

  const leveredIRR = computeIRR(leveredCashflows);
  const equityDiscountRate = inputs.hurdleRate + inputs.equityRiskSpread;
  const leveredNPV = computeNPV(equityDiscountRate, leveredCashflows);
  const dscrMin = sizing.dscrAtDebtFraction;
  const c5 = dscrMin !== null && dscrMin >= inputs.minDscrThreshold;
  const c6 = Number.isFinite(leveredNPV) && leveredNPV >= 0;
  const { criteria, verdictResult } = updateDecisionForFinancing(baseResult, c5, c6);

  const actualDebtToBasisRatio = financingRatioDenominatorSar > 0
    ? facility.principalDebtDraws / financingRatioDenominatorSar
    : 0;
  const effectiveCompletionDebtToCost = financingRatioDenominatorSar > 0
    ? facility.completionBalance / financingRatioDenominatorSar
    : 0;

  return {
    ...baseResult,
    financingEngineVersion: LAND_FINANCING_ENGINE_VERSION,
    ...commonFinancingEvidence(inputs, termPlan, financingClassification),
    financingRatioBasis: 'TOTAL_PROJECT_COST',
    financingRatioDenominatorSar,
    requestedDebtRatio: inputs.ltv,
    requestedDebtLimitSar: financingRatioDenominatorSar * inputs.ltv,
    actualDebtToBasisRatio,
    legacyLoanSizingConstraint: sizing.bindingConstraint,
    loanSizingConstraint: sizing.bindingConstraint,
    ltcPrincipalLimit: baseResult.totalProjectCost * inputs.ltv,
    constructionDebtFraction: debtFraction,

    // P20 / #399: make the construction-financing convention explicit. The
    // user-entered LTC limits PRINCIPAL draws against project cost. Construction
    // interest is capitalized on top of those draws, so completion debt may be
    // higher than principal LTC. This is a methodology disclosure, not a lender
    // term sheet and not an all-in LTC covenant.
    principalLtc: actualDebtToBasisRatio,
    effectiveCompletionDebtToCost,
    capitalizedInterestTreatment: CAPITALIZED_INTEREST_TREATMENT.EXCLUDED_FROM_PRINCIPAL_LTC_CAP,
    allInCompletionDebtExceedsPrincipalLtcCap: facility.completionBalance > (financingRatioDenominatorSar * inputs.ltv),

    loanAmount: facility.principalDebtDraws,
    equityRequired,
    initialEquityRequired: initialLandEquity,
    totalConstructionEquity,
    constructionLoanBalance: facility.completionBalance,
    termRefinanceBalance: facility.completionBalance,
    capitalizedConstructionInterest: facility.capitalizedInterest,
    constructionDebtSchedule: facility.schedule,
    annualConstructionDebtDraws: buildAnnualConstructionDebtDraws(facility),
    dscrMin,
    debtSizingNoiCoverage: sizing.noiCoverage,
    leveredCashflows,
    leveredIRR,
    leveredNPV,
    equityDiscountRate,
    c5,
    c6,
    criteriaDetail: criteria,
    metCount: verdictResult.met,
    totalCriteria: verdictResult.total,
    verdict: verdictResult.verdict,
    decisionStatus: verdictResult.decisionStatus,
    failedHardGates: verdictResult.failedHardGates,
    failedSoftCriteria: verdictResult.failedSoftCriteria,
  };
}

function applyFinancingRemediation({ studyType, inputs, engineResult }) {
  // An incomplete V2 exit assumption is deliberately non-decisionable. Do not
  // let the financing overlay manufacture a terminal cash flow, levered return,
  // or recommendation from a case the underlying property engine has held.
  if (engineResult && engineResult.decisionStatus === 'INCOMPLETE_INPUTS') return engineResult;
  if (!inputs.leverageEnabled) return engineResult;
  if (studyType === STUDY_TYPE.EXISTING_BUILDING) {
    return applyExistingBuildingFinancing(inputs, engineResult);
  }
  if (studyType === STUDY_TYPE.LAND_DEVELOPMENT) {
    return applyLandDevelopmentFinancing(inputs, engineResult);
  }
  return engineResult;
}

module.exports = {
  BUILDING_FINANCING_ENGINE_VERSION,
  LAND_FINANCING_ENGINE_VERSION,
  CAPITALIZED_INTEREST_TREATMENT,
  getRemainingBalanceAtYear,
  buildAnnualNoiForDebtSizing,
  applyExistingBuildingFinancing,
  applyLandDevelopmentFinancing,
  applyFinancingRemediation,
};
