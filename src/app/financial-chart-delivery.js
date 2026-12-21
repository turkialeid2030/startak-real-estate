'use strict';
const {getBuildMetadata}=require('../runtime/build-metadata.js');
const MANIFEST_LIMIT=2*1024*1024, ASSET_LIMIT=20*1000*1000;
const CHART_KINDS=['FinancialCharts','FinancialChartPrimary','FinancialChartRecovery'];

async function readBounded(response, limit, exact=false){
 const header=response.headers.get('content-length');
 // Content-Length can refer to compressed bytes; enforce decoded size below.
 if(header!==null&&(!/^\d+$/.test(header)||Number(header)>limit))throw Error('BODY_LIMIT');
 if(!response.body||typeof response.body.getReader!=='function')throw Error('STREAM_UNAVAILABLE');
 const reader=response.body.getReader(), chunks=[];let size=0;
 try{
  for(;;){
   const {done,value}=await reader.read();
   if(done)break;
   if(!(value instanceof Uint8Array)||value.byteLength>limit-size)throw Error('BODY_LIMIT');
   chunks.push(value);size+=value.byteLength;
  }
  if(exact&&size!==limit)throw Error('SIZE_MISMATCH');
  const out=new Uint8Array(size);let offset=0;
  for(const chunk of chunks){out.set(chunk,offset);offset+=chunk.byteLength;}
  return out;
 }catch(error){await reader.cancel().catch(()=>{});throw error;}
 finally{reader.releaseLock();}
}

// Same-origin, user-initiated diagnostic. No fetched bytes are executed.
// The manifest proves consistency with the current build, not independent trust.
async function checkFinancialChartDelivery({fetchImpl=globalThis.fetch,cryptoImpl=globalThis.crypto,metadata=getBuildMetadata()}={}){
 const controller=new AbortController();
 const timeout=setTimeout(()=>controller.abort(),15000);
 try{
  const options={credentials:'omit',redirect:'error',signal:controller.signal};
  const readJson=async path=>{
   const response=await fetchImpl(path,{...options,cache:'no-store'});
   if(!response.ok||!/^application\/json(?:\s*;|$)/i.test(response.headers.get('content-type')||''))throw Error('MANIFEST_UNAVAILABLE');
   return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(await readBounded(response,MANIFEST_LIMIT)));
  };
  const [release,manifest]=await Promise.all([readJson('/release-manifest.json'),readJson('/asset-manifest.json')]);
  if(release.schemaVersion!==1||manifest.schemaVersion!==1||release.buildId!==metadata.buildId||
    release.sourceCommit!==metadata.sourceCommit||manifest.sourceCommit!==metadata.sourceCommit||
    !Array.isArray(manifest.assets))throw Error('RELEASE_MISMATCH');
  for(const kind of CHART_KINDS){
   const pattern=new RegExp('^assets/'+kind+'-[A-Za-z0-9_-]+\\.js$');
   const matches=manifest.assets.filter(a=>a&&typeof a.path==='string'&&pattern.test(a.path));
   if(matches.length!==1)throw Error('CHART_MANIFEST_MISMATCH');
   const asset=matches[0];
   if(!Number.isSafeInteger(asset.sizeBytes)||asset.sizeBytes<=0||asset.sizeBytes>ASSET_LIMIT||
      !/^[a-f0-9]{64}$/.test(asset.sha256))throw Error('CHART_MANIFEST_INVALID');
   const response=await fetchImpl('/'+asset.path,{...options,cache:'reload'});
   if(!response.ok||!/^(?:text|application)\/(?:javascript|ecmascript)(?:\s*;|$)/i.test(response.headers.get('content-type')||''))throw Error('CHART_DELIVERY_INVALID');
   const bytes=await readBounded(response,asset.sizeBytes,true);
   const digest=Array.from(new Uint8Array(await cryptoImpl.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
   if(digest!==asset.sha256)throw Error('CHART_DIGEST_MISMATCH');
  }
  return true;
 }catch(_){controller.abort();return false;}finally{clearTimeout(timeout);}
}
module.exports={checkFinancialChartDelivery,readBounded};
