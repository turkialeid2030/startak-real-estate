'use strict';
const {evaluateEfficiency}=require('../engines/financial/asset-efficiency-review');
const {strictCalendarDateMs}=require('../validation/strict-calendar-instant');
const {roundDiv}=require('../engines/financial/precision');
const {normalized}=require('./lease-period-review');
const {digits}=require('./acquisition-financing');
const {reviewStrategies}=require('./asset-strategies');
const DAY=86400000;
function check(ok,key){if(!ok)throw Error(key);}
function value(s,key){
 const n=digits(s??'');
 check(/^\d{1,11}(\.\d{1,2})?$/.test(n),key);
 const [i,d='']=n.split('.');
 return Number(i+d.padEnd(2,'0'));
}
function reference(s,key){
 check(typeof s==='string'&&s.trim().length>0&&s.length<=160,key);
 return s.trim();
}
function dated(s,from,to,key){
 check(typeof s==='string'&&s.length===10&&Number.isFinite(strictCalendarDateMs(s))&&s>=from&&s<=to,key);
 return s;
}
function periodRow(raw,group,scope){
 const actual=group==='actual';
 const ref=reference(raw?.ref,group);
 const date=dated(raw.date,actual?scope.periodEnd:'0001-01-01',actual?scope.asOfDate:scope.periodStart,group);
 const entry={ref,date};
 for(const k of ['revenue','expenses','maintenance','occupancy'])entry[k]=value(raw[k],group);
 check(entry.occupancy<=10000&&entry.maintenance<=entry.expenses,group);
 entry.noi=entry.revenue-entry.expenses;
 return entry;
}
function compare(scope,actual,plan){
 check(normalized(actual.ref)!==normalized(plan.ref),'SOURCE');
 const data={...scope,sourceRef:actual.ref,reviewedAt:actual.date};
 const result=evaluateEfficiency({...scope,groups:{
  financial:{...data,budget:{...scope,sourceRef:plan.ref,approvedAt:plan.date},values:{
   effectiveRevenueSar:actual.revenue/100,operatingExpensesSar:actual.expenses/100,
   budgetRevenueSar:plan.revenue/100,budgetOperatingExpensesSar:plan.expenses/100}},
  operational:{...data,values:{maintenanceExpenseSar:actual.maintenance/100}}
 }},scope);
 check(result.coverage?.available>0,'EFFICIENCY');
 const delta=id=>Math.round(result.metrics.find(m=>m.id===id).value*100);
 const revenue=delta('revenueVariance'),expenses=delta('expenseVariance');
 check(revenue===actual.revenue-plan.revenue&&expenses===actual.expenses-plan.expenses,'EFFICIENCY');
 // Area-day occupancy, constant capacity. Do not infer a rent level at zero occupancy.
 let occupancy=null,mix=null;
 if(plan.occupancy>0){
  const scaled=Number(roundDiv(BigInt(plan.revenue)*BigInt(actual.occupancy),BigInt(plan.occupancy)));
  if(Number.isSafeInteger(scaled)){
   occupancy=scaled-plan.revenue;mix=actual.revenue-scaled;
  }
 }
 const maintenance=actual.maintenance-plan.maintenance;
 return {plan,variance:revenue-expenses,revenue,expenses,occupancy,mix,maintenance,other:expenses-maintenance,
  lineage:result.lineage,engine:result.version};
}
function opportunity(out,rows){
 if(!out.forecast)return null;
 const market=out.forecast.assumptions.years[0];
 const potential=units=>Number(roundDiv(BigInt(market.marketRentPerSqmMinor)*BigInt(units),1000000n));
 const lines=out.lines.filter(l=>l.leaseId);
 const index=new Map(rows.map(r=>[r.leaseId,r]));
 const renewals=lines.map(l=>{
  const row=index.get(l.leaseId);
  check(row?.leaseEvidenceHashSha256===l.leaseEvidenceHashSha256,'PROPERTY');
  const days=(Date.parse(row.expiry)-Date.parse(out.identity.asOfDate))/DAY;
  const potentialRent=potential(l.units),rent=Math.round(row.annualRent*100);
  return {leaseId:l.leaseId,expiry:row.expiry,days,annualRent:rent,potentialRent,gap:potentialRent-rent};
 }).sort((a,b)=>a.days-b.days);
 const vacant=out.lines.find(l=>l.leaseId===null);
 return {renewals,availableSqm:out.vacancyArea,vacantPotential:potential(vacant.units),
  rentPerSqm:market.marketRentPerSqmMinor,source:market.sourceRef,adopted:false};
}
function reviewAsset(out,rows,raw){
 const report={status:'HOLD',blockers:[],warnings:[],comparisons:{},sourceIndependentlyVerified:false,
  spendingAuthorized:false,valuationChanged:false,transactionAuthorized:false,productionAuthorized:false};
 try{
  check(out?.status==='REVIEW'&&out.identity&&out.period,'PROPERTY');
  const {caseId,propertyRef,asOfDate}=out.identity;
  const scope={caseId,propertyRef,asOfDate,periodStart:out.period.periodStart,periodEnd:asOfDate,
   marketScopeRef:reference(raw.market,'SCOPE'),measurementBasisRef:reference(raw.basis,'SCOPE')};
  const actual=periodRow(raw.actual,'actual',scope);
  const warn=(code,source,group='actual')=>report.warnings.push({code,source,group});
  Object.assign(report,{status:'REVIEW',scope,actual,identity:out.identity,
   cash:out.cash?.matched?out.cash.cash:null,overdue:out.cash?.overdue??null,
   receiptsGap:out.cash?.matched?out.cash.cash-actual.revenue:null,
   rentGap:out.rents==null?null:actual.revenue-out.rents,
   expenseGap:out.costs?actual.expenses-out.costs.operating:null});
  if(actual.noi<=0)warn('LOSS',actual.ref);
  if(!out.cash?.matched)warn('UNMATCHED',out.sourceRef);
  if(report.overdue>0)warn('ARREARS',out.sourceRef);
  if(report.expenseGap||report.rentGap)warn('RECONCILE',out.sourceRef);
  for(const key of ['budget','study']){
   try{
    const plan=periodRow(raw[key],key,scope);
    if(key==='study'&&report.comparisons.budget)check(normalized(plan.ref)!==normalized(report.comparisons.budget.plan.ref),'SOURCE');
    const c=compare(scope,actual,plan);report.comparisons[key]=c;
    if(c.revenue<0)warn('REVENUE',plan.ref,key);
    if(actual.occupancy<plan.occupancy)warn('OCCUPANCY',plan.ref,key);
    if(c.maintenance>0)warn('MAINTENANCE',plan.ref,key);
    if(c.other>0)warn('OTHER',plan.ref,key);
   }catch{report.blockers.push(key);}
  }
  if(out.forecast){
   try{
    report.opportunity=opportunity(out,rows);
    if(report.opportunity.renewals.some(l=>l.days<=180))warn('EXPIRY',report.opportunity.source,'market');
    if(report.opportunity.availableSqm>0)warn('SPACE',report.opportunity.source,'market');
   }catch{report.blockers.push('market');}
   if(raw.strategy)report.strategies=reviewStrategies(out,raw.strategy,{check,value,reference});
  }else report.blockers.push('forecast');
 }catch(e){report.blockers.push(e.message);}
 return report;
}
module.exports={reviewAsset};
