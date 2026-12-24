'use strict';
const {money}=require('../engines/financial/precision');
const {errorAt,summarize}=require('./paired-errors');

// The parent backtest validates dates, unique references and individual sales.
// Its key fixes region, city, district, classification, type and area band.
function estimator(points){
 if(points.length<5)return null;
 const sorted=points.map(p=>({unit:p.unit,x:Math.log(p.area),time:2**(-p.age/90)}))
  .sort((a,b)=>a.unit-b.unit||a.x-b.x||a.time-b.time);
 const cache=new Map();
 return area=>{
  if(cache.has(area))return cache.get(area);
  const x=Math.log(area);
  const weights=sorted.map(p=>p.time/(1+((p.x-x)/0.08)**2));
  const half=weights.reduce((s,w)=>s+w,0)/2;
  let cumulative=0;
  for(let i=0;i<sorted.length;i++){
   cumulative+=weights[i];
   if(cumulative<half)continue;
   const price=money(area*sorted[i].unit);
   if(!(price>0&&Number.isFinite(price)))throw Error('AVM_LAB_INVALID_PRICE');
   cache.set(area,price);
   return price;
  }
  throw Error('AVM_LAB_INVALID_WEIGHTS');
 };
}
function accuracyLab(groups,targets,baseline,start,score){
 const cutoff=new Date(start);
 cutoff.setUTCMonth(cutoff.getUTCMonth()-1);
 const days=(Date.parse(start)-cutoff.getTime())/86400000;
 const models=new Map(),residuals=new Map(),segments=new Map();
 const market=key=>{
  const [region,city,,classification,type]=JSON.parse(key);
  return JSON.stringify([region,city,classification,type]);
 };
 for(const [key,points] of groups){
  if(points.length<5)continue;
  const full=estimator(points);
  const frozen=estimator(points.filter(p=>p.age>days));
  const group=market(key);
  models.set(key,{full,frozen,group});
  if(!frozen)continue;
  for(const p of points)if(p.age<=days){
   if(!residuals.has(group))residuals.set(group,[]);
   residuals.get(group).push(Math.abs(Math.log(p.salePrice/frozen(p.area))));
  }
 }
 const widths=new Map();
 for(const [key,v] of residuals)if(v.length>=30){
  widths.set(key,v.sort((a,b)=>a-b)[Math.ceil(.9*(v.length+1))-1]);
 }
 const errors=[],intervalErrors=[];
 let hits=0,width=0,better=0,worse=0;
 for(const r of targets){
  const group=market(r.key);
  if(!segments.has(group))segments.set(group,{targets:0,old:[],next:[]});
  const segment=segments.get(group);
  segment.targets++;
  const m=models.get(r.key);
  if(!m)continue;
  const actual=money(r.actual),prior=baseline[errors.length];
  const e=errorAt(m.full(r.area),actual,null);
  if(e.apePct<prior.apePct)better++;
  if(e.apePct>prior.apePct)worse++;
  errors.push(e);segment.old.push(prior);segment.next.push(e);
  if(!m.frozen||!widths.has(group))continue;
  const point=m.frozen(r.area),q=widths.get(group);
  intervalErrors.push(errorAt(point,actual,null));
  if(Math.abs(Math.log(r.actual/point))<=q)hits++;
  width+=100*(Math.exp(q)-Math.exp(-q));
 }
 if(errors.length!==baseline.length)throw Error('AVM_LAB_PAIR_MISMATCH');
 const n=intervalErrors.length;
 return {productionAuthorized:false,parcelAccuracyEstablished:false,scored:errors.length,better,worse,
  unchanged:errors.length-better-worse,challenger:score(errors),
  frozenInterval:{calibrationStart:cutoff.toISOString().slice(0,10),nominalPct:90,count:n,hits,
   coveragePct:n?100*hits/n:null,meanWidthPct:n?width/n:null,pointMetrics:score(intervalErrors)},
  markets:[...segments].filter(([,s])=>s.old.length>=30).map(([key,s])=>{
   const [region,city,classification,type]=JSON.parse(key);
   return {region,city,classification,type,targets:s.targets,baseline:summarize(s.old),challenger:summarize(s.next)};
  })};
}
module.exports={accuracyLab};
