'use strict';

const assert = require('assert/strict');
const financial = require('../../src/engines/financial');

// P11C independent debt-service / DSCR numerical validation.
//
// Test-only tranche. Expected values below were calculated independently from
// standard monthly annuity mathematics, not copied from engine outputs.
// Production uses fixed-point halala rounding, therefore tolerances are kept
// narrow but non-zero where a closed-form decimal calculation and cent-by-cent
// schedule can differ by a few halalas.

let cases = 0;

function check(name, fn) {
  fn();
  cases += 1;
  console.log(`PASS ${name}`);
}

function close(actual, expected, tolerance, label) {
  assert.ok(Number.isFinite(actual), `${label}: expected finite result, got ${actual}`);
  assert.ok(
    Math.abs(actual - expected) <= tolerance,
    `${label}: expected ${actual} ~= ${expected} within ${tolerance}`,
  );
}

check('10m SAR / 6% / 10y monthly amortization matches independent annuity reference', () => {
  const plan = financial.buildMonthlyDebtPlan(10_000_000, 0.06, 10);

  close(plan.scheduledMonthlyPayment, 111_020.5019416512, 0.02, 'monthly payment');
  assert.equal(plan.tenorMonths, 120);
  assert.equal(plan.annualSchedule.length, 10);

  const y1 = plan.annualSchedule[0];
  close(y1.payment, 1_332_246.0232998142, 0.25, 'year-1 debt service');
  close(y1.interest, 579_523.8155729157, 0.25, 'year-1 interest');
  close(y1.principal, 752_722.2077268986, 0.25, 'year-1 principal');
  close(y1.balance, 9_247_277.792273102, 0.25, 'year-1 ending balance');

  const maturity = plan.annualSchedule[9];
  close(maturity.balance, 0, 0.01, 'maturity balance');
});

check('zero-rate debt amortizes principal exactly without manufactured interest', () => {
  const plan = financial.buildMonthlyDebtPlan(1_200_000, 0, 1);

  close(plan.scheduledMonthlyPayment, 100_000, 0.01, 'zero-rate monthly payment');
  close(plan.annualDebtService[0], 1_200_000, 0.01, 'zero-rate annual debt service');
  close(plan.totalInterest, 0, 0.01, 'zero-rate total interest');
  close(plan.annualSchedule[0].principal, 1_200_000, 0.01, 'zero-rate annual principal');
  close(plan.annualSchedule[0].balance, 0, 0.01, 'zero-rate ending balance');
});

check('12-month interest-only grace recognizes cash interest and preserves principal', () => {
  const plan = financial.buildMonthlyDebtPlan(10_000_000, 0.06, 10, {
    gracePeriodMonths: 12,
    graceType: 'INTEREST_ONLY',
  });

  close(plan.annualDebtService[0], 600_000, 0.01, 'interest-only year-1 debt service');
  close(plan.annualSchedule[0].interest, 600_000, 0.01, 'interest-only year-1 interest');
  close(plan.annualSchedule[0].principal, 0, 0.01, 'interest-only year-1 principal');
  close(plan.annualSchedule[0].balance, 10_000_000, 0.01, 'interest-only year-1 balance');
  close(plan.scheduledMonthlyPayment, 120_057.49630925785, 0.02, 'post-grace monthly payment');
});

check('12-month capitalized grace accrues interest into balance with zero cash debt service', () => {
  const plan = financial.buildMonthlyDebtPlan(10_000_000, 0.06, 10, {
    gracePeriodMonths: 12,
    graceType: 'CAPITALIZED',
  });

  close(plan.annualDebtService[0], 0, 0.01, 'capitalized-grace year-1 cash debt service');
  close(plan.annualSchedule[0].principal, 0, 0.01, 'capitalized-grace year-1 principal');
  close(plan.annualSchedule[0].balance, 10_616_778.118644983, 0.25, 'capitalized-grace year-1 balance');
  close(plan.scheduledMonthlyPayment, 127_462.37997954295, 0.05, 'capitalized-grace post-grace payment');
});

check('minimum DSCR uses actual annual debt service and matches independent ratio', () => {
  const plan = financial.buildMonthlyDebtPlan(10_000_000, 0.06, 10);
  const annualNoi = Array(10).fill(1_800_000);
  const dscr = financial.minimumDscr(annualNoi, plan.annualDebtService);

  close(dscr, 1.351101799907509, 0.00001, 'minimum DSCR');
});

check('DSCR-constrained sizing binds below 75% LTV for 20m cost / 1.8m NOI', () => {
  const sizing = financial.sizeDebtByLtvAndDscr({
    costBase: 20_000_000,
    ltv: 0.75,
    annualNoi: Array(10).fill(1_800_000),
    minDscrThreshold: 1.25,
    annualRate: 0.06,
    tenorYears: 10,
  });

  assert.equal(sizing.bindingConstraint, 'DSCR');
  close(sizing.ltvLimit, 15_000_000, 0.01, '75% LTV limit');
  close(sizing.loanAmount, 10_808_814.39926007, 100, 'independent DSCR debt capacity');
  assert.ok(sizing.loanAmount < sizing.ltvLimit, 'DSCR limit must bind below LTV limit');
  assert.ok(sizing.dscrAtLoanAmount >= 1.25, `sized DSCR must meet threshold, got ${sizing.dscrAtLoanAmount}`);
  assert.ok(sizing.dscrAtLoanAmount < 1.25001, `binary sizing should sit near the threshold, got ${sizing.dscrAtLoanAmount}`);
});

check('financing classifier explicitly discloses that rate proxies are not executed contract models', () => {
  const generic = financial.classifyFinancingModel('تمويل عقاري');
  const murabaha = financial.classifyFinancingModel('مرابحة');
  const ijara = financial.classifyFinancingModel('إجارة');

  assert.equal(generic.exactContractModel, false);
  assert.equal(murabaha.exactContractModel, false);
  assert.equal(ijara.exactContractModel, false);
  assert.match(generic.boundary, /lender-specific/i);
  assert.match(murabaha.boundary, /term sheet/i);
  assert.match(ijara.boundary, /term sheet/i);
});

// A missing or invalid debt-service period is not an interest-free period.
// Never present an apparently healthy minimum ratio from incomplete evidence.
let boundaryChecks=0;
for(const invalid of [NaN,Infinity,-Infinity,-100,-0.001,null,undefined,false,true,'0','100',{},[]]){
 for(const debt of [[invalid,100],[100,invalid]]){
  assert.equal(financial.minimumDscr([200,200],debt),null);boundaryChecks++;
 }
}
for(const debt of [null,undefined,{},'100',[],Array(2),[100,,100]]){
 assert.equal(financial.minimumDscr([200,200,200],debt),null);boundaryChecks++;
}
for(const noi of [null,undefined,{},'200',[],Array(2),[200,,200],[200,NaN],[200,Infinity],[200,'200']]){
 assert.equal(financial.minimumDscr(noi,[100,100,100]),null);boundaryChecks++;
}
assert.equal(financial.minimumDscr([200,200],[0,100]),2);boundaryChecks++;
assert.equal(financial.minimumDscr([200,200],[0,0]),null);boundaryChecks++;
assert.equal(financial.minimumDscr([-50,200],[100,100]),-0.5);boundaryChecks++;
assert.equal(financial.minimumDscr([0,200],[100,100]),0);boundaryChecks++;
assert.equal(financial.minimumDscr([200],[100,300]),2);boundaryChecks++;
assert.equal(financial.minimumDscr([200,100],[100]),2);boundaryChecks++;
assert.equal(financial.minimumDscr([1e307],[0.01]),null);boundaryChecks++;
assert.equal(financial.minimumDscr([1e308],[100]),null);boundaryChecks++;
assert.equal(financial.minimumDscr([200,200],[0.001,100]),null);boundaryChecks++;
console.log('DSCR_EVIDENCE_BOUNDARY=PASS checks='+boundaryChecks);
// A hard financing ceiling cannot be rounded upward, even by a halala.
let capChecks=0;
for(const [costBase,ltv,expected] of [[100.01,.5,50],[100.02,.25,25],[.01,.5,0],[100.009,.5,50],[1000000,.5000000000006,500000],[100,.6,60],[100,1,100],[100,0,0]]){
 const result=financial.sizeDebtByLtvAndDscr({costBase,ltv,annualNoi:[1e8],minDscrThreshold:1.25,annualRate:0,tenorYears:1});
 assert.equal(result.ltvLimit,expected);capChecks++;
 assert.equal(result.loanAmount,expected);capChecks++;
 assert.ok(result.loanAmount<=costBase*ltv+1e-10);capChecks++;
}
for(const [landCost,constructionCost,maxDebtFraction,expectedFraction,expectedPrincipal] of [[100.01,100.01,.5,.5,100],[100.02,100.02,.25,.25,50],[1000000,1000000,.5000000000006,.5,1000000],[100,200,.6,.6,180],[100,200,1,1,300],[100,200,0,0,0]]){
 const result=financial.sizeConstructionFacilityByLtcAndDscr({landCost,constructionCost,maxDebtFraction,annualRate:0,constructionYears:1,termTenorYears:1,annualNoi:[1e8],minDscrThreshold:1.25});
 assert.equal(result.debtFraction,expectedFraction);capChecks++;
 assert.equal(result.facility.principalDebtDraws,expectedPrincipal);capChecks++;
 assert.ok(result.debtFraction<=maxDebtFraction);capChecks++;
 assert.ok(result.facility.principalDebtDraws<=(landCost+constructionCost)*maxDebtFraction+1e-9);capChecks++;
}
console.log('FINANCING_HARD_CAP_ROUNDING=PASS checks='+capChecks);
// Full-tenor sizing must not mistake absent, sparse or malformed NOI for evidence.
let coverageChecks=0;
const building={costBase:1000000,ltv:0.7,annualRate:0,tenorYears:3,minDscrThreshold:1.25};
const development={landCost:500000,constructionCost:500000,maxDebtFraction:0.7,annualRate:0,constructionYears:1,termTenorYears:3,minDscrThreshold:1.25};
for(const annualNoi of [[1000000],[1000000,1000000],[1000000,,1000000],[1000000,NaN,1000000],[1000000,Infinity,1000000],[1000000,'1000000',1000000],[1000000,null,1000000],[1000000,false,1000000],[1000000,-1,1000000],[1000000,0,1000000]]){
 const r=financial.sizeDebtByLtvAndDscr({...building,annualNoi});
 assert.equal(r.loanAmount,0);coverageChecks++;
 assert.equal(r.dscrAtLoanAmount,null);coverageChecks++;
 assert.equal(r.noiCoverage.fullTenorSupplied,false=== (annualNoi.length<3 || Array.from(annualNoi).some(v=>!Number.isFinite(v))));coverageChecks++;
 if(annualNoi.length===3){const d=financial.sizeConstructionFacilityByLtcAndDscr({...development,annualNoi});assert.equal(d.debtFraction,0);assert.equal(d.dscrAtDebtFraction,null);coverageChecks+=2;}
}
const complete=financial.sizeDebtByLtvAndDscr({...building,annualNoi:[1000000,1000000,1000000]});
assert.equal(complete.loanAmount,700000);assert.equal(complete.noiCoverage.fullTenorSupplied,true);assert.equal(complete.noiCoverage.assumedYears,0);coverageChecks+=3;
const extended=financial.sizeConstructionFacilityByLtcAndDscr({...development,annualNoi:[1000000]});
assert.equal(extended.debtFraction,0.7);assert.equal(extended.noiCoverage.fullTenorSupplied,false);assert.equal(extended.noiCoverage.assumedYears,2);assert.equal(extended.noiCoverage.method,'REPEAT_LAST_NOI_ASSUMPTION');coverageChecks+=4;
console.log('FINANCING_NOI_COVERAGE=PASS checks='+coverageChecks);
console.log(`FINANCIAL_DEBT_SERVICE_DSCR_REFERENCE_P11C_CASES=${cases}`);
console.log('financial_debt_service_dscr_reference_p11c: PASS');
