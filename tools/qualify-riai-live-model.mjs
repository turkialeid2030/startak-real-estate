// Explicit, single-request synthetic provider qualification. Never run automatically in CI.
// This does not authorize a production release or prove production key equivalence.
import {pathToFileURL} from 'node:url';
import {MODEL_PROFILES,MODEL_CATALOG_REVIEW_DATE,resolveModernModel,matchesReportedModel} from '../functions/api/riai/_model-policy.mjs';
import {monetaryReservation,parseMonetaryInteger as parseConfiguredInteger} from '../functions/api/riai/_money-budget.mjs';
import {readBoundedText} from '../functions/api/riai/_bounded-body.mjs';
const URL='https://api.openai.com/v1/responses';
const OUTPUT_LIMIT=256,MAX_RESPONSE_BYTES=65536,MAX_TIMEOUT_MS=30000;
const fail=(code,attempted=false)=>({ok:false,code,providerRequestAttempted:attempted,productionAuthorized:false,automaticRetryAllowed:false});
export async function qualifyLiveModel({env=process.env,fetchImpl=globalThis.fetch,now=Date.now(),timeoutMs=MAX_TIMEOUT_MS}={}){
 const model=env.RIAI_AI_MODEL,key=env.RIAI_AI_PROVIDER_KEY;
 if(env.RIAI_LIVE_CANARY_CONFIRM!=='ONE_SYNTHETIC_BILLABLE_REQUEST')return fail('CANARY_EXPLICIT_CONSENT_REQUIRED');
 if(!Object.hasOwn(MODEL_PROFILES,model)||typeof key!=='string'||!key.trim())return fail('CANARY_MODEL_OR_KEY_MISSING');
 const policy=resolveModernModel({env,model,protocol:'OPENAI_RESPONSES',url:new globalThis.URL(URL)});
 if(policy.error)return fail(policy.error);
 const body={model,store:false,reasoning:{effort:policy.effort},max_output_tokens:OUTPUT_LIMIT,input:[
 {role:'developer',content:[{type:'input_text',text:'Synthetic connectivity test only. Return the requested fixed JSON. No tools, no external data.'}]},
 {role:'user',content:[{type:'input_text',text:'Return {"status":"ok","synthetic":true}.'}]}
 ],text:{format:{type:'json_schema',name:'synthetic_canary',strict:true,schema:{type:'object',properties:{status:{type:'string',enum:['ok']},synthetic:{type:'boolean',enum:[true]}},required:['status','synthetic'],additionalProperties:false}}}};
 const payload=JSON.stringify(body),inputBound=parseConfiguredInteger(env.RIAI_AI_INPUT_TOKEN_UPPER_BOUND),cap=parseConfiguredInteger(env.RIAI_LIVE_CANARY_MAX_USD_MICROS);
 if(!Number.isSafeInteger(inputBound)||inputBound<Buffer.byteLength(payload)||inputBound>32768||!Number.isSafeInteger(cap)||cap<=0||cap>2000000)return fail('CANARY_BOUND_INVALID');
 const budget=monetaryReservation(env,model,inputBound+OUTPUT_LIMIT,now);
 if(!budget.ok)return fail(budget.code);
 if(budget.money.reservedUsdMicros>cap||budget.money.reservedUsdMicros>budget.money.limitUsdMicros)return fail('CANARY_BUDGET_EXCEEDED');
 if(!Number.isSafeInteger(timeoutMs)||timeoutMs<1||timeoutMs>MAX_TIMEOUT_MS)return fail('CANARY_TIMEOUT_INVALID');
 const started=Date.now(),controller=new AbortController();
 const discardBody=response=>{try{void response?.body?.cancel().catch(()=>{});}catch{}};
 let timer;
 const timeoutError=()=>Object.assign(new Error('CANARY_DEADLINE_EXCEEDED'),{code:'CANARY_DEADLINE_EXCEEDED'});
 const deadline=new Promise((_,reject)=>{
  timer=setTimeout(()=>{controller.abort();reject(timeoutError());},timeoutMs);
 });
 try{
  const pending=Promise.resolve().then(()=>fetchImpl(URL,{method:'POST',headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},body:payload,redirect:'error',signal:controller.signal})).then(response=>{
   if(controller.signal.aborted){discardBody(response);throw timeoutError();}
   return response;
  });
  const res=await Promise.race([pending,deadline]);
  if(!res.ok){discardBody(res);return {...fail('CANARY_PROVIDER_HTTP_ERROR',true),httpStatus:res.status};}
  if(!res.body?.getReader)return fail('CANARY_RESPONSE_STREAM_REQUIRED',true);
  const responseText=await Promise.race([readBoundedText(res,{maxBytes:MAX_RESPONSE_BYTES,timeoutMs,signal:controller.signal}),deadline]);
  if(controller.signal.aborted)throw timeoutError();
  const data=JSON.parse(responseText);
  if(data.status!=='completed'||!matchesReportedModel(model,data.model))return fail('CANARY_MODEL_OR_STATUS_MISMATCH',true);
  const usage=data.usage||{},i=usage.input_tokens,o=usage.output_tokens,t=usage.total_tokens;
  if(![i,o,t].every(x=>Number.isSafeInteger(x)&&x>0)||t!==i+o||i>inputBound||o>OUTPUT_LIMIT)return fail('CANARY_USAGE_UNVERIFIED',true);
  // The synthetic request permits reasoning plus exactly one final text message, never tool calls.
  if(!Array.isArray(data.output)||data.output.some(x=>!x||typeof x!=='object'||!['reasoning','message'].includes(x.type)))
   return fail('CANARY_OUTPUT_UNVERIFIED',true);
  const items=data.output.filter(x=>x.type==='message');
  if(items.length!==1)return fail('CANARY_OUTPUT_UNVERIFIED',true);
  const message=items[0];
  if((message.role!==undefined&&message.role!=='assistant')||(message.status!==undefined&&message.status!=='completed')||
    !Array.isArray(message.content)||message.content.length!==1||message.content[0]?.type!=='output_text'||typeof message.content[0].text!=='string')
   return fail('CANARY_OUTPUT_UNVERIFIED',true);
  const result=JSON.parse(message.content[0].text);
  if(result?.status!=='ok'||result.synthetic!==true||Object.keys(result).sort().join(',')!=='status,synthetic')return fail('CANARY_SCHEMA_MISMATCH',true);
  return {ok:true,code:'SYNTHETIC_PROVIDER_CANARY_PASS',requestedModel:model,reportedModel:data.model,modelCatalogReviewDate:MODEL_CATALOG_REVIEW_DATE,policyVersion:'GPT6_20261124',inputTokens:i,outputTokens:o,totalTokens:t,elapsedMs:Date.now()-started,reservedUsdMicros:budget.money.reservedUsdMicros,syntheticOnly:true,providerRequestAttempted:true,productionAuthorized:false,automaticRetryAllowed:false};
 }catch(error){return fail(controller.signal.aborted||error?.code==='CANARY_DEADLINE_EXCEEDED'||error?.code==='BODY_READ_TIMEOUT'?'CANARY_DEADLINE_EXCEEDED':error?.code==='BODY_TOO_LARGE'?'CANARY_RESPONSE_LIMIT':'CANARY_REQUEST_OR_RESPONSE_FAILED',true);}finally{clearTimeout(timer);}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const result=await qualifyLiveModel();console.log(JSON.stringify(result));if(!result.ok)process.exitCode=1;
}
