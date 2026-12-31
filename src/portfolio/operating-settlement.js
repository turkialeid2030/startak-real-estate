'use strict';
const {key,dated}=require('../lifecycle/study-scope');
const {validProjectRef}=require('../lifecycle/price-value-cost');
const record=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const ref=x=>typeof x==='string'&&x.length<=160&&validProjectRef(x);
function check(ok){if(!ok)throw Error('SETTLEMENT');}
function minor(n){check(Number.isSafeInteger(n));return n;}
function add(a,b){return minor(minor(a)+minor(b));}

// Bind the private document register to the live lease, receipt and cost lines.
// Receipt numbers and bank references are different identifiers. One bank
// transfer may cover many receipts, and one receipt may span several transfers.
function checkFieldTrail(p,c,claim){
 const f=p.fieldTrail;
 check(record(f)&&f.propertyRef===p.propertyRef&&f.title===p.title&&
  f.areaSqm===p.areaSqm&&f.periodStart===p.periodStart&&f.asOf===p.asOf);
 for(const id of [f.rightsRef,f.parcelRef,f.planRef,f.reviewRef])claim(id);
 const hashes=new Set();
 function digest(v){
  check(typeof v==='string'&&/^[a-f0-9]{64}$/.test(v)&&!/^([a-f0-9])\1+$/.test(v)&&!hashes.has(v));
  hashes.add(v);
 }
 digest(f.statementSha256);digest(f.deedSha256);
 function match(rows,expected,id,compare){
  check(Array.isArray(rows)&&rows.length===expected.length);
  const pending=new Map(expected.map(e=>[e[id],e]));
  check(pending.size===expected.length);
  for(const row of rows){
   check(record(row)&&pending.has(row[id]));
   compare(row,pending.get(row[id]));
   pending.delete(row[id]);
  }
 }
 match(f.contracts,c.leases,'leaseId',(row,lease)=>{
  check(row.propertyRef===p.propertyRef&&row.title===p.title&&row.hash===lease.hash);
  claim(row.signedContractRef);
 });
 const byId=new Map(c.receipts.map(r=>[r.id,r]));
 const allocated=new Map();
 for(const entry of c.entries){
  if(entry.direction!=='CREDIT')continue;
  for(const part of entry.allocations??[entry]){
   const id=part.ledgerEventId,r=byId.get(id);
   check(r&&r.date===entry.date);
   allocated.set(id,add(allocated.get(id)??0,part.amountMinor));
  }
 }
 check(allocated.size>0);
 const numbers=new Set();
 match(f.receipts,[...allocated.keys()].map(id=>byId.get(id)),'id',(row,r)=>{
  check(row.sourceRef===r.sourceRef&&row.leaseId===r.leaseId&&row.date===r.date&&row.reference===r.reference&&
   row.amountMinor===r.amountMinor&&row.amountMinor===allocated.get(row.id));
  const number=key(row.reference);
  check(number&&!numbers.has(number));
  numbers.add(number);claim(row.sourceRef);digest(row.receiptSha256);
 });
 const operating=c.costs.filter(v=>v.kind==='OPERATING');
 match(f.expenses,operating,'ref',(row,cost)=>{
  check(row.leaseId===cost.leaseId&&row.amountMinor===cost.amountMinor&&
   dated(row.date)&&row.date>=p.periodStart&&row.date<=p.asOf);
  claim(row.invoiceLineRef);
 });
 if(!operating.length)claim(f.noExpenseRecordRef);
 return {receipts:allocated.size,expenseLines:operating.length};
}

// A reconciliation is never an instruction to move money or certify ownership.
// Rebuild receivables and cash from the live packet; ignore no unexplained plug.
function reconcileOperatingIncome(proof,snapshot,c){
 const s=proof?.settlement;
 if(!record(s))return {gap:'settlement'};
 let gap='settlement';
 try{
  check(s.basis==='ACCRUAL'&&s.periodStart===snapshot.start&&s.asOf===snapshot.asOf&&
   s.actualRef===snapshot.actualRef&&s.accountRef===snapshot.account&&s.statementRef===c.statementRef&&proof.bankRef===s.statementRef);
  const refs=new Set();
  function claim(id){
   check(ref(id)&&!refs.has(key(id)));
   refs.add(key(id));
  }
  for(const id of [proof.deedRef,proof.bankRef,proof.reviewRef,proof.costRef,s.actualRef,s.reviewRef])claim(id);
  claim(c.statementReviewer);
  check(Array.isArray(s.exceptions)&&s.exceptions.length===s.exceptionCount&&s.exceptions.length<=500);
  const seen=new Set();
  for(const issue of s.exceptions){
   check(record(issue)&&ref(issue.id)&&!seen.has(key(issue.id))&&issue.status==='RESOLVED'&&
    ['DUPLICATE_RECEIPT','SHARED_TRANSFER','OVERPAYMENT','OUTSIDE_TERM'].includes(issue.kind));
   seen.add(key(issue.id));claim(issue.sourceRef);claim(issue.resolutionRef);
  }
  gap='movementProof';
  const lines=proof.entries;
  check(Array.isArray(lines)&&lines.length===c.entries.length&&lines.length>0);
  const actual=new Map(c.entries.map(x=>[key(x.reference),x]));
  let net=0;
  for(const line of lines){
   check(record(line));
   const entry=actual.get(key(line.reference));
   check(entry&&entry.direction===line.direction&&entry.date===line.date&&entry.amountMinor===line.amountMinor);
   actual.delete(key(line.reference));
   if(entry.allocations){
    check(line.ledgerEventId==null&&Array.isArray(line.allocations)&&line.allocations.length===entry.allocations.length);
    const parts=new Map(entry.allocations.map(v=>[key(v.ledgerEventId),v.amountMinor]));
    for(const part of line.allocations){
     check(record(part)&&parts.get(key(part.ledgerEventId))===part.amountMinor&&parts.delete(key(part.ledgerEventId)));
    }
    check(!parts.size);claim(line.allocationRef);
   }else check(ref(entry.ledgerEventId)&&entry.ledgerEventId===line.ledgerEventId&&line.allocations===undefined);
   claim(line.evidenceRef);
   net=add(net,entry.direction==='CREDIT'?entry.amountMinor:-entry.amountMinor);
  }
  check(!actual.size&&net===snapshot.cash&&add(c.opening,net)===c.closing);
  gap='fieldTrail';
  const trail=proof.fieldTrail===undefined?null:checkFieldTrail(proof,c,claim);
  gap='revenueGap';
  const receivables=add(c.closingAR.outstandingMinor,-c.openingAR.outstandingMinor);
  const advances=add(c.closingAR.unallocatedMinor,-c.openingAR.unallocatedMinor);
  const billed=add(add(net,receivables),-advances);
  let rent=billed,revenueChange=0;
  check(Array.isArray(s.adjustments)&&s.adjustments.length<=500);
  for(const a of s.adjustments){
   check(record(a)&&dated(a.date)&&a.date>=snapshot.start&&a.date<=snapshot.asOf&&minor(a.amountMinor)>0);
   claim(a.sourceRef);
   switch(a.kind){
    case 'TAX':case 'DEPOSIT':case 'DEFERRED':rent=add(rent,-a.amountMinor);break;
    case 'EARNED_UNBILLED':case 'RELEASED':rent=add(rent,a.amountMinor);break;
    case 'OTHER_OPERATING':revenueChange=add(revenueChange,a.amountMinor);break;
    case 'CONCESSION':revenueChange=add(revenueChange,-a.amountMinor);break;
    default:check(false);
   }
  }
  const revenue=add(rent,revenueChange);
  check(rent===c.periodRent&&revenue===c.periodRevenue);
  gap='expenseGap';
  const noi=add(revenue,-c.operating);
  check(c.expensesAgree&&noi===snapshot.actual);
  return {net,receivables,advances,billed,rent,revenue,operating:c.operating,noi,
   movements:lines.length,...(trail?{trail}:{}),independentlyVerified:false,postingAuthorized:false};
 }catch{return {gap};}
}
module.exports={reconcileOperatingIncome};
