'use strict';
const {multiFixture}=require('./synthetic-multi-tenant');
const {reviewProperty}=require('../../src/income/multi-tenant-review');
function assetFixture(t){
 const {rows,result,asOfDate,payload}=multiFixture(t);
 const out=reviewProperty(rows,result,asOfDate,JSON.stringify(payload));
 const raw={market:'TEST-AREA',basis:'ACCRUAL-RENT-ONLY',
  actual:{ref:'CLOSED',date:asOfDate,revenue:'960000',expenses:'165000',maintenance:'35000',occupancy:'80'},
  budget:{ref:'PLAN',date:'2025-10-10',revenue:'1050000',expenses:'150000',maintenance:'25000',occupancy:'84'},
  study:{ref:'INVEST',date:'2025-01-01',revenue:'1100000',expenses:'160000',maintenance:'22000',occupancy:'88'},
  strategy:{ref:'DEBT',balance:'3000000',months:'180',rate:'5.5',payoff:'1',target:'14',
   sale:{ref:'SALE',net:'7000000'},refi:{ref:'REFI',months:'144',rate:'4',payoff:'0.5',fees:'31000'}}};
 for(const [i,k] of ['RENOVATE','REHAB','EXPAND','REDEVELOP'].entries()){
  raw.strategy[k]={ref:'PLAN-'+k,rights:'RIGHTS-'+k,upfront:String((i+1)*250000),cap:String(8+i*.25),
   terminal:String(800000+i*100000),years:[0,1,2].map(j=>({revenue:String(1050000+i*100000),
    operating:'165000',reserve:'50000',capex:'20000',downtime:j?'0':String(100000*(i+1))}))};
 }
 return {out,rows,raw};
}
module.exports={assetFixture};
