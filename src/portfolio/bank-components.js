'use strict';
const {key}=require('../lifecycle/study-scope');
function check(ok){if(!ok)throw Error('BANK_COMPONENTS');}
function add(x,y){
 check(Number.isSafeInteger(y)&&Number.isSafeInteger(x+y));
 return x+y;
}

// The statement holds gross cash. Only the rental portion belongs to the
// immutable rent ledger. Never infer VAT or a service payment from a net gap.
function reconcileComponents(f,entries,claim){
 const balances=new Map(f.receipts.map(r=>[r.id,{rent:r.amountMinor,tax:0,charge:0,credit:0}]));
 for(const row of f.schedule)for(const p of row.parts){
  const b=balances.get(p.receiptId);
  b.tax=add(b.tax,p.taxMinor);
  b.charge=add(b.charge,Math.max(0,p.serviceMinor));
  b.credit=add(b.credit,Math.max(0,-p.serviceMinor));
 }
 const lines=new Map(f.statement.rows.map(x=>[key(x.reference),x]));
 const total={gross:0,rent:0,tax:0,service:0,transfers:0};
 for(const entry of entries){
  if(entry.direction!=='CREDIT')continue;
  const line=lines.get(key(entry.reference));
  const expected=entry.allocations??[entry];
  const pending=new Map(expected.map(a=>[a.ledgerEventId,a.amountMinor]));
  check(pending.size===expected.length);
  let parts=line.components;
  if(parts===undefined){
   // Pure rent needs no additional statement fields.
   parts=expected.map(a=>({receiptId:a.ledgerEventId,rentMinor:a.amountMinor,taxMinor:0,serviceMinor:0}));
  }else{
   check(Array.isArray(parts)&&parts.length===expected.length);
   claim(line.componentsRef);
  }
  let gross=0,rent=0;
  for(const p of parts){
   const b=balances.get(p.receiptId);
   check(b&&pending.get(p.receiptId)===p.rentMinor&&pending.delete(p.receiptId));
   check(p.rentMinor>0&&p.taxMinor>=0);
   const portion=add(add(p.rentMinor,p.taxMinor),p.serviceMinor);
   check(portion>0);
   gross=add(gross,portion);rent=add(rent,p.rentMinor);
   total.tax=add(total.tax,p.taxMinor);total.service=add(total.service,p.serviceMinor);
   b.rent=add(b.rent,-p.rentMinor);b.tax=add(b.tax,-p.taxMinor);
   b.charge=add(b.charge,-Math.max(0,p.serviceMinor));
   b.credit=add(b.credit,-Math.max(0,-p.serviceMinor));
   check(b.rent>=0&&b.tax>=0&&b.charge>=0&&b.credit>=0);
  }
  check(!pending.size&&rent===entry.amountMinor&&gross===line.amountMinor);
  total.gross=add(total.gross,gross);total.rent=add(total.rent,rent);total.transfers++;
 }
 for(const b of balances.values())check(!b.rent&&!b.tax&&!b.charge&&!b.credit);
 check(total.gross===add(add(total.rent,total.tax),total.service));
 return total;
}
module.exports={reconcileComponents};
