'use strict';
const {propertyKey,errorAt,summarize}=require('./paired-errors');
const {money}=require('../engines/financial/precision');

// Training-only sensitivity experiment. Missing identifiers are retained
// in both arms and counted separately, never treated as verified parcels.
function parcelSensitivity(groups,targets,fits,fit,predict){
 const norm=x=>typeof x==='string'?propertyKey(x).replace(/\s+/g,' '):'';
 const parcels=new Map();
 let identifiable=0,unidentified=0;
 for(const points of groups.values())for(const p of points){
  const r=p.source;
  const fields=[r.region,r.city,r.district,r.planNumber,r.parcelNumber].map(norm);
  if(fields.some(v=>!v||/^(0+|none|null|n\/a|غير محدد|بدون)$/.test(v))||
     !fields.slice(3).every(v=>v.length<=130&&/\d/.test(v))){
   unidentified++;continue;
  }
  identifiable++;
  const key=JSON.stringify(fields);
  if(!parcels.has(key))parcels.set(key,{area:r.area,days:new Map(),points:[]});
  const entry=parcels.get(key);
  entry.points.push(p);
  if(r.area!==entry.area)entry.areaChange=true;
  if(entry.days.has(r.date)&&entry.days.get(r.date)!==r.price)entry.priceChange=true;
  entry.days.set(r.date,r.price);
 }
 if(!identifiable)return {identifiable,unidentified,status:'NO_PARCEL_COVERAGE',paired:null};
 return {identifiable,unidentified,keys:parcels.size,status:'RESEARCH_ONLY',
  either:compare(e=>e.areaChange||e.priceChange),
  area:compare(e=>e.areaChange),
  sameDayPrice:compare(e=>e.priceChange)};
 function compare(flag){
  const excluded=new Set();
  let flaggedKeys=0;
  for(const e of parcels.values()){
   if(!flag(e))continue;
   flaggedKeys++;
   for(const p of e.points)excluded.add(p);
  }

  const revised=new Map();
  for(const [key,points] of groups){
   if(!fits.has(key))continue;
   const kept=points.filter(p=>!excluded.has(p));
   if(kept.length!==points.length)revised.set(key,kept.length>=5?fit(kept):null);
  }
  const before=[],after=[],affectedBefore=[],affectedAfter=[];
  let lost=0,better=0,worse=0;
  for(const row of targets){
   if(!fits.has(row.key))continue;
   const rates=fits.get(row.key).rates;
   const changed=revised.has(row.key);
   const next=changed?revised.get(row.key):rates;
   if(!next){lost++;continue;}
   const score=model=>errorAt(money(predict(model,row.area).totals.ensemble),money(row.actual),null);
   const a=score(rates),b=changed?score(next):a;
   before.push(a);after.push(b);
   if(changed){
    affectedBefore.push(a);affectedAfter.push(b);
    if(b.apePct<a.apePct)better++;
    if(b.apePct>a.apePct)worse++;
   }
  }
  const pair=(a,b)=>a.length?{before:summarize(a),after:summarize(b)}:null;
  return {flaggedKeys,removed:excluded.size,lost,better,worse,unchangedAffected:affectedBefore.length-better-worse,
   paired:pair(before,after),affected:pair(affectedBefore,affectedAfter)};
 }
}
module.exports={parcelSensitivity};
