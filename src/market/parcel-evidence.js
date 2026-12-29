'use strict';
const {extractCoordinates,distanceKm,number}=require('./instant-market-study');
const {resolveStudyAsOf}=require('./study-asof');
const {propertyKey}=require('./paired-errors');
const {isoDate}=require('./saudi-open-data-research');

// Compare transcribed facts only. Never substitute a district, asking price
// or map centre for a surveyed boundary. Return counts, not identifiers.
const text=x=>typeof x==='string'?propertyKey(x).replace(/\s+/g,' '):'';
const id=x=>{
 const v=text(x);
 return v.length<=130&&/[\p{N}\p{L}]/u.test(v)&&!/^(?:0+|none|null|n\/a|غير محدد|بدون)$/i.test(v)?v:'';
};
// A plan name or an unnumbered placeholder alone is not a cadastral number.
const cadastral=x=>/\d/.test(id(x))?id(x):'';
function inspectParcel({subject,date,deed,survey,earth=[],sales=[]},documentsOnly){
 const issues=new Set();
 const out={scopeRows:0,incomplete:0,different:0,duplicates:0,events:0,conflicts:0,
  distanceMetres:null,officialTitleVerified:false,transactionAuthorized:false,valuationEligible:false};
 const finish=()=>({...out,issues:[...issues],status:issues.size?'HOLD':'CONSISTENT_UNVERIFIED'});
 const day=resolveStudyAsOf(date);
 if(!day.userSelected||day.issues.length||day.date!==date||subject?.valuationDate!==date||
    !Array.isArray(earth)||!Array.isArray(sales)||earth.length>2500||sales.length>500000){
  issues.add('SCOPE');return finish();
 }
 const area=number(subject.landArea);
 const city=text(subject.city),district=text(subject.district);
 if(!city||!district||!(area>0)||area>1e9)issues.add('SUBJECT');
 for(const doc of [deed,survey]){
  if(!id(doc?.ref)||!cadastral(doc?.plan)||!cadastral(doc?.parcel)||!text(doc?.region)||
    !text(doc?.city)||!text(doc?.district)||!(number(doc?.area)>0)||
    !isoDate(doc?.date)||isoDate(doc.date)>date){issues.add('DOCUMENT');continue;}
  if(text(doc.city)!==city||text(doc.district)!==district)issues.add('LOCATION');
  if(number(doc.area)!==area)issues.add('AREA');
 }
 if(!issues.has('DOCUMENT')){
  if(id(deed.ref)===id(survey.ref))issues.add('REFERENCE');
  if(text(deed.region)!==text(survey.region))issues.add('LOCATION');
  if(cadastral(deed.plan)!==cadastral(survey.plan))issues.add('PLAN');
  if(cadastral(deed.parcel)!==cadastral(survey.parcel))issues.add('PARCEL');
 }
 const pin=value=>typeof value==='string'&&/^\s*-?\d+(?:\.\d+)?\s*[,،]\s*-?\d+(?:\.\d+)?\s*$/.test(value)?extractCoordinates(value):null;
 const a=pin(subject.location),b=pin(survey?.point);
 if(!a||!b)issues.add('POINT');
 else{
  out.distanceMetres=Math.round(distanceKm(a,b)*1000);
  if(a.lat!==b.lat||a.lng!==b.lng)issues.add('OFFSET');
 }
 if(issues.size||documentsOnly)return finish();
 const byId=new Map(),byDay=new Map(),region=text(deed.region);
 function observe(r,source){
  if(!r||typeof r!=='object'){issues.add('SCOPE');return;}
  const publicSale=source==='MOJ';
  const observed=publicSale?null:isoDate(r.observedOn);
  if(!publicSale&&(r.source!=='EARTH_APP'||!['TRANSACTION_TABLE','SALES_MAP'].includes(r.sourceFeatureId)||
     r.evidenceKind!=='REPORTED_SALE'||!observed||observed>date))return;
  const when=isoDate(publicSale?r.date:r.eventDate);
  if(!when||when>date||(!publicSale&&when>observed))return;
  const ref=id(publicSale?r.reference:r.recordId),key=ref&&JSON.stringify([source,ref]);
  const scope=text(r.city)===city&&text(r.district)===district;
  const plan=cadastral(r.planNumber),parcel=cadastral(r.parcelNumber),where=text(r.region);
  const size=publicSale?r.area:r.areaSqm,price=publicSale?r.price:r.amountSar;
  const matches=scope&&where===region&&plan===cadastral(deed.plan)&&parcel===cadastral(deed.parcel);
  // Look for reused provider identifiers even outside the selected location.
  if(key){
   const sig=JSON.stringify([where,text(r.city),text(r.district),plan,parcel,when,size,price,
    publicSale?text(String(r.propertyCount??'')):null,text(publicSale?r.propertyType:r.assetType)]);
   const old=byId.get(key);
   if(!old)byId.set(key,{sig,matches});
   else{
    if(old.sig!==sig)old.conflict=true;
    old.matches=old.matches||matches;
   }
  }
  if(!scope)return;
  out.scopeRows++;
  if(!where||!plan||!parcel){out.incomplete++;return;}
  if(!matches){out.different++;return;}
  if(size>0&&size!==area)issues.add('SALE_AREA');
  if(!ref||!Number.isFinite(price)||price<=0||price>1e15||!Number.isFinite(size)||size<=0||size>1e9||
     (publicSale&&text(String(r.propertyCount))!=='1')){out.incomplete++;return;}
  if(!byDay.has(when))byDay.set(when,new Set());
  const events=byDay.get(when),economic=JSON.stringify([size,price]);
  if(events.has(economic))out.duplicates++;
  events.add(economic);
 }
 for(const r of sales)observe(r,'MOJ');
 for(const r of earth)observe(r,'EARTH');
 for(const record of byId.values())if(record.matches&&record.conflict)out.conflicts++;
 for(const events of byDay.values())if(events.size>1)out.conflicts++;
 if(out.conflicts)issues.add('CONFLICT');
 if(!byDay.size)issues.add('NO_EVENT');
 if(!issues.size)out.events=byDay.size;
 return finish();
}
function parcelEvidence(input){return inspectParcel(input,false);}
// A pre-sale check must not require or infer any transaction event.
function parcelDocuments({subject,date,deed,survey}){
 return inspectParcel({subject,date,deed,survey},true);
}
module.exports={parcelEvidence,parcelDocuments};
