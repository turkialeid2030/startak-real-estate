'use strict';
const {key,dated}=require('../lifecycle/study-scope');
const {validProjectRef}=require('../lifecycle/price-value-cost');

const ref=v=>typeof v==='string'&&v.length<=160&&validProjectRef(v);
const same=(a,b)=>ref(a)&&ref(b)&&key(a)===key(b);
const record=x=>x&&typeof x==='object'&&!Array.isArray(x);
const distinct=refs=>refs.every(ref)&&new Set(refs.map(key)).size===refs.length;

// Require a bijection, not just equal totals. No inserted row can consume a
// second invoice or count the same receipt twice under a different spelling.
function matches(expected,rows,id,fields,extra=()=>true){
 if(!Array.isArray(rows)||!expected?.length||rows.length!==expected.length||rows.length>500)return false;
 const remaining=new Map(expected.map(e=>[key(e[id]),e]));
 if(remaining.size!==expected.length)return false;
 for(const r of rows){
  if(!record(r)||!ref(r[id]))return false;
  const k=key(r[id]),e=remaining.get(k);
  if(!e||!fields.every(f=>r[f]===e[f])||!extra(e,r))return false;
  remaining.delete(k);
 }
 return remaining.size===0;
}

// These controls live only with the private, revalidated in-memory snapshot.
// Never serialize source details into the field report or the public portfolio.
function controls(out,actual,bank){
 return {
  leases:out.lines.filter(l=>l.leaseId).map(l=>({leaseId:l.leaseId,hash:l.leaseEvidenceHashSha256})),
  statementRef:bank.statementRef,statementReviewer:bank.statementReviewer,
  openingAR:{...out.cash.opening},closingAR:{...out.cash.closing},
  periodRent:out.rents,periodRevenue:actual.revenue,operating:out.costs.operating,
  charges:bank.charges,allocations:bank.allocations,terms:bank.terms,receipts:bank.receipts,entries:bank.entries,opening:bank.openingMinor,closing:bank.closingMinor,
  costs:out.costs.trace.map(({ref,kind,amountMinor,leaseId})=>({ref,kind,amountMinor,leaseId})),
  expensesAgree:actual.expenses===out.costs.operating
 };
}
function sameParts(e,r){
 if(!e.allocations)return r.allocations===undefined&&(r.ledgerEventId===undefined||r.ledgerEventId===e.ledgerEventId);
 return r.ledgerEventId==null&&matches(e.allocations,r.allocations,'ledgerEventId',['ledgerEventId','amountMinor']);
}
function checkIncome(p,s,c){
 const gaps=[];
 if(!record(p)||!c)return ['period','contracts','collections','costs'];
 if(p.currency!=='SAR'||p.periodStart!==s.start||p.asOf!==s.asOf||
    !distinct([p.bankRef,p.costRef,p.reviewRef,p.deedRef]))gaps.push('period');
 if(!matches(c.leases,p.leases,'leaseId',['hash']))gaps.push('contracts');
 if(p.openingMinor!==c.opening||p.closingMinor!==c.closing||
    !matches(c.entries,p.entries,'reference',['direction','amountMinor','date'],sameParts))gaps.push('collections');
 if(!matches(c.costs,p.costs,'ref',['kind','amountMinor','leaseId']))gaps.push('costs');
 if(!c.expensesAgree)gaps.push('expenseGap');
 return gaps;
}
function checkDeed(row){
 const p=row.proof;
 return record(p)&&distinct([p.deedRef,p.reviewRef])&&same(p.propertyRef,row.propertyRef)&&
  same(p.title,row.title)&&dated(p.recordedOn)&&dated(row.asOf)&&p.recordedOn<=row.asOf&&
  Number.isFinite(p.areaSqm)&&p.areaSqm>0&&p.areaSqm===row.area;
}

// A registry extract is a second source, never an instruction to rename a
// property. Flag both ends of a crossed title or reused parcel, in any order.
function registryHolds(rows){
 const held=new Set(),owners=new Map();
 function claim(id,row){
  if(owners.has(id)&&owners.get(id)!==row){held.add(row);held.add(owners.get(id));}
  else owners.set(id,row);
 }
 for(const row of rows){
  const p=row.proof,r=p?.registry;
  if(row.identityConflict!==undefined&&row.identityConflict!==false)held.add(row);
  for(const t of [row.title,p?.priorTitle,r?.currentTitle,r?.priorTitle]){
   if(ref(t))claim('title:'+key(t),row);
  }
  for(const item of [p,r]){
   if(ref(item?.parcelRef)&&ref(item?.planRef))claim(JSON.stringify([key(item.planRef),key(item.parcelRef)]),row);
  }
  if(![r,p?.priorTitle,p?.planRef,p?.parcelRef].some(v=>v!==undefined))continue;
  if(!record(r)||!checkDeed(row)||!same(r.currentTitle,row.title)||!same(r.propertyRef,row.propertyRef)||
    !same(r.priorTitle,p.priorTitle)||!distinct([r.priorTitle,r.currentTitle])||
    !same(r.parcelRef,p.parcelRef)||!same(r.planRef,p.planRef)||r.areaSqm!==row.area||
    !distinct([r.sourceRef,p.reviewRef,p.deedRef])||!dated(r.checkedOn)||
    r.checkedOn<p.recordedOn||r.checkedOn>row.asOf)held.add(row);
 }
 return held;
}

// A common document needs distinct per-property lease evidence. Reconcile
// the declared annual shares to the live leases, not to individual payments.
function sharedLeaseHolds(rows,cards,links){
 const held=new Set(),groups=new Map();
 rows.forEach((row,i)=>{
  const p=row.proof,parts=p?.sharedLeases;
  if(parts===undefined)return;
  if(!Array.isArray(parts)||!parts.length||parts.length>500){held.add(i);return;}
  const used=new Set(),link=links.find(a=>same(a.property,row.propertyRef));
  for(const part of parts){
   if(!record(part)||!ref(part.contractRef)){held.add(i);continue;}
   const id=key(part.contractRef);
   if(!groups.has(id))groups.set(id,[]);
   groups.get(id).push({i,part});
   const refs=part.propertyRefs;
   if(!Array.isArray(refs)||refs.length>rows.length||refs.length!==part.assetCount||
     !distinct(refs)||!refs.some(r=>same(r,row.propertyRef)))held.add(i);
   const lease=Array.isArray(p.leases)&&p.leases.find(l=>same(l?.leaseId,part.leaseId));
   if(!cards[i].reconciled||!cards[i].linked||used.has(key(part.leaseId))||
     !distinct([part.contractRef,part.basisRef,p.reviewRef])||!lease||
     !Number.isSafeInteger(part.shareMinor)||part.shareMinor<=0||
     !link?.matchesRent(lease.hash,part.shareMinor))held.add(i);
   used.add(key(part.leaseId));
  }
 });
 for(const group of groups.values()){
  const {part:first}=group[0];
  const participants=new Set(group.map(({i})=>key(rows[i].propertyRef)));
  for(const {i,part} of group){
   if(!Array.isArray(part.propertyRefs)||part.propertyRefs.length>rows.length)continue;
   for(const name of part.propertyRefs){
    if(!ref(name)||participants.has(key(name)))continue;
    held.add(i);
    rows.forEach((r,j)=>{if(same(r.propertyRef,name))held.add(j);});
   }
  }
  if(!Number.isSafeInteger(first.annualMinor)||first.annualMinor<=0||
     group.length<2||new Set(group.map(x=>x.i)).size!==group.length||
     group.some(({part})=>part.assetCount!==group.length||!same(first.basisRef,part.basisRef)||
       part.annualMinor!==first.annualMinor||!Number.isSafeInteger(part.shareMinor))||
     group.reduce((sum,{part})=>sum+BigInt(part.shareMinor),0n)!==BigInt(first.annualMinor)){
    for(const {i} of group)held.add(i);
  }
 }
 // A held participant cannot corroborate a second shared lease.
 let size;
 do{
  size=held.size;
  for(const group of groups.values())if(group.some(({i})=>held.has(i)))for(const {i} of group)held.add(i);
 }while(size!==held.size);
 return held;
}
module.exports={controls,checkIncome,checkDeed,registryHolds,sharedLeaseHolds};
