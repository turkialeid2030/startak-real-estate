'use strict';
const { ExistingBuildingStudyDefinition: buildingStudy } = require('../../modules/studies/existing-building/index');
const { LandDevelopmentStudyDefinition: landStudy } = require('../../modules/studies/land-development/index');
const { CRITERION_RESULT_FIELDS } = require('../../contracts/criterion-result');
const { FINANCING_RESULT_FIELDS } = require('../../contracts/financing-result');
const { tierVerdict } = require('./index');
const { VALUATION_RESULT_FIELDS } = require('../../contracts/valuation-result');
const { RECOMMENDATION_RESULT_FIELDS } = require('../../contracts/recommendation-result');



const { applyFinancingRemediation, BUILDING_FINANCING_ENGINE_VERSION,
  LAND_FINANCING_ENGINE_VERSION } = require('../financing/remediation-wave-b');
const { STUDY_TYPE } = require('../../contracts/study-type');

function agrees(actual, expected) {
  return Number.isFinite(actual) && Number.isFinite(expected) && Math.abs(actual-expected) < 0.005;
}

// The monthly facility is sized against debt-service coverage. Requested leverage
// is a ceiling, not the draw. Replay the original plan, including grace and balloon.
function monthlyAgrees(mode, result, inputs, f) {
  const building = mode === 'building';
  const version = building ? BUILDING_FINANCING_ENGINE_VERSION : LAND_FINANCING_ENGINE_VERSION;
  if (f.financingEngineVersion !== version || inputs.leverageEnabled !== true ||
      result.decisionStatus === 'INCOMPLETE_INPUTS') return false;
  const studyType = building ? STUDY_TYPE.EXISTING_BUILDING : STUDY_TYPE.LAND_DEVELOPMENT;
  let expected;
  try {
    expected = applyFinancingRemediation({studyType,inputs,engineResult:result});
  } catch { return false; }
  if (expected === result) return false;
  const amounts = ['loanAmount','equityRequired','debtService','debtServicePeak','balloonAmount',
    'scheduledMonthlyPayment'];
  if (!building) amounts.push('constructionLoanBalance','initialEquityRequired',
    'totalConstructionEquity','termRefinanceBalance','capitalizedConstructionInterest');
  const sameSeries = key => Array.isArray(f[key]) && f[key].length === expected[key].length &&
    expected[key].every((amount,i) => agrees(f[key][i],amount));
  return amounts.every(key => FINANCING_RESULT_FIELDS[key]?.type === 'number' && agrees(f[key],expected[key])) &&
    sameSeries('leveredCashflows') && sameSeries('annualDebtService') &&
    f.dscrMin === expected.dscrMin && f.loanSizingConstraint === expected.loanSizingConstraint &&
    agrees(f.loanAmount+f.equityRequired,building ? result.totalPurchaseCost : result.totalProjectCost);
}

// Reconcile annual debt service without generating a second loan schedule.
// Development draws occur at each year end, after interest on the opening balance.
function financingAgrees(mode, result, inputs) {
  const { ltv, loanRate, loanTenor } = inputs;
  if (!Number.isFinite(ltv) || ltv < 0 || ltv > 1 || !Number.isFinite(loanRate) ||
      loanRate < 0 || !Number.isSafeInteger(loanTenor) || loanTenor < 1) return false;
  const f = (mode === 'building' ? buildingStudy : landStudy).selectFinancingResult(result);
  if (f.financingEngineVersion !== undefined || f.annualDebtService !== undefined)
    return monthlyAgrees(mode,result,inputs,f);
  const cost = mode === 'building' ? result.totalPurchaseCost : result.totalLandAcquisitionCost;
  if (!Number.isFinite(cost) || cost < 0 || !agrees(f.loanAmount,cost*ltv) ||
      !agrees(f.equityRequired,cost*(1-ltv)) || !Array.isArray(f.leveredCashflows) ||
      !agrees(f.leveredCashflows[0],-f.equityRequired)) return false;
  let principal = cost*ltv;
  if (mode === 'land') {
    const years = result.constructionYears;
    const works = result.totalConstructionCost;
    if (!Number.isSafeInteger(years) || years < 1 || !Number.isFinite(works) || works < 0) return false;
    const growth = years*Math.log1p(loanRate);
    const factor = loanRate === 0 ? years : Math.expm1(growth)/loanRate;
    principal = principal*Math.exp(growth) + works/years*ltv*factor;
    if (!agrees(f.constructionLoanBalance,principal)) return false;
  }
  const annual = loanRate === 0 ? principal/loanTenor :
    -principal*loanRate/Math.expm1(-loanTenor*Math.log1p(loanRate));
  return agrees(f.debtService,annual);
}

const buildingRules = [
  ['STABILIZED_NOI_POSITIVE','c0',true], ['NET_YIELD_ON_COST','c1',false],
  ['CUMULATIVE_PAYBACK','c2',false], ['IRR_MEETS_HURDLE','c3',true],
  ['NPV_NON_NEGATIVE','c6',true], ['INCOME_VALUE_COVERS_COST','c4',false],
];
const landRules = [
  ['STABILIZED_NOI_POSITIVE','c0',true], ['CUMULATIVE_PROJECT_PAYBACK','c1',false],
  ['NPV_NON_NEGATIVE','c2',true], ['IRR_MEETS_HURDLE','c3',true],
  ['COMPLETION_VALUE_COVERS_COST','c4',false],
];

function sameCodes(actual, expected) {
  return Array.isArray(actual) && actual.length === expected.length &&
    expected.every((code,i) => actual[i] === code);
}

// Internal consistency only. No valuation, recommendation or release authority.
function reviewResult(mode, result, leveraged, valid, inputs) {
  const building = mode === 'building';
  if ((!building && mode !== 'land') || valid !== true || typeof leveraged !== 'boolean' ||
      result?.financialModelStatus !== 'VALID') return 'incomplete';
  const type = building ? 'EXISTING_BUILDING' : 'LAND_DEVELOPMENT';
  const study = building ? buildingStudy : landStudy;
  if (study.studyType !== STUDY_TYPE[type]) return 'incomplete';
  const valuation = study.selectValuationResult(result);
  const decision = study.selectRecommendationResult(result);
  const fields = building
    ? ['marketValueByIncomeCap','totalPurchaseCost','valueGapVsCost']
    : ['marketValueAfterCompletion','totalProjectCost','valueSurplusOverCost'];
  if (!fields.every(key => VALUATION_RESULT_FIELDS[key]?.present === type+'_ONLY' &&
      Number.isFinite(valuation[key]))) return 'incomplete';
  const [value,cost,gap] = fields.map(key => valuation[key]);
  if (value <= 0 || cost <= 0 || !Array.isArray(decision.criteriaDetail)) return 'incomplete';
  if (value - cost !== gap || decision.c0 !== true || decision.c4 !== (value >= cost)) return 'amounts';

  if (leveraged && inputs?.ltv === 0) {
    if (result.loanAmount !== 0 || result.debtService !== 0 || result.dscrMin !== null ||
        !Array.isArray(result.cashflows) || !Array.isArray(result.leveredCashflows) ||
        result.leveredCashflows.length !== result.cashflows.length ||
        !result.cashflows.every((v,i) => agrees(v,result.leveredCashflows[i]))) return 'financing';
    leveraged = false;
  }
  if (leveraged && (!inputs || !financingAgrees(mode,result,inputs))) return 'financing';

  const rules = [...(building ? buildingRules : landRules)];
  if (leveraged) rules.push(['DSCR_MINIMUM','c5',true],
    ['LEVERED_NPV_NON_NEGATIVE',building ? 'c7' : 'c6',true]);
  // Check the metric against its actual threshold even if the displayed flags
  // and the verdict were changed together. Keep the two payback bases separate.
  if (inputs) {
    const payback = building ? result.cumulativePaybackOnCost : result.cumulativeProjectPaybackYears;
    const hurdle = building ? inputs.discountRate : inputs.hurdleRate;
    if (![inputs.maxPaybackThreshold,hurdle,...(building ? [inputs.minYieldThreshold] : []),
      ...(leveraged ? [inputs.minDscrThreshold] : [])].every(Number.isFinite)) return 'incomplete';
    const paidBack = Number.isFinite(payback) && payback <= inputs.maxPaybackThreshold;
    const positiveNpv = Number.isFinite(result.npv) && result.npv >= 0;
    const checks = {
      c1: building ? Number.isFinite(result.netYieldOnCost) && result.netYieldOnCost >= inputs.minYieldThreshold : paidBack,
      c2: building ? paidBack : positiveNpv,
      c3: Number.isFinite(result.irr) && result.irr >= hurdle,
      c4: value >= cost,
    };
    if (leveraged) checks.c5 = Number.isFinite(result.dscrMin) && result.dscrMin >= inputs.minDscrThreshold;
    if (!Object.entries(checks).every(([k,v]) => CRITERION_RESULT_FIELDS[k]?.id === k && decision[k] === v) ||
        (building && decision.c6 !== positiveNpv) ||
        (leveraged && decision[building ? 'c7' : 'c6'] !== (Number.isFinite(result.leveredNPV) && result.leveredNPV >= 0))) return 'criteria';
  }
  const rows = decision.criteriaDetail;
  if (rows.length !== rules.length || !rules.every(([code,key,hard],i) =>
    Object.hasOwn(RECOMMENDATION_RESULT_FIELDS,key) && typeof decision[key] === 'boolean' &&
    rows[i]?.code === code && rows[i].hardGate === hard && rows[i].met === decision[key])) return 'criteria';
  const expected = tierVerdict(rows);
  return expected.verdict === decision.verdict && expected.decisionStatus === decision.decisionStatus &&
    expected.met === decision.metCount && expected.total === decision.totalCriteria &&
    sameCodes(decision.failedHardGates,expected.failedHardGates) &&
    sameCodes(decision.failedSoftCriteria,expected.failedSoftCriteria) ? 'consistent' : 'criteria';
}
module.exports = { reviewResult };
