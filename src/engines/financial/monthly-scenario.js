'use strict';
const {reviewMonthlySeries}=require('./finance-v2-review');
const {money,moneyAdd:add,moneySub:sub,moneyMulRate:mul}=require('./precision');

function check(ok){if(!ok)throw new RangeError('INVALID_MONTHLY_SCENARIO');}
function amount(n){check(Number.isFinite(n)&&Math.abs(n)<=1e12);}
function fraction(n){check(Number.isFinite(n)&&n>=0&&n<=1);}

// Imported benchmarks are untrusted assertions. Only the recomputed values feed scenarios.
function reconcileFlows(rows){
  check(Array.isArray(rows)&&rows.length>0&&rows.length<=64);
  const seen=new Set();
  return Array.from(rows,({id,rate,cf,npv,irr})=>{
    check(typeof id==='string'&&/^[a-zA-Z0-9_-]{1,64}$/.test(id)&&!seen.has(id));
    seen.add(id);
    check(Array.isArray(cf)&&cf.length===121);
    for(const value of cf)amount(value);
    const base=reviewMonthlySeries(cf,rate);
    const match=Number.isFinite(npv)&&Math.abs(base.npv-npv)<=.01&&
      Number.isFinite(irr)&&base.annualIrr!==null&&Math.abs(base.annualIrr-irr)<=1e-7;
    return {id,rate,cf:cf.slice(),base,comparison:match?'WITHIN_TOLERANCE':'UNCONFIRMED'};
  });
}

// All calls are funded by the investor. Return capital first, then simple
// non-compounding preference on opening capital, then share the excess.
function scenario({cf,rate},{loss,liquidity,preference,sponsorShare}){
  [loss,preference,sponsorShare].forEach(fraction);
  amount(liquidity);check(liquidity>=0&&Array.isArray(cf)&&cf.length===121);
  let balance=0,peak=0,firstGap=null,capital=0,due=0,sponsor=0;
  const stressed=[],investor=[];
  for(const [month,value] of cf.entries()){
    amount(value);
    const flow=value>0?mul(value,1-loss):money(value);
    stressed.push(flow);
    balance=add(balance,flow);
    peak=Math.max(peak,-balance);
    if(firstGap===null&&peak>money(liquidity))firstGap=month;
    due=add(due,mul(capital,preference/12));
    let fee=0;
    if(flow<0)capital=sub(capital,flow);
    else{
      const returned=Math.min(capital,flow);
      capital=sub(capital,returned);
      const remaining=sub(flow,returned);
      const paid=Math.min(due,remaining);
      due=sub(due,paid);
      fee=mul(sub(remaining,paid),sponsorShare);
      sponsor=add(sponsor,fee);
    }
    investor.push(sub(flow,fee));
  }
  return {stressed:reviewMonthlySeries(stressed,rate),investor:reviewMonthlySeries(investor,rate),
    peak,firstGap,gap:Math.max(0,sub(peak,liquidity)),capital,due,sponsor,decision:'HOLD_NOT_AUTHORIZED'};
}
module.exports={reconcileFlows,scenario};
