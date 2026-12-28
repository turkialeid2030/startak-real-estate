'use strict';
// Fetch public files only, without tokens or provider API. No writes to source tree.
const fs=require('node:fs/promises'),path=require('node:path'),crypto=require('node:crypto');
const {parsePublicRentCsv}=require('../src/reporting/public-rent-reference');
const {splitKnownMixed}=require('./split-public-rental-period');
const ROOT='https://raw.githubusercontent.com/civillizard/Saudi-Real-Estate-Data/main/';
const OUT='runtime-evidence/rental-public-refresh';
const LIMIT=4*1024*1024;
const REGION='(?:AlBaha|AlJawf|AlQassim|Aseer|EP|Hail|Jazan|Madinah|Makkah|NB|Najran|Riyadh|Tabuk)';
const FILE_PATTERN='rega/quarterlies/rental/Rental-indicators-in-('+REGION+')(?:-region)?-([1-4])(?:st|nd|rd|th)-?Q-(20[0-9]{2})(?:E)?\\.csv';
const allowed=new RegExp('^'+FILE_PATTERN+'$');
async function get(relative,request=fetch,wait=require('node:timers/promises').setTimeout){
 if(relative!=='data/registry_files.csv'&&!allowed.test(relative))throw Error('UNAPPROVED_PATH');
 const url=ROOT+relative;
 let r;
 // Retry only transient upstream responses. Never reuse a stale local file.
 for(let attempt=0;attempt<=6;attempt++){
  r=await request(url,{redirect:'error',signal:AbortSignal.timeout(30000)});
  if(![502,503,504].includes(r.status))break;
  await r.body?.cancel();
  if(attempt===6)throw Error('HTTP_'+r.status);
  const hint=r.headers.get('retry-after');
  const delay=hint===null?0:/^\d+$/.test(hint)?Number(hint)*1000:Date.parse(hint)-Date.now();
  if(!Number.isFinite(delay)||delay>30000)throw Error('HTTP_'+r.status);
  await wait(Math.max(delay,Math.min(16000,1000*2**attempt)+Math.floor(Math.random()*500)));
 }
 if(!r.ok||!r.body)throw Error('HTTP_'+r.status);
 let bytes=0;const chunks=[];
 for await(const chunk of r.body){bytes+=chunk.length;if(bytes>LIMIT)throw Error('SIZE_LIMIT');chunks.push(Buffer.from(chunk));}
 return Buffer.concat(chunks);
}
async function main(){
 await fs.mkdir(OUT,{recursive:true});
 const registry=await get('data/registry_files.csv');
 const text=new TextDecoder('utf-8',{fatal:true}).decode(registry);
 const re=new RegExp(FILE_PATTERN,'g');
 const latest=new Map(), periods=new Map();
 for(const m of text.matchAll(re)){
  const [,region,q,y]=m,key=region.toLowerCase(),rank=Number(y)*4+Number(q);
  const entry={file:m[0],rank,year:Number(y),quarter:Number(q)};
  if(!latest.has(key)||latest.get(key).rank<rank)latest.set(key,entry);
  const id=key+':'+y+':'+q;if(periods.has(id)&&periods.get(id).file!==entry.file)throw Error('DUPLICATE_PERIOD_PATH');periods.set(id,entry);
 }
 if(latest.size!==13||periods.size>260)throw Error('REGISTRY_SCOPE');
 const manifest={version:1,observedAt:new Date().toISOString(),observedDate:new Date().toISOString().slice(0,10),publisher:'REGA (community mirror, not independently authenticated)',mirror:'https://github.com/civillizard/Saudi-Real-Estate-Data',licenseNotice:'https://github.com/civillizard/Saudi-Real-Estate-Data/blob/main/LICENSE-DATA-AR.md',status:'RESEARCH_ONLY',files:[],errors:[]};
 for(const [periodKey,entry] of periods){
  const region=periodKey.split(':')[0];
  try{
   let raw=await get(entry.file),rows=parsePublicRentCsv(new TextDecoder('utf-8',{fatal:true}).decode(raw)),derivation=null;
   const originalName=path.basename(entry.file);
   let name=originalName;
   if(!rows.every(r=>r.year===entry.year&&r.quarter===entry.quarter)){
    const overlap=periods.get(region+':2026:1');if(!overlap)throw Error('PERIOD_MISMATCH');
    const reference=await get(overlap.file);
    await fs.mkdir(path.join(OUT,'originals'),{recursive:true});
    await fs.writeFile(path.join(OUT,'originals',originalName),raw);
    await fs.writeFile(path.join(OUT,'originals',path.basename(overlap.file)),reference);
    const split=splitKnownMixed(raw,reference,region,entry.year,entry.quarter);
    raw=split.derived;derivation={...split.provenance,overlapSourcePath:overlap.file};name=originalName.replace(/\.csv$/,'-period-filtered.csv');
    rows=parsePublicRentCsv(new TextDecoder('utf-8',{fatal:true}).decode(raw));
   }
   await fs.writeFile(path.join(OUT,name),raw);
   manifest.files.push({region,filename:name,sourcePath:entry.file,gitBlobSha:crypto.createHash('sha1').update('blob '+raw.length+'\0').update(raw).digest('hex'),url:ROOT+entry.file,sha256:crypto.createHash('sha256').update(raw).digest('hex'),rows:rows.length,year:entry.year,quarter:entry.quarter,vatBasis:'UNKNOWN',...(derivation?{derivation}:{})});
  }catch(e){manifest.errors.push({region,file:entry.file,error:e.message});}
 }
 await fs.writeFile(path.join(OUT,'rental-manifest.json'),JSON.stringify(manifest,null,2));
 console.log('PUBLIC_RENT_REFRESH files='+manifest.files.length+' failures='+manifest.errors.length+' rows='+manifest.files.reduce((n,f)=>n+f.rows,0));
 for(const error of manifest.errors)console.error('PUBLIC_RENT_FILE_FAILED',JSON.stringify(error));
 if(!manifest.files.length||manifest.errors.length)process.exitCode=1;
}
module.exports={get};
if(require.main===module)main().catch(e=>{console.error(e);process.exitCode=1;});
