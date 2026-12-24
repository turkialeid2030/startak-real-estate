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
