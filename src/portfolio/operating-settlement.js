'use strict';
const {reconcileExpenses}=require('./expense-basis');
const {reconcileComponents}=require('./bank-components');
const {reconcileCutoffs}=require('./income-cutoffs');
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

// A sealed copy is not proof that the lease is still effective. Cover every
// ledger lease exactly once, and require a disposition for superseded copies.
function checkRegister(p,c,claim){
 const f=p.fieldTrail,r=f.register;
 check(record(r)&&r.propertyRef===p.propertyRef&&r.title===p.title&&r.asOf===p.asOf&&
  r.deedSha256===f.deedSha256&&r.parcelRef===f.parcelRef&&r.planRef===f.planRef&&
  r.rightsRef===f.rightsRef&&r.areaSqm===p.areaSqm&&r.rightToLease===true);
 claim(r.extractRef);claim(r.reviewRef);
 check(Array.isArray(r.contracts)&&r.contracts.length===r.recordCount&&r.recordCount<=500);
 const pending=new Map(c.terms.map(t=>[t.leaseId,t]));
 const ids=new Set(),units=new Set(),active=new Map();
 for(const row of r.contracts){
  check(record(row)&&ref(row.leaseId)&&!ids.has(key(row.leaseId))&&row.title===p.title&&
   dated(row.start)&&dated(row.expiry)&&row.start<=row.expiry);
  ids.add(key(row.leaseId));claim(row.statusRef);
  if(row.status==='NOT_EFFECTIVE'){
   check(!pending.has(row.leaseId)&&dated(row.disposedOn)&&row.disposedOn<=p.asOf);
   claim(row.dispositionRef);
   continue;
  }
  if(row.status==='ENDED'){
   check(!pending.has(row.leaseId)&&dated(row.endedOn)&&row.endedOn>=row.start&&
    row.endedOn<=row.expiry&&row.endedOn<p.periodStart);
   claim(row.dispositionRef);
   continue;
  }
  const term=pending.get(row.leaseId);
  check(row.status==='ACTIVE'&&term&&term.unitRef===row.unitRef&&ref(row.unitRef)&&!units.has(key(row.unitRef))&&
   term.start===row.start&&term.expiry===row.expiry&&row.start<=p.periodStart&&row.expiry>=p.asOf&&
   row.hash===term.hash&&dated(row.sealedOn)&&row.sealedOn<=p.asOf);
  units.add(key(row.unitRef));active.set(row.leaseId,row);
  pending.delete(row.leaseId);
 }
 check(!pending.size&&active.size>0);
 for(const receipt of f.receipts){
  const lease=active.get(receipt.leaseId);
  check(lease&&lease.start<=receipt.date&&receipt.date<=lease.expiry);
 }
 return {records:ids.size,active:active.size};
}

// Only compare schedule rows to the immutable charge and allocation records.
// A service credit can be negative. Neither tax nor services are rental income.
function checkSchedule(p,c,claim){
 const f=p.fieldTrail,rows=f.schedule;
 const active=new Map(f.register.contracts.filter(x=>x.status==='ACTIVE').map(x=>[x.leaseId,x]));
 const receipts=new Map(f.receipts.map(r=>[r.id,r.amountMinor]));
 const allocations=new Map(c.allocations.filter(x=>receipts.has(x.receiptId)).map(x=>[x.id,x]));
 const referenced=new Set([...allocations.values()].map(a=>a.chargeId));
 const pending=new Map(c.charges.filter(x=>referenced.has(x.id)||x.date>=p.periodStart||
  x.periodEndExclusive>p.periodStart).map(x=>[x.id,x]));
 check(Array.isArray(rows)&&rows.length>0&&rows.length===pending.size);
 const positions=new Set();
 for(const row of rows){
  const charge=pending.get(row.chargeId),lease=active.get(row.leaseId);
  check(charge&&lease&&row.leaseId===charge.leaseId&&row.contractHash===lease.hash&&
   row.dueDate===charge.dueDate&&row.periodStart===charge.periodStart&&row.periodEndExclusive===charge.periodEndExclusive&&
   row.reference===charge.reference&&minor(row.page)>0&&minor(row.installment)>0);
  const position=JSON.stringify([lease.leaseId,row.installment]);
  check(!positions.has(position));positions.add(position);pending.delete(row.chargeId);
  claim(row.sourceRef);
  check(minor(row.rentMinor)===charge.amountMinor&&minor(row.taxMinor)>=0&&
   add(add(row.rentMinor,row.taxMinor),row.serviceMinor)===minor(row.grossMinor)&&row.grossMinor>0);
  check(Array.isArray(row.parts)&&row.parts.length<=allocations.size);
  let paid=0,tax=0,service=0;
  for(const part of row.parts){
   const a=allocations.get(part.allocationId);
   check(a&&a.chargeId===row.chargeId&&a.receiptId===part.receiptId&&a.amountMinor===part.rentMinor);
   allocations.delete(part.allocationId);
   check(minor(part.taxMinor)>=0&&minor(part.serviceMinor)===Math.sign(row.serviceMinor)*Math.abs(part.serviceMinor));
   paid=add(paid,a.amountMinor);tax=add(tax,part.taxMinor);service=add(service,part.serviceMinor);
   receipts.set(a.receiptId,add(receipts.get(a.receiptId),add(part.taxMinor,part.serviceMinor)));
  }
  check(paid<=row.rentMinor&&tax<=row.taxMinor&&Math.abs(service)<=Math.abs(row.serviceMinor));
  if(paid===row.rentMinor)check(tax===row.taxMinor&&service===row.serviceMinor);
  else if(row.taxMinor||row.serviceMinor)claim(row.balanceReviewRef);
 }
 check(!pending.size&&!allocations.size);
 for(const receipt of f.receipts)check(receipt.scheduledMinor===receipts.get(receipt.id));
 return rows.length;
}

// Compare the full statement with the rental subset. Unrelated entries need
// their own classification and must never enter the rent or NOI calculation.
function checkStatement(p,s,c,claim){
 const f=p.fieldTrail,b=f.statement;
 check(record(b)&&b.statementSha256===f.statementSha256&&b.sourceRef===s.statementRef&&
  b.accountRef===s.accountRef&&b.currency==='SAR'&&b.periodStart===p.periodStart&&b.asOf===p.asOf);
 claim(b.reviewRef);
 check(Array.isArray(b.rows)&&b.rows.length===b.rowCount&&b.rowCount<=5000);
 const entries=new Map(c.entries.map(e=>[key(e.reference),e])),seen=new Set();
 let credit=0,debit=0;
 for(const line of b.rows){
  check(record(line)&&ref(line.reference)&&!seen.has(key(line.reference))&&
   dated(line.date)&&line.date>=b.periodStart&&line.date<=b.asOf&&minor(line.amountMinor)>0);
  seen.add(key(line.reference));
  if(line.direction==='CREDIT')credit=add(credit,line.amountMinor);
  else{check(line.direction==='DEBIT');debit=add(debit,line.amountMinor);}
  const entry=entries.get(key(line.reference));
  if(!entry){
   check(line.kind==='EXCLUDED'&&line.components===undefined&&line.componentsRef===undefined&&line.ledgerEventId===undefined&&line.allocations===undefined);claim(line.reasonRef);
   continue;
  }
  check(line.kind==='RENT'&&entry.date===line.date&&entry.direction===line.direction);
  if(line.ledgerEventId!==undefined)check(line.ledgerEventId===entry.ledgerEventId);
  if(line.allocations!==undefined){
   check(Array.isArray(line.allocations)&&entry.allocations&&line.allocations.length===entry.allocations.length);
   const remaining=new Map(entry.allocations.map(a=>[a.ledgerEventId,a.amountMinor]));
   for(const a of line.allocations)check(remaining.get(a.ledgerEventId)===a.amountMinor&&remaining.delete(a.ledgerEventId));
   check(!remaining.size);
  }
  if(line.components===undefined)check(entry.amountMinor===line.amountMinor&&line.componentsRef===undefined);
  else check(entry.direction==='CREDIT');
  entries.delete(key(line.reference));
 }
 check(!entries.size&&credit===b.creditMinor&&debit===b.debitMinor&&
  add(add(minor(b.openingMinor),credit),-debit)===minor(b.closingMinor));
 return b.rowCount;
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
  let collections,expenseBasis;
  const trail=proof.fieldTrail===undefined?null:checkFieldTrail(proof,c,claim);
  if(trail){
   gap='leaseStatus';
   trail.register=checkRegister(proof,c,claim);
   gap='statementPeriod';
   trail.statementRows=checkStatement(proof,s,c,claim);
   gap='serviceReview';
   let differences=0;
   for(const receipt of proof.fieldTrail.receipts){
    const {scheduledMinor,feeBasisMinor}=receipt;
    check(minor(scheduledMinor)>=0&&minor(feeBasisMinor)>=0);
    if(scheduledMinor===receipt.amountMinor&&feeBasisMinor===receipt.amountMinor)continue;
    const d=receipt.difference;
    check(record(d)&&d.status==='RESOLVED'&&d.scheduleDeltaMinor===scheduledMinor-receipt.amountMinor&&
     d.feeBasisDeltaMinor===feeBasisMinor-receipt.amountMinor);
    claim(d.sourceRef);claim(d.resolutionRef);differences++;
   }
   trail.differences=differences;
   gap='scheduleBinding';
   trail.scheduleRows=checkSchedule(proof,c,claim);
   gap='bankComponents';
   collections=reconcileComponents(proof.fieldTrail,c.entries,claim);
   gap='expenseBasis';
   expenseBasis=reconcileExpenses(proof.fieldTrail,c.operating,claim);
  }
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
  let cutoffs;
  if(trail){
   gap='balanceCutoffs';
   cutoffs=reconcileCutoffs(proof,c,claim);
   gap='revenueGap';
  }
  const revenue=add(rent,revenueChange);
  check(rent===c.periodRent&&revenue===c.periodRevenue);
  gap='expenseGap';
  const noi=add(revenue,-c.operating);
  check(c.expensesAgree&&noi===snapshot.actual);
  return {net,receivables,advances,billed,rent,revenue,operating:c.operating,noi,
   movements:lines.length,...(trail?{trail,cutoffs,collections,expenseBasis}:{}),independentlyVerified:false,postingAuthorized:false};
 }catch{return {gap};}
}
module.exports={reconcileOperatingIncome};
