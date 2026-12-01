'use strict';
// Presentation only: no recomputation, no implication of lender approval.
function debtSizingNoiDisclosure(coverage,locale){
 const en=locale==='en';
 const unknown=en?'NOI forecast coverage unavailable or invalid; financing assumptions require review.':'تغطية توقعات صافي الدخل التشغيلي غير متاحة أو غير صالحة؛ يلزم مراجعة افتراضات التمويل.';
 const c=coverage;
 if(!c||![c.requiredYears,c.suppliedYears,c.assumedYears].every(Number.isSafeInteger)||
 c.requiredYears<1||c.suppliedYears<0||c.assumedYears<0||c.suppliedYears>c.requiredYears||
 c.suppliedYears+c.assumedYears!==c.requiredYears)return unknown;
 if(c.method==='SUPPLIED_FORECAST'&&c.fullTenorSupplied===true&&c.assumedYears===0)
  return en?'Forecast coverage: '+c.suppliedYears+' of '+c.requiredYears+' financing years supplied. Forecasts are not independently verified.':'تغطية التوقعات: '+c.suppliedYears+' من '+c.requiredYears+' سنة تمويل مقدمة. التوقعات غير متحقق منها مستقلاً.';
 if(c.method==='REPEAT_LAST_NOI_ASSUMPTION'&&c.fullTenorSupplied===false&&c.suppliedYears>0&&c.assumedYears>0)
  return en?'Forecast coverage: '+c.suppliedYears+' of '+c.requiredYears+' years supplied; '+c.assumedYears+' years assume repeated last NOI. Not independently verified or lender approved.':'تغطية التوقعات: '+c.suppliedYears+' من '+c.requiredYears+' سنة مقدمة؛ '+c.assumedYears+' سنة مفترضة بتكرار آخر دخل تشغيلي. لا يمثل تحققًا مستقلاً أو موافقة ممول.';
 return unknown;
}
module.exports={debtSizingNoiDisclosure};
