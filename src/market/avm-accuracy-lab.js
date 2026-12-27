'use strict';
const {exactDays}=require('./avm-exact-days');
const {localFit}=require('./avm-local-models');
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
// Freeze the candidate set before seeing any target. The separate V6 interval
// remains attached to the five-month weighted estimator, never the selector.
const candidates=['weighted','regression','neighbors','blend'];
function predictions(weighted,local,area){
 const {regression,neighbors}=local(area);
 return {weighted,regression:money(regression),neighbors:money(neighbors),
  blend:money(Math.exp((Math.log(weighted)+Math.log(regression)+Math.log(neighbors))/3))};
}
function choose(rows,score){
 if(rows.length<30)return 'weighted';
 const metrics=candidates.map(k=>score(rows.map(r=>r[k])));
 const loss=m=>m.medianApePct+.1*m.p90Pct;
 let best=0;
 for(let i=1;i<metrics.length;i++){
  if(metrics[i].p90Pct<=metrics[0].p90Pct&&loss(metrics[i])<loss(metrics[best]))best=i;
 }
 return candidates[best];
}
// Fit without access to any test price. The caller supplies only earlier cohorts.
function prepareLab(groups,start,score){
 const validation=new Map(),choices=new Map();
 const cutoff=new Date(start);
 cutoff.setUTCMonth(cutoff.getUTCMonth()-1);
 const days=(Date.parse(start)-cutoff.getTime())/86400000;
 const models=new Map(),residuals=new Map();
 const market=key=>{
  const [region,city,,classification,type]=JSON.parse(key);
  return JSON.stringify([region,city,classification,type]);
 };
 for(const [key,points] of groups){
  if(points.length<5)continue;
  const full=estimator(points);
  const earlier=points.filter(p=>p.age>days);
  const frozen=estimator(earlier);
  const group=market(key);
  models.set(key,{full,frozen,group,exact:exactDays(points)});
  if(!frozen)continue;
  const local=localFit(earlier),patterns=new Set();
  if(!validation.has(group))validation.set(group,[]);
  for(const p of points)if(p.age<=days){
   const point=frozen(p.area);
   if(!residuals.has(group))residuals.set(group,[]);
   residuals.get(group).push(Math.abs(Math.log(p.salePrice/point)));
   // One vote per same-day size and price pattern in this district cohort.
   const pattern=JSON.stringify([p.age,p.area,p.salePrice]);
   if(patterns.has(pattern))continue;
   patterns.add(pattern);
   const values=predictions(point,local,p.area);
   validation.get(group).push(Object.fromEntries(candidates.map(k=>[k,errorAt(values[k],money(p.salePrice),null)])));
  }
 }
 for(const [group,rows] of validation)choices.set(group,choose(rows,score));

 const widths=new Map();
 for(const [key,v] of residuals)if(v.length>=30){
  widths.set(key,v.sort((a,b)=>a-b)[Math.ceil(.9*(v.length+1))-1]);
 }
 function forecast(key,area,local){
  const m=models.get(key);
  if(!m)return null;
  const method=choices.get(m.group)??'weighted';
  const price=m.full(area);
  const previous=method==='weighted'?price:predictions(price,local,area)[method];
  const exact=m.exact(area);
  return {method,price,previous,exact,estimate:exact?.estimate??previous};
 }
 return {models,market,validation,choices,cutoff,widths,forecast};
}
function accuracyLab(groups,targets,baseline,start,score,fits){
 const {models,market,validation,choices,cutoff,widths,forecast}=prepareLab(groups,start,score);
 const usage=Object.fromEntries(candidates.map(k=>[k,0]));
 const segments=new Map(),selected=[];
 const errors=[],intervalErrors=[],matched=[],priorMatched=[],hybrid=[];
 let hits=0,width=0,better=0,worse=0;
 for(const r of targets){
  const group=market(r.key);
  if(!segments.has(group))segments.set(group,{targets:0,old:[],next:[],selected:[]});
  const segment=segments.get(group);
  segment.targets++;
  const m=models.get(r.key);
  if(!m)continue;
  const actual=money(r.actual),prior=baseline[errors.length];
  const {price,method,previous,exact}=forecast(r.key,r.area,fits.get(r.key).local);
  const e=errorAt(price,actual,null);
  usage[method]++;
  const picked=method==='weighted'?e:errorAt(previous,actual,null);
  selected.push(picked);segment.selected.push(picked);
  const candidate=exact?errorAt(exact.estimate,actual,null):picked;
  hybrid.push(candidate);
  if(exact){matched.push(candidate);priorMatched.push(picked);}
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
  selection:{usage,metrics:score(selected)},
  exactDayReview:{count:matched.length,fallback:hybrid.length-matched.length,
   matched:score(matched),priorMatched:score(priorMatched),hybrid:score(hybrid),
   productionAuthorized:false,finalValue:null},
  unchanged:errors.length-better-worse,challenger:score(errors),
  frozenInterval:{calibrationStart:cutoff.toISOString().slice(0,10),nominalPct:90,count:n,hits,
   coveragePct:n?100*hits/n:null,meanWidthPct:n?width/n:null,pointMetrics:score(intervalErrors)},
  markets:[...segments].filter(([,s])=>s.old.length>=30).map(([key,s])=>{
   const [region,city,classification,type]=JSON.parse(key);
   return {region,city,classification,type,targets:s.targets,baseline:summarize(s.old),challenger:score(s.next),
    validationCount:validation.get(key)?.length??0,method:choices.get(key)??'weighted',selected:score(s.selected)};
  })};
}
module.exports={accuracyLab,prepareLab};
