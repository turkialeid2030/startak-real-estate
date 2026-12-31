'use strict';

const {accrued}=require('../income/lease-terms');
const {dated}=require('../lifecycle/study-scope');
const DAY=86400000;
function check(ok){if(!ok)throw Error('INCOME_CUTOFF');}
function plus(a,b){
 check(Number.isSafeInteger(a)&&Number.isSafeInteger(b)&&Number.isSafeInteger(a+b));
 return a+b;
}

// Half-open ranges and the same cumulative rounding used by the lease engine.
// The input segments come from the reviewed lease, never from the proof file.
function earned(segments,start,end){
 if(start>=end)return 0;
 let through=start,total=0;
 for(const s of segments){
  const left=Math.max(start,Date.parse(s.start)),right=Math.min(end,Date.parse(s.through)+DAY);
  if(right<=left)continue;
  check(left===through);
  if(s.exemption==null)total=plus(total,accrued(s.annualMinor,left,right));
  through=right;
 }
 check(through===end);
 return total;
}

// A release and a new deferral may be identical. Require both movements,
// even when the change in the total deferred balance is zero.
function reconcileCutoffs(p,c,claim){
 const b=p.fieldTrail.cutoffs;
 check(b&&b.periodStart===p.periodStart&&b.asOf===p.asOf&&b.propertyRef===p.propertyRef&&
  b.accountRef===p.settlement.accountRef&&Array.isArray(b.leases)&&b.leases.length===c.terms.length);
 claim(b.openingRef);claim(b.closingRef);claim(b.reviewRef);
 const start=Date.parse(p.periodStart),end=Date.parse(p.asOf)+DAY;
 const entries=new Map(c.terms.map(t=>[t.leaseId,{term:t,opening:0,closing:0,change:0}]));
 const pending=new Map();
 const splits=new Map();
 const rows=b.periodSplits===undefined?[]:b.periodSplits;
 check(Array.isArray(rows)&&rows.length<=c.charges.length);
 for(const row of rows){
  check(!splits.has(row.chargeId));
  splits.set(row.chargeId,row);
 }
 const total={openingDeferred:0,released:0,deferred:0,closingDeferred:0};
 function requireMovement(kind,charge,n,from,to){
  if(!n)return;
  const k=JSON.stringify([kind,charge.id]);
  check(!pending.has(k));
  pending.set(k,{leaseId:charge.leaseId,amount:n,posted:0,from,to});
 }
 for(const charge of c.charges){
  const from=Date.parse(charge.periodStart),to=Date.parse(charge.periodEndExclusive);
  if(to<=start||charge.date>=p.periodStart&&to<=end)continue;
  const e=entries.get(charge.leaseId),terms=e.term.segments;
  // A credit affecting a cross-period charge needs a separate attribution.
  check(!charge.creditedMinor&&earned(terms,from,to)===charge.amountMinor);
  const opening=charge.date<p.periodStart?earned(terms,Math.max(start,from),to):0;
  const closing=earned(terms,Math.max(end,from),to);
  e.opening=plus(e.opening,opening);e.closing=plus(e.closing,closing);
  const release=charge.date<p.periodStart?opening-closing:0;
  const deferral=charge.date>=p.periodStart?closing:0;
  // Independently compare the journal attribution to the calendar, before
  // netting equal carry-ins and carry-outs. End dates are exclusive.
  const split=splits.get(charge.id);
  const prior=earned(terms,from,Math.min(to,start));
  const current=earned(terms,Math.max(from,start),Math.min(end,to));
  check(split&&splits.delete(charge.id)&&split.leaseId===charge.leaseId&&split.contractHash===e.term.hash&&
   split.priorMinor===prior&&split.periodMinor===current&&split.futureMinor===closing&&
   plus(plus(prior,current),closing)===charge.amountMinor);
  claim(split.journalLineRef);
  if(prior)claim(split.priorRecognitionRef);
  requireMovement('RELEASED',charge,release,Math.max(from,start),Math.min(end,to));
  requireMovement('DEFERRED',charge,deferral,Date.parse(charge.date));
  total.released=plus(total.released,release);total.deferred=plus(total.deferred,deferral);
 }
 for(const a of [...p.settlement.adjustments].sort((x,y)=>Date.parse(x.date)-Date.parse(y.date))){
  if(a.kind==='OTHER_OPERATING'||a.kind==='CONCESSION')continue;
  const e=entries.get(a.leaseId);check(e);
  if(a.kind==='RELEASED'||a.kind==='DEFERRED'){
   const k=JSON.stringify([a.kind,a.chargeId]),due=pending.get(k);
   check(due&&due.leaseId===a.leaseId&&a.amountMinor>0&&dated(a.date)&&a.date<=p.asOf&&a.date>=p.periodStart);
   const posting=Date.parse(a.date);
   check(posting>=due.from);
   due.posted=plus(due.posted,a.amountMinor);
   // A series of monthly releases cannot get ahead of service delivered.
   const limit=a.kind==='RELEASED'
    ?earned(e.term.segments,due.from,Math.min(due.to,posting+DAY)):due.amount;
   check(due.posted<=limit);
   if(due.posted===due.amount)pending.delete(k);
  }
  const sign=a.kind==='RELEASED'||a.kind==='EARNED_UNBILLED'?1:-1;
  e.change=plus(e.change,sign*a.amountMinor);
 }
 check(!pending.size&&!splits.size);
 function compare(value,ledger,deferred){
  check(value&&value.outstandingMinor===ledger.outstandingMinor&&
   value.unallocatedMinor===ledger.unallocatedMinor&&value.deferredMinor===deferred);
 }
 for(const row of b.leases){
  const e=entries.get(row.leaseId);check(e&&row.contractHash===e.term.hash);
  entries.delete(row.leaseId);claim(row.sourceRef);
  const {opening,closing,cash,rent}=e.term;
  compare(row.opening,opening,e.opening);compare(row.closing,closing,e.closing);
  const ar=plus(closing.outstandingMinor,-opening.outstandingMinor);
  const advance=plus(closing.unallocatedMinor,-opening.unallocatedMinor);
  const billed=plus(plus(cash,ar),-advance);
  check(plus(billed,e.change)===rent);
  total.openingDeferred=plus(total.openingDeferred,e.opening);
  total.closingDeferred=plus(total.closingDeferred,e.closing);
 }
 check(!entries.size&&plus(plus(total.openingDeferred,-total.released),total.deferred)===total.closingDeferred);
 return total;
}
module.exports={reconcileCutoffs};
