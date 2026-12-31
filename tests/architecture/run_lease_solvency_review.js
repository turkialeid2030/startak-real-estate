'use strict';
const assert = require('node:assert/strict');
const { assessTenant, createTenantEvidenceFact } = require('../../src/tenant-intelligence');
const tenantId = 'synthetic-review';
const base = { tenantId, facts: [], annualRent: 1500000, tenantClass: 'LARGE',
  annualRevenue: 10000000, lease: { years: 9, stepEveryYears: 3, stepSAR: 400000 } };
const empty = assessTenant(base);
assert.equal(empty.score, null);
assert.equal(empty.status, 'HOLD_EVIDENCE');
assert.deepEqual(empty.axes.map(a => a.policyWeight), [25,20,15,10,15,5,10]);
const fact = (key, value, score = null) => createTenantEvidenceFact({
  tenantId, key, value, score, status: 'VERIFIED', sourceType: 'fixture',
  sourceRef: 'synthetic', observedAt: '2025-12-31',
});
const values = { annualRevenue: base.annualRevenue, tenantClass: 'LARGE',
  termsConfirmed: true, entityConfirmed: true, guaranteesConfirmed: true,
  cashAvailableBeforeSubjectRentSAR: 2100000,
  annualStatementSAR: { revenue: base.annualRevenue, netIncome: 500000, ebit: 900000,
    interestExpense: 300000, currentAssets: 5000000, currentLiabilities: 2500000,
    totalDebt: 3000000, equity: 6000000 } };
const facts = [...Object.entries(values).map(([k,v]) => fact(k,v)),
  ...empty.axes.flatMap(a => a.items.map(i => fact(i.key, !['enforcementCases','bankruptcyProceedings'].includes(i.key), 1)))];
const run = options => assessTenant({ ...base, facts, ...options });
const result = run({});
assert.equal(result.status, 'HOLD_POLICY');
assert.equal(result.transactionAuthorized, false);
assert.equal(result.rawWeightedPoints, 100);
assert.equal(result.referenceDecisionBand, null);
const { schedule, nominalSAR, ratios, warnings } = result.leaseReview;
assert.deepEqual(ratios, { currentRatio: 2, debtToEquity: 0.5, interestCoverage: 3, netMargin: 0.05 });
assert.equal(nominalSAR, 17100000);
assert.deepEqual(schedule[0].scenarios.map(s => s.breach), [false,true,true,true]);
assert.equal(schedule[6].guarantee.status, 'HOLD_POLICY');
assert.ok(warnings.includes('CASH_SHORTFALL'));
assert.equal(run({annualRevenue: 1}).status, 'HOLD_EVIDENCE');
assert.equal(run({lease:{years:1, reportedPoints:70, itemPoints:[10,20]}}).conflicts[0].code, 'TOTAL_MISMATCH');
assert.throws(() => run({tenantId:'other'}), /ISOLATION/);
assert.throws(() => run({lease:{years:-1}}), RangeError);
assert.throws(() => run({lease:{years:2,stepSAR:Number.MAX_SAFE_INTEGER}}), RangeError);
assert.equal(run({facts:facts.filter(f => f.key !== 'entityConfirmed')}).score, null);
assert.equal(run({facts:facts.map(f => f.key === 'enforcementCases' ? fact(f.key,true,0) : f)}).status, 'LEGAL_REVIEW_REQUIRED');
console.log('Lease review assertions passed');

// Deterministic engineering checks only. No claim of independent decision accuracy.
for (let n = 1; n <= 100; n++) {
  const years = 2 + n % 32;
  const stepEveryYears = 1 + n % 7;
  const stepSAR = n * 3191;
  const annualRent = 495000 + n * 33021;
  const sample = run({ annualRent, lease: { years, stepEveryYears, stepSAR } });
  const l = sample.leaseReview;
  let expected = BigInt(annualRent), total = 0n;
  assert.equal(l.schedule.length, years);
  for (let i = 0; i < years; i++) {
    if (i && i % stepEveryYears === 0) expected += BigInt(stepSAR);
    total += expected;
    const row = l.schedule[i];
    assert.equal(BigInt(row.annualSAR), expected);
    assert.equal(row.cashCoverage, 2100000 / Number(expected));
    assert.equal(row.guarantee.status === 'HOLD_POLICY', expected < 500000n || (expected > 2000000n && expected <= 3000000n));
    for (const [j, revenue] of [10000000,9000000,8000000,7000000].entries()) {
      assert.equal(row.scenarios[j].breach, expected * 100n > BigInt(revenue) * 15n);
      assert.ok(Math.abs(row.scenarios[j].ratio - Number(expected) / revenue) < 1e-12);
    }
  }
  assert.equal(BigInt(l.nominalSAR), total);
  assert.equal(sample.transactionAuthorized, false);
  assert.equal(sample.status, 'HOLD_POLICY');
  assert.equal(sample.referenceDecisionBand, null);
}
console.log('100 synthetic lease schedules and review controls passed');
