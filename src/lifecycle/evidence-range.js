'use strict';
const {reconcileValuationMethods}=require('../market/value-reconciliation-audit');
const {money}=require('../engines/financial/precision');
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
 return {active,holds,risks,gaps,bounds,gapPct,capValue,cap:income?b.cap:null,
  capRef:active&&source?raw.capRef:null,capDate:active&&source?raw.capDate:null,
  independenceRef:active&&confirmed(raw.independenceRef)?raw.independenceRef:null,
  priority,
  methodGapPct:result.differences[0]?.gapPctOfHigher??null,
  evidence:{sales:sales?'dated':'absent',income:!positive(capValue)?'absent':actual?'observed':'planned',
   appraisal:report?'matched':'absent',contract:contract?'matched':'absent',collection:actual?'observed':'absent',
   expenses:actual?'observed':contract?'planned':'absent',cap:active&&independent?'dated':'absent'},
  finalValue:null,sourceAuthenticated:false,transactionAuthorized:false};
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
 if(risk.exitShare>=50)warnings.push('exitHeavy');
 if(p.method!=='sale'&&p.occupancy===100)warnings.push('full');
 if(p.reserve===0)warnings.push('reserve');
 if(p.method!=='sale'&&p.expenses===0)warnings.push('costs');
 if(review.risks.some(v=>['highIncome','lowExpense','unpaid','expiry'].includes(v)))holds.push('operating');
 const worst=Math.min(r.npv,risk.lowerExit,risk.combined??r.npv);
 const out={holds,warnings,safetyPct:Number.isFinite(safety)?safety:null,owner:r.negotiation,worst:money(worst),fees:holds.includes('fees')?null:fees,
  unit:null,total:null,binding:[],transactionAuthorized:false};
 if(holds.length||!review.bounds)return out;
 const budget=(r.initial+worst-fees)*(1-safety/100);
 if(budget<=0){holds.push('noBudget');return out;}
 const limits={stress:budget/x.area,lower:review.bounds.low/x.area,owner:r.negotiation};
 out.stressedBudget=money(budget);
 const unit=Math.floor(Math.min(...Object.values(limits))*100)/100;
 if(unit<.01||!positive(unit)||money(unit*x.area)<=0){holds.push('noBudget');return out;}
 out.unit=unit;out.total=money(unit*x.area);
 out.binding=Object.keys(limits).filter(k=>Math.floor(limits[k]*100)/100===unit);
 if(r.price>unit)holds.push('aboveLimit');
 return out;
}
module.exports={rangeReview,ceiling};
