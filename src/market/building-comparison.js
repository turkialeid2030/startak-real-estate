'use strict';
const {selectedSales,number,median,extractCoordinates,distanceKm}=require('./instant-market-study');
const {resolveStudyAsOf}=require('./study-asof');
const {money}=require('../engines/financial/precision');

// This review compares built-area prices, never business value or land rates.
// No adjustment coefficients or training labels are inferred from missing inputs.
const supported=type=>['RESIDENTIAL_BUILDING','RESIDENTIAL_VILLA','RESIDENTIAL_COMPOUND',
 'COMMERCIAL_COMPLEX','COMMERCIAL_MALL','OFFICE_TOWER','WAREHOUSE'].includes(type);
function buildingCandidates(subject,sales,date){
 const clock=resolveStudyAsOf(date);
 if(!supported(subject?.assetType)||!clock.userSelected||clock.issues.length||
    (subject.valuationDate&&subject.valuationDate!==date))return {reason:'SCOPE',points:[]};
 const now=Date.parse(clock.date+'T00:00:00Z');
 const {eligibleSales,location,issues}=selectedSales({subject,sales,asOf:new Date(now)});
 // This panel compares sale rates only. It does not calculate income or rent.
 const incomeOnly=['RENTABLE_AREA_REQUIRED','OCCUPANCY_INVALID','EXPENSE_RATIO_INVALID','CAP_RATE_INVALID'];
 if(issues.some(code=>!incomeOnly.includes(code))||!location||!(number(subject.builtArea)>0))return {reason:'SOURCE',points:[]};
 const points=[],seen=new Set();
 const indices=new Map(sales.map((sale,i)=>[sale,i]));
 for(const sale of eligibleSales){
  const point=extractCoordinates(sale.location);
  const km=distanceKm(location,point);
  if(km===null||typeof sale.sourceRecordId!=='string'||!sale.sourceRecordId.trim())continue;
  const area=number(sale.builtArea),unit=number(sale.price)/area;
  if(!Number.isFinite(unit)||unit>1e15||unit<=0)return {reason:'RANGE',points:[]};
  // Multiple provider IDs for the same observed event need human reconciliation.
  const key=JSON.stringify([point.lat,point.lng,sale.date,area]);
  if(seen.has(key))return {reason:'COLLISION',points:[]};
  seen.add(key);
  points.push({index:indices.get(sale),days:(now-Date.parse(sale.date))/86400000,
   year:Number(sale.date.slice(0,4)),km,unit});
 }
 points.sort((a,b)=>a.days-b.days||a.km-b.km||a.index-b.index);
 return {reason:null,year:Number(clock.date.slice(0,4)),points};
}
function attributes(row,year){
 const use=typeof row?.use==='string'?row.use.trim().normalize('NFKC').toLowerCase():'';
 const reference=typeof row?.reference==='string'?row.reference.trim():'';
 const width=number(row?.streetWidth),frontage=number(row?.frontage),built=number(row?.built);
 if(!Number.isInteger(year)||!use||use.length>80||!/[\p{L}\p{N}]/u.test(use)||reference.length<3||reference.length>100||
  !/^[\p{L}\p{N}][\p{L}\p{N} ._/-]*$/u.test(reference)||/^(.)\1+$|^(?:n\/?a|none|null|test|غير متاح)$/iu.test(reference)||
  !Number.isInteger(built)||built<1000||built>year||!(width>0&&width<=500&&frontage>0&&frontage<=10000))return null;
 return {use,width,frontage,age:year-built};
}
function reviewBuilding({subject,sales,date,profiles}){
 const {points,year,reason}=buildingCandidates(subject,sales,date);
 const target=attributes(profiles?.subject,year);
 const matched=[],rejected={missing:0,use:0,age:0,street:0,frontage:0};
 const near=(a,b)=>a>=b*.8&&a<=b*1.2;
 if(target)for(const p of points){
  const other=attributes(profiles[p.index],p.year);
  if(!other)rejected.missing++;
  else if(other.use!==target.use)rejected.use++;
  else if(Math.abs(other.age-target.age)>5)rejected.age++;
  else if(!near(other.width,target.width))rejected.street++;
  else if(!near(other.frontage,target.frontage))rejected.frontage++;
  else matched.push(p);
 }
 const hold=reason||(!target?'SUBJECT':matched.length<5?'SAMPLE':null);
 const bands=[];
 for(const [days,radius] of [[180,1],[180,3],[365,5]]){
  const values=matched.filter(p=>p.days<=days&&p.km<=radius).map(p=>p.unit);
  // Deleting either endpoint bounds every leave-one-out median. This is
  // a sensitivity range, not a statistical confidence interval.
  values.sort((a,b)=>a-b);
  const sensitivity=!hold&&values.length>=6?
   {low:money(median(values.slice(0,-1))),high:money(median(values.slice(1)))}:null;
  bands.push({days,radius,count:values.length,sensitivity,
   medianSarPerSqm:!hold&&values.length>=5?money(median(values)):null});
 }
 return {hold,bands,rejected,matched:matched.length,candidates:points.length,
  independentlyVerified:false,transactionAuthorized:false,calibrated:false};
}
module.exports={supported,buildingCandidates,reviewBuilding};
