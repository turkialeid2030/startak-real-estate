'use strict';

const assert = require('assert/strict');
const financial = require('../../src/engines/financial');
const precision = require('../../src/engines/financial/precision');

function close(actual, expected, tolerance, label) {
  assert.ok(Number.isFinite(actual), `${label}: expected finite result, got ${actual}`);
  assert.ok(Math.abs(actual - expected) <= tolerance,
    `${label}: ${actual} != ${expected} within ${tolerance}`);
}

// Closed-form one-period reference:
// -100 + 2100/(1+r) = 0  =>  r = 20 (2000%).
// This is above the old fixed +1000% solver endpoint and must now be solved.
const highReturn = [-100, 2100];
close(precision.preciseIRR(highReturn), 20, 1e-10, '2000% closed-form IRR');
close(financial.computeIRR(highReturn), 20, 1e-10, 'canonical computeIRR 2000%');
const highDiag = financial.analyzeIRR(highReturn);
assert.equal(highDiag.reliability, financial.IRR_RELIABILITY.RELIABLE);
assert.equal(highDiag.reasonCode, null);
close(highDiag.irr, 20, 1e-10, 'diagnostic 2000% IRR');

// A much larger but still governed conventional return remains computable.
// -1 + 100001/(1+r) = 0  =>  r = 100000. The 5e-6 absolute tolerance is
// intentionally tied to the solver's fixed 10-decimal NPV lattice at this
// extreme scale; it is not a relaxation of the financial formula.
const extremeButSupported = [-1, 100001];
close(precision.preciseIRR(extremeButSupported), 100000, 5e-6, '100000x one-period IRR');
const extremeDiag = financial.analyzeIRR(extremeButSupported);
assert.equal(extremeDiag.reliability, financial.IRR_RELIABILITY.RELIABLE);

// Caller-supplied brackets remain authoritative; automatic expansion applies
// only to the canonical default bracket and must not rewrite an explicit bound.
assert.ok(Number.isNaN(precision.preciseIRR(highReturn, { hi: 10 })),
  'explicit caller hi=10 must remain bounded');

// The auto-search is intentionally bounded. This one-period root is above the
// governed MAX_AUTO_IRR_HI and must remain an explicit out-of-range state.
const beyondGovernedCeiling = [-1, 2_000_002]; // r = 2,000,001
assert.ok(Number.isNaN(precision.preciseIRR(beyondGovernedCeiling)));
const beyondDiag = financial.analyzeIRR(beyondGovernedCeiling);
assert.equal(beyondDiag.reliability, financial.IRR_RELIABILITY.OUT_OF_SOLVER_RANGE);
assert.equal(beyondDiag.reasonCode, 'IRR_OUTSIDE_SOLVER_BRACKET');

// Ordinary institutional-scale returns remain unchanged.
close(precision.preciseIRR([-100, 110]), 0.1, 1e-10, 'ordinary 10% IRR');

// Non-conventional cash flows retain the multiple-root diagnostic boundary and
// are not converted into a single supposedly reliable IRR by the new expansion.
const multipleRoot = [-100, 230, -132];
const multipleDiag = financial.analyzeIRR(multipleRoot, { financeRate: 0.1, reinvestRate: 0.1 });
assert.equal(multipleDiag.multipleRootRisk, true);
assert.equal(multipleDiag.reliability, financial.IRR_RELIABILITY.MULTIPLE_ROOT_RISK);
assert.equal(multipleDiag.reasonCode, 'NON_CONVENTIONAL_CASHFLOW_MULTIPLE_IRR_POSSIBLE');

assert.equal(precision.DEFAULT_IRR_HI, 10);
assert.equal(precision.MAX_AUTO_IRR_HI, 1_000_000);
// Independent analytic roots: IRR must be invariant under a positive change
// of cash-flow units. Cover ordinary, negative and two-period returns.
let scaleChecks=0;
for(const scale of [1e-12,1e-9,1e-6,0.01,1,1e6,1e12]){
 for(const [flows,root] of [[[-100,110],0.1],[[-100,80],-0.2],[[-100,0,144],0.2],[[-100,2100],20]]){
  const scaled=flows.map(v=>v*scale);
  close(precision.preciseIRR(scaled),root,1e-10,'scale-invariant closed form');scaleChecks+=2;
  const diagnostic=financial.analyzeIRR(scaled);
  assert.equal(diagnostic.reliability,financial.IRR_RELIABILITY.RELIABLE);scaleChecks++;
  close(diagnostic.irr,root,1e-10,'scale-invariant diagnostic');scaleChecks+=2;
 }
 const outside=[-scale,2000002*scale];
 assert.ok(Number.isNaN(precision.preciseIRR(outside)));scaleChecks++;
 assert.equal(financial.analyzeIRR(outside).reliability,financial.IRR_RELIABILITY.OUT_OF_SOLVER_RANGE);scaleChecks++;
 assert.ok(Number.isNaN(precision.preciseIRR([-100*scale,2100*scale],{hi:10})));scaleChecks++;
 assert.equal(financial.analyzeIRR([-100*scale,230*scale,-132*scale]).reliability,financial.IRR_RELIABILITY.MULTIPLE_ROOT_RISK);scaleChecks++;
}
console.log('IRR_SCALE_INVARIANCE=PASS checks='+scaleChecks);
// Independent MIRR identities, including finite results whose intermediate
// present/future values or ratio overflow/underflow binary Number arithmetic.
let mirrChecks=0;
for(const scale of [1e-308,1e-200,1e-9,1,1e9,1e200,1e308]){
 const flows=[-scale,scale,scale];
 close(financial.computeMIRR(flows),Math.sqrt(2)-1,1e-11,'MIRR scale invariant');mirrChecks+=2;
 close(financial.computeMIRR(flows,{financeRate:0.1,reinvestRate:0.2}),Math.sqrt(2.2)-1,1e-11,'MIRR reinvestment');mirrChecks+=2;
}
const long=[-100,100,...Array(1099).fill(0)];
close(financial.computeMIRR(long,{financeRate:0,reinvestRate:1}),Math.pow(2,1099/1100)-1,1e-11,'long horizon MIRR');mirrChecks+=2;
const large=financial.computeMIRR([-1e-200,0,1e200]);
assert.ok(Number.isFinite(large));assert.ok(Math.abs(large/1e200-1)<1e-11);mirrChecks+=2;
close(financial.computeMIRR([-1e308,0,1e-308]),-1,1e-12,'tiny ratio MIRR');mirrChecks+=2;
assert.ok(Number.isNaN(financial.computeMIRR([-1e-308,1e308])));mirrChecks++;
for(const flows of [[0,1],[-1,0],[0,0],[1,NaN],[-1,Infinity]]){assert.ok(Number.isNaN(financial.computeMIRR(flows)));mirrChecks++;}
assert.ok(Number.isNaN(financial.computeMIRR([-1,2],{financeRate:-1})));mirrChecks++;
console.log('MIRR_NUMERIC_BOUNDARY=PASS checks='+mirrChecks);
console.log('IRR_ADAPTIVE_BRACKET_P19=PASS');
