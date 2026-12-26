'use strict';
const {check,number,amount,rate}=require('./investment');
const {moneyAdd:add,moneyMulRate:mul}=require('../engines/financial/precision');
const weights={combined:[20,20,15,15,15,10,5],separate:[20,15,15,15,10,10,10,5]};
const clauses=['parties','purpose','contributions','appraisal','ownership','financing','distribution','management','authority','conflict',
 'reporting','default','breach','deadlock','exit','exitValue','sale','dispute','privacy','termination'];
function partner(x,study){
 check(Object.hasOwn(weights,x.card)&&Array.isArray(x.scores)&&x.scores.length===weights[x.card].length,'CARD');
 const points=x.scores.map((v,i)=>v===null?null:number(v,0,100)*weights[x.card][i]);
 const score=points.includes(null)?null:points.reduce((a,b)=>a+b,0)/100;
 const missing=clauses.filter(k=>typeof x.evidence?.[k]!=='string'||!x.evidence[k].trim());
 const owner=amount(x.ownerCapital),developer=amount(x.developerCapital),capital=add(owner,developer);
 check(capital>0&&['fixed','priority','tiered'].includes(x.method),'TERMS');
 const share=rate(x.ownerProfit),months=x.cashBasis==='exit'?study.annual.length*12:number(x.duration,1,120);
 check(Number.isInteger(months),'TERM');
 const cashBasis=x.cashBasis??'independent';
 check(['independent','exit'].includes(cashBasis),'CASH_BASIS');
 // Sale costs and the loan payoff are already deducted in exitAfterDebt.
 const cash=cashBasis==='exit'?Math.max(0,study.exitAfterDebt):amount(x.cash);
 const retained=amount(x.retained),claims=amount(x.claims);
 const balance=add(cash,-retained,-claims),available=Math.max(0,balance);
 const returned=Math.min(available,capital),ownerReturn=mul(returned,owner/capital);
 const profit=add(available,-returned);
 const preferred=x.method==='fixed'?0:mul(owner,rate(x.preference)*months/12);
 const priority=Math.min(preferred,profit),rest=add(profit,-priority);
 const promote=x.method==='tiered'?mul(Math.max(0,add(rest,-amount(x.hurdle))),rate(x.incentive)):0;
 const ownerProfit=add(priority,mul(add(rest,-promote),share));
 const ownerPaid=add(ownerReturn,ownerProfit),developerPaid=add(available,-ownerPaid);
 check(add(ownerPaid,developerPaid)===available,'RECONCILIATION');
 return {cashBasis,cash,score,band:score===null||x.card!=='separate'?null:score>=85?'strong':score>=70?'conditional':'review',
   missing,capital,ownerWeight:owner/capital,ownership:rate(x.ownership),votes:rate(x.votes),
   fundingDifference:add(capital,study.equity[0]),available,shortfall:Math.max(0,-balance),
   returned,unrecovered:add(capital,-returned),priority,unpaidPreference:add(preferred,-priority),
   promote,ownerPaid,developerPaid,profit,ownerProfit,developerProfit:add(profit,-ownerProfit)};
}
module.exports={partner,weights,clauses};
