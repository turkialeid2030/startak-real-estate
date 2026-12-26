'use strict';
const {money,moneyAdd:add,moneySub:sub}=require('./precision');
const {reviewMonthlySeries}=require('./finance-v2-review');

function requireTerm(condition){if(!condition)throw Error('INVALID_CONTRACT_TERMS');}
function positive(v){
  requireTerm(Number.isFinite(v)&&v>=0&&v<=1e12&&money(v)===v);
  return v;
}
function cite(ref){requireTerm(typeof ref==='string'&&ref.trim().length>0&&ref.length<=128);}

// Supplied contractual amounts only. A refinance starts at the beginning of
// its month and replaces all old instalments from that month, including balloons.
function overlay(row,plan){
  const {basis,contracts,charges,units}=plan;
  requireTerm(basis==='UNLEVERED_BEFORE_LISTED_CHARGES'&&row.id.endsWith('-project'));
  requireTerm(Array.isArray(contracts)&&contracts.length<=2&&Array.isArray(charges)&&charges.length<=500);
  requireTerm(Number.isSafeInteger(units)&&units>0);
  const cf=row.cf.map(money);
  const seen=new Set();
  let financingCost=0,chargeTotal=0;
  for(const [i,c] of contracts.entries()){
    cite(c.ref);
    requireTerm(!seen.has(c.ref)&&Number.isInteger(c.start)&&c.start>=0&&c.start<120);
    seen.add(c.ref);
    requireTerm(i===0?c.payoff===0:c.start>contracts[0].start&&
      c.start<=contracts[0].start+contracts[0].payments.length&&positive(c.payoff)>0);
    requireTerm(positive(c.proceeds)>0&&positive(c.fees)<c.proceeds);
    requireTerm(Array.isArray(c.payments)&&c.payments.length>0&&c.start+c.payments.length<=120);
    let total=0;
    for(const payment of c.payments)total=add(total,positive(payment));
    requireTerm(total>0);
    if(c.kind==='MURABAHA'){
      requireTerm(c.transfer===0&&total===add(c.proceeds,positive(c.profit)));
    }else{
      requireTerm(c.kind==='IJARA'&&c.profit===undefined);
      positive(c.transfer);
    }
    const net=sub(sub(c.proceeds,c.payoff),c.fees);
    cf[c.start]=add(cf[c.start],net);
    financingCost=sub(financingCost,net);
    for(let j=0;j<c.payments.length;j++){
      const m=c.start+1+j;
      if(m>=contracts[i+1]?.start)break;
      const payment=add(c.payments[j],j===c.payments.length-1?c.transfer:0);
      cf[m]=sub(cf[m],payment);
      financingCost=add(financingCost,payment);
    }
  }
  for(const {kind,month,amount,ref,included} of charges){
    cite(ref);
    requireTerm(['RETT','VAT','ZAKAT','WHITE_LAND','BROKERAGE'].includes(kind));
    requireTerm(Number.isInteger(month)&&month>=0&&month<=120&&typeof included==='boolean');
    const key=JSON.stringify([kind,month,ref.trim()]);
    requireTerm(!seen.has(key));seen.add(key);
    positive(amount);
    if(!included){cf[month]=sub(cf[month],amount);chargeTotal=add(chargeTotal,amount);}
  }
  // Per-unit presentation only. No inference about a fund's distributable income.
  const equity=reviewMonthlySeries(cf,row.rate);
  return {cf,equity,financingCost,chargeTotal,units,npvPerUnit:equity.npv/units,
    contractualAndTaxReviewRequired:true};
}
module.exports={overlay};
