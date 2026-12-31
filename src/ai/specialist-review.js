'use strict';
// Local Node only. Never bundle server engines into the browser or invoke a provider.
const {assertPlainJson}=require('../validation/plain-json-boundary');
const {directCapitalizationValue}=require('../engines/financial/financial-integrity');
const {specialists,specialist,candidatesFor}=require('./specialists');
const native=Object.freeze({
  valuation:require('../engines/valuation/direct-capitalization'),
  market:require('../market/comparable-evidence'),
  investment:require('../engines/financial/investment-financing-metrics'),
  development:require('../engines/valuation/residual-land-value'),
  hbu:require('../hbu/hbu-workflow'),
  planning:require('../planning/governed-plot-feasibility'),
  auction:require('../acquisition/governed-auction-acquisition'),
  title:require('../title-intelligence/cross-document-consistency'),
  contracts:require('../regulation/governed-rental-regulation'),
  income:require('../income/contractual-income-asset-review'),
  portfolio:require('../portfolio/portfolio-concentration'),
  financing:require('../financing/quoted-financing-comparison'),
  risk:require('../scenario-risk/correlated-monte-carlo'),
  geo:require('../geospatial/urban-growth-accessibility-review'),
  audit:require('../reporting/report-conformance-qa'),
  report:require('../reporting/financial-reporting-disclosure-packet')
});
const handlers=new Map(specialists.map(({id,engine})=>{
  const evaluate=native[id][engine];
  if(typeof evaluate!=='function')throw Error('MISSING_NATIVE_ENGINE');
  return [id,evaluate];
}));

function riskInputs(input){
  // Bind the simulation to an existing financial formula. No caller-defined code.
  const variables=['stabilizedNoiSar','marketCapRate'];
  if(input.distributions.length!==2||!variables.every(key=>input.distributions.some(d=>d.key===key&&d.min>0))||
     input.iterations>10000)throw Error('INVALID_RISK_INPUT');
  return {...input,baseInputs:Object.fromEntries(input.distributions.map(d=>[d.key,d.mode])),evaluator:row=>directCapitalizationValue(row.stabilizedNoiSar,row.marketCapRate),
    metricSelector:value=>value};
}

function review(id,input){
  const {engine,task}=specialist(id);
  const base={id,engine,task,models:candidatesFor(id).map(m=>m.id),
    externalProviderCallAuthorized:false,transactionAuthorized:false,productionAuthorized:false,
    humanReviewRequired:true,independentlyVerified:false,decision:'HOLD_NOT_AUTHORIZED'};
  if(input==null)return {...base,state:'MISSING_INPUT'};
  try{
    assertPlainJson(input);
    if(Array.isArray(input)||typeof input!=='object')throw Error('INVALID_PACKET');
    // Some engines freeze their inputs. Isolate each execution from the source record.
    const packet=structuredClone(input);
    if(id==='audit')packet.standardsHashFn=require('../crypto/sha256').sha256Hex;
    const result=handlers.get(id)(id==='risk'?riskInputs(packet):packet);
    const nativeStatus=id==='audit'?result.qaStatus:result.status;
    if(typeof nativeStatus!=='string')throw Error('INVALID_ENGINE_RESULT');
    return {...base,state:'ENGINE_RETURNED',nativeStatus,result};
  }catch{
    return {...base,state:'REJECTED_INPUT_OR_ENGINE_ERROR'};
  }
}

// Each packet is independent. This is not evidence that packets share a subject.
// Return a summary by default, without case data, findings or untrusted text.
function reviewBatch(packets){
  assertPlainJson(packets);
  if(!packets||typeof packets!=='object'||Array.isArray(packets))throw Error('INVALID_BATCH');
  for(const id of Object.keys(packets))specialist(id);
  return specialists.map(({id})=>{
    const {result,...summary}=review(id,packets[id]);
    return {...summary,blockerCount:Array.isArray(result?.blockingCodes??result?.blockers)?(result.blockingCodes??result.blockers).length:null};
  });
}
module.exports={review,reviewBatch};
