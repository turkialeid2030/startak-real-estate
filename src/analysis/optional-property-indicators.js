'use strict';

// Issue #775: OPTIONAL personal-research indicators only.
// This file is intentionally not imported by the canonical valuation engines,
// report exports, deployment approvals, or production decision gates.
// All inputs are explicit numbers; no source, evidence or market approval is inferred.
const VERSION = 'PROPERTY_OPTIONAL_INDICATORS_775_V1';
const INDICATORS = Object.freeze({
  GROSS_RENTAL_YIELD: Object.freeze({
    nameAr: 'العائد الإيجاري الإجمالي', unit: 'ratio',
    expression: 'GrossAnnualRent / PurchasePrice',
    scope: 'PROPERTY_PERSONAL_RESEARCH',
  }),
  GROSS_RENT_MULTIPLIER: Object.freeze({
    nameAr: 'مضاعف الإيجار الإجمالي', unit: 'years',
    expression: 'PurchasePrice / GrossAnnualRent',
    scope: 'PROPERTY_PERSONAL_RESEARCH',
  }),
  CASH_ON_CASH: Object.freeze({
    nameAr: 'العائد النقدي على رأس المال النقدي', unit: 'ratio',
    expression: 'AnnualPreTaxEquityCashFlow / CashEquityInvested',
    scope: 'EQUITY_PERSONAL_RESEARCH',
  }),
  DISCOUNTED_PAYBACK: Object.freeze({
    nameAr: 'الاسترداد المخصوم', unit: 'years',
    expression: 'First cumulative discounted cash-flow recovery (annual periods)',
    scope: 'PROJECT_PERSONAL_RESEARCH',
  }),
  PROFITABILITY_INDEX: Object.freeze({
    nameAr: 'مؤشر الربحية', unit: 'multiple',
    expression: 'PV(ExplicitNonnegativeFutureInflows) / InitialInvestment',
    scope: 'PROJECT_PERSONAL_RESEARCH',
  }),
  MIRR: Object.freeze({
    nameAr: 'العائد الداخلي المعدل', unit: 'ratio',
    expression: '(FV(PositiveCashFlows,ReinvestmentRate) / PV(NegativeCashFlows,FinanceRate))^(1/Years)-1',
    scope: 'PROJECT_PERSONAL_RESEARCH',
  }),
  EQUIVALENT_ANNUAL_ANNUITY: Object.freeze({
    nameAr: 'المكافئ السنوي الصافي', unit: 'SAR/year',
    expression: 'NPV * Rate / (1-(1+Rate)^(-Years)); Rate=0 => NPV/Years',
    scope: 'PROJECT_PERSONAL_RESEARCH',
  }),
});
const finite = value => typeof value === 'number' && Number.isFinite(value);
function requireNumber(value,code,{positive=false,nonnegative=false}={}){
  if(!finite(value))throw code+'_REQUIRED_FINITE';
  if(positive && value<=0)throw code+'_POSITIVE_REQUIRED';
  if(nonnegative && value<0)throw code+'_NONNEGATIVE_REQUIRED';
  return value;
}
function cashflows(values,code){
  if(!Array.isArray(values)||values.length<2||values.length>1001)throw code+'_TWO_OR_MORE_ANNUAL_PERIODS_REQUIRED';
  for(const v of values)if(!finite(v))throw code+'_FINITE_NUMBERS_REQUIRED';
  return values;
}
function rate(value,code){
  return requireNumber(value,code,{nonnegative:true});
}
// Preserve the decimal values entered in this research tool, including sub-halalas.
// A tolerance near zero could wrongly accept a genuine shortfall.
function decimalParts(value){
  const [mantissa,exponent='0']=String(value).split('e');
  const [whole,fraction='']=mantissa.split('.');
  const places=fraction.length-Number(exponent);
  return {
    units:BigInt(whole+fraction)*10n**BigInt(Math.max(0,-places)),
    places:Math.max(0,places),
  };
}

function discountedRecovery(flows,rate,terminalSale){
  const amounts=flows.map(decimalParts);
  const places=Math.max(...amounts.map(x=>x.places));
  const units=amounts.map(x=>x.units*10n**BigInt(places-x.places));
  const r=decimalParts(rate);
  const scale=10n**BigInt(r.places);
  const base=scale+r.units;
  // At t, balance is the cumulative present value multiplied by base^t.
  let balance=units[0], power=1n;
  for(let t=1;t<units.length;t++){
    power*=scale;
    const outstanding=-balance*base;
    const inflow=units[t]*power;
    balance=inflow-outstanding;
    if(balance<0n)continue;
    const sale=terminalSale&&t===units.length-1;
    if(sale||balance===0n)return {year:t,sale};
    // Convert only the final fraction. Both integers can exceed Number.MAX_VALUE.
    const digits=inflow.toString().length-outstanding.toString().length+18;
    const scaled=outstanding*10n**BigInt(digits)/inflow;
    return {year:t-1+Number(scaled.toString()+'e-'+digits),sale};
  }
  throw 'PAYBACK_NOT_RECOVERED_WITHIN_HORIZON';
}
function result(id,value,detail={}){
  if(!finite(value))throw 'INDICATOR_ARITHMETIC_NOT_FINITE';
  return Object.freeze({
    version:VERSION, metricId:id, status:'CALCULATED_UNVERIFIED',
    value, unit:INDICATORS[id].unit, periodBasis:'ANNUAL',
    sourceStatus:'USER_DECLARED_UNVERIFIED',
    professionalApproval:false, transactionAuthorized:false, ...detail,
  });
}
function hold(id,reasonCode){
  return Object.freeze({
    version:VERSION,metricId:id,status:'HOLD_INVALID_OR_INCOMPLETE',
    value:null,unit:INDICATORS[id]?.unit||null,periodBasis:'ANNUAL',
    sourceStatus:'USER_DECLARED_UNVERIFIED',professionalApproval:false,
    transactionAuthorized:false,reasonCode,
  });
}
function calculateOptionalPropertyIndicator(id,inputs){
  if(!Object.prototype.hasOwnProperty.call(INDICATORS,id))return hold(id,'UNSUPPORTED_INDICATOR');
  if(!inputs||typeof inputs!=='object'||Array.isArray(inputs))return hold(id,'EXPLICIT_INPUT_OBJECT_REQUIRED');
  try{
    let value;
    switch(id){
      case 'GROSS_RENTAL_YIELD': {
        const rent=requireNumber(inputs.grossAnnualRentSar,'GROSS_ANNUAL_RENT',{nonnegative:true});
        const price=requireNumber(inputs.purchasePriceSar,'PURCHASE_PRICE',{positive:true});
        value=rent/price;
        break;
      }
      case 'GROSS_RENT_MULTIPLIER': {
        const rent=requireNumber(inputs.grossAnnualRentSar,'GROSS_ANNUAL_RENT',{positive:true});
        const price=requireNumber(inputs.purchasePriceSar,'PURCHASE_PRICE',{positive:true});
        value=price/rent;
        break;
      }
      case 'CASH_ON_CASH': {
        const cf=requireNumber(inputs.annualPreTaxEquityCashFlowSar,'PRETAX_EQUITY_CASHFLOW');
        const equity=requireNumber(inputs.cashEquityInvestedSar,'ACTUAL_CASH_EQUITY',{positive:true});
        value=cf/equity;
        break;
      }
      case 'DISCOUNTED_PAYBACK': {
        const flows=cashflows(inputs.annualCashflowsSar,'PAYBACK_CASHFLOWS');
        const r=rate(inputs.discountRate,'DISCOUNT_RATE');
        if(flows[0]>=0)throw 'PAYBACK_INITIAL_NET_OUTFLOW_REQUIRED';
        if(flows.slice(1).some(x=>x<0))throw 'PAYBACK_LATER_CAPITAL_CALLS_UNSUPPORTED';
        if(typeof inputs.includesTerminalSale!=='boolean')throw 'PAYBACK_TERMINAL_SALE_DECLARATION_REQUIRED';
        const n=flows.length-1;
        if(inputs.includesTerminalSale){
          if(inputs.terminalSaleYear!==n)throw 'PAYBACK_TERMINAL_SALE_YEAR_REQUIRED_AT_HORIZON';
        }else if(inputs.terminalSaleYear!==undefined&&inputs.terminalSaleYear!==null){
          throw 'PAYBACK_TERMINAL_SALE_CONFLICT';
        }
        const recovery=discountedRecovery(flows,r,inputs.includesTerminalSale);
        return result(id,recovery.year,{recoveryIncludesTerminalSale:recovery.sale,
          annualFlowsCount:n,terminalSaleIncluded:inputs.includesTerminalSale});
      }
      case 'PROFITABILITY_INDEX': {
        const investment=requireNumber(inputs.initialInvestmentSar,'INITIAL_INVESTMENT',{positive:true});
        const flows=inputs.futureAnnualInflowsSar;
        if(!Array.isArray(flows)||flows.length<1||flows.length>1000)throw 'PI_FUTURE_INFLOWS_REQUIRED';
        const r=rate(inputs.discountRate,'DISCOUNT_RATE');
        let pv=0;
        flows.forEach((f,i)=>{
          requireNumber(f,'PI_FUTURE_INFLOW',{nonnegative:true});
          pv+=f/Math.pow(1+r,i+1);
        });
        if(!finite(pv))throw 'PI_PRESENT_VALUE_NON_FINITE';
        value=pv/investment;
        break;
      }
      case 'MIRR': {
        const flows=cashflows(inputs.annualCashflowsSar,'MIRR_CASHFLOWS');
        const finance=rate(inputs.financeRate,'FINANCE_RATE');
        const reinvest=rate(inputs.reinvestmentRate,'REINVESTMENT_RATE');
        const n=flows.length-1;
        let fv=0,pvOut=0;
        flows.forEach((f,t)=>{
          if(f>0)fv+=f*Math.pow(1+reinvest,n-t);
          else if(f<0)pvOut+=(-f)/Math.pow(1+finance,t);
        });
        if(!(fv>0&&pvOut>0&&finite(fv)&&finite(pvOut)))throw 'MIRR_POSITIVE_AND_NEGATIVE_FLOWS_REQUIRED';
        value=Math.pow(fv/pvOut,1/n)-1;
        break;
      }
      case 'EQUIVALENT_ANNUAL_ANNUITY': {
        const npv=requireNumber(inputs.npvSar,'NPV');
        const r=rate(inputs.discountRate,'DISCOUNT_RATE');
        const n=inputs.periodYears;
        if(!Number.isInteger(n)||n<1||n>1000)throw 'EAA_PERIOD_YEARS_INVALID';
        // expm1/log1p preserve precision as the annual rate approaches zero.
        // The direct 1-(1+r)^-n expression cancels to 0 at tiny positive r.
        const annuityDenominator=r===0?0:-Math.expm1(-n*Math.log1p(r));
        value=r===0?npv/n:npv*r/annuityDenominator;
        break;
      }
      default:throw 'UNSUPPORTED_INDICATOR';
    }
    return result(id,value);
  }catch(code){
    return hold(id,typeof code==='string'?code:'INDICATOR_COMPUTATION_FAILED');
  }
}
// A reference and owner attestation establish provenance *declaration* only;
// neither proves the data independently, nor overrides any appraisal HOLD.
function calculateDeclaredOptionalResearchIndicator(id,inputs,provenance){
  if(!provenance||typeof provenance!=='object'||Array.isArray(provenance))
    return hold(id,'SOURCE_DECLARATION_REQUIRED');
  const ref=provenance.sourceReference;
  if(typeof ref!=='string'||ref.trim().length<6||ref.length>160)
    return hold(id,'SOURCE_REFERENCE_REQUIRED');
  const date=provenance.sourceDate;
  if(typeof date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(date))
    return hold(id,'SOURCE_DATE_REQUIRED');
  const parsed=new Date(date+'T00:00:00.000Z');
  if(!Number.isFinite(parsed.getTime())||parsed.toISOString().slice(0,10)!==date)
    return hold(id,'SOURCE_DATE_INVALID');
  if(date>new Date().toISOString().slice(0,10))
    return hold(id,'SOURCE_DATE_IN_FUTURE');
  if(provenance.userAttested!==true)
    return hold(id,'EXPLICIT_USER_ATTESTATION_REQUIRED');
  const value=calculateOptionalPropertyIndicator(id,inputs);
  return Object.freeze({...value,
    sourceReference:ref.trim(),sourceDate:date,
    provenanceStatus:'USER_ATTESTED_NOT_INDEPENDENTLY_VERIFIED',
    sourceStatus:'USER_DECLARED_UNVERIFIED',
    professionalApproval:false,transactionAuthorized:false});
}
module.exports={VERSION,INDICATORS,calculateOptionalPropertyIndicator,calculateDeclaredOptionalResearchIndicator};
