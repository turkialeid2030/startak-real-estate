'use strict';
const {money,moneyAdd:add}=require('../engines/financial/precision');
const {strictCalendarDateMs}=require('../validation/strict-calendar-instant');
const {clusterReview}=require('./cluster-review');
const {median}=require('../market/instant-market-study');
const {scope:studyScope,key:norm}=require('./study-scope');
const {readings,stress}=require('./valuation-controls');
const {rangeReview,ceiling}=require('./evidence-range');
const reference=v=>norm(v).length>=2&&/[\p{N}\p{L}]/u.test(norm(v))&&!/^(?:0+|none|null|unknown|غير محدد|غير متاح|بدون|n\/a)$/.test(norm(v));
const positive=v=>Number.isFinite(v)&&v>=.01&&v<=1e12;
const date=v=>typeof v==='string'&&v.length===10?strictCalendarDateMs(v):NaN;
const delta=(a,b)=>a===null||b===null?null:add(a,-b);
const pct=(a,b)=>a===null||!b?null:100*a/b;
const boundary={transactionAuthorized:false,finalValue:null,sourceAuthenticated:false};

// Count sensitivity only. Repeated dimensions do not prove linked ownership.
// Missing project identifiers must never be grouped as one project.
function concentration(sales){
 const peak=values=>{
  const counts=new Map();
  for(const value of values)counts.set(value,(counts.get(value)||0)+1);
  const largest=Math.max(0,...counts.values());
  return {distinct:counts.size,largest,remaining:values.length-largest};
 };
 const projects=sales.map(r=>norm(r.projectRef)).filter(reference);
 return {count:sales.length,day:peak(sales.map(r=>r.date)),area:peak(sales.map(r=>r.area)),
  project:projects.length?peak(projects):null,unknown:sales.length-projects.length};
}

// Independently entered amounts always refer to the whole subject, in SAR.
// A date difference is not implicitly a time adjustment.
function marketReview(x){
 const m=x.market||{},asOf=date(x.asOf);
 const scope=!studyScope(x).length&&reference(m.location)&&reference(m.right);
 const issues=scope?[]:['scope'];
 if(m.sales!==undefined&&(!Array.isArray(m.sales)||m.sales.length>100))issues.push('size');
 const amount=(field,kinds)=>{
  const item=m[field];
  if(!scope||!kinds.includes(item?.kind)||!reference(item.source)||!positive(item.amount)||
    date(item.date)!==asOf){issues.push(field);return null;}
  return money(item.amount);
 };
 const price=amount('price',['offer','sale','bid']);
 const value=amount('value',['market']);
 const cost=amount('cost',['construction','replacement','total']);
 const audit=readings(m.value,x.recordBasis);
 issues.push(...audit.issues);
 const same=price!==null&&value!==null&&norm(m.price.source)===norm(m.value.source);
 if(same)issues.push('same');
 const list=Array.isArray(m.sales)&&m.sales.length<=100?m.sales:[];
 const refs=new Map(),parcels=new Map();
 for(const r of list){
  for(const [map,k] of [[refs,norm(r?.source)],[parcels,norm(r?.propertyRef)]])
   map.set(k,(map.get(k)||0)+1);
 }
 // Keep old manual studies readable. Once detail is supplied, apply one
 // standard to the entire pool, including rows added after the review began.
 const dimensions={saleLocation:m.location,saleClass:x.kind,saleUse:x.use,saleRight:m.right};
 const fields=[...Object.keys(dimensions),'rightsRef','rightsOn','linkRef','projectRef'];
 const detailed=x.kind==='villa'||m.detailedSales===true||list.some(row=>row&&fields.some(k=>Object.hasOwn(row,k)));
 const subjectSources=new Set([x.source,m.value?.source,m.value?.checkRef,m.cost?.source,m.capRef,m.independenceRef]
  .filter(reference).map(norm));
 const reserved=new Set([...subjectSources,...refs.keys(),...parcels.keys(),...[x.propertyRef,x.source,m.price?.source,
  m.value?.source,m.cost?.source,m.capRef,m.independenceRef].map(norm)]);
 function discrepancy(r){
  if(!detailed)return null;
  for(const [field,expected] of Object.entries(dimensions)){
   if(!reference(r[field])||norm(r[field])!==norm(expected))return field;
  }
  const district=norm(r.saleLocation).split('/').pop().trim();
  if(['','أخرى','اخرى','خارج حدود الاحياء','خارج حدود الأحياء','غير محدد','other','unknown'].includes(district))return 'districtUnknown';
  if(!reference(r.rightsRef)||reserved.has(norm(r.rightsRef)))return 'rightsRef';
  if(!(date(r.rightsOn)>=date(r.knownOn)&&date(r.knownOn)>=date(r.date)&&date(r.rightsOn)<asOf))return 'rightsOn';
  if(r.rightsConfirmed!==true)return 'rightsReview';
  return null;
 }
 // A declared group is not independent evidence. Matching economics
 // are a review signal only, never proof that the parcels are identical.
 const links=new Map(),events=new Map();
 const event=r=>JSON.stringify([r.date,r.area,r.amount]);
 if(detailed)for(const sale of list){
  if(sale?.kind!=='sale')continue;
  const group=norm(sale.linkRef);
  if(group)links.set(group,(links.get(group)||0)+1);
  if(positive(sale.area)&&positive(sale.amount)&&Number.isFinite(date(sale.date))){
   const k=event(sale);
   events.set(k,(events.get(k)||0)+1);
  }
 }
 const rates=[];
 const checks=list.map(r=>{
  if(!scope||!positive(x.area))return 'scope';
  if(r?.kind!=='sale')return 'notSale';
  if(!reference(r.source)||!reference(r.propertyRef)||!positive(r.amount)||!positive(r.area))return 'missing';
  if(norm(r.propertyRef)===norm(x.propertyRef)||norm(r.source)===norm(m.price?.source))return 'self';
  if(detailed&&(norm(r.source)===norm(x.propertyRef)||norm(r.propertyRef)===norm(m.price?.source)))return 'self';
  if(detailed&&(subjectSources.has(norm(r.source))||subjectSources.has(norm(r.propertyRef))))return 'self';
  if(detailed&&(parcels.has(norm(r.source))||refs.has(norm(r.propertyRef))))return 'duplicate';
  if(refs.get(norm(r.source))!==1||parcels.get(norm(r.propertyRef))!==1)return 'duplicate';
  const age=(asOf-date(r.date))/86400000;
  if(!(age>0&&age<=365))return 'date';
  const mismatch=discrepancy(r);
  if(mismatch)return mismatch;
  if(r.matched!==true||r.area/x.area<.75||r.area/x.area>1.25)return 'match';
  if(detailed){
   const group=norm(r.linkRef);
   if(r.linkRef!=null&&(typeof r.linkRef!=='string'||(group&&!reference(group))))return 'linkInvalid';
   if(links.get(group)>1)return 'linked';
   if(events.get(event(r))>1)return 'sameEvent';
  }
  const rate=r.amount/r.area;
  if(!positive(rate))return 'missing';
  rates.push(rate);
  return 'eligible';
 });
 rates.sort((a,b)=>a-b);
 const q=p=>rates.length>=5?rates[Math.ceil(p*rates.length)-1]:null;
 const low=q(.25),high=q(.75),spread=low===null?null:high/low;
 if(low===null)issues.push('thin');
 if(spread!==null&&spread>=2)issues.push('wide');
 if(checks.includes('duplicate'))issues.push('duplicate');
 const indication=low!==null&&spread<2&&!issues.includes('duplicate')?money(median(rates)*x.area):null;
 // Only surface a dated estimate after all contributing sales are cleared.
 const supported=checks.filter((status,i)=>{
  const sale=list[i];
  return status==='eligible'&&sale.rightsConfirmed===true&&
   date(sale.knownOn)>=date(sale.date)&&date(sale.knownOn)<asOf;
 }).length;
 const datedIndication=supported===rates.length?indication:null;
 // Bounds of leave-one-out medians, not a statistical confidence interval.
 const sensitivity=datedIndication===null?null:{
  low:money(median(rates.slice(0,-1))*x.area),high:money(median(rates.slice(1))*x.area)
 };
 const gap=same?null:delta(price,value);
 // A stricter diagnostic slice does not rescale the valuation weights.
 const proximity=detailed?checks.map((status,i)=>{
  if(status!=='eligible')return null;
  const sale=list[i],days=(asOf-date(sale.date))/86400000;
  const gapPct=Math.abs(sale.area-x.area)*100/x.area;
  const near=gapPct<=10+1e-9,recent=days<=180;
  return {days,gapPct,near,recent};
 }):null;
 const cluster=detailed?concentration(list.filter((_,i)=>proximity[i]?.near&&proximity[i].recent)):null;
 const review={...boundary,detailed,proximity,cluster,closeDays:cluster?.day.distinct??null,audit,price,value,cost,priceGap:gap,premiumPct:pct(gap,value),
  valueCost:delta(value,cost),priceCost:delta(price,cost),issues,checks,
  count:rates.length,supported,datedIndication,sensitivity,datedGap:delta(value,datedIndication),low,high,spread,indication,indicationGap:delta(value,indication)};
 return {...review,range:rangeReview(x,review),balance:clusterReview(x,review,reference)};
}
function decision(x,p,r,market){
 const risk=stress(x,p,r);
 const holds=[...market.issues,...risk.issues];
 const total=add(r.initial,r.cost);
 const budget=r.npv+r.initial;
 const safety=x.market?.safety;
 const safe=Number.isFinite(safety)&&safety>=0&&safety<100;
 if(!safe)holds.push('safety');
 if(r.negotiation===null)holds.push('limit');
 if(!r.target||r.npv<0)holds.push('hurdle');
 if(r.annualIrr===null)holds.push('irr');
 const safeUnit=safe&&budget>0?(safety===0?r.target:Math.floor(budget*(1-safety/100)/x.area*100)/100):null;
 if(safeUnit!==null&&r.price>safeUnit)holds.push('buffer');
 if(r.negotiation!==null&&r.price>r.negotiation)holds.push('owner');
 if(market.value!==null&&r.initial>market.value)holds.push('premium');
 // Round a required receipt upward, so the displayed threshold covers the hurdle.
 const exitRequired=Math.max(0,p.exit-r.npv*(1+x.discount/100)**(p.months/12));
 const exitBreakEven=exitRequired<=Number.MAX_SAFE_INTEGER/100?Math.ceil(exitRequired*100)/100:null;
 if(exitBreakEven===null)holds.push('hurdle');
 const annual=add(r.revenue,-p.expenses);
 const leasable=p.method==='lease'?money(total/p.capacity):null;
 const pallet=p.method==='pallet'?money(total/p.capacity):null;
 return {...boundary,risk,ceiling:ceiling(x,p,r,risk,market.range),total,budget:money(budget),safeUnit,leasable,pallet,
  headroom:r.target===null?null:delta(r.target,r.price),
  marketGap:delta(r.initial,market.value),marginPct:budget>0?100*r.npv/budget:null,
  yieldPct:p.method!=='sale'&&p.delay+12<=p.months?pct(annual,total):null,
  exitBreakEven,
  holds:[...holds,'review']};
}
module.exports={marketReview,decision,validProjectRef:reference};
