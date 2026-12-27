'use strict';
const {number}=require('./instant-market-study');
const {localFit}=require('./avm-local-models');

function features(p){
 const width=number(p?.streetWidth),frontage=number(p?.frontage),sides=number(p?.sides);
 const zoning=typeof p?.zoning==='string'?p.zoning.trim().normalize('NFKC').toLowerCase():'';
 if(!(width>0&&width<=500&&frontage>0&&frontage<=10000&&Number.isInteger(sides)&&sides>=1&&sides<=4&&zoning&&zoning.length<=80))return null;
 return {width,frontage,sides,zoning};
}
function compareParcels(points,area,details){
 const target=features(details?.subject);
 const rows=[];
 if(target&&Array.isArray(details?.sales))for(const point of points){
  const p=features(details.sales[point.index]);
  if(!p||p.zoning!==target.zoning)continue;
  const distance=point.km/5+Math.abs(Math.log(point.area/area))+
    Math.abs(Math.log(p.width/target.width))+Math.abs(Math.log(p.frontage/target.frontage))+
    Math.abs(p.sides-target.sides);
  rows.push({unit:point.unit,weight:1/(1+distance)});
 }
 const comparable=rows.sort((a,b)=>a.unit-b.unit);
 let weightedTotal=null;
 if(comparable.length>=5){
  const half=comparable.reduce((sum,r)=>sum+r.weight,0)/2;
  let cumulative=0;
  for(const r of comparable){
   cumulative+=r.weight;
   if(cumulative>=half){weightedTotal=r.unit*area;break;}
  }
 }
 return {areaModels:localFit(points)(area),matched:rows.length,weightedTotal,subjectComplete:Boolean(target),
  researchOnly:true,calibrated:false,transactionAuthorized:false};
}
module.exports={compareParcels};

// Only use rows already admitted by spatialLandReview. No inferred premiums.
// Index ratios are supplied by the analyst and must share a documented basis.
const {propertyKey}=require('./paired-errors');
const {extractCoordinates}=require('./instant-market-study');
const {isoDate}=require('./saudi-open-data-research');
const key=x=>typeof x==='string'?propertyKey(x).replace(/[\s\u200b-\u200f\u061c]/g,''):'';
function cadastral(x){
 const s=key(x);
 return /\d/.test(s)&&/^[\p{L}0-9/-]+$/u.test(s)?s.replace(/(^|\D)0+(?=\d)/g,'$1'):'';
}
function documented(s){
 const k=key(s);
 return /[\p{L}0-9]/u.test(k)&&!/^(?:0+|none|na|n\/a|unknown|غيرمحدد|بدون|null)$/.test(k);
}
function attributes(p,date){
 const f=features(p),depth=number(p?.depth);
 const plan=cadastral(p?.plan),parcel=cadastral(p?.parcel);
 const known=isoDate(p?.known);
 if(!f||!plan||!parcel||plan==='0'||parcel==='0'||!(depth>0&&depth<=10000)||
    !['CORNER','OTHER'].includes(p.corner)||(p.corner==='CORNER'&&f.sides<2)||
    !known||known>=date||!documented(p.evidence)||!documented(p.zoning))return null;
 return {...f,depth,plan,parcel,known,corner:p.corner};
}
function parcelRange(points,area,details,{sales,date,subject}){
 const rows=[],values=[];
 const out={rows,matched:0,range:null,finalValue:null,transactionAuthorized:false};
 const target=attributes(details?.subject,date);
 if(!target||details.subject.condition!=='VACANT')return {...out,hold:'SUBJECT'};
 const counts=new Map(),records=[];
 for(const point of points){
  const sale=sales[point.index],p=details.sales?.[point.index];
  const loc=extractCoordinates(sale.location);
  const ids=['ref:'+key(sale.sourceRecordId),'pin:'+loc.lat+','+loc.lng];
  if(cadastral(p?.plan)&&cadastral(p?.parcel))ids.push(JSON.stringify([cadastral(p.plan),cadastral(p.parcel)]));
  for(const id of ids)counts.set(id,(counts.get(id)||0)+1);
  records.push({point,sale,p,ids});
 }
 function assess({point,sale,p,ids},row){
  const a=attributes(p,date);
  if(!a)return 'FIELDS';
  if(!point.km||target.parcel===a.parcel&&target.plan===a.plan)return 'SELF';
  if(ids.some(id=>counts.get(id)>1))return 'REPEAT';
  if(p.condition!=='VACANT'||p.saleKind!=='INDEPENDENT')return 'SALE';
  if(point.age<=0||!isoDate(sale.date)||a.known<isoDate(sale.date))return 'DATE';
  if(a.plan!==target.plan||a.zoning!==target.zoning||a.corner!==target.corner||
     a.sides!==target.sides||sale.landSubtype!==subject.landSubtype)return 'TYPE';
  // Conservative research envelope, not fitted on closed transactions.
  if(point.km>3||point.age>180||[point.area/area,a.width/target.width,
     a.frontage/target.frontage,a.depth/target.depth].some(v=>v<0.8||v>1.25))return 'FIT';
  const time=number(p.timeFactor),space=number(p.spaceFactor);
  if(!(time>0&&space>0&&documented(p.basis)&&key(p.basis)===key(details.subject.basis)))return 'BASIS';
  const adjusted=point.unit*time*space*area;
  if(!(adjusted>=0.01&&adjusted<=1e15))return 'BASIS';
  Object.assign(row,{time,space,adjusted});
  values.push(adjusted);
  return null;
 }
 for(const record of records){
  const row={index:record.point.index};
  row.reason=assess(record,row);
  rows.push(row);
 }
 out.matched=values.length;
 if(values.length<5)return {...out,hold:'SAMPLE'};
 // Do not mistake convergence caused solely by manual adjustments for evidence.
 const raw=records.filter((_,i)=>!rows[i].reason).map(r=>r.point.unit);
 const low=Math.min(...values),high=Math.max(...values);
 out.rawRatio=Math.max(...raw)/Math.min(...raw);
 out.adjustedRatio=high/low;
 if(out.rawRatio>1.5&&out.adjustedRatio<=1.5)return {...out,hold:'COMPRESSION'};
 if(high/low>1.5)return {...out,hold:'SPREAD'};
 return {...out,hold:null,range:{low,high}};
}
module.exports.parcelRange=parcelRange;
