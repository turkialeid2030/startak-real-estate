'use strict';
const {CASH_FLOW_RESULT_FIELDS:flows}=require('../../contracts/cash-flow-result');
const {FINANCIAL_RESULT_FIELDS:results}=require('../../contracts/financial-result');

// Keep cash, IRR and NPV on the same basis. In particular, never fill an
// unavailable levered metric from the project series.
function selectFinancialResult(engineResult,levered=false){
 const cashKey=levered?'leveredCashflows':'cashflows';
 const irrKey=levered?'leveredIRR':'irr';
 const npvKey=levered?'leveredNPV':'npv';
 if(flows[cashKey]?.type!=='number[]'||results[cashKey]?.type!==flows[cashKey].type||
    !results[irrKey]?.type.startsWith('number')||!results[npvKey]?.type.startsWith('number'))
  throw Error('FINANCIAL_VIEW_CONTRACT');
 return {cashflows:engineResult[cashKey],irr:engineResult[irrKey],npv:engineResult[npvKey]};
}
module.exports={selectFinancialResult};
