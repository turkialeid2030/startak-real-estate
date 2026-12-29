'use strict';
const {multiFixture}=require('./synthetic-multi-tenant');
const {reviewProperty}=require('../../src/income/multi-tenant-review');
function financingFixture(edit=()=>{}){
 const {rows,result,asOfDate,payload}=multiFixture();
 edit(payload);
 const out=reviewProperty(rows,result,asOfDate,JSON.stringify(payload));
 const terms={quoteRef:'SYNTH-TERMS',valueRef:'SYNTH-VALUE',loan:'3000000',value:'7200000',budget:'5000000',
  years:'15',rate:'5.5',shock:'2',ltv:'65',dscr:'1.25',target:'14',origination:'1',fixedFee:'2500',payoff:'1'};
 return {out,terms};
}
module.exports={financingFixture};
