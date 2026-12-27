'use strict';
const {compareParcels,parcelRange}=require('./parcel-comparison');
const {fit,predict}=require('./avm-research');
const {selectedSales,median,extractCoordinates,distanceKm,number}=require('./instant-market-study');
const {resolveStudyAsOf}=require('./study-asof');
const {assertPlainJson}=require('../validation/plain-json-boundary');
const {sha256Hex}=require('../crypto/sha256');

function check(ok){if(!ok)throw Error('LAND_REVIEW_INPUT');}
function compareEstimate(total,estimate){
 const n=number(estimate);
 if(!(Number.isFinite(total)&&total>0&&n>0&&n<=1e15))return null;
 const gapPct=100*(n-total)/total;
 return Number.isFinite(gapPct)?{differenceSar:n-total,gapPct,reviewRequired:Math.abs(gapPct)>=20}:null;
}
function spatialLandReview(input){
 assertPlainJson(input);
 const {subject,sales,date}=input;
 const clock=resolveStudyAsOf(date);
 check(!clock.issues.length&&clock.userSelected&&date===clock.date&&subject.assetType==='LAND'&&
   (!subject.valuationDate||subject.valuationDate===date)&&Array.isArray(sales)&&sales.length<=2000);
 const area=number(subject.landArea);
 const {eligibleSales,issues,location}=selectedSales({subject,sales,asOf:new Date(date+'T00:00:00Z')});
 const holds=[];
 if(!location||!(area>0)||!['RAW','SERVICED','RESIDENTIAL','COMMERCIAL','AGRICULTURAL'].includes(subject.landSubtype))holds.push('SUBJECT');
 if(issues.length)holds.push('SOURCE');
 const seen=new Set(),points=[];
 let duplicates=0,missing=0;
 for(const sale of eligibleSales){
  const p=extractCoordinates(sale.location);
  const km=distanceKm(location,p);
  const host=new URL(sale.sourceUrl).hostname.toLowerCase();
  if(km===null||typeof sale.sourceRecordId!=='string'||!sale.sourceRecordId.trim()||/(^|\.)earthapp\.com\.sa\.?$/.test(host)){
   missing++;continue;
  }
  const price=number(sale.price),size=number(sale.landArea);
  const key=JSON.stringify([p.lat,p.lng,sale.date,size]);
  if(seen.has(key)){duplicates++;continue;}
  seen.add(key);
  points.push({index:sales.indexOf(sale),area:size,km,age:(Date.parse(date)-Date.parse(sale.date))/86400000,unit:price/size});
 }
 if(duplicates)holds.push('COLLISION');
 if(points.length<3)holds.push('SAMPLE');
 if(points.some(p=>!Number.isFinite(p.unit)||p.unit>1e15||p.unit*area>1e15))holds.push('RANGE');
 const bands=[];
 for(const days of [180,365])for(const radius of [1,3,5]){
  const rows=points.filter(p=>p.age<=days&&p.km<=radius);
  const unit=!holds.length&&rows.length>=3?median(rows.map(p=>p.unit)):null;
  bands.push({days,radius,count:rows.length,unit,total:unit===null?null:unit*area});
 }
 const total=bands[5].total;
 // O(n log n) leave-one-out median. Never show a two-sale estimate.
 let sensitivity=null;
 if(total!==null&&points.length>=4){
  const sorted=points.map(p=>p.unit).sort((a,b)=>a-b);
  sensitivity={low:median(sorted.slice(0,-1))*area,high:median(sorted.slice(1))*area};
 }
 const avm=total!==null&&points.length>=5?predict(fit(points),area):null;
 check(!avm||avm.totals.baseline===total);
 const parcel=avm?compareParcels(points,area,input.details):null;
 if(parcel&&input.details?.review===true){
  parcel.review=parcelRange(points,area,input.details,input);
  parcel.weightedTotal=null;
 }
 return {parcel,avm,date,area,holds,bands,total,sensitivity,missing,duplicates,excluded:sales.length-eligibleSales.length,
  fingerprint:sha256Hex(JSON.stringify(input)),certified:false,transactionAuthorized:false,independentlyVerified:false};
}
module.exports={spatialLandReview,compareEstimate};
