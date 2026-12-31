'use strict';
const {key,dated}=require('../lifecycle/study-scope');
const {validProjectRef}=require('../lifecycle/price-value-cost');
const {replayReceivablesLedger}=require('../residential-income-acquisition/receivables-ledger');
const check=ok=>{if(!ok)throw Error('COLLECTION_REPORT');};
const minor=v=>{check(Number.isSafeInteger(v));return v;};
const add=(x,y)=>minor(minor(x)+minor(y));
const total=(rows,field)=>rows.reduce((v,r)=>add(v,r[field]),0);
const ref=v=>typeof v==='string'&&v.length<=160&&validProjectRef(v);

// Replay the canonical events in their original order. Later allocations,
// refunds and reversals must not rewrite an earlier month-end report.
function collectionReader(c,events){
 const {caseId,leases}=c;
 return end=>{
  const input={schemaVersion:1,caseId,events:events.filter(e=>e.date<=end)};
  return replayReceivablesLedger(input,{caseId,leases,asOfDate:end}).summary;
 };
}
function figures(ledger,leaseId,start,month,end,annual){
 const own=r=>r.leaseId===leaseId;
 const charges=ledger.chargeRows.filter(own);
 const due=charges.filter(r=>r.dueDate>=start&&r.dueDate<=end);
 const cash=from=>add(total(ledger.receiptRows.filter(r=>own(r)&&r.date>=from),'amountMinor'),
  -total(ledger.refundRows.filter(r=>own(r)&&r.date>=from),'amountMinor'));
 const cumulative=cash(start);
 return {
  annual,due:total(due,'netChargedMinor'),monthly:cash(month),cumulative,
  latestDue:due.reduce((v,r)=>!v||r.dueDate>v?r.dueDate:v,null),
  // A receipt is not a settlement until allocated to the relevant charge.
  remaining:total(due,'outstandingMinor'),
  overdue:total(due.filter(r=>r.dueDate<end),'outstandingMinor'),
  prior:total(charges.filter(r=>r.dueDate<start),'outstandingMinor'),
  annualRemainder:Math.max(0,add(annual,-cumulative))
 };
}
function reviewReports(reports,snapshot,controls){
 const results=[],sources=new Set(),periods=new Set(),cache=new Map();
 const held=()=>({held:true,rows:[],invalid:true});
 if(!Array.isArray(reports)||!reports.length||reports.length>120)return held();
 try{
  for(const r of reports){
   const errors=[];
   const test=(ok,name)=>{if(!ok)errors.push(name);};
   check(r&&ref(r.sourceRef)&&ref(r.leaseId)&&r.currency==='SAR'&&
    r.propertyRef===snapshot.property&&r.periodStart===snapshot.start&&
    [r.monthStart,r.monthEnd,r.dataThrough,r.generatedOn].every(dated));
   check(r.monthStart.endsWith('-01')&&r.monthStart>=snapshot.start&&r.monthEnd<=snapshot.asOf&&
    r.monthEnd.slice(0,7)===r.monthStart.slice(0,7)&&new Date(Date.parse(r.monthEnd)+86400000).getUTCDate()===1);
   check(['FIXED','DYNAMIC'].includes(r.dateBasis)&&['ANNUAL','DUE'].includes(r.balanceBasis));
   check(r.latestDueDate===null||dated(r.latestDueDate));
   for(const field of ['annualMinor','dueMinor','monthlyMinor','cumulativeMinor','remainingMinor'])minor(r[field]);
   check(r.annualMinor>0&&r.dueMinor>=0&&r.remainingMinor>=0);
   const term=controls.terms.find(t=>t.leaseId===r.leaseId);
   check(term&&term.hash===r.contractHash&&term.start<=r.monthStart&&term.expiry>=r.monthEnd);
   const annual=snapshot.leases.find(l=>l.hash===term.hash)?.rent;
   check(minor(annual)>0);
   const period=JSON.stringify([key(r.leaseId),r.monthEnd]);
   check(!periods.has(period)&&!sources.has(key(r.sourceRef)));
   periods.add(period);sources.add(key(r.sourceRef));
   test(r.dateBasis==='FIXED'&&r.dataThrough===r.monthEnd&&r.generatedOn>=r.monthEnd&&r.generatedOn<=snapshot.asOf,'cutoff');
   if(!cache.has(r.monthEnd))cache.set(r.monthEnd,controls.collectionAt(r.monthEnd));
   const ledger=cache.get(r.monthEnd);
   test(ledger.chargeRows.some(q=>q.leaseId===term.leaseId&&q.periodStart<=r.monthEnd&&
    q.periodEndExclusive>r.monthStart),'coverage');
   const f=figures(ledger,term.leaseId,r.periodStart,r.monthStart,r.monthEnd,annual);
   test(r.latestDueDate===f.latestDue,'dueDate');
   test(r.annualMinor===annual,'annual');
   test(r.dueMinor===f.due,'due');
   test(r.monthlyMinor===f.monthly,'monthly');
   test(r.cumulativeMinor===f.cumulative,'cumulative');
   test(r.remainingMinor===(r.balanceBasis==='DUE'?f.remaining:f.annualRemainder),'balance');
   results.push({slot:results.length+1,errors,annualBasis:r.balanceBasis==='ANNUAL',
    ...f,month:r.monthEnd.slice(0,7)});
  }
  return {rows:results,held:results.some(r=>r.errors.length>0),invalid:false};
 }catch{return held();}
}
module.exports={collectionReader,reviewReports};
