'use strict';
const {strictCalendarDateMs}=require('../validation/strict-calendar-instant');
const {assertPlainJson}=require('../validation/plain-json-boundary');
const {calculateReceivablesLedger}=require('../residential-income-acquisition/receivables-ledger');
const {calculateReceivablesPeriodReconciliation}=require('../residential-income-acquisition/receivables-period-reconciliation');
const {calculateBankRentReconciliation}=require('../residential-income-acquisition/bank-rent-reconciliation');

const DAY=86400000;
function check(ok,code='DOCUMENTS'){if(!ok)throw new TypeError(code);}
function day(s){
 const ms=strictCalendarDateMs(s);
 check(Number.isFinite(ms)&&s.length===10&&s<'9999-12-31','DATES');
 return ms;
}
const iso=ms=>new Date(ms).toISOString().slice(0,10);
function safe(amount){
 check(amount<=BigInt(Number.MAX_SAFE_INTEGER)&&amount>=-BigInt(Number.MAX_SAFE_INTEGER),'RANGE');
 return Number(amount);
}
const {reviewTerms,accrued}=require('./lease-terms');
const {reviewIncome}=require('./lease-income-review');
const {toHalalas}=require('../validation/governed-sar-halala');
function binding(row,asOfDate){
 return {caseId:row.caseId,propertyRef:row.propertyRef,tenantId:row.tenantId,leaseId:row.leaseId,
  leaseEvidenceHashSha256:row.leaseEvidenceHashSha256,asOfDate,currency:'SAR',scope:'RENT_ONLY'};
}
function normalized(s){
 check(typeof s==='string');
 const v=s.normalize('NFKC').replace(/[٠-٩۰-۹]/g,d=>String(d.charCodeAt(0)&15))
  .replace(/[\p{Cf}]/gu,'').trim().toLowerCase();
 check(v.length>0);return v;
}
function only(obj,names){
 check(obj&&typeof obj==='object'&&!Array.isArray(obj)&&Object.keys(obj).every(k=>names.includes(k)));
}
const fields={
 CHARGE:['leaseId','reference','amountMinor','periodStart','periodEndExclusive','dueDate'],
 RECEIPT:['leaseId','reference','amountMinor'],
 CREDIT:['chargeId','reference','amountMinor','reason'],
 REFUND:['receiptId','reference','amountMinor','reason'],
 ALLOCATION:['receiptId','chargeId','amountMinor'],
 REVERSAL:['targetId','reason']
};
function validateRows(rows,bank=false){
 check(Array.isArray(rows)&&rows.length<=500);
 const ids=new Set(),refs=new Set();
 for(const r of rows){
  if(bank)only(r,['id','reference','date','direction','amountMinor','ledgerEventId','allocations']);
  else{
   check(Object.hasOwn(fields,r.type));
   only(r,['caseId','id','date','type','sourceRef','reviewRef',...fields[r.type]]);
   check(normalized(r.sourceRef)!==normalized(r.reviewRef));
  }
  const id=normalized(r.id);
  check(!ids.has(id));ids.add(id);
  if(r.reference!==undefined){
   const key=JSON.stringify([bank?'BANK':r.type,normalized(r.reference)]);
   check(!refs.has(key));refs.add(key);
  }
 }
}
function readLedger(text,row,asOfDate){
 check(typeof text==='string'&&text.length<=262144);
 const input=assertPlainJson(JSON.parse(text),{maxDepth:8,maxNodes:20000});
 const expected=binding(row,asOfDate);
 only(input,[...Object.keys(expected),'receivablesLedger','bankRentStatement']);
 check(Object.entries(expected).every(([k,v])=>v!=null&&input[k]===v),'IDENTITY');
 const ledger=input.receivablesLedger;
 only(ledger,['schemaVersion','caseId','events']);
 validateRows(ledger.events);
 check(ledger.events.length>0);
 return {caseId:row.caseId,asOfDate,receivablesLedger:ledger,bankRentStatement:input.bankRentStatement,
  leases:[{leaseId:row.leaseId,startDate:row.start,endDate:iso(day(row.expiry)+DAY)}]};
}
function reconcileBank(c,period,cashCount){
 const bank=c.bankRentStatement;
 if(bank===undefined)return 'ABSENT';
 try{
  only(bank,['schemaVersion','caseId','currency','accountRef','sourceRef','reviewRef',
   'periodStart','periodEndExclusive','entries','balances']);
  if(bank.balances!=null)only(bank.balances,['openingMinor','closingMinor']);
  validateRows(bank.entries,true);
  check(normalized(bank.sourceRef)!==normalized(bank.reviewRef));
  check(bank.periodStart===period.periodStart&&bank.periodEndExclusive===period.periodEndExclusive);
  const match=calculateBankRentReconciliation(c);
  if(match.status!=='MATCHED_ENTERED_RENT_MOVEMENTS'||!cashCount)return 'REVIEW';
  return match.balanceReconciliation.status==='MATCHED_ENTERED_BALANCES'?'MOVEMENTS_AND_BALANCES':'MOVEMENTS';
 }catch{return 'REVIEW';}
}
function reviewLeasePeriod(row,asOfDate,first,last,text='',supplement=''){
 const start=day(first),end=day(last)+DAY,cutoff=day(asOfDate);
 check(day(row.start)<=start&&start<end&&end<=cutoff+DAY&&cutoff<=day(row.expiry),'DATES');
 const period={periodStart:first,periodEndExclusive:iso(end)};
 const out={...period,days:(end-start)/DAY,accrualMinor:null,ledger:null,documents:'ABSENT',
  bank:'ABSENT',coverageComplete:false,sourceIndependentlyVerified:false,transactionAuthorized:false,
  financialEngineUpdated:false};
 let extra={};
 if(supplement!==''){
  try{
   check(typeof supplement==='string'&&supplement.length<=65536);
   const value=assertPlainJson(JSON.parse(supplement),{maxDepth:8,maxNodes:5000});
   const expected=binding(row,asOfDate);
   only(value,[...Object.keys(expected),'termsReview','incomeReview']);
   check(Object.entries(expected).every(([k,v])=>v!=null&&value[k]===v));
   extra=value;
  }catch{out.supplementHeld=true;}
 }
 if(row.terms){
  out.terms=reviewTerms(row,cutoff,start,end,extra.termsReview);
  out.accrualMinor=out.terms.amountMinor;
 }else if(row.fixedRent){
  const annual=toHalalas(row.annualRent);
  if(annual!==null)out.accrualMinor=accrued(annual,start,end);
 }
 if(text===''){out.income=reviewIncome(out,extra.incomeReview,asOfDate);return out;}
 try{
  const c=readLedger(text,row,asOfDate);
  const bridge=calculateReceivablesPeriodReconciliation(c,period);
  check(bridge.status==='ARITHMETIC_BRIDGE_COMPLETE');
  const current=calculateReceivablesLedger(c);
  const within=e=>e.date>=first&&e.date<=last;
  const receipts=current.receiptRows.filter(within),refunds=current.refundRows.filter(within);
  const total=list=>safe(list.reduce((sum,e)=>sum+BigInt(e.amountMinor),0n));
  const received=total(receipts),returned=total(refunds);
  const count=receipts.length+refunds.length;
  // Ledger balances use events known on each date. Cash and bank matching
  // use active documents at asOf, disclosing subsequent corrections.
  out.ledger={opening:bridge.openingMinor,closing:bridge.closingMinor,
   corrections:bridge.postPeriodCorrections.length,events:bridge.eventRows.length,
   cash:count?{received,returned,net:received-returned}:null};
  out.documents='RECONCILED';
  out.bank=reconcileBank(c,period,count);
 }catch(e){out.documents=e.message==='IDENTITY'?'IDENTITY':'REVIEW';out.bank='UNAVAILABLE';}
 out.income=reviewIncome(out,extra.incomeReview,asOfDate);
 return out;
}
module.exports={reviewLeasePeriod,binding,validateRows,reconcileBank,normalized};
