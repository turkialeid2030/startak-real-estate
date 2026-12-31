'use strict';
const assert=require('node:assert/strict');
const {calculateDeclaredOptionalResearchIndicator:calculate}=require('../../src/analysis/optional-property-indicators');
const provenance={sourceReference:'SYNTHETIC-775',sourceDate:'2025-01-01',userAttested:true};
function payback(annualCashflowsSar,discountRate,includesTerminalSale=false){
  return calculate('DISCOUNTED_PAYBACK',{annualCashflowsSar,discountRate,includesTerminalSale,
    terminalSaleYear:includesTerminalSale?annualCashflowsSar.length-1:undefined},provenance);
}

// Construct the payoff in integer halalas independently of the discounting algorithm.
let cases=0;
for(const years of [1,2])for(let percent=1;percent<=20;percent++){
  for(const investment of [100,10000,1000000]){
    const due=investment*100*(100+percent)**years/100**years;
    assert.ok(Number.isSafeInteger(due));
    for(const delta of [-1,0,1]){
      const flows=[-investment,...Array(years-1).fill(0),(due+delta)/100];
      const result=payback(flows,percent/100);
      const label=JSON.stringify({flows,percent,delta});
      assert.equal(result.transactionAuthorized,false);
      if(delta<0){
        assert.equal(result.reasonCode,'PAYBACK_NOT_RECOVERED_WITHIN_HORIZON',label);
        assert.equal(result.value,null);
      }else{
        assert.equal(result.status,'CALCULATED_UNVERIFIED',label);
        if(!delta)assert.equal(result.value,years,label);
        else assert.ok(Math.abs(result.value-(years-1+due/(due+delta)))<1e-12,label);
      }
      cases++;
    }
  }
}
assert.equal(cases,360);
assert.equal(payback([-100,55,60.5],.1).value,2);
assert.equal(payback([-100,110,1],.1,true).recoveryIncludesTerminalSale,false);
assert.equal(payback([-100,0,122],.1,true).value,2);
assert.equal(payback([-100,109.99999999999999],.1).value,null);
assert.equal(payback([-1e-7,1.1e-7],.1).value,1);
assert.equal(payback([-100,...Array(999).fill(0),100],0).value,1000);
console.log('DISCOUNTED_PAYBACK_BOUNDARY=PASS cases='+cases);
