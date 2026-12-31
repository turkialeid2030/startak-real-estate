'use strict';
const {operatingIncome,capitalizeIncome}=require('../engines/valuation/income-arithmetic');
const {capitalizationBasis}=require('../app/capitalization-basis');
const {divScaled}=require('../engines/financial/precision');
const amount=n=>Number.isSafeInteger(n)&&n>=0;
const ref=x=>typeof x==='string'&&x.trim().length>0&&x.length<=500;
function fields(obj,allowed){
 return obj&&typeof obj==='object'&&!Array.isArray(obj)&&Object.keys(obj).every(k=>allowed.includes(k));
}
function fullYear(start,end){
 const d=new Date(start);
 const y=d.getUTCFullYear()+1,m=d.getUTCMonth();
 return Date.UTC(y,m,Math.min(d.getUTCDate(),new Date(Date.UTC(y,m+1,0)).getUTCDate()))===Date.parse(end);
}
function reviewIncome(out,review,asOfDate){
 const held=reason=>({reason,period:null,indication:null});
 if(!review)return held('INPUTS');
 const l=out.ledger;
 if(!l?.cash||out.bank!=='MOVEMENTS_AND_BALANCES'||l.corrections)return held('CASH');
 if(out.accrualMinor==null)return held('TERMS');
 if(!fields(review,['periodStart','periodEndExclusive','netReceivedMinor','expenseMinor','reserveMinor',
   'expenseRef','reviewRef','stabilization'])||
   review.periodStart!==out.periodStart||review.periodEndExclusive!==out.periodEndExclusive||
   review.netReceivedMinor!==l.cash.net||![review.expenseMinor,review.reserveMinor].every(amount)||
   ![review.expenseRef,review.reviewRef].every(ref)||review.reviewRef.trim()===review.expenseRef.trim())return held('PERIOD');
 const income=operatingIncome(out.accrualMinor,review.expenseMinor,review.reserveMinor);
 const cashAfterCosts=l.cash.net-review.expenseMinor-review.reserveMinor;
 if(![income.before,income.after,cashAfterCosts].every(Number.isSafeInteger))return held('RANGE');
 const period={...income,cashAfterCosts,expenseRef:review.expenseRef,reviewRef:review.reviewRef,
  expenses:review.expenseMinor,reserve:review.reserveMinor};
 const stop=reason=>({period,reason,indication:null});
 if(!fullYear(out.periodStart,out.periodEndExclusive)||Date.parse(out.periodEndExclusive)!==Date.parse(asOfDate)+86400000)
  return stop('YEAR');
 if([l.opening,l.closing].some(b=>b.outstandingMinor||b.unallocatedMinor))return stop('BALANCES');
 const s=review.stabilization;
 if(!fields(s,['effectiveRentMinor','cashAdjustmentMinor','basis','capRateBps','incomeRef','rateRef','asOfDate'])||
    !amount(s.effectiveRentMinor)||!Number.isSafeInteger(s.cashAdjustmentMinor)||
    BigInt(l.cash.net)+BigInt(s.cashAdjustmentMinor)!==BigInt(s.effectiveRentMinor)||
    !['BEFORE_RESERVE','AFTER_RESERVE'].includes(s.basis)||!Number.isInteger(s.capRateBps)||
    s.capRateBps<=0||s.capRateBps>10000||s.asOfDate!==asOfDate||
    ![s.incomeRef,s.rateRef].every(ref)||[s.incomeRef,s.rateRef].some(x=>x.trim()===review.reviewRef.trim()))
  return stop('STABILIZATION');
 const stable=operatingIncome(s.effectiveRentMinor,period.expenses,period.reserve);
 const {selectedNoi}=capitalizationBasis({marketCapNoiBasis:s.basis},
  {noiBeforeReserve:stable.before,noiAfterReserve:stable.after});
 if(!Number.isSafeInteger(selectedNoi)||selectedNoi<=0)return stop('NOI');
 const approximate=capitalizeIncome(selectedNoi,s.capRateBps/10000);
 const valueMinor=Number(divScaled(BigInt(selectedNoi),BigInt(s.capRateBps),10000n));
 if(!Number.isSafeInteger(valueMinor)||Math.abs(valueMinor-approximate)>1)return stop('RANGE');
 return {period,reason:null,indication:{...s,selectedNoi,valueMinor,leaseOnly:true,
  certifiedValuationEstablished:false,transactionAuthorized:false}};
}
module.exports={reviewIncome};
