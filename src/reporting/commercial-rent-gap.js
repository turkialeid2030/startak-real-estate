'use strict';
const {importHistory}=require('./saudi-rent-indicator-history');
const {reviewRentIndicator}=require('./saudi-rent-indicator-snapshot');
const {key}=require('../lifecycle/study-scope');
const kinds={'محل':'RETAIL_SHOP','مكتب':'OFFICE','معرض تجاري':'SHOWROOM'};
const measures=['MEAN_ANNUAL_SAR_PER_UNIT','MEAN_ANNUAL_SAR_PER_SQM'];

// Compare only the original publisher's matching quarter. Never pool contracts,
// infer a missing denominator or turn an archive declaration into a verified rent.
function commercialGap(row,archive,segment,asOf){
 if(row.classification!=='تجاري'||!Object.hasOwn(kinds,row.kind))return null;
 const kind=kinds[row.kind],base={kind,sourceAuthenticated:false,transactionAuthorized:false,metrics:[]};
 if(!segment||kind!==segment.kind||!segment.subtype?.trim()||!asOf)return {...base,status:'SCOPE'};
 const date=m=>new Date(Date.UTC(row.year,m,1)).toISOString().slice(0,10);
 const start=date(row.quarter*3-3),end=new Date(Date.UTC(row.year,row.quarter*3,0)).toISOString().slice(0,10);
 const context={city:row.city,district:row.district,kind,subtype:segment.subtype,areaBasis:segment.areaBasis,asOf};
 const buckets=measures.map(()=>[]);
 let rejected=0;
 try{
  for(const x of importHistory(JSON.stringify(archive)).records){
   if(x.kind!==kind||key(x.city)!==key(row.city)||key(x.district)!==key(row.district))continue;
   const i=measures.indexOf(x.metric);
   const audit=reviewRentIndicator(x,context);
   if(i<0||x.sourceId!=='REGA'||x.periodStart!==start||x.periodEnd!==end||
    audit.flags.length||!(audit.referenceMetricExVatSar>0)){rejected++;continue;}
   buckets[i].push({value:audit.referenceMetricExVatSar,count:x.sampleCount,ref:x.sourceRef,observed:x.observedDate});
  }
 }catch{return {...base,status:'INVALID'};}
 const metrics=buckets.map((rows,i)=>{
  const published=i===0?row.reportedRentSar:row.reportedRentPerSqmSar;
  if(!rows.length)return {status:'ABSENT'};
  if(new Set(rows.map(x=>JSON.stringify([x.value,x.count,x.ref]))).size!==1||
   rows.some(x=>x.count!==row.count||(published!==null&&published!==x.value)))return {status:'CONFLICT'};
  return {status:'DECLARED',...rows[0]};
 });
 if(metrics.every(x=>x.status==='DECLARED')&&metrics[0].ref!==metrics[1].ref)
  return {...base,status:'CONFLICT',rejected};
 const n=metrics.filter(x=>x.status==='DECLARED').length;
 return {...base,metrics,rejected,status:metrics.some(x=>x.status==='CONFLICT')?'CONFLICT':
  n===2?'CONTEXT':n?'PARTIAL':'ABSENT'};
}
module.exports={commercialGap};
