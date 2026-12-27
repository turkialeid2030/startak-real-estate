'use strict';
// Private local preflight. No file paths, external calls, raw outputs or authority.
const {assertPlainJson}=require('../src/validation/plain-json-boundary');
const {calculateLandSalesComparisonIndication:land}=require('../src/engines/valuation/land-sales-comparison');
const {calculateWholePropertySalesComparisonIndication:whole}=require('../src/engines/valuation/whole-property-sales-comparison');
const {calculateDevelopmentResidualLandValue:residual}=require('../src/engines/valuation/residual-land-value');
const {calculateDevelopmentSensitivity:development}=require('../src/engines/valuation/development-sensitivity');
const {buildCommercialOperatingMetrics:metrics}=require('../src/commercial/commercial-operating-metrics');
const {buildCommercialOperatingStressPacket:stress}=require('../src/commercial/commercial-operating-stress');
const {screenLocalChange}=require('../src/geospatial/local-change-screen');
const {review}=require('../src/ai/specialist-review');
const {specialists}=require('../src/ai/specialists');
const hold={readyForReview:false,transactionAuthorized:false,externalProviderCallAuthorized:false,
 productionAuthorized:false,independentlyVerified:false};
function bytes(values,max){
 if(!Array.isArray(values)||!values.every(v=>Number.isInteger(v)&&v>=0&&v<=max))throw Error();
 return Uint8Array.from(values);
}
function grid(p){
 const image=v=>({...v,pixels:bytes(v.pixels,255)});
 return screenLocalChange({...p,mask:bytes(p.mask,1),earlier:image(p.earlier),later:image(p.later)});
}
const engines={
 land:[land,'LAND_VALUE_INDICATION_READY'],whole:[whole,'WHOLE_PROPERTY_MARKET_VALUE_INDICATION_READY'],
 sensitivity:[p=>development(p.sensitivity,residual(p.base)),'DEVELOPMENT_SENSITIVITY_READY'],
 commercial:[metrics,'READY'],
 stress:[p=>stress({...p.stress,operatingMetricsPacket:metrics(p.metrics)}),'READY'],
 grid:[grid,'LOCAL_PIXEL_REVIEW_ONLY']
};
function inspect(request){
 try{
  assertPlainJson(request,{maxNodes:250000,maxDepth:40});
  const {engine,input}=request;
  if(Object.keys(request).length!==2||typeof engine!=='string'||!input||Array.isArray(input)||typeof input!=='object')throw Error();
  if(specialists.some(s=>'agent/'+s.id===engine)){
   const result=review(engine.slice(6),input);
   const code=result.nativeStatus;
   // Returning a native status does not demonstrate agent/model qualification.
   return {...hold,state:result.state,engine,nativeStatus:typeof code==='string'&&/^[A-Z0-9_]{2,100}$/.test(code)?code:null};
  }
  if(!Object.hasOwn(engines,engine))throw Error();
  const [run,ready]=engines[engine],result=run(input);
  if(result.transactionAuthorized!==false||result.productionAuthorized===true||result.certifiedValuationEstablished===true)throw Error();
  const accepted=result.status===ready;
  return {...hold,engine,state:accepted?'REVIEW_ONLY':'HELD',readyForReview:accepted,
   ...(accepted&&engine==='grid'?{comparedPixels:result.comparedPixels,changedPixels:result.changedPixels,valuationInputEligible:false}:{})};
 }catch{return {...hold,state:'INVALID_OR_INCOMPLETE'};}
}
async function inspectLocal(request){
 try{
  assertPlainJson(request,{maxNodes:250000,maxDepth:40});
  const {engine,input}=request;
  if(typeof engine!=='string'||!engine.startsWith('review/'))return inspect(request);
  if(Object.keys(request).length!==2||!input||typeof input!=='object'||Array.isArray(input))throw Error();
  const diagnostic=await require('./property-diagnostics.cjs').diagnose(engine.slice(7),input);
  return {...hold,engine,state:'DIAGNOSTIC_ONLY',reportExportAuthorized:false,diagnostic};
 }catch{return {...hold,state:'INVALID_OR_INCOMPLETE',reportExportAuthorized:false};}
}
module.exports={inspect,inspectLocal};
if(require.main===module)(async()=>{
 let result;
 try{
  let size=0;const chunks=[];
  for await(const b of process.stdin){
   size+=b.length;
   if(size>2097152)throw Error();
   chunks.push(b);
  }
  result=await inspectLocal(JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(chunks))));
 }catch{result={...hold,state:'INVALID_OR_INCOMPLETE'};}
 console.log(JSON.stringify(result));
 if(!result.readyForReview)process.exitCode=2;
})();
