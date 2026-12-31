'use strict';
// Pure arithmetic shared by the canonical engines and local review. Callers
// retain their own input, provenance, units and release gates.
function operatingIncome(effectiveIncome,expenses,reserve){
 const before=effectiveIncome-expenses;
 return {before,after:before-reserve};
}
function capitalizeIncome(noi,rate){return noi/rate;}
module.exports={operatingIncome,capitalizeIncome};
