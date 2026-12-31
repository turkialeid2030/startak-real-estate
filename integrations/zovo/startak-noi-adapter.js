'use strict';
const { calculateProfessionalNoi, PROFESSIONAL_NOI_RESULT_STATUS } = require('../../src/engines/valuation/professional-income-noi');
// Preserve the native evidence gate; do not accept a precomputed untrusted result.
function exportUnifiedNoi(packet) {
  const result = calculateProfessionalNoi(packet);
  if (result.status !== PROFESSIONAL_NOI_RESULT_STATUS.PROFESSIONAL_NOI_READY) {
    return {status:'HOLD', blockers:result.blockers, periods:[]};
  }
  return {schema_version:'RE-FIN-1.2',status:'REFERENCE_ONLY',currency:'SAR',
    case_id:result.caseId, property_ref:result.propertyRef,
    valuation_date:result.valuationDate, source_hash:result.calculationHashSha256,
    vacancy_basis:'PGI', source_noi_convention:result.noiConvention,
    periods:result.periodResults.map(p=>({
      period_id:p.periodId, annualized:p.annualizedAmounts, stabilized:p.isStabilized,
      potential_gross_income:p.potentialGrossIncomeSar, vacancy_loss:p.vacancyCollectionLossSar,
      effective_gross_income:p.effectiveGrossIncomeSar, operating_expenses:p.operatingExpensesBeforeReserveSar,
      noi:p.noiBeforeReplacementReserveSar, capital_reserve:p.replacementReserveSar,
      income_after_reserve:p.noiAfterReplacementReserveSar,
      review_flags:p.reviewFlags
    })), transaction_authorized:false};
}
module.exports={exportUnifiedNoi};
