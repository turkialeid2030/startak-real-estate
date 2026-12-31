'use strict';
const {median}=require('./instant-market-study');
const {errorAt,summarize}=require('./paired-errors');
const {money}=require('../engines/financial/precision');
const check=v=>{if(!v)throw Error('TREE_DATA_INVALID');};
function add(map,key,value){
 if(!map.has(key))map.set(key,[]);
 map.get(key).push(value);
}
// CART split on log unit price. Median leaves resist isolated extreme prices.
function grow(rows,depth=0){
 const n=rows.length;
 const leaf=()=>({rate:median(rows.map(r=>r.unit))});
 if(depth>=3||n<10)return leaf();
 let best=null;
 for(const field of ['area','day']){
  const sorted=rows.slice().sort((a,b)=>a[field]-b[field]||a.unit-b.unit);
  const sum=sorted.reduce((s,r)=>s+Math.log(r.unit),0);
  let left=0;
  for(let i=1;i<=n-5;i++){
   left+=Math.log(sorted[i-1].unit);
   if(i<5||sorted[i-1][field]===sorted[i][field])continue;
   // For numerically tied gains keep the earlier field and lower cut.
   const gain=left**2/i+(sum-left)**2/(n-i)-sum**2/n;
   if(gain>1e-9&&(!best||gain>best.gain+1e-8))
    best={field,gain,cut:(sorted[i-1][field]+sorted[i][field])/2};
  }
 }
 if(!best)return leaf();
 const {field,cut}=best;
 return {field,cut,left:grow(rows.filter(r=>r[field]<=cut),depth+1),
  right:grow(rows.filter(r=>r[field]>cut),depth+1)};
}
function estimate(node,row){
 while(node.field)node=row[node.field]<=node.cut?node.left:node.right;
 return node.rate*row.area;
}
function areaComparison(rows){
 const prior=[],candidate=[],guarded=[];
 let guardedCount=0,sameAreaCount=0,gained10=0,lost10=0;
 for(const r of rows){
  const a=errorAt(r.areaPattern,r.actual,null),b=errorAt(r.sameArea,r.actual,null);
  prior.push(a);candidate.push(b);guarded.push(r.useExact?b:a);
  if(r.useExact)guardedCount++;
  if(r.exact)sameAreaCount++;
  if(!a.within10&&b.within10)gained10++;
  if(a.within10&&!b.within10)lost10++;
 }
 return {count:rows.length,sameAreaCount,gained10,lost10,
  guardedCount,guarded:summarize(guarded),areaPattern:summarize(prior),sameArea:summarize(candidate)};
}
function metrics(rows){
 const errors=k=>summarize(rows.map(r=>errorAt(r[k],r.actual,null)));
 const bands=rows.filter(r=>r.band);
 return {...areaComparison(rows),
  baseline:errors('baseline'),tree:errors('tree'),adjusted:errors('adjusted'),selected:errors('selected'),areaPatternCount:rows.filter(r=>r.narrowPattern).length,areaPeer:errors('areaPeer'),sixMonth:errors('sixMonth'),patternMedian:errors('patternMedian'),
  patternFallback:rows.filter(r=>r.patternFallback).length,
  fineAreaCount:rows.filter(r=>r.fineArea).length,
  intervals:bands.length,coveragePct:bands.length>=30?100*bands.filter(r=>r.actual>=r.band[0]&&r.actual<=r.band[1]).length/bands.length:null,
  medianWidthPct:bands.length>=30?median(bands.map(r=>100*(r.band[1]-r.band[0])/r.adjusted)):null};
}
function analyzeTree(rows,start){
 const fit=new Map(),models=new Map(),corrections=new Map(),calibration=new Map();
 const bias=[],range=[],test=[];
 // First four months fit, fifth month adjusts city bias, sixth calibrates uncertainty.
 const month=Date.parse(start);
 const shift=n=>{const d=new Date(month);return d.setUTCMonth(d.getUTCMonth()+n);};
 const m4=shift(-2),m5=shift(-1),counts=[0,0,0,0];
 for(const r of rows){
  const day=Date.parse(r.date);
  check(day>=shift(-6)&&day<shift(3)&&r.area>0&&r.actual>0);
  const x={...r,day,unit:r.actual/r.area};
  const phase=day<m4?0:day<m5?1:day<month?2:3;
  counts[phase]++;
  if(!phase)add(fit,r.key,x);
  else [bias,range,test][phase-1].push(x);
 }
 for(const [key,group] of fit)if(group.length>=5)
  models.set(key,{tree:grow(group),baseline:median(group.map(v=>v.unit))});
 const local=r=>JSON.stringify([r.region,r.city,r.segment,r.type]);
 for(const r of bias){
  const model=models.get(r.key);
  if(model)add(corrections,local(r),Math.log(r.actual/estimate(model.tree,r)));
 }
 const factors=new Map();
 for(const [k,v] of corrections)if(v.length>=30)factors.set(k,Math.exp(median(v)));
 const adjusted=(model,r)=>money(estimate(model.tree,r)*(factors.get(local(r))??1));
 // Select on the last pre-test month only. Intervals below still belong
 // exclusively to adjusted, never transfer them to the selected estimator.
 const validation=new Map(),selection=new Map();
 for(const r of range){
  const model=models.get(r.key);
  if(!model)continue;
  const pred=adjusted(model,r);
  check(pred>0);
  const base=money(model.baseline*r.area);
  add(validation,local(r),[base,pred,money((base+pred)/2)].map(v=>Math.abs(v/r.actual-1)));
  add(calibration,local(r),Math.abs(Math.log(r.actual/pred)));
 }
 for(const [key,losses] of validation){
  if(losses.length<30)continue;
  const scores=[0,1,2].map(i=>median(losses.map(v=>v[i])));
  selection.set(key,scores.indexOf(Math.min(...scores)));
 }
 const widths=new Map();
 for(const [k,v] of calibration)if(v.length>=30)
  widths.set(k,Math.exp(v.sort((a,b)=>a-b)[Math.ceil(.9*(v.length+1))-1]));
 // Independent six-month comparator on the same scored targets. Never
 // borrow a target price or transfer the adjusted tree interval to it.
 const rates=new Map(),fineRates=new Map();
 const bin=r=>JSON.stringify([r.key,Math.floor(16*Math.log2(r.area))]);
 for(const group of fit.values())for(const r of group){
  add(rates,r.key,r.unit);add(fineRates,bin(r),r.unit);
 }
 for(const r of [...bias,...range]){
  add(rates,r.key,r.unit);add(fineRates,bin(r),r.unit);
 }
 for(const [k,v] of rates)rates.set(k,median(v));
 for(const [k,v] of fineRates){
  if(v.length<5)fineRates.delete(k);
  else fineRates.set(k,median(v));
 }
 // Sensitivity only. Multiple deeds can share a pattern. Do not remove
 // records, infer parcel identity, or change the test denominator.
 // The parent key includes region, city, district, class, type and broad area band.
 // Use the recorded area without rounding. Equal size never implies equal parcel.
 const exactKey=r=>JSON.stringify([r.key,r.area]);
 const exactRates=new Map(),narrow=new Map(),patterns=new Map(),patternRates=new Map();
 let repeatedTrainingRows=0;
 function indexPattern(r){
  if(!patterns.has(r.key))patterns.set(r.key,new Map());
  const group=patterns.get(r.key),signature=JSON.stringify([r.date,r.area,r.actual]);
  if(group.has(signature))repeatedTrainingRows++;
  else {
   group.set(signature,r.unit);
   add(narrow,bin(r),r.unit);
   add(exactRates,exactKey(r),r.unit);
  }
 }
 for(const group of fit.values())for(const r of group)indexPattern(r);
 for(const r of bias)indexPattern(r);
 // Freeze the first five months before screening month six. Compare only
 // distinct, eligible validation patterns with both estimators available.
 const allowed=new Set(),validationSeen=new Set(),tallies=new Map();
 const cachedExact=new Map(),cachedBand=new Map();
 const unitMedian=(key,index,cache)=>{
  if(!cache.has(key))cache.set(key,median([...index.get(key)]));
  return cache.get(key);
 };
 for(const r of range){
  const size=exactKey(r),areaBin=bin(r);
  if(!models.has(r.key)||(exactRates.get(size)?.length??0)<5)continue;
  const signature=JSON.stringify([size,r.date,r.actual]);
  if(validationSeen.has(signature))continue;
  validationSeen.add(signature);
  const k=local(r);
  if(!tallies.has(k))tallies.set(k,{count:0,delta10:0,delta20:0});
  const t=tallies.get(k),actual=money(r.actual);
  const a=errorAt(money(unitMedian(areaBin,narrow,cachedBand)*r.area),actual,null);
  const b=errorAt(money(unitMedian(size,exactRates,cachedExact)*r.area),actual,null);
  t.count++;t.delta10+=Number(b.within10)-Number(a.within10);
  t.delta20+=Number(b.within20)-Number(a.within20);
 }
 for(const [key,t] of tallies)
  if(t.count>=30&&t.delta10>0&&t.delta20>=0)allowed.add(key);
 for(const r of range)indexPattern(r);
 for(const [key,group] of patterns)if(group.size>=5)patternRates.set(key,median([...group.values()]));
 // A narrow bin needs five distinct training patterns. Preserve every
 // target and retain the original selector for paired comparisons.
 for(const index of [narrow,exactRates])for(const [key,units] of index){
  if(units.length<5)index.delete(key);
  else index.set(key,median(units));
 }
 const scored=[],groups=new Map(),cohorts=new Map();
 for(const r of test){
  const model=models.get(r.key);
  if(!model)continue;
  if(!cohorts.has(r.key))cohorts.set(r.key,{
   path:[r.region,r.city,r.district,r.segment,r.type],areaFrom:2**Math.floor(Math.log2(r.area)),
   rows:[]
  });
  const cohort=cohorts.get(r.key);

  const point=adjusted(model,r),w=widths.get(local(r));
  const band=w===undefined?null:[money(point/w),money(point*w)];
  const record={baseline:money(model.baseline*r.area),tree:money(estimate(model.tree,r)),
   adjusted:point,actual:money(r.actual),band};
  const peer=fineRates.get(bin(r));
  record.sixMonth=money(rates.get(r.key)*r.area);
  record.patternFallback=!patternRates.has(r.key);
  record.patternMedian=record.patternFallback?record.sixMonth:money(patternRates.get(r.key)*r.area);
  record.narrowPattern=narrow.has(bin(r));
  record.areaPattern=record.narrowPattern?money(narrow.get(bin(r))*r.area):record.patternMedian;
  record.exact=exactRates.has(exactKey(r));
  record.sameArea=record.exact?money(exactRates.get(exactKey(r))*r.area):record.areaPattern;
  record.useExact=record.exact&&allowed.has(local(r));
  cohort.rows.push(record);
  record.fineArea=peer!==undefined;
  record.areaPeer=money((peer??rates.get(r.key))*r.area);
  record.selected=[record.baseline,point,money((record.baseline+point)/2)][selection.get(local(r))??0];
  check(record.actual>0&&point>0&&(!band||band[0]<=point&&point<=band[1]));
  scored.push(record);
  for(const parts of [['city',r.region,r.city],['district',r.region,r.city,r.district],
    ['class',r.segment],...(r.type?[['type',r.segment,r.type]]:[])])
    add(groups,JSON.stringify(parts),record);
 }
 const segments=[];
 for(const [key,values] of groups)if(values.length>=30){
  const [level,...path]=JSON.parse(key);
  segments.push({level,path,...metrics(values)});
 }
 // Report matched cells separately from overlapping marginal slices.
 // Suppress cells with fewer than 30 scored targets, including their labels.
 const cells=[];
 for(const {rows,path,areaFrom} of cohorts.values())if(rows.length>=30)
  cells.push({level:'cell',path,areaFrom,areaTo:2*areaFrom,...areaComparison(rows)});
 cells.sort((a,b)=>b.count-a.count||JSON.stringify(a.path).localeCompare(JSON.stringify(b.path))||a.areaFrom-b.areaFrom);
 return {cells,validationGroups:allowed.size,version:'LOCAL_TREE_1',repeatedTrainingRows,selectionGroups:selection.size,intervalTarget:'adjusted',nominalCoveragePct:90,counts,adjustedGroups:factors.size,
  calibratedGroups:widths.size,abstained:test.length-scored.length,...metrics(scored),segments,
  productionAuthorized:false,independentlyVerified:false,parcelAccuracyEstablished:false};
}
module.exports={analyzeTree};
