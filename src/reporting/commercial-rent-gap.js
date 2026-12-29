'use strict';
const {importHistory}=require('./saudi-rent-indicator-history');
const {reviewRentIndicator}=require('./saudi-rent-indicator-snapshot');
const {key,dated,ref}=require('../lifecycle/study-scope');
const kinds={'محل':'RETAIL_SHOP','مكتب':'OFFICE','معرض تجاري':'SHOWROOM'};
const measures=['MEAN_ANNUAL_SAR_PER_UNIT','MEAN_ANNUAL_SAR_PER_SQM'];

// Compare only the original publisher's matching quarter. Never pool contracts,
// infer a missing denominator or turn an archive declaration into a verified rent.
function commercialGap(row,archive,segment,asOf){
 if(row.classification!=='تجاري'||!Object.hasOwn(kinds,row.kind))return null;
 const kind=kinds[row.kind],base={kind,sourceAuthenticated:false,transactionAuthorized:false,metrics:[]};
 if(!segment||kind!==segment.kind||!segment.subtype?.trim()||!asOf)return {...base,status:'SCOPE'};
 const {start,end}=quarterBounds(row.year,row.quarter);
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

// Read-only comparison, separate from authenticated leases and valuation inputs.
// The commercial table displays avg per m², while sumDeals counts all deals.
// sumMaxCount is checked as an arithmetic denominator only.
const units={shop:'محل',office_space:'مكتب',trade_exhibition:'معرض تجاري'};
const cities=new Map([
 ['الرياض',[21282,'الرياض']],['جدة',[18394,'مكة المكرمة']],['مكة المكرمة',[15423,'مكة المكرمة']],
 ['الدمام',[11048,'المنطقة الشرقية']],['المدينة المنورة',[14001,'المدينة المنورة']]
]);
// Arithmetic reconciliation, never an attribution to excluded leases.
// The two aggregates may have different publication times or populations.
function reconcileCounts(count,deals,denominator){
 const file=Number.isSafeInteger(count)&&count>0?count:null;
 const balance=file===null?null:file-denominator;
 const pattern=file===null?'UNKNOWN':file>deals?'ABOVE_DEALS':
  file===deals?(file===denominator?'ALL_EQUAL':'DEALS_ONLY'):
  file===denominator?'DENOMINATOR_ONLY':file<denominator?'BELOW_BOTH':'BETWEEN';
 return {file,pattern,dealsLessDenominator:deals-denominator,fileLessDenominator:balance,
  independenceVerified:false,causeVerified:false};
}
// Calendar dates are inclusive Saudi civil dates, never UTC timestamps
// inferred from the service request. A quarter label alone proves no cutoff.
function quarterBounds(year,quarter){
 const iso=(month,day)=>new Date(Date.UTC(year,month,day)).toISOString().slice(0,10);
 return {start:iso(quarter*3-3,1),end:iso(quarter*3,0)};
}
function timing(r,context){
 const {start,end}=quarterBounds(r.year,r.quarter);
 const p=r.periodEvidence,asOf=context?.asOf;
 const result=status=>({start,end,status,verified:false,days:dated(asOf)&&asOf>=end?
  (Date.parse(asOf)-Date.parse(end))/86400000:null});
 if(asOf!=null&&asOf!==''&&!dated(asOf))return result('INVALID');
 if(asOf&&asOf<end)return result('OPEN');
 if(p!==undefined){
  if(!p||![p.periodStart,p.periodEnd,p.publishedDate,p.observedDate].every(dated)||
   !ref(p.sourceRef)||p.periodStart>p.periodEnd||p.periodEnd>p.publishedDate||
   p.publishedDate>p.observedDate)return result('INVALID');
  if(p.periodStart!==start||p.periodEnd!==end)return result('MISMATCH');
 }
 if(!asOf)return result('UNDATED');
 if(!p)return result('MISSING');
 if(!dated(context.fileObserved)||context.fileObserved<end)return result('INVALID');
 if(p.observedDate>asOf||context.fileObserved>asOf)return result('FUTURE');
 if((Date.parse(asOf)-Date.parse(end))/86400000>365)return result('STALE');
 return result('ALIGNED');
}
// Monthly observations describe the service table only. Missing rows
// never count as zeros, even when the remaining months sum to the quarter.
function monthReview(r,sources){
 if(r.monthly===undefined)return null;
 const fail=()=>{throw Error('REVIEW_MONTH');};
 if(!Array.isArray(r.monthly)||r.monthly.length!==3)fail();
 let count=0,base=0,sum=0;
 const ratios=r.monthly.map((m,i)=>{
  const month=(r.quarter-1)*3+i+1;
  if(!m||m.month!==month||typeof m.source!=='string'||!/^[a-f0-9]{64}$/.test(m.source)||m.source===r.digest)fail();
  // Identical district/month responses are shared across unit types.
  const id=r.digest+'-'+month;
  if(sources.has(id)&&sources.get(id)!==m.source)fail();
  sources.set(id,m.source);
  if(Object.keys(m).length===2)return null;
  const {sumDeals:n,sumMaxCount:d,sumRent:v}=m;
  if(Object.keys(m).length!==5||!Number.isSafeInteger(n)||!Number.isSafeInteger(d)||
   d<1||d>n||!Number.isFinite(v)||v<=0||v>1e13)fail();
  count+=n;base+=d;sum+=v;
  if(!Number.isSafeInteger(count)||!Number.isSafeInteger(base))fail();
  return 100*d/n;
 });
 if(new Set(r.monthly.map(m=>m.source)).size!==3)fail();
 const missing=ratios.includes(null);
 const conflict=count>r.sumDeals||base>r.sumMaxCount||sum>r.sumRent+.005||
  (!missing&&(count!==r.sumDeals||base!==r.sumMaxCount||
    Math.abs(sum-r.sumRent)>.005||Math.abs(sum/base-r.avg)>.005));
 const status=conflict?'CONFLICT':missing?'INCOMPLETE':'MATCH';
 const spread=status==='MATCH'?Math.max(...ratios)-Math.min(...ratios):null;
 const lastLowest=status==='MATCH'&&ratios[2]<Math.min(ratios[0],ratios[1]);
 return {status,ratios,spread,lastLowest};
}
// Isolated sensitivity to a user-specified annual NOI difference. Never
// infer a rent change from the ratio of the denominator to the deal count.
function incomeImpact(change,capPct,cost){
 if(![change,capPct,cost].every(Number.isFinite)||Math.abs(change)>1e12||
  capPct<.01||capPct>100||cost<.01||cost>1e13)return null;
 return {valueDelta:change*100/capPct,yieldPoints:change*100/cost,valuationEligible:false};
}
module.exports.incomeImpact=incomeImpact;
function commercialReview(raw){
 if(typeof raw!=='string'||raw.length>131072)throw Error('REVIEW_SIZE');
 const packet=JSON.parse(raw);
 if(packet?.schema!=='REGA_COMMERCIAL_REVIEW_1'||!Array.isArray(packet.rows)||
  !packet.rows.length||packet.rows.length>250)throw Error('REVIEW_SCHEMA');
 const evidenceByDigest=new Map(),months=new Map(),byMonth=new Map();
 const index=new Map(),districts=new Map(),ids=new Map(),sources=new Map(),periods=new Map();
 const scope=(r,k)=>JSON.stringify([r.city,key(r.district),r.year,r.quarter,key(k)]);
 const specific=v=>typeof v==='string'&&!!key(v)&&!['أخرى','اخرى','غير محدد','خارج حدود الأحياء','خارج حدود الاحياء','unknown','other','-'].includes(key(v));
 for(const r of packet.rows){
  // V10.1 had no city ID and was limited to Riyadh.
  const cityId=r?.city==='الرياض'&&r.cityId===undefined?21282:r?.cityId;
  if(!r||!cities.has(r.city)||cityId!==cities.get(r.city)[0]||!specific(r.district)||r.district.length>100||
   !Number.isSafeInteger(r.districtId)||r.districtId<1||!Number.isInteger(r.year)||r.year<2019||r.year>2099||
   ![1,2,3,4].includes(r.quarter)||typeof r.unitName!=='string'||!Object.hasOwn(units,r.unitName)||
   typeof r.digest!=='string'||!/^[a-f0-9]{64}$/.test(r.digest)||
   !Number.isSafeInteger(r.sumDeals)||!Number.isSafeInteger(r.sumMaxCount)||r.sumMaxCount<1||r.sumMaxCount>r.sumDeals||
   ![r.avg,r.sumRent].every(v=>Number.isFinite(v)&&v>0&&v<=1e13)||
   Math.abs(r.sumRent/r.sumMaxCount-r.avg)>0.005)throw Error('REVIEW_ROW');
  const p=r.periodEvidence;
  const evidence=p===undefined?'legacy':JSON.stringify([p?.periodStart,p?.periodEnd,p?.publishedDate,p?.observedDate,p?.sourceRef]);
  if(evidenceByDigest.has(r.digest)&&evidenceByDigest.get(r.digest)!==evidence)throw Error('REVIEW_PERIOD_CONFLICT');
  evidenceByDigest.set(r.digest,evidence);
  const k=scope(r,units[r.unitName]);
  if(index.has(k))throw Error('REVIEW_DUPLICATE');
  for(const [map,a,b] of [[districts,JSON.stringify([r.city,key(r.district)]),r.districtId],[ids,JSON.stringify([r.city,r.districtId]),key(r.district)],[sources,r.digest,scope(r,null)],[periods,scope(r,null),r.digest]]){
   if(map.has(a)&&map.get(a)!==b)throw Error('REVIEW_SCOPE');
   map.set(a,b);
  }
  byMonth.set(r,monthReview(r,months));
  index.set(k,r);
 }
 return (row,context)=>{
  const r=index.get(scope(row,row.kind));
  if(!r||row.classification!=='تجاري'||row.region!==cities.get(row.city)?.[1])return null;
  const delta=Number.isSafeInteger(row.count)&&row.count>0?r.sumDeals-row.count:null;
  const reconciliation=reconcileCounts(row.count,r.sumDeals,r.sumMaxCount);
  const period=timing(r,context);
  // Equal counts cannot establish contract identity. In a dated review
  // even a timely source must explain differences before showing its mean.
  const checks=[];
  if(period.status!=='ALIGNED')checks.push('PERIOD');
  if(delta!==0)checks.push('POPULATION');
  if(r.sumMaxCount!==r.sumDeals)checks.push('DENOMINATOR');
  if(r.sumMaxCount<3)checks.push('SAMPLE');
  const monthly=byMonth.get(r);
  if(monthly&&monthly.status!=='MATCH')checks.push('MONTHS');
  return {period,reconciliation,checks,monthly,delta,relativeDeltaPct:delta===null?null:100*delta/row.count,
   denominatorPct:100*r.sumMaxCount/r.sumDeals,
   agreement:delta===null?'UNKNOWN':delta===0?'COUNT_ONLY':'DISAGREE',
   confidenceInterval:null,valuationEligible:false,deals:r.sumDeals,denominator:r.sumMaxCount,reference:r.digest,
   displayedPerSqm:!checks.includes('MONTHS')&&r.sumMaxCount>=3&&(period.status==='UNDATED'||checks.length===0)?r.avg:null,transactionAuthorized:false,sourceAuthenticated:false};
 };
}
module.exports.commercialReview=commercialReview;
