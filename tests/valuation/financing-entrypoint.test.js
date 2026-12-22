'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const finance=require('../../src/financing/governed-financing-optimization');
const {args,offer,a,b}=require('../fixtures/synthetic-quoted-financing');
const {evaluateGovernedFinancingOptions:evaluate,FINANCING_STATUS:S}=finance;
test('LEG-016 keeps C14 API, exact fees and ordering without lender authority',()=>{
 assert.equal(finance,require('../../src/financing/quoted-financing-comparison'));
 assert.equal(finance.CAPABILITY,'C14_GOVERNED_FINANCING_OPTION_COMPARISON_V2');
 for(const name of ['createGovernedFinancingOffer','computeFinancingOfferHash','verifyFinancingOfferIntegrity',
  'financingOfferBindings','computeFinancingComparisonPolicyHash','evaluateGovernedFinancingOptions']){
  assert.equal(typeof finance[name],'function');
 }
 for(const delta of [-1,0,1]){
  const other=offer('C',{upfrontFeesSar:(1000000+delta)/100});
  const result=evaluate(args([a,other]));
  assert.equal(result.status,S.READY_FOR_PROFESSIONAL_FINANCING_REVIEW);
  assert.equal(result.offers.find(r=>r.offerId==='C').metrics.nominalFinancingCostSar,(11000000+delta)/100);
  const ranks=Object.fromEntries(result.analyticalOrdering.map(o=>[o.offerId,o.rank]));
  assert.deepEqual(ranks,{A:delta<0?2:1,C:delta>0?2:1});
  for(const k of ['lenderSelected','creditApproved','transactionAuthorized','approvalAuthorized',
   'nominalCostIsAnnualPercentageRate','sourceAuthenticityIndependentlyVerified'])assert.equal(result[k],false);
 }
 assert.equal(evaluate(args([a])).status,S.HOLD_EVIDENCE);
 assert.equal(evaluate(args([{...a,upfrontFeesSar:0},b])).status,S.HOLD_INTEGRITY);
 assert.throws(()=>offer('D',{upfrontFeesSar:0.001}));
});
