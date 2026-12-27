'use strict';
const {moneyAdd:add,moneySub:sub,moneyMulRate:mul}=require('../engines/financial/precision');

// Cumulative funding need, assuming committed capital is available at month 0.
// Stress applies to positive net equity receipts (including exit), not gross rent.
function liquidityReview(holding){
 const cash=holding.ledger.equity.cash;
 const capital=holding.partnerCapital;
 if(!Array.isArray(cash)||cash.length<13||cash.length>121||(cash.length-1)%12||
    !Number.isFinite(capital)||capital<=0)throw Error('LIQUIDITY_INPUT');
 const rows=[0,10,20].map(lossPct=>{
  let balance=capital,firstGapMonth=null,peakGap=0;
  for(const [month,amount] of cash.entries()){
   if(!Number.isFinite(amount))throw Error('LIQUIDITY_CASH');
   const flow=amount>0?mul(amount,1-lossPct/100):amount;
   balance=add(balance,flow);
   if(balance<0){
    if(firstGapMonth===null)firstGapMonth=month;
    peakGap=Math.max(peakGap,sub(0,balance));
   }
  }
  return {lossPct,firstGapMonth,peakGap,closingBalance:balance};
 });
 return {basis:'COMMITTED_CAPITAL_NET_EQUITY',rows,transactionAuthorized:false};
}
module.exports={liquidityReview};
