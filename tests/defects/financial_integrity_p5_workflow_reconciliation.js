'use strict';

const assert = require('assert');
const { BASIS_OF_VALUE, EVIDENCE_GRADE, INPUT_STATUS } = require('../../src/valuation-intelligence/contracts');
const {
  WORKFLOW_RECONCILIATION_STATUS,
  normalizeTransactionCosts,
  reconcileGovernedAcquisitionValuation,
} = require('../../src/valuation-intelligence/workflow-reconciliation');

const observed = (sourceRef) => ({ grade: EVIDENCE_GRADE.E_MARKET_OBSERVATION, status: INPUT_STATUS.OBSERVED, sourceType: 'MARKET_RESEARCH', sourceRef, observedAt: '2026-09-25' });
const actual = (sourceRef) => ({ grade: EVIDENCE_GRADE.D_OPERATING_ACTUAL, status: INPUT_STATUS.VERIFIED, sourceType: 'OPERATING_LEDGER', sourceRef, observedAt: '2026-09-25' });

const directCapInput = {
  incomeAnalysis: { stabilizedIncome: { potentialGrossIncomeSar: 1200000, vacancyLossSar: 60000, creditLossSar: 22800, annualConcessionsSar: 12000, annualOtherOperatingIncomeSar: 24000, effectiveGrossIncomeSar: 1129200, normalizedAnnualOpexSar: 329200, stabilizedNoiSar: 800000 } },
  marketCapRate: 0.08,
  incomeEvidence: actual('rent-roll'),
  expenseEvidence: actual('opex-ledger'),
  capRateEvidence: observed('entry-cap'),
  basis: BASIS_OF_VALUE.MARKET_VALUE,
  valuationDate: '2026-09-25',
  opexAllocation: { recoverableOperatingExpensesSar: 0, nonRecoverableOperatingExpensesSar: 300000, otherOperatingExpensesSar: 29200 },
};

const dcfInput = {
  cashflows: [
    { date: '2026-09-25', amount: -10000000 },
    { date: '2027-09-25', amount: 900000 },
    { date: '2028-09-25', amount: 950000 },
    { date: '2029-09-25', amount: 1000000 },
  ],
  discountRate: 0.1,
  discountRateEvidence: observed('discount-rate'),
  terminalNoiSar: 1050000,
  entryCapRate: 0.08,
  entryEvidence: observed('entry-cap'),
  exitCapRate: 0.08,
  exitEvidence: observed('exit-cap'),
  terminalDate: '2029-09-25',
  terminalSellingCostsRate: 0.02,
};

const costs = normalizeTransactionCosts({ rettSar: 500000, vatSar: 10000, brokerageSar: 100000, legalSar: 25000, dueDiligenceSar: 15000, financingSar: 50000, disposalSar: 120000 });
assert.strictEqual(costs.acquisitionTotalSar, 700000);
assert.strictEqual(costs.totalSar, 820000);

const qualified = reconcileGovernedAcquisitionValuation({ directCapInput, dcfInput, transactionCosts: costs, materialVarianceThreshold: 0.5 });
assert.ok([WORKFLOW_RECONCILIATION_STATUS.QUALIFIED, WORKFLOW_RECONCILIATION_STATUS.REVIEW_REQUIRED].includes(qualified.status));
assert.strictEqual(qualified.directCap.valuationIndication.components.netOperatingIncome, 800000);
assert.strictEqual(qualified.transactionCosts.rettSar, 500000);
assert.strictEqual(qualified.reconciliation.reconciledValueSar, null);
assert.strictEqual(qualified.reconciliation.weightingApplied, false);
assert.strictEqual(qualified.humanDecisionRequired, true);
assert.strictEqual(qualified.transactionAuthorized, false);

const missingExit = reconcileGovernedAcquisitionValuation({ directCapInput, dcfInput: { ...dcfInput, exitEvidence: null }, materialVarianceThreshold: 0.5 });
assert.strictEqual(missingExit.status, WORKFLOW_RECONCILIATION_STATUS.HOLD);
assert.strictEqual(missingExit.reconciliation, null);
assert.ok(missingExit.blockers.includes('DCF_NOT_QUALIFIED'));

const conflictingIncome = reconcileGovernedAcquisitionValuation({ directCapInput: { ...directCapInput, incomeEvidence: { ...actual('rent-roll-conflict'), status: INPUT_STATUS.CONFLICT } }, dcfInput, materialVarianceThreshold: 0.5 });
assert.strictEqual(conflictingIncome.status, WORKFLOW_RECONCILIATION_STATUS.HOLD);
assert.ok(conflictingIncome.blockers.includes('DIRECT_CAP_NOT_QUALIFIED'));

const materialVariance = reconcileGovernedAcquisitionValuation({ directCapInput, dcfInput, materialVarianceThreshold: 0 });
assert.strictEqual(materialVariance.status, WORKFLOW_RECONCILIATION_STATUS.REVIEW_REQUIRED);
assert.ok(materialVariance.warnings.includes('MATERIAL_METHOD_VARIANCE_REVIEW_REQUIRED'));
assert.strictEqual(materialVariance.readyForDecisionControl, false);

const noThreshold = reconcileGovernedAcquisitionValuation({ directCapInput, dcfInput });
assert.strictEqual(noThreshold.status, WORKFLOW_RECONCILIATION_STATUS.HOLD);
assert.ok(noThreshold.blockers.includes('MATERIAL_VARIANCE_THRESHOLD_REQUIRED'));

const invalidCost = reconcileGovernedAcquisitionValuation({ directCapInput, dcfInput, transactionCosts: { rettSar: -1 }, materialVarianceThreshold: 0.5 });
assert.strictEqual(invalidCost.status, WORKFLOW_RECONCILIATION_STATUS.HOLD);
assert.ok(invalidCost.blockers.some((item) => item.startsWith('TRANSACTION_COSTS_INVALID:')));

console.log('financial_integrity_p5_workflow_reconciliation: PASS');


// P5 must not qualify a net investment NPV as a comparable gross property
// value, nor compare different dates/currencies or unsafe transaction costs.
assert.strictEqual(qualified.status,WORKFLOW_RECONCILIATION_STATUS.REVIEW_REQUIRED);
assert.ok(qualified.warnings.includes('DCF_INITIAL_OUTFLOW_VALUE_BASIS_REVIEW_REQUIRED'));
assert.strictEqual(qualified.readyForDecisionControl,false);
for(const valuationDate of [null,'2026-09-26','2026-02-30','2026-09-25T00:00:00']){
 const result=reconcileGovernedAcquisitionValuation({directCapInput:{...directCapInput,valuationDate},dcfInput,materialVarianceThreshold:0.5});
 assert.strictEqual(result.status,WORKFLOW_RECONCILIATION_STATUS.HOLD);
 assert.strictEqual(result.reconciliation,null);
 assert.ok(result.blockers.includes('METHOD_VALUATION_DATE_MISMATCH'));
}
const currencyHold=reconcileGovernedAcquisitionValuation({directCapInput:{...directCapInput,currency:'USD'},dcfInput,materialVarianceThreshold:0.5});
assert.strictEqual(currencyHold.status,WORKFLOW_RECONCILIATION_STATUS.HOLD);
assert.ok(currencyHold.blockers.includes('METHOD_CURRENCY_MISMATCH'));
let costReads=0;
const unsafeCosts=Object.defineProperty({},'rettSar',{enumerable:true,get(){costReads++;return 100;}});
assert.throws(()=>normalizeTransactionCosts(unsafeCosts));
assert.strictEqual(costReads,0);
assert.throws(()=>normalizeTransactionCosts({rettSar:1e308,vatSar:1e308}));
const equivalentDate=reconcileGovernedAcquisitionValuation({directCapInput:{...directCapInput,valuationDate:'2026-09-25T03:00:00+03:00'},dcfInput,materialVarianceThreshold:0.5});
assert.strictEqual(equivalentDate.status,WORKFLOW_RECONCILIATION_STATUS.REVIEW_REQUIRED);
assert.strictEqual(equivalentDate.reconciliation.directCapValueSar,10000000);
console.log('P5_METHOD_SCOPE_AND_TRANSACTION_COST_INTEGRITY=PASS negative=8 positive=1');
