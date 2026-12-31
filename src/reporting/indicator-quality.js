'use strict';
const {key,ref}=require('../lifecycle/study-scope');
const {strictCalendarDateMs}=require('../validation/strict-calendar-instant');
const dims=['region','city','district','kind','classification'];
const period=r=>r.year+'-Q'+r.quarter;
const positive=n=>Number.isFinite(n)&&n>0;
const signature=r=>JSON.stringify([period(r),...dims.map(k=>key(r[k]))]);
const day=v=>typeof v==='string'&&v.length===10&&Number.isFinite(strictCalendarDateMs(v));

// Coverage counts published groups, never contracts or independent sales.
// A repeated group contributes to the denominator but never to usable evidence.
function qualityIndex(rows){
 const groups=new Map(),levels=new Map();
 for(const r of rows){
  const id=signature(r);
  if(groups.has(id))groups.get(id).copies++;
  else groups.set(id,{r,copies:1});
 }
 const keys=r=>{
  const path=[period(r),...dims.map(k=>key(r[k]))];
  return [...[2,3,4,6].map(n=>JSON.stringify(path.slice(0,n))),
   JSON.stringify(['type',path[0],path[1],path[4],path[5]])];
 };
 for(const {r,copies} of groups.values()){
  const rent=positive(r.reportedRentSar),unit=positive(r.reportedRentPerSqmSar);
  const status=copies>1?'DUPLICATE':!dims.every(k=>ref(r[k]))?'SCOPE':
   !Number.isSafeInteger(r.count)||r.count<3?'THIN':!rent&&!unit?'MISSING':
   !rent||!unit?'PARTIAL':'COMPLETE';
  for(const k of keys(r)){
   const v=levels.get(k)||{total:0,complete:0,partial:0,missing:0,thin:0,duplicate:0,scope:0};
   v.total++;v[status.toLowerCase()]++;levels.set(k,v);
  }
 }
 return r=>{
  const coverage=keys(r).map(k=>levels.get(k));
  if(!coverage[3])throw Error('INDICATOR_SCOPE');
  const status=Object.keys(coverage[3]).find(k=>k!=='total'&&coverage[3][k]).toUpperCase();
  return {status,coverage};
 };
}

function matchesPlace(location,city,district){
 const words=v=>' '+key(v).replace(/[^\p{L}\p{N}]+/gu,' ').trim()+' ';
 return [city,district].every(v=>ref(v)&&words(location).includes(words(v)));
}
function matchesUse(x,kind,classification){
 const translations={'محل':'shop','شقة':'apartment','دور':'floor','فيلا':'villa','دوبلاكس':'duplex',
  'مكتب':'office','معرض تجاري':'showroom','استديو':'studio'};
 if(x.kind==='commercial'&&key(classification)!=='تجاري')return false;
 if(!['commercial','complex','land'].includes(x.kind))return false;
 return [key(kind),translations[key(kind)]].includes(key(x.use));
}
function rentEvidence(r,asOf){
 const end=Date.UTC(r.year,r.quarter*3,0);
 const lag=day(asOf)?(strictCalendarDateMs(asOf)-end)/86400000:NaN;
 return {days:Number.isSafeInteger(lag)&&lag>=0?lag:null,
  rent:positive(r.reportedRentSar),unit:positive(r.reportedRentPerSqmSar)};
}
function bindIndicator(x,r,quality,observed){
 // A previous selection's quality must not upgrade a new or mutated row.
 const own=qualityIndex([r])(r).status;
 if(!quality||![own,'DUPLICATE'].includes(quality.status))throw Error('INDICATOR_MISMATCH');
 const m=x.market;
 if(!matchesUse(x,r.kind,r.classification)||!matchesPlace(m?.location,r.city,r.district)||!ref(m?.location)||!ref(m.right)||!ref(x.propertyRef)||!day(x.asOf)||!day(observed)||
   observed>x.asOf||!Number.isInteger(r.year)||![1,2,3,4].includes(r.quarter)||
   Date.UTC(r.year,r.quarter*3,0)>strictCalendarDateMs(observed))throw Error('INDICATOR_DATE');
 const link={propertyRef:x.propertyRef,caseId:x.caseId,asOf:x.asOf,location:m.location,right:m.right,
  kind:x.kind,use:x.use,observed,period:period(r),segment:dims.map(k=>r[k]),
  source:r.sourceFilename,row:r.sourceRow,status:quality.status,coverage:quality.coverage};
 if(!consistent(link,x.asOf))throw Error('INDICATOR_MISMATCH');
 return link;
}
function confidence(x,sales){
 const a=x.market?.indicator;
 const valid=a&&consistent(a,x.asOf)&&matchesUse(x,a.segment[3],a.segment[4])&&matchesPlace(a.location,a.segment[1],a.segment[2])&&['caseId','propertyRef','asOf','kind','use'].every(k=>x[k]===a[k])&&
  a.location===x.market.location&&a.right===x.market.right&&day(a.observed)&&a.observed<=x.asOf;
 const rent=!a?'UNLINKED':!valid?'STALE':a.status;
 const valuation=positive(sales.datedIndication)&&sales.supported>=5?'INDICATIVE':'INSUFFICIENT';
 return {valuation,rent,leaseHold:Boolean(a)&&rent!=='COMPLETE',
  income:rent==='COMPLETE'?'CONTEXT_ONLY':'INSUFFICIENT',
  transactionAuthorized:false,sourceAuthenticated:false};
}


// Validate exported group arithmetic without exporting rows or property coordinates.
function consistent(a,asOf){
 if(!a)return a===null;
 const m=/^(20\d\d)-Q([1-4])$/.exec(a.period);
 if(!m||!day(a.observed)||a.observed>asOf||Date.UTC(+m[1],+m[2]*3,0)>strictCalendarDateMs(a.observed)||
   !Number.isSafeInteger(a.row)||a.row<2||!(/^[A-Za-z0-9-]+\.csv$/).test(a.source)||
   !Array.isArray(a.segment)||a.segment.length!==5||!a.segment.every(ref)||
   !Array.isArray(a.coverage)||a.coverage.length!==5)return false;
 const fields=['complete','partial','missing','thin','duplicate','scope'];
 return a.coverage.every((v,i)=>v.total>0&&fields.every(k=>Number.isSafeInteger(v[k])&&v[k]>=0&&(!i||v[k]<=a.coverage[i===4?0:i-1][k]))&&
  fields.reduce((n,k)=>n+v[k],0)===v.total)&&a.coverage[3].total===1&&
  fields.some(k=>a.status===k.toUpperCase()&&a.coverage[3][k]===1&&a.coverage[4][k]>0);
}
module.exports={rentEvidence,qualityIndex,bindIndicator,confidence,consistent,matchesUse};
