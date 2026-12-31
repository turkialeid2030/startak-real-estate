'use strict';
const {financingFixture}=require('./synthetic-acquisition-financing');
const {reviewFinancing}=require('../../src/income/acquisition-financing');
function liquidityFixture(edit=()=>{},patch={}){
 const {out,terms}=financingFixture(edit);
 const base=reviewFinancing(out,{...terms,...patch});
 const raw={ref:'SYNTH-TIMING',delay:'2',repair:'250000',repairMonth:'4',capexMonth:'3',
  cycles:[{leaseId:'L1',months:6,when:'END'},{leaseId:'L2',months:3,when:'START'},{leaseId:'L3',months:12,when:'END'}],
  offer:{quoteRef:'SYNTH-OFFER',rate:'5',years:'15',origination:'1.5',fixedFee:'3000',payoff:'1'},
  refinance:{quoteRef:'SYNTH-REFI',rate:'4',years:'12',origination:'1',fixedFee:'1000',payoff:'0.5',after:'12',value:'6500000',valueRef:'SYNTH-NEW-VALUE'}};
 return {out,base,raw};
}
module.exports={liquidityFixture};
