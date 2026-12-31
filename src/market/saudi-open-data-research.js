'use strict';
// Open-licensed public Saudi MOJ quarterly dataset research, run only on user click.
// Source: MOJ datasets mirrored unchanged by civillizard/Saudi-Real-Estate-Data
// Attribution: Saudi Ministry of Justice / Saudi Open Data License.
// These records are NOT reliable property-subtype comparables.
const {parseNumericText}=require('../validation/numeric-text');
const {propertyKey}=require('./paired-errors');
const OPEN_QUARTERS = Object.freeze(['2025-Q3','2025-Q4','2026-Q1']);
const DATA_ROOT = 'https://raw.githubusercontent.com/civillizard/Saudi-Real-Estate-Data/main/moj/sales/';
const SOURCE_REPOSITORY = 'https://github.com/civillizard/Saudi-Real-Estate-Data';
const MAX_DOWNLOAD_BYTES=12_000_000;
const MAX_ROWS=160000;
const qs = s => String(s??'').trim().replace(/[٠-٩]/g,c=>String('٠١٢٣٤٥٦٧٨٩'.indexOf(c)))
  .replace(/[۰-۹]/g,c=>String('۰۱۲۳۴۵۶۷۸۹'.indexOf(c)))
  .replace(/[أإآٱ]/g,'ا').replace(/ة/g,'ه').replace(/ى/g,'ي')
  .replace(/\s+/g,' ').toLowerCase();
const clean = s => qs(s).replace(/[\s_\-:/]/g,'');
function splitCsv(line){
  const result=[];let cell='',quote=false;
  for(let i=0;i<line.length;i++){
    const ch=line[i];
    if(ch==='"'){if(quote&&line[i+1]==='"'){cell+='"';i++;}else quote=!quote;}
    else if(ch===','&&!quote){result.push(cell);cell='';}
    else cell+=ch;
  }
  if(quote)throw Error('CSV_UNCLOSED_QUOTE');
  result.push(cell);
  return result.map(v=>v.trim());
}
const ALIASES=Object.freeze({
  city:['المدينة','مدينة','city'],district:['الحي','اسم الحي','neighborhood','district','المدينة / الحي','المدينة/الحي'],
  price:['السعر','قيمة الصفقة','price','saleprice'],area:['المساحة','area','area_m2','المساحة m2'],
  date:['تاريخ الصفقة ميلادي','تاريخ الصفقة الميلادي','تاريخ الصفقة','date','gregoriandate'],
  reference:['الرقم المرجعي للصفقة','الرقم المرجعي','transaction reference','referencenumber'],
  region:['المنطقة','region'],propertyCount:['عدد العقارات','propertycount'],
  classification:['تصنيف العقار','propertyclassification','classification'],
  propertyType:['نوع العقار','propertytype'],
  planNumber:['المخطط','رقم المخطط','planNumber'],
  parcelNumber:['رقم القطعة','parcelNumber'],
});
function asNumber(v){
  // Do not strip arbitrary commas or whitespace: a malformed "1,2" or
  // "1 2" was previously converted into 12 in public CSV ingestion.
  const result=parseNumericText(v);
  return result.ok?result.value:NaN;
}
function isoDate(s){
  const raw=String(s??'').trim().replace(/[٠-٩]/g,c=>String('٠١٢٣٤٥٦٧٨٩'.indexOf(c)))
   .replace(/[۰-۹]/g,c=>String('۰۱۲۳۴۵۶۷۸۹'.indexOf(c)));
  const m=raw.match(/^(\d{4})[\/.-](\d{1,2})[\/.-](\d{1,2})(?:[ T](?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d+)?)?Z?)?$/);
  if(!m)return null;
  const out=m[1]+'-'+m[2].padStart(2,'0')+'-'+m[3].padStart(2,'0');
  const d=new Date(out+'T00:00:00Z');return Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===out?out:null;
}
function requireQuarter(quarter){
  if(typeof quarter!=='string'||!/^\d{4}-Q[1-4]$/.test(quarter))throw Error('QUARTER_INVALID');
}
function parseQuarter(text,{quarter,asOf=new Date()}={}){
  requireQuarter(quarter);
  if(typeof text!=='string'||text.length>MAX_DOWNLOAD_BYTES)throw Error('DATASET_SIZE_LIMIT');
  const lines=text.replace(/^\uFEFF/,'').split(/\r?\n/).filter(s=>s.trim());
  if(lines.length<2||lines.length>MAX_ROWS+1)throw Error('DATASET_ROW_LIMIT');
  const header=splitCsv(lines[0]);
  // The January–March 2023 release used a distinct header and US calendar order.
  const legacy=quarter==='2023-Q1'&&header.includes('رقم مرجعي')&&header.includes('السعر بالريال السعودي');
  if(legacy)for(const [label,replacement] of [['رقم مرجعي','الرقم المرجعي'],['السعر بالريال السعودي','السعر'],['التاريخ','تاريخ الصفقة']]){
    if(!header.includes(label)||header.includes(replacement))throw Error('LEGACY_HEADER_INVALID');
    header[header.indexOf(label)]=replacement;
  }
  const column={};
  for(const [canonical,aliases] of Object.entries(ALIASES)){
    const names=new Set(aliases.map(clean));
    const matches=header.map((h,i)=>names.has(clean(h))?i:-1).filter(i=>i!==-1);
    if(matches.length>1)throw Error('DATASET_AMBIGUOUS_'+canonical);
    column[canonical]=matches[0]??-1;
  }
  for(const required of ['city','district','price','area','date'])if(column[required]<0)throw Error('DATASET_SCHEMA_MISSING_'+required);
  const asOfDate=asOf instanceof Date?asOf:new Date(asOf);
  const today=asOfDate.toISOString().slice(0,10);
  const records=[];let bad=0;
  for(let i=1;i<lines.length;i++){
    const cells=splitCsv(lines[i]);
    if(cells.length!==header.length){bad++;continue;}
    const get=k=>column[k]>=0?(cells[column[k]]??''):'';
    const price=asNumber(get('price')),area=asNumber(get('area')),date=isoDate(legacy?get('date').replace(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/,'$3/$1/$2'):get('date'));
    if(!(price>0&&area>0&&date&&date<=today&&price/area>0&&price/area<2_000_000)){bad++;continue;}
    // A mirror can serve a different quarter under a plausible file name.
    // Reject the whole source before any of its records reach the combined study.
    const saleQuarter=date.slice(0,4)+'-Q'+Math.ceil(Number(date.slice(5,7))/3);
    if(saleQuarter!==quarter)throw Error('DATASET_QUARTER_MISMATCH');
    const rawDistrict=get('district');
    const parts=rawDistrict.split('/').map(x=>x.trim()).filter(Boolean);
    const district=parts.length>1?parts[parts.length-1]:rawDistrict;
    const city=get('city')|| (parts.length>1?parts[0]:'');
    const reference=get('reference');
    records.push({
      city,district,date,price,area,priceSqm:price/area,
      ...(column.propertyCount>=0?{propertyCount:get('propertyCount')}:{}),
      ...(column.region>=0?{region:get('region')}:{}),
      ...(column.planNumber>=0?{planNumber:get('planNumber')}:{}),
      ...(column.parcelNumber>=0?{parcelNumber:get('parcelNumber')}:{}),
      classification:get('classification'),propertyType:get('propertyType'),
      reference,quarter,sourceUrl:SOURCE_REPOSITORY+'/blob/main/moj/sales/MOJ-Sales-'+quarter+'.csv',
      subtypeReported:Boolean(get('propertyType')),subtypeVerified:false,
      evidenceLevel:'PUBLIC_GOV_OPEN_DATA_MIRROR_UNVERIFIED',
    });
  }
  return {records,quarter,totalLines:lines.length-1,excludedInvalid:bad};
}
function median(values){
  if(!values.length)return null;
  const a=[...values].sort((x,y)=>x-y),n=a.length;
  return n%2?a[(n-1)/2]:(a[n/2-1]+a[n/2])/2;
}
// Do not classify a specialist or mixed-use property as residential by default.
function districtClass(assetType){
  if(['RESIDENTIAL_BUILDING','RESIDENTIAL_COMPOUND','RESIDENTIAL_VILLA'].includes(assetType))return 'سكني';
  if(['OFFICE_TOWER','COMMERCIAL_COMPLEX','COMMERCIAL_MALL'].includes(assetType))return 'تجاري';
  if(['WAREHOUSE','INDUSTRIAL_PROPERTY'].includes(assetType))return 'صناعي';
  return '';
}
function deriveDistrictSnapshot(records,{city,district,classification='',asOf=new Date(),maxAgeDays=365}){
  const now=asOf instanceof Date?asOf:new Date(asOf);
  const cityKey=clean(city),districtKey=clean(district),clsKey=clean(classification);
  if(!cityKey||!districtKey)return {status:'LOCATION_REQUIRED',count:0,medianPriceSqm:null};
  if(!Number.isFinite(now.getTime())||!Number.isInteger(maxAgeDays)||maxAgeDays<0)throw Error('DISTRICT_DATE_INVALID');
  const earliest=Math.floor(now.getTime()/86400000)*86400000-maxAgeDays*86400000;
  // Check references across eligible locations before selecting this district.
  // A future observation must never change a historical snapshot.
  const byRef=new Map(),conflicts=new Set(),matches=[];
  const cutoff=now.getTime();
  for(const r of records){
    if(clean(r.city)!==cityKey||clean(r.district)!==districtKey||
        (clsKey&&clean(r.classification)!==clsKey))continue;
    const day=Date.parse(r.date+'T00:00:00Z');
    if(!(day>=earliest&&day<=cutoff))continue;
    const ref=propertyKey(r.reference??'');
    if(ref)byRef.set(ref,null);
    matches.push({r,ref});
  }
  // Only build signatures for the references relevant to this query.
  if(byRef.size)for(const r of records){
    const ref=propertyKey(r.reference??'');
    if(!byRef.has(ref)||!(Date.parse(r.date+'T00:00:00Z')<=cutoff))continue;
    const signature=JSON.stringify([r.date,r.price,r.area,clean(r.region),clean(r.city),
      clean(r.district),clean(r.classification),clean(r.propertyType),qs(r.propertyCount),
      propertyKey(r.planNumber??""),propertyKey(r.parcelNumber??"")]);
    if(byRef.get(ref)===null)byRef.set(ref,signature);
    else if(byRef.get(ref)!==signature)conflicts.add(ref);
  }
  const distinct=new Map();
  const exclusions={missingReference:0,conflictingRows:0,notSingle:0,duplicateRows:0};
  for(const {r,ref} of matches){
    if(!ref){exclusions.missingReference++;continue;}
    if(conflicts.has(ref)){exclusions.conflictingRows++;continue;}
    if(qs(r.propertyCount)!=='1'){exclusions.notSingle++;continue;}
    if(distinct.has(ref)){exclusions.duplicateRows++;continue;}
    distinct.set(ref,r);
  }
  const unique=[...distinct.values()];
  const regions=new Set(unique.map(r=>clean(r.region)));
  const typeMissing=unique.filter(r=>!qs(r.propertyType)).length;
  // An ambiguous location has neither a pooled median nor example transactions.
  if(regions.size>1)return {status:'AMBIGUOUS_REGION',count:0,medianPriceSqm:null,
    ambiguousRows:unique.length,exclusions,referenceExamples:[],marketValueCertified:false,
    subtypeSuitableForSubject:false,geolocationVerified:false};
  const prices=unique.map(r=>r.priceSqm);
  return {status:unique.length>=3?'HISTORIC_NEIGHBORHOOD_CONTEXT':'INSUFFICIENT_TRANSACTIONS',
    city,district,classification:classification||'جميع التصنيفات',
    count:unique.length,typeMissing,exclusions,medianPriceSqm:unique.length>=3?median(prices):null,
    minDate:unique.length?unique.reduce((a,r)=>a<r.date?a:r.date,unique[0].date):null,
    maxDate:unique.length?unique.reduce((a,r)=>a>r.date?a:r.date,unique[0].date):null,
    referenceExamples:unique.slice(0,8).map(r=>({date:r.date,price:r.price,area:r.area,priceSqm:r.priceSqm,reference:r.reference,classification:r.classification,propertyType:r.propertyType,sourceUrl:r.sourceUrl})),
    subtypeSuitableForSubject:false,geolocationVerified:false,
    requiresAssetClassCaution:true,rights:'SAUDI_OPEN_DATA_LICENSE_ATTRIBUTION',
    sourceKind:'MOJ_REGISTERED_SALES_FROM_PUBLIC_OPEN_DATA_QUARTERS',
    marketValueCertified:false,
  };
}
// A mirror outage must never turn into a successful empty import. Retry only
// transient responses to the same credential-free GET. Do not shorten Retry-After.
async function fetchOpenQuarter(fetchImpl,url){
  for(let attempt=0;;attempt++){
    const response=await fetchImpl(url,{method:'GET',mode:'cors',cache:'no-store',credentials:'omit'});
    if(response.ok||attempt>=2||![429,502,503,504].includes(response.status))return response;
    const hint=response.headers?.get?.('retry-after')?.trim();
    const advised=!hint?0:/^\d+$/.test(hint)?Number(hint)*1000:Date.parse(hint)-Date.now();
    if(!Number.isFinite(advised)||advised>10000)return response;
    await response.body?.cancel?.();
    const delay=Math.max(advised,1000*3**attempt+Math.floor(Math.random()*1000));
    await new Promise(resolve=>setTimeout(resolve,delay));
  }
}
async function readOpenQuarters({fetchImpl=fetch,quarters=OPEN_QUARTERS,onProgress=()=>{},asOf=new Date()}={}){
  const all=[],sources=[],errors=[];
  for(const quarter of quarters){
    requireQuarter(quarter);
    const url=DATA_ROOT+'MOJ-Sales-'+quarter+'.csv';
    onProgress({state:'FETCHING',quarter});
    try{
      const response=await fetchOpenQuarter(fetchImpl,url);
      if(!response.ok)throw Error('HTTP_'+response.status);
      const size=Number(response.headers?.get?.('content-length')||0);
      if(size>MAX_DOWNLOAD_BYTES)throw Error('DATASET_SIZE_LIMIT');
      const body=await response.text();
      const parsed=parseQuarter(body,{quarter,asOf});
      all.push(...parsed.records);
      sources.push({quarter,url,parsedRecords:parsed.records.length,excludedInvalid:parsed.excludedInvalid});
      onProgress({state:'IMPORTED',quarter,count:parsed.records.length});
    }catch(e){
      errors.push({quarter,code:String(e.message||'NETWORK_FETCH_FAILED').slice(0,100)});
      onProgress({state:'UNAVAILABLE',quarter});
    }
  }
  return {records:all,sources,errors,fetchedAt:new Date().toISOString(),
    incomplete:errors.length>0,source:'MOJ through Saudi Open Data, public GitHub mirror',
    permission:'Saudi Open Data License; attribution mandatory',
    noLicensedRealTimeFeed:true,notParcelComps:true};
}
module.exports={OPEN_QUARTERS,DATA_ROOT,SOURCE_REPOSITORY,MAX_DOWNLOAD_BYTES,
  splitCsv,isoDate,asNumber,parseQuarter,districtClass,deriveDistrictSnapshot,readOpenQuarters};
