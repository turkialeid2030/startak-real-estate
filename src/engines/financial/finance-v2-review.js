'use strict';
const {npvScaled}=require('./precision');
const {analyzeIRR}=require('./irr-diagnostics');

// Preserve the existing money API. Defer contribution rounding for Excel reconciliation.
function reviewMonthlySeries(cash, annualRate) {
  if (!Array.isArray(cash) || cash.length!==121 || !Number.isFinite(annualRate) || annualRate<=-1)
    throw new RangeError('FINANCE_V2_PERIOD_OR_RATE');
  const rate=Math.expm1(Math.log1p(annualRate)/12);
  const scaled=npvScaled(rate,cash,10);
  const npv=Number(scaled)/1e10;
  if (!Number.isFinite(npv) || Math.abs(npv)>Number.MAX_SAFE_INTEGER/100)
    throw new RangeError('FINANCE_V2_NPV_RANGE');
  const analysis=analyzeIRR(cash,{strictSolver:true});
  const annual=analysis.reliability==='RELIABLE' && analysis.irr>-1
    ? Math.expm1(12*Math.log1p(analysis.irr)) : null;
  return {npv, annualIrr:Number.isFinite(annual)?annual:null,
    signChanges:analysis.signChanges,reliability:analysis.reliability};
}
module.exports={reviewMonthlySeries};
