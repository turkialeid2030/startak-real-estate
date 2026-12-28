'use strict';
const {saleInfluence,factors}=require('./sale-influence');
const {marketReview}=require('./price-value-cost');
const {key,ref,dated}=require('./study-scope');
const {money,moneyAdd}=require('../engines/financial/precision');
const {median}=require('../market/instant-market-study');
const {detailedReplacementCost,reconcileValuationMethods}=require('../market/value-reconciliation-audit');
const evidence=v=>ref(v)&&!['n/a','بدون','غير متاح'].includes(key(v))&&/[\p{L}\p{N}]/u.test(key(v));
const boundary={finalValue:null,transactionAuthorized:false,sourceAuthenticated:false};
function weighted(rows,area){
 if(!rows.length)return null;
 // Research sensitivity only. Normalize both distances by existing eligibility limits.
 const scores=rows.map(r=>1/(1+r.days/365+r.sizeGap/25));
 const total=scores.reduce((a,b)=>a+b,0);
 const entries=rows.map((r,i)=>({index:r.index,rate:r.rate,weight:scores[i]/total}));
 const sorted=entries.slice().sort((a,b)=>a.rate-b.rate);
 let sum=0;
 for(const [i,item] of sorted.entries()){
  sum+=item.weight;
  if(sum<.5-1e-12)continue;
  const rate=Math.abs(sum-.5)<=1e-12?(item.rate+sorted[i+1].rate)/2:item.rate;
  return {entries,value:money(rate*area)};
 }
}
function stability(rows,area,base,w){
 const omissions=rows.map(row=>({
  index:row.index,ordinary:row.removalDelta,
  weighted:row.removalDelta===null?null:moneyAdd(weighted(rows.filter(r=>r!==row),area).value,-w.value)
 }));
 const valid=omissions.filter(o=>o.ordinary!==null);
 const maximum=k=>valid.length?Math.max(...valid.map(o=>Math.abs(o[k]))):null;
 return {base,difference:moneyAdd(w.value,-base),omissions,held:rows.length-valid.length,
  maxOrdinary:maximum('ordinary'),maxWeighted:maximum('weighted')};
}
function paired(x,rows,p){
 const held=reason=>({reason,coefficient:null});
 if(!p||!factors.includes(p.factor)||p.confirmed!==true||!Array.isArray(p.pairs)||p.pairs.length<3||
  p.pairs.length>50)return held('scope');
 const levels=[p.from,p.to];
 if(p.factor==='age'||p.factor==='size'){
  const valid=v=>(typeof v==='string'||typeof v==='number')&&(p.factor==='age'?
   /^\d{1,3}$/.test(String(v))&&Number(v)<=500:
   /^\d+(?:\.\d+)?$/.test(String(v))&&Number(v)>0&&Number(v)<=1e12);
  if(!levels.every(valid)||Number(p.from)===Number(p.to))return held('scope');
 }else if(!levels.every(v=>key(v)&&/[\p{L}\p{N}]/u.test(key(v)))||key(p.from)===key(p.to))return held('scope');
 const rates=new Map(rows.map(r=>[r.index,r]));
 const used=new Set(),references=new Set(x.market.sales.map(s=>key(s?.source))),changes=[];
 for(const pair of p.pairs){
  const a=rates.get(pair?.a),b=rates.get(pair?.b);
  if(!a||!b||a.index===b.index||used.has(a.index)||used.has(b.index))return held('reuse');
  used.add(a.index);used.add(b.index);
  const first=x.market.sales[a.index],second=x.market.sales[b.index];
  if(!evidence(pair.source)||references.has(key(pair.source))||!dated(pair.date)||
   pair.date<first.knownOn||pair.date<second.knownOn||pair.date>=x.asOf)return held('proof');
  references.add(key(pair.source));
  if(a.unusual||b.unusual)return held('outlier');
  if(p.factor==='time'?(first.date!==p.from||second.date!==p.to||first.date>=second.date):first.date!==second.date)return held('date');
  if(p.factor==='size'?(first.area!==Number(p.from)||second.area!==Number(p.to)||first.area===second.area):first.area!==second.area)return held('size');
  const change=100*(b.rate/a.rate-1);
  if(Math.abs(change)>20+1e-9)return held('material');
  changes.push(change);
 }
 if(Math.min(...changes)<0&&Math.max(...changes)>0)return held('direction');
 const normalize=v=>['age','size'].includes(p.factor)?Number(v):key(v);
 const id=JSON.stringify([p.factor,...levels.map(normalize)]);
 const sale=i=>{
  const {source,date,knownOn}=x.market.sales[i];
  return {index:i,source,date,knownOn};
 };
 const proofs=p.pairs.map(({a,b,source,date},i)=>({a:sale(a),b:sale(b),source,date,change:changes[i]}));
 const oldest=Math.min(...Array.from(used,i=>Date.parse(x.market.sales[i].date)));
 const windowEnd=new Date(oldest+365*86400000).toISOString().split('T')[0];
 return {changes,coefficient:median(changes),reason:null,id,proofs,windowEnd,asOf:x.asOf,
  factor:p.factor,from:p.from,to:p.to};
}
function reconcile(x,r,c){
 const m=x.market,b=r.range;
 const blocked=reason=>({reason,bounds:null});
 if(!b.bounds||b.risks.some(v=>v!=='spread'))return blocked('income');
 if(x.kind==='land'||m.cost?.kind!=='replacement'||!r.cost||c?.confirmed!==true||c.date!==x.asOf)return blocked('cost');
 const refs=[m.capRef,m.independenceRef,m.price?.source,m.value?.source,...m.sales.map(s=>s?.source)].map(key);
 for(const source of [m.cost.source,c.landRef,c.depreciationRef]){
  if(!evidence(source)||refs.includes(key(source)))return blocked('refs');
  refs.push(key(source));
 }
 const cost=detailedReplacementCost({landArea:c.landArea,landPricePerSqm:c.landRate,
  components:[{area:c.buildingArea,ratePerSqm:c.buildingRate}],depreciationPct:c.depreciation,finalRoundingStep:1});
 if(!(cost.valueSar>0)||cost.directBuildingCostSar!==r.cost||cost.warnings.length)return blocked('cost');
 const review=reconcileValuationMethods({marketValueSar:r.datedIndication,incomeValueSar:b.capValue,costValueSar:cost.valueSar});
 const low=Math.min(b.bounds.low,cost.valueSar),high=Math.max(b.bounds.high,cost.valueSar);
 const gap=100*(high-low)/high;
 const hold=gap>=20||review.status==='RECONCILIATION_HOLD';
 // Change one input at a time. Keep the building net of depreciation fixed.
 const market=r.datedIndication;
 const bridge={noi:money(market*x.recordBasis.cap/100),cap:100*x.recordBasis.noi/market,
  landRate:market<cost.netBuildingValueSar?null:money((market-cost.netBuildingValueSar)/Number(c.landArea))};
 return {bridge,reason:hold?'dispersion':null,cost,methods:review.methodsSar,differences:review.differences,gap,
  bounds:hold?null:{low,high}};
}
function calibrationReview(x,p,c){
 const r=marketReview(x);
 if(r.datedIndication===null)return {...boundary,weighted:null,stability:null,pairs:null,methods:null};
 const {rows}=saleInfluence(x);
 const w=weighted(rows,x.area);
 return {...boundary,weighted:w,stability:stability(rows,x.area,r.datedIndication,w),pairs:paired(x,rows,p),methods:reconcile(x,r,c)};
}
module.exports={calibrationReview};
