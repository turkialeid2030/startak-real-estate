'use strict';
const {key,dated}=require('../lifecycle/study-scope');
const {validProjectRef}=require('../lifecycle/price-value-cost');

const ref=v=>typeof v==='string'&&v.length<=160&&validProjectRef(v);
const same=(a,b)=>ref(a)&&ref(b)&&key(a)===key(b);
const record=x=>x&&typeof x==='object'&&!Array.isArray(x);
const distinct=refs=>refs.every(ref)&&new Set(refs.map(key)).size===refs.length;

// Require a bijection, not just equal totals. No inserted row can consume a
// second invoice or count the same receipt twice under a different spelling.
function matches(expected,rows,id,fields){
 if(!Array.isArray(rows)||!expected?.length||rows.length!==expected.length||rows.length>500)return false;
 const remaining=new Map(expected.map(e=>[key(e[id]),e]));
 if(remaining.size!==expected.length)return false;
 for(const r of rows){
  if(!record(r)||!ref(r[id]))return false;
  const k=key(r[id]),e=remaining.get(k);
  if(!e||!fields.every(f=>r[f]===e[f]))return false;
  remaining.delete(k);
 }
 return remaining.size===0;
}

// These controls live only with the private, revalidated in-memory snapshot.
// Never serialize source details into the field report or the public portfolio.
function controls(out,actual,bank){
 return {
  leases:out.lines.filter(l=>l.leaseId).map(l=>({leaseId:l.leaseId,hash:l.leaseEvidenceHashSha256})),
  entries:bank.entries,opening:bank.openingMinor,closing:bank.closingMinor,
  costs:out.costs.trace.map(({ref,kind,amountMinor,leaseId})=>({ref,kind,amountMinor,leaseId})),
  expensesAgree:actual.expenses===out.costs.operating
 };
}
function checkIncome(p,s,c){
 const gaps=[];
 if(!record(p)||!c)return ['period','contracts','collections','costs'];
 if(p.currency!=='SAR'||p.periodStart!==s.start||p.asOf!==s.asOf||
    !distinct([p.bankRef,p.costRef,p.reviewRef,p.deedRef]))gaps.push('period');
 if(!matches(c.leases,p.leases,'leaseId',['hash']))gaps.push('contracts');
 if(p.openingMinor!==c.opening||p.closingMinor!==c.closing||
    !matches(c.entries,p.entries,'reference',['direction','amountMinor','date']))gaps.push('collections');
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
module.exports={controls,checkIncome,checkDeed};
