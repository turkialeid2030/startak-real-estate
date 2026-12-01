'use strict';
const assert=require('node:assert/strict');
(async()=>{
 const {qualifyLiveModel}=await import('../../tools/qualify-riai-live-model.mjs');
 const now=Date.parse('2026-11-24T00:00:00Z');
 const env={RIAI_AI_MODEL:'gpt-6.2-sol',RIAI_AI_PROVIDER_KEY:'synthetic-not-a-real-key',RIAI_AI_MODEL_POLICY_VERSION:'GPT6_20261124',RIAI_AI_REASONING_EFFORT:'low',RIAI_AI_PRICE_BOUND_MODEL:'gpt-6.2-sol',RIAI_AI_MAX_USD_MICROS_PER_TOKEN:'10',RIAI_AI_FIXED_USD_MICROS_PER_REQUEST:'0',RIAI_AI_GLOBAL_USD_MICROS_PER_DAY:'1000000',RIAI_AI_PRICE_BOUND_EXPIRES_AT:'2026-12-01T00:00:00Z',RIAI_AI_INPUT_TOKEN_UPPER_BOUND:'2048',RIAI_LIVE_CANARY_MAX_USD_MICROS:'50000',RIAI_LIVE_CANARY_CONFIRM:'ONE_SYNTHETIC_BILLABLE_REQUEST'};
 const good={status:'completed',model:env.RIAI_AI_MODEL,usage:{input_tokens:100,output_tokens:20,total_tokens:120},output:[{type:'message',content:[{type:'output_text',text:'{"status":"ok","synthetic":true}'}]}]};
 let calls=0;
 const fetchImpl=async(url,options)=>{calls++;assert.equal(url,'https://api.openai.com/v1/responses');const body=JSON.parse(options.body);assert.equal(body.store,false);assert.equal(body.max_output_tokens,256);assert.equal(body.input[0].role,'developer');assert.equal(options.redirect,'error');return new Response(JSON.stringify(good));};
 const ok=await qualifyLiveModel({env,now,fetchImpl});assert.equal(ok.ok,true);assert.equal(ok.productionAuthorized,false);assert.equal(ok.totalTokens,120);assert.equal(ok.reservedUsdMicros,23040);assert.equal(calls,1);assert.ok(!JSON.stringify(ok).includes(env.RIAI_AI_PROVIDER_KEY));
 for(const patch of [{RIAI_LIVE_CANARY_CONFIRM:''},{RIAI_AI_PROVIDER_KEY:''},{RIAI_AI_MODEL:'unreviewed'},{RIAI_AI_MAX_USD_MICROS_PER_TOKEN:'NaN'},{RIAI_AI_MAX_USD_MICROS_PER_TOKEN:'10.1'},{RIAI_AI_MAX_USD_MICROS_PER_TOKEN:'1'},{RIAI_AI_INPUT_TOKEN_UPPER_BOUND:'5'},{RIAI_LIVE_CANARY_MAX_USD_MICROS:'1'},{RIAI_AI_PRICE_BOUND_EXPIRES_AT:'2026-11-01T00:00:00Z'},{RIAI_AI_PRICE_BOUND_MODEL:'wrong'}]){
  const x=await qualifyLiveModel({env:{...env,...patch},now,fetchImpl});assert.equal(x.ok,false);assert.equal(x.providerRequestAttempted,false);
 }
 assert.equal(calls,1);
 for(const data of [{...good,model:'wrong'},{...good,status:'incomplete'},{...good,usage:{input_tokens:10,output_tokens:20,total_tokens:31}},{...good,usage:{input_tokens:2049,output_tokens:20,total_tokens:2069}},{...good,output:[{type:'message',content:[{type:'refusal',refusal:'no'}]}]},{...good,output:[{type:'message',content:[{type:'output_text',text:'{"status":"ok","synthetic":false}'}]}]}]){
  let n=0;const x=await qualifyLiveModel({env,now,fetchImpl:async()=>{n++;return new Response(JSON.stringify(data));}});assert.equal(x.ok,false);assert.equal(x.providerRequestAttempted,true);assert.equal(n,1);
 }
 const http=await qualifyLiveModel({env,now,fetchImpl:async()=>new Response('private provider error',{status:429})});assert.equal(http.httpStatus,429);assert.ok(!JSON.stringify(http).includes('private provider error'));
 // Offline transport contract: no real provider dispatch in any scenario.
 let deadlineChecks=0;
 for(const timeoutMs of [0,-1,30001,1.5,NaN,'100']){
  let requests=0;
  const x=await qualifyLiveModel({env,now,timeoutMs,fetchImpl:async()=>{requests++;return new Response('{}');}});
  assert.equal(x.code,'CANARY_TIMEOUT_INVALID');assert.equal(x.providerRequestAttempted,false);assert.equal(requests,0);deadlineChecks+=3;
 }
 const verifyFailure=(result,code,requests)=>{
  assert.equal(result.ok,false);assert.equal(result.code,code);assert.equal(result.providerRequestAttempted,true);
  assert.equal(result.productionAuthorized,false);assert.equal(result.automaticRetryAllowed,false);assert.equal(requests,1);deadlineChecks+=6;
 };
 let requests=0,lateResolve,lateCancelled=0,requestSignal;
 const late=await qualifyLiveModel({env,now,timeoutMs:100,fetchImpl:(_url,options)=>{
  requests++;requestSignal=options.signal;return new Promise(resolve=>{lateResolve=resolve;});
 }});
 verifyFailure(late,'CANARY_DEADLINE_EXCEEDED',requests);
 assert.equal(requestSignal.aborted,true);deadlineChecks++;
 lateResolve(new Response(new ReadableStream({cancel(){lateCancelled++;}})));
 await new Promise(resolve=>setImmediate(resolve));assert.equal(lateCancelled,1);deadlineChecks++;
 requests=0;let bodyCancelled=0;
 const stalled=await qualifyLiveModel({env,now,timeoutMs:100,fetchImpl:async()=>{
  requests++;return new Response(new ReadableStream({cancel(){bodyCancelled++;}}));
 }});
 verifyFailure(stalled,'CANARY_DEADLINE_EXCEEDED',requests);
 assert.equal(bodyCancelled,1);deadlineChecks++;
 requests=0;let limitCancelled=0;
 const oversized=await qualifyLiveModel({env,now,timeoutMs:1000,fetchImpl:async()=>{
  requests++;return new Response(new ReadableStream({start(c){c.enqueue(new Uint8Array(65537));},cancel(){limitCancelled++;return new Promise(()=>{});}}));
 }});
 verifyFailure(oversized,'CANARY_RESPONSE_LIMIT',requests);assert.equal(limitCancelled,1);deadlineChecks++;
 requests=0;let httpCancelled=0;
 const rejected=await qualifyLiveModel({env,now,timeoutMs:1000,fetchImpl:async()=>{
  requests++;return new Response(new ReadableStream({cancel(){httpCancelled++;}}),{status:429});
 }});
 verifyFailure(rejected,'CANARY_PROVIDER_HTTP_ERROR',requests);assert.equal(httpCancelled,1);deadlineChecks++;
 requests=0;
 const badEncoding=await qualifyLiveModel({env,now,timeoutMs:1000,fetchImpl:async()=>{
  requests++;return new Response(new Uint8Array([0xff]));
 }});
 verifyFailure(badEncoding,'CANARY_REQUEST_OR_RESPONSE_FAILED',requests);
 console.log('RIAI_CANARY_TRANSPORT_DEADLINE=PASS checks='+deadlineChecks+' mocked_provider_only=true');
 // A fixed synthetic response must not silently accept unexpected output items.
 let outputChecks=0;
 const message=good.output[0];
 const unexpected=[
  {...good,output:[message,{type:'function_call'}]},
  {...good,output:[message,{type:'web_search_call'}]},
  {...good,output:[message,{type:'unknown_item'}]},
  {...good,output:[message,{type:'message',content:[]}]},
  {...good,output:[{...message,role:'user'}]},
  {...good,output:[{...message,status:'incomplete'}]},
  {...good,output:[{...message,content:[...message.content,{type:'unexpected_content'}]}]},
  {...good,output:[{...message,content:[...message.content,null]}]},
  {...good,output:[message,null]},
  {...good,usage:{input_tokens:100,output_tokens:0,total_tokens:100}},
  {...good,usage:{input_tokens:0,output_tokens:20,total_tokens:20}},
 ];
 for(const data of unexpected){
  let n=0;const result=await qualifyLiveModel({env,now,fetchImpl:async()=>{n++;return new Response(JSON.stringify(data));}});
  assert.equal(result.ok,false);assert.equal(result.productionAuthorized,false);
  assert.equal(result.automaticRetryAllowed,false);assert.equal(result.providerRequestAttempted,true);assert.equal(n,1);outputChecks+=5;
 }
 const reasoned={...good,output:[{type:'reasoning',summary:[]},{...message,role:'assistant',status:'completed'}]};
 const reasonedResult=await qualifyLiveModel({env,now,fetchImpl:async()=>new Response(JSON.stringify(reasoned))});
 assert.equal(reasonedResult.ok,true);assert.equal(reasonedResult.productionAuthorized,false);outputChecks+=2;
 console.log('RIAI_CANARY_OUTPUT_CONTRACT=PASS checks='+outputChecks+' mocked_provider_only=true');
 let configChecks=0;
 for(const field of ['RIAI_AI_INPUT_TOKEN_UPPER_BOUND','RIAI_LIVE_CANARY_MAX_USD_MICROS']){
  for(const value of [null,undefined,true,[50000],'0x7530','3e4','30000.0','+30000','30000.5']){
   let requests=0;
   const x=await qualifyLiveModel({env:{...env,[field]:value},now,fetchImpl:async()=>{requests++;return new Response(JSON.stringify(good));}});
   assert.equal(x.code,'CANARY_BOUND_INVALID');assert.equal(x.providerRequestAttempted,false);assert.equal(requests,0);configChecks+=3;
  }
 }
 console.log('RIAI_CANARY_CONFIG_BOUNDARY=PASS checks='+configChecks);
 console.log('RIAI_LIVE_CANARY_CONTRACT=PASS mocked_provider_only=true');
})().catch(e=>{console.error(e);process.exitCode=1;});
