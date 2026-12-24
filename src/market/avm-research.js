'use strict';
const {money}=require('../engines/financial/precision');
const {median}=require('./instant-market-study');
const {errorAt,summarize,propertyKey}=require('./paired-errors');
const {isoDate,OPEN_QUARTERS}=require('./saudi-open-data-research');
const {localFit}=require('./avm-local-models');
const {analyzeTree}=require('./avm-tree');
const version='LOCAL_AVM_3';
const typedQuarters=Object.freeze(['2023-Q1','2023-Q2','2023-Q3']);
const priorQuarters=Object.freeze(['2024-Q3','2024-Q4','2025-Q1']);
const hold={version,productionAuthorized:false,independentlyVerified:false,transactionAuthorized:false,externalProviderCallAuthorized:false};
const check=v=>{if(!v)throw Error('AVM_REVIEW_REQUIRED');};
const valid=n=>Number.isFinite(n)&&n>0&&n<=1e15;
const close=(a,b)=>Math.abs(a-b)<=Math.max(1e-8,Math.abs(b)*1e-12);

// Same cohort for every model. All rates in SAR/m². Age in calendar days.
function fit(points){
 check(Array.isArray(points)&&points.length>=5&&points.length<=160000);
 const rates=[],weighted=[];
 let sum=0,weights=0;
 for(const p of points){
  check(valid(p.unit)&&Number.isInteger(p.age)&&p.age>=0&&p.age<=365);
  const w=1/(1+p.age/90);
  rates.push(p.unit);weighted.push([p.unit,w]);sum+=p.unit*w;weights+=w;
 }
 const sorted=rates.slice().sort((a,b)=>a-b);
 const cut=Math.floor(rates.length/5),middle=sorted.slice(cut,-cut);
 const baseline=median(rates);
 const trimmed=middle.reduce((s,n)=>s+n,0)/middle.length;
 const recent=sum/weights;
 // Recalculate using reversed order and normalized weights, before combining.
 const central=(sorted[Math.floor((rates.length-1)/2)]+sorted[Math.floor(rates.length/2)])/2;
 const trimmedCheck=middle.reduceRight((s,n)=>s+n/middle.length,0);
 const recentCheck=weighted.reduceRight((s,[n,w])=>s+n*(w/weights),0);
 check(close(central,baseline)&&close(trimmed,trimmedCheck)&&close(recent,recentCheck));
 const ensemble=median([baseline,trimmed,recent]);
 check([baseline,trimmed,recent,ensemble].every(valid));
 return {baseline,trimmed,recent,ensemble};
}
function predict(rates,area){
 check(valid(area));
 const totals={};
 for(const id of ['baseline','trimmed','recent','ensemble']){
  const total=rates[id]*area;
  check(valid(rates[id])&&valid(total)&&close(total/area,rates[id]));
  totals[id]=total;
 }
 check(close(totals.ensemble,median([totals.baseline,totals.trimmed,totals.recent])));
 const spreadPct=100*(Math.max(...Object.values(totals))-Math.min(...Object.values(totals)))/totals.ensemble;
 check(Number.isFinite(spreadPct));
 return {...hold,totals,spreadPct,disagreement:spreadPct>=20,arithmeticConsistent:true};
}
function score(errors){
 if(!errors.length)return null;
 const values=errors.map(e=>e.apePct).sort((a,b)=>a-b);
 const stats=summarize(errors);
 check(stats.count===values.length&&close(stats.medianApePct,median(values)));
 return {...stats,p90Pct:values[Math.ceil(.9*values.length)-1]};
}
// Fixed historical split. Only aggregated diagnostics leave this function.
function backtest(records,window='2026-Q1'){
 const typed=window==='2023-Q3',history=[];
 check(typed||window==='2026-Q1'||window==='2025-Q1');
 const prior=window==='2025-Q1';
 check(Array.isArray(records)&&records.length<=480000);
 const groups=new Map(),fits=new Map(),seen=new Set(),targets=[];
 const dates=typed?['2023-01-01','2023-04-01','2023-07-01','2023-10-01']:prior?['2024-07-01','2024-10-01','2025-01-01','2025-04-01']:['2025-07-01','2025-10-01','2026-01-01','2026-04-01'];
 const quarters=new Set();
 let excluded=0,training=0;
 for(const r of records){
  const q=(typed?typedQuarters:prior?priorQuarters:OPEN_QUARTERS).indexOf(r.quarter);
  check(q>=0&&typeof r.date==='string'&&r.date===isoDate(r.date)&&r.date>=dates[q]&&r.date<dates[q+1]);
  const fields=[r.region,r.city,r.district,r.classification];
  if(!fields.every(v=>typeof v==='string'&&v.trim())||String(r.propertyCount)!=='1'||
    typeof r.reference!=='string'||!r.reference.trim()||!valid(r.price)||!valid(r.area)||
    !valid(r.price/r.area)||r.price/r.area>=2000000){excluded++;continue;}
  const ref=propertyKey(r.reference);
  check(!seen.has(ref));seen.add(ref);quarters.add(q);
  const key=JSON.stringify([...fields.map(propertyKey),propertyKey(r.propertyType||""),Math.floor(Math.log2(r.area))]);
  history.push({key,area:r.area,actual:r.price,date:r.date,region:r.region.trim(),city:r.city.trim(),
   district:r.district.trim(),segment:r.classification.trim(),type:String(r.propertyType||'').trim()});
  if(q===2){targets.push({key,area:r.area,actual:r.price,segment:r.classification});continue;}
  if(!groups.has(key))groups.set(key,[]);
  groups.get(key).push({area:r.area,unit:r.price/r.area,age:(Date.parse(dates[2])-Date.parse(r.date))/86400000});
  training++;
 }
 check(quarters.size===3);
 for(const [key,points] of groups)if(points.length>=5)fits.set(key,{rates:fit(points),local:localFit(points)});
 const errors={baseline:[],trimmed:[],recent:[],ensemble:[],regression:[],neighbors:[]},byClass=new Map();
 let disagreements=0;
 for(const row of targets){
  if(!byClass.has(row.segment))byClass.set(row.segment,{count:0,errors:[]});
  const segment=byClass.get(row.segment);segment.count++;
  if(!fits.has(row.key))continue;
  const model=fits.get(row.key);
  const result=predict(model.rates,row.area);
  const totals={...result.totals,...model.local(row.area)};
  if(result.disagreement)disagreements++;
  for(const id of Object.keys(errors)){
   const err=errorAt(money(totals[id]),money(row.actual),null);
   errors[id].push(err);
   if(id==='ensemble')segment.errors.push(err);
  }
 }
 const scored=errors.ensemble.length;
 check(records.length===training+targets.length+excluded&&Object.values(errors).every(v=>v.length===scored));
 return {...hold,treeReview:analyzeTree(history,dates[2]),cutoff:typed?'2023-06-30':prior?'2024-12-31':'2025-12-31',through:typed?'2023-09-30':prior?'2025-03-31':'2026-03-31',training,excluded,targets:targets.length,
  scored,abstained:targets.length-scored,disagreements,parcelAccuracyEstablished:false,
  metrics:Object.fromEntries(Object.entries(errors).map(([k,v])=>[k,score(v)])),
  segments:[...byClass].map(([classification,s])=>({classification,targets:s.count,metrics:s.errors.length>=30?score(s.errors):null}))};
}
module.exports={fit,predict,backtest,priorQuarters,typedQuarters};
