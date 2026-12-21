'use strict';
const assert=require('node:assert/strict');
const {createHash,webcrypto}=require('node:crypto');
const {checkFinancialChartDelivery,readBounded}=require('../../src/app/financial-chart-delivery');
const data=new TextEncoder().encode('synthetic chart bytes');
const sha=createHash('sha256').update(data).digest('hex');
const metadata={buildId:'SYNTHETIC-TEST',sourceCommit:null};
const assets=['FinancialCharts','FinancialChartPrimary','FinancialChartRecovery'].map(k=>({path:'assets/'+k+'-fixture.js',sizeBytes:data.length,sha256:sha}));
const json=x=>new Response(JSON.stringify(x),{headers:{'content-type':'application/json'}});
async function scenario(name,expected,mutate=()=>{},assetResponse=()=>new Response(data,{headers:{'content-type':'text/javascript'}})){
 const manifest={schemaVersion:1,sourceCommit:null,assets:structuredClone(assets)};
 const release={schemaVersion:1,...metadata};
 mutate(manifest,release);
 const calls=[];
 const fetchImpl=async (path,opts)=>{
  calls.push(path);
  assert.equal(opts.credentials,'omit');assert.equal(opts.redirect,'error');
  if(path==='/release-manifest.json'){assert.equal(opts.cache,'no-store');return json(release);}
  if(path==='/asset-manifest.json'){assert.equal(opts.cache,'no-store');return json(manifest);}
  assert.equal(opts.cache,'reload');assert.ok(assets.some(a=>'/'+a.path===path));
  return assetResponse();
 };
 assert.equal(await checkFinancialChartDelivery({fetchImpl,cryptoImpl:webcrypto,metadata}),expected,name);
 if(expected)assert.equal(calls.length,5);
 console.log('PASS '+name);
}
(async()=>{
 await scenario('matching files',true);
 await scenario('mismatched release',false,(_,r)=>{r.buildId='OTHER';});
 await scenario('mismatched source',false,m=>{m.sourceCommit='other';});
 await scenario('duplicate chart entry',false,m=>{m.assets.push(m.assets[0]);});
 await scenario('missing chart entry',false,m=>{m.assets.pop();});
 await scenario('unsafe asset path',false,m=>{m.assets[0].path='https://example.invalid/a.js';});
 await scenario('invalid digest',false,m=>{m.assets[0].sha256='x';});
 await scenario('oversized declared asset',false,m=>{m.assets[0].sizeBytes=20000001;});
 await scenario('HTML response',false,()=>{},()=>new Response(data,{headers:{'content-type':'text/html'}}));
 await scenario('misleading MIME',false,()=>{},()=>new Response(data,{headers:{'content-type':'text/html; javascript'}}));
 await scenario('HTTP error',false,()=>{},()=>new Response(data,{status:404,headers:{'content-type':'text/javascript'}}));
 await scenario('wrong hash same size',false,()=>{},()=>new Response(new Uint8Array(data.length),{headers:{'content-type':'text/javascript'}}));
 await scenario('short stream',false,()=>{},()=>new Response(data.slice(1),{headers:{'content-type':'text/javascript'}}));
 await scenario('oversized stream',false,()=>{},()=>new Response(new Uint8Array(data.length+1),{headers:{'content-type':'text/javascript'}}));
 await scenario('oversized header',false,()=>{},()=>new Response(data,{headers:{'content-type':'text/javascript','content-length':'99999999'}}));
 let cancelled=false;
 const stream=new ReadableStream({start(c){c.enqueue(new Uint8Array(9));},cancel(){cancelled=true;}});
 await assert.rejects(readBounded(new Response(stream),8),/BODY_LIMIT/);
 assert.equal(cancelled,true);console.log('PASS cancel oversized stream');
 console.log('FINANCIAL_CHART_DELIVERY_BOUNDARY=PASS checks=16');
})().catch(e=>{console.error(e);process.exitCode=1;});
