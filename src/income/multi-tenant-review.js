'use strict';
const matchedAccounts=new WeakMap(),periodSchedules=new WeakMap();
const {assertPlainJson}=require('../validation/plain-json-boundary');
const {strictCalendarDateMs}=require('../validation/strict-calendar-instant');
const {toHalalas}=require('../validation/governed-sar-halala');
const {reviewTerms}=require('./lease-terms');
const {validateRows,reconcileBank,normalized}=require('./lease-period-review');
const {collectionReader,reviewReports}=require('../portfolio/collection-reports');
const {replayReceivablesLedger}=require('../residential-income-acquisition/receivables-ledger');
const {calculateReceivablesPeriodReconciliation}=require('../residential-income-acquisition/receivables-period-reconciliation');
const {operatingIncome}=require('../engines/valuation/income-arithmetic');
const {projectProperty}=require('./multi-tenant-projection');
const DAY=86400000;
function check(ok){if(!ok)throw Error('REVIEW_REQUIRED');}
function keys(value,allowed){
 check(value&&typeof value==='object'&&!Array.isArray(value)&&Object.keys(value).every(k=>allowed.includes(k)));
}
function day(s){
 const ms=strictCalendarDateMs(s);
 check(Number.isFinite(ms)&&s.length===10&&s<'9999-12-31');
 return ms;
}
const iso=ms=>new Date(ms).toISOString().slice(0,10);
function safe(n){check(Number.isSafeInteger(n));return n;}
const sum=values=>values.reduce((a,b)=>safe(a+safe(b)),0);
const amount=n=>{check(n>=0);return safe(n);};
function areaUnits(v){
 const n=Math.round(v*1e6);check(n/1e6===v&&Number.isSafeInteger(n)&&n>=0);return n;
}
function unique(values){check(new Set(values.map(normalized)).size===values.length);}
function references(...refs){unique(refs);}
function identity(result,asOfDate){
 return {caseId:result.caseId,propertyRef:result.propertyRef,asOfDate,currency:'SAR',scope:'ACTIVE_RENT_ONLY',
  incomeEvidencePacketHashSha256:result.incomeEvidencePacketHashSha256,rentRollHashSha256:result.rentRollHashSha256};
}
function propertyTemplate(rows,result,asOf){
 const costs={vacancyBps:null,collectionLossBps:null,operatingMinor:null,reserveMinor:null,sourceRef:''};
 const stabilized={...costs,potentialMinor:null};
 return {...identity(result,asOf),periodStart:'',sourceRef:'',reviewRef:'',
  leases:rows.map(r=>({leaseId:r.leaseId,leaseEvidenceHashSha256:r.leaseEvidenceHashSha256,termsReview:{}})),
  costs:[{kind:'OPERATING',ref:'',amountMinor:null,leaseId:null},{kind:'RESERVE',ref:'',amountMinor:null,leaseId:null}],
  receivablesLedger:{schemaVersion:1,caseId:result.caseId,events:[]},
  bankRentStatement:{schemaVersion:1,caseId:result.caseId,currency:'SAR',periodStart:'',
   periodEndExclusive:iso(day(asOf)+DAY),sourceRef:'',reviewRef:'',accountRef:'',entries:[],
   balances:{openingMinor:null,closingMinor:null}},
  forecast:{asOfDate:asOf,contractBasis:'',marketRef:'',reviewRef:'',discountBps:null,targetBps:null,capBps:null,exitBps:null,
   saleCostBps:null,buyCostBps:null,fixedBuyMinor:null,offerMinor:null,vacancyShockBps:null,exitShockBps:null,
   years:[{...costs,marketRentPerSqmMinor:null,capexMinor:null}],stabilized,exit:{...stabilized}}};
}
// Largest remainder in integer halalas. Stable lease order and an explicit
// vacancy bucket prevent line order or occupancy from shifting owner costs.
function distribute(n,areas,total){
 const weights=areas.map((area,index)=>{
  const v=BigInt(n)*BigInt(area),den=BigInt(total);
  return {index,part:Number(v/den),fraction:v%den};
 });
 let left=n-sum(weights.map(x=>x.part));
 const sorted=[...weights].sort((a,b)=>a.fraction===b.fraction?a.index-b.index:a.fraction>b.fraction?-1:1);
 for(let i=0;i<left;i++)sorted[i].part++;
 return weights.map(x=>x.part);
}
function allocate(costs,lines,total){
 check(Array.isArray(costs)&&costs.length<=500);
 unique(costs.map(x=>x.ref));
 const slots=lines.map(r=>({operating:0,reserve:0}));
 const trace=[];
 for(const item of costs){
  keys(item,['kind','ref','amountMinor','leaseId']);
  const key={OPERATING:'operating',RESERVE:'reserve'}[item.kind];
  check(key==='operating'||key==='reserve');
  const n=amount(item.amountMinor);
  const i=lines.findIndex(l=>l.leaseId===item.leaseId);
  check(item.leaseId===null||i>=0);
  const parts=item.leaseId===null?distribute(n,lines.map(l=>l.units),total):lines.map((_,j)=>i===j?n:0);
  check(sum(parts)===n);
  slots.forEach((s,j)=>{s[key]=safe(s[key]+parts[j]);});
  trace.push({...item,parts});
 }
 check(['OPERATING','RESERVE'].every(k=>costs.some(x=>x.kind===k)));
 const operating=sum(slots.map(s=>s.operating)),reserve=sum(slots.map(s=>s.reserve));
 safe(operating+reserve);
 return {slots,operating,reserve,trace};
}
function collections(data,rows,asOfDate,period){
 const {receivablesLedger,bankRentStatement}=data;
 keys(receivablesLedger,['caseId','schemaVersion','events']);
 validateRows(receivablesLedger.events);
 const c={caseId:rows[0].caseId,asOfDate,receivablesLedger,bankRentStatement,
  leases:rows.map(r=>({leaseId:r.leaseId,startDate:r.start,endDate:iso(day(r.expiry)+DAY)}))};
 const bridge=calculateReceivablesPeriodReconciliation(c,period);
 check(bridge.status==='ARITHMETIC_BRIDGE_COMPLETE');
 const {ledger:canonical,summary:ledger}=replayReceivablesLedger(receivablesLedger,c);
 const within=r=>r.date>=period.periodStart&&r.date<period.periodEndExclusive;
 const received=ledger.receiptRows.filter(within),refunds=ledger.refundRows.filter(within);
 const bank=reconcileBank(c,period,received.length+refunds.length);
 const totals=rows.map(row=>{
  const same=e=>e.leaseId===row.leaseId;
  const incoming=received.filter(same),returned=refunds.filter(same);
  const charges=ledger.chargeRows.filter(same);
  const cash=incoming.length+returned.length?sum(incoming.map(e=>e.amountMinor))-sum(returned.map(e=>e.amountMinor)):null;
  return {leaseId:row.leaseId,cash,outstanding:charges.length?sum(charges.map(x=>x.outstandingMinor)):null,
   overdue:charges.length?sum(charges.filter(x=>x.overdueDays>0).map(x=>x.outstandingMinor)):null};
 });
 const complete=totals.every(r=>r.cash!==null&&r.outstanding!==null);
 const result={totals,bank,matched:bank==='MOVEMENTS_AND_BALANCES'&&complete,
  cash:complete?sum(totals.map(r=>r.cash)):null,overdue:totals.every(r=>r.overdue!=null)?sum(totals.map(r=>r.overdue)):null,
  opening:bridge.openingMinor,closing:bridge.closingMinor,sourceRef:bankRentStatement?.sourceRef};
 if(result.matched){
  const reversed=new Set(ledger.reversedIds);
  periodSchedules.set(result,{
   boundaries:bridge.byLease,collectionAt:collectionReader(c,canonical.events),
   charges:ledger.chargeRows.map(({id,leaseId,reference,date,dueDate,periodStart,periodEndExclusive,amountMinor,creditedMinor})=>
    ({id,leaseId,reference,date,dueDate,periodStart,periodEndExclusive,amountMinor,creditedMinor})),
   allocations:receivablesLedger.events.filter(e=>e.type==='ALLOCATION'&&!reversed.has(e.id))
    .map(({id,receiptId,chargeId,amountMinor})=>({id,receiptId,chargeId,amountMinor}))
  });
 }
 return result;
}
function reviewProperty(rows,result,asOfDate,text){
 const out={status:'IDENTITY',lines:[],blockers:[],forecast:null,transactionAuthorized:false,
  certifiedValuationEstablished:false,financialEngineUpdated:false,sourceIndependentlyVerified:false};
 try{
  const cutoff=day(asOfDate),metrics=result.metrics;
  check(result.status==='READY_FOR_PROFESSIONAL_INCOME_ASSET_REVIEW'&&result.asOfDate.slice(0,10)===asOfDate);
  check(rows.length>0&&rows.length===metrics.activeLeaseCount&&rows.length<=500);
  const ordered=[...rows].sort((a,b)=>a.leaseId<b.leaseId?-1:a.leaseId>b.leaseId?1:0);
  for(const k of ['unitRef','leaseId','leaseEvidenceHashSha256'])unique(ordered.map(r=>r[k]));
  const tenantIds=[...new Set(ordered.map(r=>r.tenantId))];
  unique(tenantIds);check(tenantIds.length===metrics.activeTenantCount);
  const active=new Set(metrics.sourceLineage.activeLeaseEvidenceHashes);
  check(ordered.every(r=>r.caseId===result.caseId&&r.propertyRef===result.propertyRef&&active.has(r.leaseEvidenceHashSha256)
   &&day(r.start)<=cutoff&&day(r.expiry)>=cutoff&&r.areaSqm>0));
  check(sum(ordered.map(r=>toHalalas(r.annualRent)))===toHalalas(metrics.annualContractRentSar));
  const total=areaUnits(metrics.totalLettableAreaSqm);
  const occupied=sum(ordered.map(r=>areaUnits(r.areaSqm)));
  check(total>=occupied&&Math.abs(occupied/1e6-metrics.occupiedAreaSqm)<1e-7);
  check(typeof text==='string'&&text.length<=2097152);
  const data=assertPlainJson(JSON.parse(text),{maxDepth:15,maxNodes:70000});
  const expected=identity(result,asOfDate);
  keys(data,[...Object.keys(expected),'sourceRef','reviewRef','leases','periodStart','costs','receivablesLedger','bankRentStatement','forecast']);
  check(Object.entries(expected).every(([k,v])=>v!=null&&data[k]===v));
  references(data.sourceRef,data.reviewRef);
  check(Array.isArray(data.leases)&&data.leases.length===ordered.length);
  const entries=new Map(data.leases.map(x=>[x.leaseId,x]));
  const terms=ordered.map(r=>{
   const entry=entries.get(r.leaseId);
   keys(entry,['leaseId','leaseEvidenceHashSha256','termsReview']);
   check(entry.leaseEvidenceHashSha256===r.leaseEvidenceHashSha256);
   return entry.termsReview;
  });
  out.status='PERIOD';
  const start=day(data.periodStart);
  check(start<=cutoff&&ordered.every(r=>day(r.start)<=start));
  const period={periodStart:data.periodStart,periodEndExclusive:iso(cutoff+DAY)};
  const lines=ordered.map((r,i)=>{
   const review=reviewTerms(r,cutoff,start,cutoff+DAY,terms[i]);
   return {leaseId:r.leaseId,tenantId:r.tenantId,unitRef:r.unitRef,leaseEvidenceHashSha256:r.leaseEvidenceHashSha256,units:areaUnits(r.areaSqm),
    rent:review.amountMinor,reason:review.reason??null,segments:review.segments};
  });
  const rents=lines.every(l=>l.rent!=null)?sum(lines.map(l=>l.rent)):null;
  if(rents===null)out.blockers.push('TERMS');
  lines.push({leaseId:null,tenantId:null,units:total-occupied,rent:0});
  const costs=(()=>{try{return allocate(data.costs,lines,total);}catch{return null;}})();
  if(!costs)out.blockers.push('COSTS');
  const cash=(()=>{try{return collections(data,ordered,asOfDate,period);}catch{return null;}})();
  if(!cash?.matched)out.blockers.push('COLLECTIONS');
  const income=rents!=null&&costs?operatingIncome(rents,costs.operating,costs.reserve):null;
  const netCash=cash?.matched&&costs?safe(cash.cash-costs.operating-costs.reserve):null;
  if(income)check(sum(lines.map((l,i)=>l.rent-costs.slots[i].operating-costs.slots[i].reserve))===income.after);
  const tenants=new Map();
  for(const r of ordered)tenants.set(r.tenantId,safe((tenants.get(r.tenantId)||0)+toHalalas(r.annualRent)));
  const largest=[...tenants].sort((a,b)=>b[1]-a[1])[0];
  Object.assign(out,{status:'REVIEW',identity:expected,period,sourceRef:data.sourceRef,reviewRef:data.reviewRef,lines,costs,cash,rents,income,netCash,
   largestTenant:largest[0],largestRent:largest[1],vacancyArea:(total-occupied)/1e6});
  if(cash?.matched){
   const {boundaries,...schedule}=periodSchedules.get(cash);
   const endpoints=new Map(boundaries.map(v=>[v.leaseId,v]));
   matchedAccounts.set(out,{...data.bankRentStatement,...schedule,
   terms:ordered.map((r,i)=>{
    const balances=endpoints.get(r.leaseId);
    const full=reviewTerms(r,cutoff,day(r.start),day(r.expiry)+DAY,terms[i]);
    return {leaseId:r.leaseId,unitRef:r.unitRef,start:r.start,expiry:r.expiry,hash:r.leaseEvidenceHashSha256,
     opening:balances?.openingMinor,closing:balances?.closingMinor,cash:cash.totals[i].cash,
     rent:lines[i].rent,segments:full.segments};
   }),
   receipts:data.receivablesLedger.events.filter(e=>e.type==='RECEIPT')
    .map(({id,leaseId,reference,date,amountMinor,sourceRef})=>({id,leaseId,reference,date,amountMinor,sourceRef}))});
  }
  if(!out.blockers.length){
   try{out.forecast=projectProperty(ordered,terms,asOfDate,total-occupied,largest[0],data.forecast);}
   catch{out.blockers.push('FORECAST');}
  }
 }catch{out.blockers.push(out.status);}
 return out;
}
module.exports={matchedAccount:out=>matchedAccounts.get(out)?.accountRef,
 reviewCollections:(out,reports,snapshot)=>reviewReports(reports,snapshot,matchedAccounts.get(out)),
 matchedPartition:out=>{
  const bank=matchedAccounts.get(out);
  return bank&&{...bank.balances,charges:bank.charges.map(v=>({...v})),allocations:bank.allocations.map(v=>({...v})),
   terms:bank.terms.map(v=>({...v,opening:{...v.opening},closing:{...v.closing},segments:v.segments.map(s=>({...s}))})),receipts:bank.receipts.map(v=>({...v})),statementRef:bank.sourceRef,statementReviewer:bank.reviewRef,
   entries:bank.entries.map(({reference,amountMinor,direction,date,ledgerEventId,allocations})=>
    ({reference,amountMinor,direction,date,...(allocations?{allocations}:{ledgerEventId})}))};
 },reviewProperty,propertyTemplate};
