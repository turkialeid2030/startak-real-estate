'use strict';
const { selectValuationResult } = require('../valuation/index');
const { selectRecommendationResult } = require('./selectors');
const { tierVerdict } = require('./index');
const { VALUATION_RESULT_FIELDS } = require('../../contracts/valuation-result');
const { RECOMMENDATION_RESULT_FIELDS } = require('../../contracts/recommendation-result');

const { selectFinancingResult } = require('../financing/index');

// Reconcile annual debt service without generating a second loan schedule.
// Development draws occur at each year end, after interest on the opening balance.
function financingAgrees(mode, result, inputs) {
  const { ltv, loanRate, loanTenor } = inputs;
  if (!Number.isFinite(ltv) || ltv < 0 || ltv > 1 || !Number.isFinite(loanRate) ||
      loanRate < 0 || !Number.isSafeInteger(loanTenor) || loanTenor < 1) return false;
  const f = selectFinancingResult(result);
  const cost = mode === 'building' ? result.totalPurchaseCost : result.totalLandAcquisitionCost;
  const agrees = (actual,expected) => Number.isFinite(actual) && Number.isFinite(expected) &&
    Math.abs(actual-expected) < 0.005;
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
  const valuation = selectValuationResult(result,type);
  const decision = selectRecommendationResult(result);
  const fields = building
    ? ['marketValueByIncomeCap','totalPurchaseCost','valueGapVsCost']
    : ['marketValueAfterCompletion','totalProjectCost','valueSurplusOverCost'];
  if (!fields.every(key => VALUATION_RESULT_FIELDS[key]?.present === type+'_ONLY' &&
      Number.isFinite(valuation[key]))) return 'incomplete';
  const [value,cost,gap] = fields.map(key => valuation[key]);
  if (value <= 0 || cost <= 0 || !Array.isArray(decision.criteriaDetail)) return 'incomplete';
  if (value - cost !== gap || decision.c0 !== true || decision.c4 !== (value >= cost)) return 'amounts';

  if (leveraged && (!inputs || !financingAgrees(mode,result,inputs))) return 'financing';

  const rules = [...(building ? buildingRules : landRules)];
  if (leveraged) rules.push(['DSCR_MINIMUM','c5',true],
    ['LEVERED_NPV_NON_NEGATIVE',building ? 'c7' : 'c6',true]);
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
