'use strict';
const {key}=require('../lifecycle/study-scope');
const {validProjectRef}=require('../lifecycle/price-value-cost');

function check(ok){if(!ok)throw Error('EXPENSE_BASIS');}
function amount(n){check(Number.isSafeInteger(n)&&n>=0);return n;}
function add(a,b){return amount(a+amount(b));}

// Trace each cost to one original line. Re-labeling a line or rescanning an
// invoice cannot turn the same fee into a second operating expense.
function reconcileExpenses(f,operating,claim){
 const pending=new Map(f.expenses.map(x=>[x.invoiceLineRef,x]));
 const rows=f.expenseBasis;
 check(Array.isArray(rows)&&rows.length===pending.size);
 const receipts=new Map(f.receipts.map(r=>[r.id,r]));
 const documents=new Map(),digests=new Map(),lines=new Set(),charged=new Set();
 const result={gross:0,recoverable:0,otherShare:0,outsidePeriod:0,owner:0,fees:0};
 for(const row of rows){
  const cost=pending.get(row.invoiceLineRef);
  check(cost&&pending.delete(row.invoiceLineRef)&&row.costRef===cost.ref);
  const {invoiceRef,invoiceSha256:hash,line}=row;
  check(typeof invoiceRef==='string'&&invoiceRef.length<=160&&validProjectRef(invoiceRef));
  const id=key(invoiceRef);
  check(typeof hash==='string'&&/^[a-f0-9]{64}$/.test(hash)&&!/^([a-f0-9])\1+$/.test(hash));
  if(!documents.has(id)){
   check(!digests.has(hash)&&hash!==f.statementSha256&&hash!==f.deedSha256&&
    !f.receipts.some(r=>r.receiptSha256===hash));
   claim(invoiceRef);
   documents.set(id,hash);digests.set(hash,id);
  }
  check(documents.get(id)===hash&&amount(line)>0);
  const position=JSON.stringify([id,line]);
  check(!lines.has(position));lines.add(position);
  claim(row.basisRef);
  const gross=add(row.netMinor,row.taxMinor);
  check(gross===row.grossMinor&&amount(row.recoverableMinor)<=row.taxMinor);
  const excluded=add(add(row.recoverableMinor,row.otherShareMinor),row.outsidePeriodMinor);
  check(amount(gross-excluded)===cost.amountMinor);
  if(row.kind==='COLLECTION_FEE'){
   const receipt=receipts.get(row.receiptId);
   check(receipt&&!charged.has(receipt.id)&&(!cost.leaseId||cost.leaseId===receipt.leaseId));
   charged.add(receipt.id);
   claim(row.agreementLineRef);
   check(row.basisMinor===receipt.feeBasisMinor&&amount(row.rateBps)>0&&row.rateBps<=10000);
   // Round once per agreement line, to the nearest halala.
   check((BigInt(amount(row.basisMinor))*BigInt(row.rateBps)+5000n)/10000n===BigInt(row.netMinor));
   result.fees=add(result.fees,cost.amountMinor);
  }else{
   check(row.kind==='OPERATING'&&['receiptId','basisMinor','rateBps','agreementLineRef'].every(k=>row[k]===undefined));
  }
  result.gross=add(result.gross,gross);
  result.recoverable=add(result.recoverable,row.recoverableMinor);
  result.otherShare=add(result.otherShare,row.otherShareMinor);
  result.outsidePeriod=add(result.outsidePeriod,row.outsidePeriodMinor);
  result.owner=add(result.owner,cost.amountMinor);
 }
 check(!pending.size&&result.owner===operating);
 return result;
}
module.exports={reconcileExpenses};
