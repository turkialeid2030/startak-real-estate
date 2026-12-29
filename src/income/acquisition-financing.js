'use strict';
const {buildMonthlyDebtPlan,minimumDscr}=require('../engines/financial/monthly-debt');
const {roundDiv}=require('../engines/financial/precision');
const {toHalalas}=require('../validation/governed-sar-halala');
const {solveDatedXirr,xnpv}=require('../valuation-intelligence/dated-returns');
const {ceiling,allIn}=require('./multi-tenant-projection');
function check(ok,code='CALCULATION'){if(!ok)throw Error(code);}
function safe(v){check(Number.isSafeInteger(v)&&Math.abs(v)<=1e14);return v;}
const minor=n=>safe(toHalalas(n));
const fee=(amount,bps)=>safe(Number(roundDiv(BigInt(amount)*BigInt(bps),10000n)));
function digits(s){
 check(typeof s==='string','INPUT');
 return s.trim().replace(/[٠-٩۰-۹]/g,d=>String(d.charCodeAt(0)&15)).replace(/٫/g,'.');
}
// SAR, percentage points and the DSCR multiple have two decimal places.
function parseTerms(raw){
 const t={};
 for(const k of ['quoteRef','valueRef']){
  check(typeof raw[k]==='string'&&raw[k].trim()&&raw[k].length<=160,k);
  t[k]=raw[k].trim();
 }
 check(digits(t.quoteRef).normalize('NFKC').toLowerCase()!==digits(t.valueRef).normalize('NFKC').toLowerCase(),'valueRef');
 for(const k of ['loan','value','budget','fixedFee','years','rate','shock','ltv','dscr','target','origination','payoff']){
  const s=digits(raw[k]??'');
  check(/^\d{1,12}(\.\d{1,2})?$/.test(s),k);
  const [i,d='']=s.split('.');
  const n=Number(i+d.padEnd(2,'0'));
  if(k==='years'){check(n%100===0&&n>=100&&n<=3000,k);t.years=n/100;continue;}
  if(!['rate','origination','fixedFee','payoff'].includes(k))check(n>0,k);
  if(['rate','shock','ltv','origination','payoff','target'].includes(k))check(n<=10000,k);
  if(k==='dscr')check(n>=100&&n<=10000,k);
  t[k]=n;
 }
 check(t.rate+t.shock<=10000,'shock');
 check(t.origination<10000,'origination');
 for(const k of Object.keys(raw))check(Object.hasOwn(t,k),'INPUT');
 return t;
}
function debtPlan(principal,rate,t,years){
 const plan=buildMonthlyDebtPlan(principal/100,rate/10000,t.years);
 const annual=plan.annualSchedule.slice(0,years).map(r=>({
  service:minor(r.payment),interest:minor(r.interest),principal:safe(minor(r.principal)+minor(r.balloon)),balance:minor(r.balance)
 }));
 let balance=principal;
 for(const a of annual){
  check(a.interest+a.principal===a.service&&balance-a.principal===a.balance);
  balance=a.balance;
 }
 const charge=fee(balance,t.payoff);
 return {annual,balance,charge,settlement:safe(balance+charge),monthly:minor(plan.scheduledMonthlyPayment)};
}
// Sale cannot cure a coverage or annual cash deficit. Compare covenants
// in integer units, before rounding ratios for display.
function constraints(s,plan,t){
 const held=[];
 if(!plan.annual.some(a=>a.service>0))held.push('DSCR');
 if(plan.annual.some((a,i)=>a.service>0&&BigInt(s.years[i].noi)*100n<BigInt(a.service)*BigInt(t.dscr)))held.push('DSCR');
 if(s.years.some((y,i)=>y.flow<(plan.annual[i]?.service??0)))held.push('CASH');
 if(!(s.sale>0&&s.sale>=plan.settlement))held.push('EXIT');
 return held;
}
// Search for a feasible principal at the offer, then recheck its actual
// amortization. Rounding of individual payments can produce local steps,
// so this is an indicative size, not a proof of a global maximum.
function sizeAtOffer(s,t,ltvCap,planFor){
 if(!ltvCap||!(s.sale>0)||s.years.some(y=>y.flow<0))return 0;
 const fits=n=>!constraints(s,planFor(n),t).length;
 if(fits(ltvCap))return ltvCap;
 let lo=0,hi=ltvCap;
 while(hi-lo>1){
  const mid=Math.floor((lo+hi)/2);
  if(fits(mid))lo=mid;else hi=mid;
 }
 check(!lo||fits(lo));
 return lo;
}
function financedScenario(s,code,rate,t,f,common,planFor){
 const plan=planFor(t.loan);
 const held=constraints(s,plan,t);
 const indicativeLoan=sizeAtOffer(s,t,common.ltvCap,planFor);
 const years=s.years.map((y,i)=>{
  const a=plan.annual[i]??{service:0,interest:0,principal:0,balance:0};
  const operatingCash=safe(y.flow-a.service);
  const saleEquity=i<s.years.length-1?0:s.sale>0?safe(s.sale-plan.settlement):null;
  return {date:y.date,noi:y.noi,capex:y.capex,...a,dscr:a.service?y.noi/a.service:null,
   operatingCash,saleEquity,distribution:saleEquity===null?null:safe(operatingCash+saleEquity)};
 });
 const minDscr=minimumDscr(years.map(y=>y.noi/100),years.map(y=>y.service/100));
 const result={code,rate,indicativeLoan,minDscr,monthly:plan.monthly,years,settlement:plan.settlement,
  balance:plan.balance,prepaymentFee:plan.charge,held,offerHolds:[],xirr:null,npv:null,limit:null};
 if(t.loan>common.valueCap)held.push('VALUE');
 if(t.loan>common.ltvCap)result.offerHolds.push('LTV');
 if(common.equity>t.budget)result.offerHolds.push('BUDGET');
 if(!s.sale)return result;
 const future=years.map(y=>({date:y.date,amount:y.distribution}));
 const date=f.assumptions.asOfDate;
 const pv=xnpv(t.target/10000,[{date,amount:0},...future]);
 result.npv=safe(Math.round(pv-common.equity));
 if(pv<common.equity)result.offerHolds.push('RETURN');
 const irr=solveDatedXirr({cashflows:[{date,amount:-common.equity/100},...future.map(y=>({...y,amount:y.amount/100}))]});
 result.xirr=irr.xirr;
 result.returnHolds=irr.blockers??[];
 if(!held.length){
  // Fees and the loan draw stay fixed. The admissible price interval has
  // an LTV floor and two upper bounds: cash budget and equity target.
  const limit=ceiling(Math.min(t.budget,pv)+common.netDraw,f.assumptions);
  if(!limit||limit.price<common.priceFloor)held.push('NO_RANGE');
  else result.limit={...limit,binding:pv<=t.budget?'RETURN':'BUDGET'};
 }
 return result;
}
function reviewFinancing(out,raw){
 const boundary={transactionAuthorized:false,loanApproved:false,valuationUpdated:false,externalSubmission:false};
 try{
  check(out?.status==='REVIEW'&&out.cash?.matched&&out.blockers.length===0&&out.forecast,'PROPERTY');
  const f=out.forecast,t=parseTerms(raw);
  check(t.loan<=f.offer,'loan');
  const fees=safe(t.fixedFee+fee(t.loan,t.origination));
  const netDraw=t.loan-fees;
  check(netDraw>0,'FEES');
  const equity=safe(f.initial-netDraw);check(equity>0,'loan');
  const cap=n=>safe(Number(BigInt(n)*BigInt(t.ltv)/10000n));
  const common={fees,netDraw,equity,valueCap:cap(t.value),ltvCap:cap(Math.min(t.value,f.offer)),
   priceFloor:Number((BigInt(t.loan)*10000n+BigInt(t.ltv)-1n)/BigInt(t.ltv)),
   ltv:t.loan/Math.min(t.value,f.offer),loanToValue:t.loan/t.value,offer:f.offer};
  check(Number.isSafeInteger(common.priceFloor),'ltv');
  if(common.priceFloor<=netDraw&&allIn(common.priceFloor,f.assumptions)<=netDraw)common.priceFloor++;
  const plans=new Map();
  const scenarios=[];
  for(const [source,code,shock] of [['BASE','BASE',0],['TENANT','TENANT',0],['VACANCY','VACANCY',0],
    ['EXIT','EXIT',0],['BASE','RATE',t.shock],['VACANCY','COMBINED',t.shock]]){
   const s=f.scenarios.find(x=>x.code===source),rate=t.rate+shock;
   const planFor=n=>{
    const k=rate+'-'+n;
    if(!plans.has(k))plans.set(k,debtPlan(n,rate,t,f.annual.length));
    return plans.get(k);
   };
   scenarios.push(financedScenario(s,code,rate,t,f,common,planFor));
  }
  const binding=scenarios.every(x=>x.limit)?scenarios.reduce((a,b)=>a.limit.price<=b.limit.price?a:b):null;
  return {...boundary,status:'REVIEW',identity:out.identity,terms:t,...common,scenarios,coverageYears:Math.min(t.years,f.annual.length),
   resilientPrice:binding?.limit.price??null,binding:binding?.code??null,dayBasis:f.dayBasis};
 }catch(error){
  return {...boundary,status:'HOLD',field:error.message};
 }
}
module.exports={reviewFinancing,parseTerms,fee,digits};
