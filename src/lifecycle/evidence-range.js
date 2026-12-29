'use strict';
const {reconcileValuationMethods}=require('../market/value-reconciliation-audit');
const {money,npvScaled}=require('../engines/financial/precision');
const {stress}=require('./valuation-controls');
const {confidence}=require('../reporting/indicator-quality');
const {ref,key}=require('./study-scope');
const positive=n=>Number.isFinite(n)&&n>0&&n<=1e12;
const confirmed=v=>ref(v)&&!['n/a','غير متاح','بدون'].includes(key(v));

// The spread is a diagnostic envelope, never a confidence interval or point estimate.
function rangeReview(x,m){
 const raw=x.market||{},b=x.recordBasis,active=raw.compareIncome===true;
 const sales=positive(m.datedIndication)&&m.sensitivity&&m.supported>=5&&!m.issues.includes('wide');
 const report=positive(m.value)&&!m.audit.issues.length&&!m.issues.includes('same');
 const contract=positive(b?.contract)&&b.date===x.asOf;
 const actual=contract&&!!b.observed;
 const source=confirmed(raw.capRef)&&raw.capDate===x.asOf;
 const refs=[raw.value?.source,raw.price?.source,...(Array.isArray(raw.sales)?raw.sales.map(v=>v?.source):[])];
 const independent=source&&!refs.some(v=>key(v)===key(raw.capRef));
 const income=active&&independent&&contract&&positive(b.noi)&&positive(b.cap)&&b.cap<=100;
 const result=reconcileValuationMethods({
  marketValueSar:sales?m.datedIndication:null,
  annualNoiSar:income?b.noi:null,capitalizationRatePct:income?b.cap:null
 });
 const capValue=result.methodsSar.income??null;
 const risks=[];
 const gaps=actual?{income:money(b.income-b.observed.current),expenses:money(b.observed.expenses-b.expenses),
  unpaid:money(b.observed.due-b.observed.current)}:null;
 if(gaps?.income>0)risks.push('highIncome');
 if(gaps?.expenses>0)risks.push('lowExpense');
 if(gaps?.unpaid>0)risks.push('unpaid');
 if(b?.expiring)risks.push('expiry');
 if(active&&source&&!independent)risks.push('shared');
 const holds=[];
 const operationalRisk=risks.some(v=>['highIncome','lowExpense','unpaid','expiry'].includes(v));
 const priority=[];
 if(active){
  const stableSales=sales&&m.sensitivity.high>0&&(m.sensitivity.high-m.sensitivity.low)/m.sensitivity.high<.1;
  const supportedIncome=positive(capValue)&&actual&&!operationalRisk;
  if(stableSales)priority.push('sales');
  if(supportedIncome)priority.push('income');
  if(sales&&!stableSales)priority.push('sales');
  if(report)priority.push('appraisal');
  if(positive(capValue)&&!supportedIncome)priority.push('income');
 }
 let bounds=null,gapPct=null;
 if(active){
  if(!positive(x.area)||b?.area!==x.area)holds.push('area');
  if(report&&raw.sales?.some?.(s=>key(s?.source)===key(raw.value.source)))holds.push('shared');
  if(!sales||!positive(capValue)||!positive(m.sensitivity?.low)||!positive(m.sensitivity?.high))holds.push('needPair');
  if(raw.value&&!report)holds.push('reportHold');
  if(!actual)holds.push('needActual');
  if(!confirmed(raw.independenceRef)||[raw.capRef,...refs].some(v=>key(v)===key(raw.independenceRef)))holds.push('needScope');
  if(sales&&positive(capValue)){
   const low=Math.min(m.sensitivity.low,capValue,...(report?[m.value]:[]));
   const high=Math.max(m.sensitivity.high,capValue,...(report?[m.value]:[]));
   gapPct=100*(high-low)/high;
   if(result.status==='RECONCILIATION_HOLD'||gapPct>=20)holds.push('dispersion');
   else if(gapPct>=10)risks.push('spread');
   if(!holds.length)bounds={low,high};
  }
 }
 // Equal method weights are a transparent scenario, not calibrated
 // probabilities. The attached report only bounds the scenario.
 const scenarios=bounds?{conservative:bounds.low,central:money((m.datedIndication+capValue)/2),
  optimistic:bounds.high,salesWeight:.5,incomeWeight:.5}:null;
 return {active,holds,risks,gaps,bounds,scenarios,gapPct,capValue,cap:income?b.cap:null,
  capRef:active&&source?raw.capRef:null,capDate:active&&source?raw.capDate:null,
  independenceRef:active&&confirmed(raw.independenceRef)?raw.independenceRef:null,
  priority,
  methodGapPct:result.differences[0]?.gapPctOfHigher??null,
  evidence:{sales:sales?'dated':'absent',income:!positive(capValue)?'absent':actual?'observed':'planned',
   appraisal:report?'matched':'absent',contract:contract?'matched':'absent',collection:actual?'observed':'absent',
   expenses:actual?'observed':contract?'planned':'absent',cap:active&&independent?'dated':'absent'},
  finalValue:null,sourceAuthenticated:false,transactionAuthorized:false};
}

// Price is paid at month zero. Hold all later receipts fixed across
// purchase prices and re-discount the ledger for each annual hurdle.
function atHurdle(x,p,r,review,rate,risk){
 const {fees,safety}=x.market;
 let npv=r.npv;
 if(r.cash){
  if(rate!==x.discount)npv=Number(npvScaled(Math.expm1(Math.log1p(rate/100)/12),r.cash,10))/1e10;
  // A rounded positive NPV may hide a fractional shortfall at the boundary.
  risk=stress({...x,discount:rate},p,{...r,npv},v=>v);
 }
 const worst=Math.min(npv,risk.lowerExit,risk.combined??npv);
 const net=r.initial+worst-fees;
 const budget=net*(1-safety/100);
 const limits={stress:budget,lower:review.bounds.low,owner:r.negotiation*x.area};
 const max=Math.min(...Object.values(limits));
 const down=v=>Math.floor(v*100/x.area)/100;
 let unit=down(max);
 // Rounding the total to halalas must not consume more than the budget.
 if(unit>0&&money(unit*x.area)>max+1e-7)unit=money(unit-.01);
 if(!positive(unit)||money(unit*x.area)<=0)unit=null;
 const total=unit===null?null:money(unit*x.area);
 return {rate,unit,total,baseAfterFees:money(npv-fees),stressLoss:money(npv-worst),
  stressedAfterFees:money(worst-fees),beforeSafety:money(net),stressedBudget:money(budget),
  atLimitNpv:total===null?null:money(net-total),
  binding:unit===null?[]:Object.keys(limits).filter(k=>down(limits[k])===down(max))};
}

// A fixed entry fee is additional to works/reserve. Apply the safety haircut
// to the stressed acquisition budget once. Round the per-area limit down.
function ceiling(x,p,r,risk,review){
 if(!review?.active)return null;
 const {fees,safety}=x.market,holds=[...review.holds],warnings=[...review.risks];
 if(!Number.isFinite(fees)||fees<0||fees>1e12||money(fees)!==fees)holds.push('fees');
 if(!Number.isFinite(safety)||safety<0||safety>=100||!positive(r.negotiation))holds.push('limits');
 if(risk.issues.some(v=>['termMissing','renewAssumed','renewMissing'].includes(v)))holds.push('lease');
 if(!ref(p.legalRef)||!ref(p.physicalRef)||key(p.legalRef)===key(p.physicalRef))holds.push('scope');
 if(['access','services','zoning'].some(k=>x.market[k+'State']==='restricted'))holds.push('site');
 if(['lease','unit'].includes(p.method)&&confidence(x,{}).leaseHold)holds.push('rentEvidence');
 if(!positive(x.area)||!Number.isFinite(x.discount)||x.discount<0||x.discount>100)holds.push('scope');
 if(risk.exitShare>=50)warnings.push('exitHeavy');
 if(p.method!=='sale'&&p.occupancy===100)warnings.push('full');
 if(p.reserve===0)warnings.push('reserve');
 if(p.method!=='sale'&&p.expenses===0)warnings.push('costs');
 if(review.risks.some(v=>['highIncome','lowExpense','unpaid','expiry'].includes(v)))holds.push('operating');
 const worst=Math.min(r.npv,risk.lowerExit,risk.combined??r.npv);
 const out={holds,warnings,safetyPct:Number.isFinite(safety)?safety:null,owner:r.negotiation,worst:money(worst),fees:holds.includes('fees')?null:fees,
  unit:null,total:null,binding:[],transactionAuthorized:false};
 if(holds.length||!review.bounds)return out;
 const target=atHurdle(x,p,r,review,x.discount,risk);
 out.target=target;
 out.sensitivity=r.cash?[x.discount-1,x.discount,x.discount+1].filter(rate=>rate>=0&&rate<=100)
  .map(rate=>rate===x.discount?target:atHurdle(x,p,r,review,rate,risk)):[target];
 out.aboveRange=money(Math.max(0,r.initial-review.bounds.high));
 if(target.unit===null){holds.push('noBudget');return out;}
 out.stressedBudget=target.stressedBudget;
 out.unit=target.unit;out.total=target.total;out.binding=target.binding;
 out.requiredReduction=money(Math.max(0,r.initial-out.total));
 if(r.price>out.unit)holds.push('aboveLimit');
 return out;
}
module.exports={rangeReview,ceiling};
