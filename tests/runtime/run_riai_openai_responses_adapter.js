#!/usr/bin/env node
'use strict';

const assert = require('assert');

class FakeKV {
  constructor() { this.map = new Map(); }
  async get(key) { return this.map.has(key) ? this.map.get(key) : null; }
  async put(key, value) { this.map.set(key, String(value)); }
}

function snapshot() {
  return {
    schemaVersion: 1,
    capability: 'RESIDENTIAL_INCOME_ACQUISITION_AI_ASSIST',
    governance: {
      rawOperatingCaseIncluded: false,
      tenantNamesIncluded: false,
      evidenceDocumentTextIncluded: false,
      automaticInvestmentRecommendationAllowed: false,
      legalConclusionAllowed: false,
      transactionAuthorizationAllowed: false,
    },
    signals: { readinessStatus: 'READY_WITH_ASSUMPTIONS', evidenceCount: 3 },
  };
}

function providerResult() {
  return {
    executiveObservations: ['EVIDENCE_REVIEW_REQUIRED'],
    riskFlags: [{ code: 'EVIDENCE_GAP', severity: 'MEDIUM', rationale: 'VERIFY_SOURCE_EVIDENCE' }],
    evidenceGaps: ['LEASE_EVIDENCE_GAP'],
    dueDiligenceQuestions: ['VERIFY_LEASE_EVIDENCE'],
    scenarioChecks: ['CHECK_RENT_SCENARIO'],
    earlyWarningIndicators: [{ indicator: 'EVIDENCE_AGE', whyItMatters: 'STALE_EVIDENCE_RISK' }],
    decisionBoundary: 'ADVISORY_ONLY_NO_TRANSACTION_AUTHORITY',
  };
}

function env(overrides = {}) {
  return {
    RIAI_AI_ALLOW_LOCAL_UNAUTHENTICATED: 'true',
    RIAI_AI_PROVIDER_PROTOCOL: 'OPENAI_RESPONSES',
    RIAI_AI_PROVIDER_URL: 'https://api.openai.com/v1/responses',
    RIAI_AI_ALLOWED_HOSTS: 'api.openai.com',
    RIAI_AI_PROVIDER_KEY: 'placeholder-provider-key',
    RIAI_AI_MODEL: 'gpt-5.6-terra',
    RIAI_AI_MAX_OUTPUT_TOKENS: '256',
    ...require('../fixtures/riai-money-bound')('gpt-5.6-terra'),RIAI_AI_GLOBAL_TOKEN_BUDGET_PER_DAY:'100000',RIAI_AI_INPUT_TOKEN_UPPER_BOUND:'20000',RIAI_AI_QUOTA:require('../fixtures/riai-quota-binding')(),
    RIAI_AI_RATE_PER_MINUTE: '20',
    RIAI_AI_RATE_PER_DAY: '100',
    RIAI_AI_RATE_GLOBAL_PER_DAY: '1000',
    RIAI_RATE_LIMIT_KV: new FakeKV(),
    RIAI_AUDIT_KV: new FakeKV(),
    RIAI_AUDIT_SUBJECT_SALT: 'placeholder-salt',
    ...overrides,
  };
}

function request() {
  return new Request('http://localhost/api/riai/ai-assist', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ decisionSnapshot: snapshot() }),
  });
}

function jsonResponse(payload, status = 200) {
  return new Response(JSON.stringify(payload), { status, headers: { 'content-type': 'application/json' } });
}

async function main() {
  const { onRequestPost } = await import('../../functions/api/riai/ai-assist.js');
  const originalFetch = global.fetch;
  try {
    let providerCalls = 0;
    global.fetch = async (url, options = {}) => {
      providerCalls += 1;
      assert.strictEqual(String(url), 'https://api.openai.com/v1/responses');
      const body = JSON.parse(options.body);
      assert.strictEqual(body.model, 'gpt-5.6-terra');
      assert.strictEqual(body.store, false);
      assert.strictEqual(body.max_output_tokens, 256);
      assert.strictEqual(typeof body.instructions, 'string');
      assert(body.instructions.includes('evidence-disciplined real-estate acquisition analysis assistant'));
      assert.strictEqual(body.messages, undefined);
      assert.strictEqual(body.response_format, undefined);
      assert(Array.isArray(body.input));
      assert.strictEqual(body.input[0].role, 'user');
      assert.strictEqual(body.input[0].content[0].type, 'input_text');
      assert.strictEqual(body.input[0].content[0].text, JSON.stringify(snapshot()));
      assert.strictEqual(body.text.format.type, 'json_schema');
      assert.strictEqual(body.text.format.name, 'riai_ai_review');
      assert.strictEqual(body.text.format.strict, true);
      assert.strictEqual(body.text.format.schema.additionalProperties, false);
      assert.strictEqual(options.headers.authorization, 'Bearer placeholder-provider-key');
      return jsonResponse({
        id: 'resp_test',
        object: 'response',
        status: 'completed',
        model: 'gpt-5.6-terra',
        output: [{
          id: 'msg_test',
          type: 'message',
          role: 'assistant',
          content: [{ type: 'output_text', text: JSON.stringify(providerResult()), annotations: [] }],
        }],
      });
    };

    const response = await onRequestPost({ request: request(), env: env() });
    const payload = await response.json();
    assert.strictEqual(response.status, 200);
    assert.strictEqual(payload.ok, true);
    assert.strictEqual(payload.providerProtocol, 'OPENAI_RESPONSES');
    assert.strictEqual(payload.model, 'gpt-5.6-terra');
    assert.strictEqual(payload.result.transactionAuthorized, false);
    assert.strictEqual(providerCalls, 1);

    let invalidProviderCalls = 0;
    global.fetch = async () => { invalidProviderCalls += 1; return jsonResponse({}); };
    const invalidProtocolResponse = await onRequestPost({
      request: request(),
      env: env({ RIAI_AI_PROVIDER_PROTOCOL: 'UNSUPPORTED_PROTOCOL' }),
    });
    const invalidPayload = await invalidProtocolResponse.json();
    assert.strictEqual(invalidProtocolResponse.status, 503);
    assert.strictEqual(invalidPayload.code, 'AI_PROVIDER_PROTOCOL_INVALID');
    assert.strictEqual(invalidProviderCalls, 0);
    let numericConfigChecks=0;
    for(const [field,code] of [['RIAI_AI_INPUT_TOKEN_UPPER_BOUND','AI_INPUT_TOKEN_BOUND_NOT_QUALIFIED'],['RIAI_AI_GLOBAL_TOKEN_BUDGET_PER_DAY','AI_TOKEN_BUDGET_NOT_CONFIGURED'],['RIAI_AI_MAX_OUTPUT_TOKENS','AI_MAX_OUTPUT_TOKENS_INVALID']]){
      for(const value of [true,[256],'0x100','256e0','256.0','+256','256.5']){
        const before=invalidProviderCalls;
        const result=await onRequestPost({request:request(),env:env({[field]:value})});
        const json=await result.json();
        assert.strictEqual(result.status,503);assert.strictEqual(json.code,code);assert.strictEqual(invalidProviderCalls,before);numericConfigChecks+=3;
      }
    }
    let rateConfigChecks=0;
    for(const field of ['RIAI_AI_RATE_PER_MINUTE','RIAI_AI_RATE_PER_DAY','RIAI_AI_RATE_GLOBAL_PER_DAY','RIAI_AI_RATE_TTL_SECONDS']){
      for(const value of [true,null,'0','0x10','1e2','1.0','+1','1.5',Number.MAX_SAFE_INTEGER+1]){
        const before=invalidProviderCalls;
        const result=await onRequestPost({request:request(),env:env({[field]:value})});
        const body=await result.json();
        assert.strictEqual(result.status,503);assert.strictEqual(body.code,'AI_RATE_LIMIT_CONFIG_INVALID');assert.strictEqual(invalidProviderCalls,before);rateConfigChecks+=3;
      }
    }
    console.log('RIAI_RATE_LIMIT_GATEWAY_BOUNDARY=PASS checks='+rateConfigChecks+' provider_calls=0');
    console.log('RIAI_NUMERIC_CONFIG_BOUNDARY=PASS checks='+numericConfigChecks+' provider_calls=0');


    global.fetch = async () => jsonResponse({
      id: 'resp_incomplete',
      object: 'response',
      status: 'incomplete',
      incomplete_details: { reason: 'max_output_tokens' },
      output: [],
    });
    const incompleteResponse = await onRequestPost({ request: request(), env: env() });
    const incompletePayload = await incompleteResponse.json();
    assert.strictEqual(incompleteResponse.status, 502);
    assert.strictEqual(incompletePayload.code, 'AI_PROVIDER_RESPONSE_INCOMPLETE');


    const profiles={'gpt-6.2-sol':10,'gpt-6.2-astra':40,'gpt-6.1-terra':5,'gpt-6-luna':1};
    const modern=(model,patch={})=>env({RIAI_AI_MODEL:model,...require('../fixtures/riai-money-bound')(model),RIAI_AI_MODEL_POLICY_VERSION:'GPT6_20261124',RIAI_AI_MAX_USD_MICROS_PER_TOKEN:String(profiles[model]),RIAI_AI_REASONING_EFFORT:'low',...patch});
    let modernCalls=0;
    global.fetch=async(url,options)=>{
      modernCalls++;
      const body=JSON.parse(options.body);
      assert(Object.hasOwn(profiles,body.model));
      assert.strictEqual(body.store,false);
      assert.strictEqual(body.reasoning.effort,'low');
      assert.strictEqual(body.instructions,undefined);
      assert.strictEqual(body.input[0].role,'developer');
      assert(body.input[0].content[0].text.includes('evidence-disciplined'));
      assert.strictEqual(body.input[1].role,'user');
      assert.strictEqual(body.input[1].content[0].text,JSON.stringify(snapshot()));
      assert.strictEqual(body.text.format.strict,true);
      assert.strictEqual(body.temperature,undefined);
      assert.strictEqual(options.redirect,'error');
      return jsonResponse({status:'completed',model:body.model,usage:{input_tokens:100,output_tokens:80,total_tokens:180},output:[{type:'message',content:[{type:'output_text',text:JSON.stringify(providerResult())}]}]});
    };
    for(const model of Object.keys(profiles)){
      const res=await onRequestPost({request:request(),env:modern(model)});
      const data=await res.json();
      assert.strictEqual(res.status,200,JSON.stringify(data));
      assert.strictEqual(data.providerReportedModel,model);
      assert.strictEqual(data.modelPolicyVersion,'GPT6_20261124');
      assert.strictEqual(data.result.transactionAuthorized,false);
    }
    for(const [model,patch,code] of [
      ['gpt-6.2-sol',{RIAI_AI_MODEL_POLICY_VERSION:''},'AI_MODEL_POLICY_NOT_CONFIGURED'],
      ['gpt-6.2-sol',{RIAI_AI_MAX_USD_MICROS_PER_TOKEN:'1'},'AI_MODEL_PRICE_BOUND_BELOW_CATALOG'],
      ['gpt-6.2-sol',{RIAI_AI_REASONING_EFFORT:'max'},'AI_MODEL_REASONING_EFFORT_INVALID'],
      ['gpt-6.2-sol',{RIAI_AI_PROVIDER_PROTOCOL:'CHAT_COMPLETIONS'},'AI_MODEL_REQUIRES_NATIVE_RESPONSES'],
      ['gpt-6.2-sol',{RIAI_AI_PROVIDER_URL:'https://api.openai.com/v1/chat/completions'},'AI_MODEL_REQUIRES_NATIVE_RESPONSES'],
      ['gpt-6-unreviewed',{},'AI_MODEL_NOT_QUALIFIED'],
      ['gpt-6.2-sol',{RIAI_AI_PRICE_BOUND_MODEL:'gpt-5.6-terra'},'AI_MONETARY_BOUND_NOT_CONFIGURED'],
    ]){
      const res=await onRequestPost({request:request(),env:modern(model,patch)});
      assert.strictEqual(res.status,503);
      assert.strictEqual((await res.json()).code,code);
    }
    assert.strictEqual(modernCalls,4);
    for(const [payload,code] of [
      [{status:'completed',model:'gpt-6-luna'},'AI_PROVIDER_MODEL_MISMATCH'],
      [{status:'completed',model:'gpt-6.2-sol'},'AI_PROVIDER_USAGE_UNVERIFIED'],
    ]){
      global.fetch=async()=>jsonResponse(payload);
      const res=await onRequestPost({request:request(),env:modern('gpt-6.2-sol')});
      assert.strictEqual(res.status,502);
      assert.strictEqual((await res.json()).code,code);
    }
    // Wrong-model responses cannot refund the qualified reservation.
    // A reported, internally consistent overage must block subsequent dispatch.
    const mismatchEnv=modern('gpt-6.2-sol');
    let mismatchCalls=0;
    global.fetch=async()=>{mismatchCalls++;return jsonResponse({status:'completed',model:'gpt-6-luna',usage:{input_tokens:100,output_tokens:80,total_tokens:180}});};
    const mismatch=await onRequestPost({request:request(),env:mismatchEnv});
    assert.strictEqual(mismatch.status,502);
    assert.strictEqual((await mismatch.json()).code,'AI_PROVIDER_MODEL_MISMATCH');
    const reservations=()=>[...mismatchEnv.RIAI_AI_QUOTA.state.data.entries()].filter(([key])=>key.startsWith('reservation:')).map(([,value])=>value);
    const initial=reservations();
    assert.strictEqual(initial.length,1);
    assert.strictEqual(initial[0].state,'RESERVED');
    const overage=initial[0].tokens+1;
    global.fetch=async()=>{mismatchCalls++;return jsonResponse({status:'completed',model:'gpt-6-luna',usage:{input_tokens:overage,output_tokens:0,total_tokens:overage}});};
    const excess=await onRequestPost({request:request(),env:mismatchEnv});
    assert.strictEqual(excess.status,503);
    const excessBody=await excess.json();
    assert.strictEqual(excessBody.code,'AI_QUOTA_SETTLEMENT_REJECTED');
    assert.strictEqual(excessBody.providerRequestAttempted,true);
    assert.strictEqual(excessBody.automaticRetryAllowed,false);
    assert.strictEqual(reservations().filter(x=>x.state==='SETTLED'&&x.actualTokens===overage).length,1);
    assert.ok([...mismatchEnv.RIAI_AI_QUOTA.state.data.entries()].some(([key,value])=>key.startsWith('blocked:')&&value===true));
    const blocked=await onRequestPost({request:request(),env:mismatchEnv});
    assert.strictEqual(blocked.status,503);
    assert.strictEqual((await blocked.json()).providerRequestAttempted,false);
    assert.strictEqual(mismatchCalls,2);
    console.log('RIAI_MODEL_MISMATCH_QUOTA_BOUNDARY=PASS mocked_provider_only=true');
    const goodText=JSON.stringify(providerResult());
    const msg=(content,extra={})=>({type:'message',role:'assistant',content,...extra});
    const outputText=text=>({type:'output_text',text});
    const modernBase={status:'completed',model:'gpt-6.2-sol',usage:{input_tokens:100,output_tokens:80,total_tokens:180}};
    const badOutputs=[
      [{output:[msg([outputText(goodText),{type:'refusal',refusal:'DECLINED'}])]},'AI_PROVIDER_REFUSAL'],
      [{output_text:goodText,output:[msg([{type:'refusal',refusal:'DECLINED'}])]},'AI_PROVIDER_REFUSAL'],
      [{output_text:goodText,output:[msg([outputText('{}')])]},'AI_PROVIDER_RESPONSE_UNSUPPORTED'],
      [{output:[msg([outputText(goodText),outputText(goodText)])]},'AI_PROVIDER_RESPONSE_UNSUPPORTED'],
      [{output:[msg([outputText(goodText)]),msg([outputText(goodText)])]},'AI_PROVIDER_RESPONSE_UNSUPPORTED'],
      [{output:[msg([outputText(goodText)],{role:'user'})]},'AI_PROVIDER_RESPONSE_UNSUPPORTED'],
      [{output:[msg([outputText(goodText)],{status:'incomplete'})]},'AI_PROVIDER_RESPONSE_UNSUPPORTED'],
      [{output:[{type:'function_call'},msg([outputText(goodText)])]},'AI_PROVIDER_RESPONSE_UNSUPPORTED'],
      [{status:undefined,output:[msg([outputText(goodText)])]},'AI_PROVIDER_RESPONSE_UNSUPPORTED']
    ];
    for(const [patch,code] of badOutputs){
      global.fetch=async()=>jsonResponse({...modernBase,...patch});
      const res=await onRequestPost({request:request(),env:modern('gpt-6.2-sol')});
      const data=await res.json();
      assert.strictEqual(res.status,502,JSON.stringify(data));assert.strictEqual(data.code,code);assert.strictEqual(data.aiModelUsed,false);assert.strictEqual(data.result,undefined);
    }
    // Chat Completions remains a compatibility path, but a foreign speaker,
    // malformed tool metadata or non-text refusal cannot become advice.
    const chat=()=>env({RIAI_AI_PROVIDER_PROTOCOL:'CHAT_COMPLETIONS',RIAI_AI_PROVIDER_URL:'https://api.openai.com/v1/chat/completions'});
    const chatMessage={role:'assistant',content:goodText};
    const chatCases=[
      [{...chatMessage,role:'user'},'AI_PROVIDER_RESPONSE_UNSUPPORTED'],
      [{...chatMessage,role:'tool'},'AI_PROVIDER_RESPONSE_UNSUPPORTED'],
      [{...chatMessage,role:null},'AI_PROVIDER_RESPONSE_UNSUPPORTED'],
      [{...chatMessage,tool_calls:{}},'AI_PROVIDER_RESPONSE_UNSUPPORTED'],
      [{...chatMessage,tool_calls:false},'AI_PROVIDER_RESPONSE_UNSUPPORTED'],
      [{...chatMessage,tool_calls:[{type:'function'}]},'AI_PROVIDER_RESPONSE_UNSUPPORTED'],
      [{...chatMessage,function_call:false},'AI_PROVIDER_RESPONSE_UNSUPPORTED'],
      [{...chatMessage,refusal:0},'AI_PROVIDER_RESPONSE_UNSUPPORTED'],
      [{...chatMessage,refusal:'DECLINED'},'AI_PROVIDER_REFUSAL'],
    ];
    for(const [message,code] of chatCases){
      global.fetch=async()=>jsonResponse({choices:[{finish_reason:'stop',message}]});
      const res=await onRequestPost({request:request(),env:chat()});const data=await res.json();
      assert.strictEqual(res.status,502,JSON.stringify(data));assert.strictEqual(data.code,code);
      assert.strictEqual(data.aiModelUsed,false);assert.strictEqual(data.result,undefined);
      assert.strictEqual(data.providerRequestAttempted,true);assert.strictEqual(data.automaticRetryAllowed,false);
    }
    for(const message of [chatMessage,{content:goodText},{...chatMessage,tool_calls:[],function_call:null,refusal:null}]){
      global.fetch=async()=>jsonResponse({choices:[{finish_reason:'stop',message}]});
      const res=await onRequestPost({request:request(),env:chat()});const data=await res.json();
      assert.strictEqual(res.status,200,JSON.stringify(data));assert.strictEqual(data.result.transactionAuthorized,false);
    }
    console.log('RIAI_CHAT_ENVELOPE_BOUNDARY=PASS rejected=9 accepted=3 mocked_provider_only=true');
    let malformedUrlCalls=0;
    global.fetch=async()=>{malformedUrlCalls++;return jsonResponse({});};
    for(const url of ['https://user:pass@api.openai.com/v1/responses','https://api.openai.com:8443/v1/responses','https://api.openai.com/v1/responses#fragment']){
      const res=await onRequestPost({request:request(),env:env({RIAI_AI_PROVIDER_URL:url})});
      assert.strictEqual(res.status,503);assert.strictEqual((await res.json()).code,'AI_PROVIDER_URL_INVALID');
    }
    assert.strictEqual(malformedUrlCalls,0);
    console.log('RIAI_V614_PROVIDER_RESPONSE_BOUNDARY=PASS cases=9 url_cases=3 mocked_provider_only=true');
    const strictCases=[
      [{unexpected:'unknown'},'AI_RESPONSE_SCHEMA_INVALID'],
      [{riskFlags:[{code:'Buy',severity:'HIGH',rationale:'Review evidence'}]},'AUTOMATIC_DECISION_LANGUAGE_PROHIBITED'],
      [{riskFlags:[{code:'X'.repeat(121),severity:'HIGH',rationale:'Review evidence'}]},'riskFlags_INVALID'],
      [{riskFlags:[{code:'RISK',severity:'HIGH',rationale:'Review evidence',extra:'unknown'}]},'riskFlags_INVALID'],
      [{earlyWarningIndicators:[{indicator:'X'.repeat(221),whyItMatters:'Review evidence'}]},'earlyWarningIndicators_INVALID'],
      [{decisionBoundary:'X'.repeat(501)},'decisionBoundary_INVALID']
    ];
    for(const [patch,code] of strictCases){
      global.fetch=async()=>jsonResponse({...modernBase,output:[msg([outputText(JSON.stringify({...providerResult(),...patch}))])]});
      const res=await onRequestPost({request:request(),env:modern('gpt-6.2-sol')});const data=await res.json();
      assert.strictEqual(res.status,502,JSON.stringify(data));assert.strictEqual(data.code,code);assert.strictEqual(data.result,undefined);
    }
    console.log('RIAI_V615_SERVER_OUTPUT_BOUNDARY=PASS cases=6 mocked_provider_only=true');
    let schemaCalls=0;
    global.fetch=async()=>{schemaCalls++;return jsonResponse({});};
    for(const patch of [{tenantId:'SYNTHETIC_ID'},{signals:{evidenceCount:-1}},{summary:{unitCount:'4'}},{pricing:{purchasePrice:{amount:12}}}]){
      const req=new Request('http://localhost/api/riai/ai-assist',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({decisionSnapshot:{...snapshot(),...patch}})});
      const res=await onRequestPost({request:req,env:modern('gpt-6.2-sol')});const data=await res.json();
      assert.strictEqual(res.status,400,JSON.stringify(data));assert.strictEqual(data.code,'SNAPSHOT_SCHEMA_FIELD_OR_TYPE_INVALID');
    }
    assert.strictEqual(schemaCalls,0);
    console.log('RIAI_V616_PREPROVIDER_SCHEMA=PASS cases=4 provider_calls=0');
    const boundId='8e1b4ce7-dcbe-4bc1-8c0a-d8bb98242691';
    const boundRequest=id=>new Request('http://localhost/api/riai/ai-assist',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({decisionSnapshot:snapshot(),clientRequestId:id})});
    let bindingCalls=0;
    global.fetch=async()=>{bindingCalls++;return jsonResponse({...modernBase,output:[msg([outputText(goodText)])]});};
    for(const badId of ['not-a-uuid',42,null]){
      const res=await onRequestPost({request:boundRequest(badId),env:modern('gpt-6.2-sol')});assert.strictEqual(res.status,400);assert.strictEqual((await res.json()).code,'AI_CLIENT_REQUEST_ID_INVALID');
    }
    assert.strictEqual(bindingCalls,0);
    const boundEnv=modern('gpt-6.2-sol');
    const boundRes=await onRequestPost({request:boundRequest(boundId),env:boundEnv});
    const bound=await boundRes.json();assert.strictEqual(boundRes.status,200,JSON.stringify(bound));
    const hash=value=>require('node:crypto').createHash('sha256').update(JSON.stringify(value)).digest('hex');
    assert.deepStrictEqual(bound.requestBinding,{version:1,clientRequestId:boundId,snapshotHashSha256:hash(snapshot()),resultHashSha256:hash(bound.result)});
    const audit=[...boundEnv.RIAI_AUDIT_KV.map.values()].map(JSON.parse).find(x=>x.outcome==='SUCCESS');
    assert.strictEqual(audit.resultHash,bound.requestBinding.resultHashSha256);assert.strictEqual(audit.snapshotHash,bound.requestBinding.snapshotHashSha256);assert.strictEqual(audit.payloadStored,false);
    console.log('RIAI_V617_SERVER_REQUEST_BINDING=PASS invalid_id_cases=3 audit_binding=1 mocked_provider_only=true');
    // Exercise the actual Cloudflare Access route with synthetic signed JWTs.
    const c=require('node:crypto');
    const rsa=c.generateKeyPairSync('rsa',{modulusLength:2048});
    const weak=c.generateKeyPairSync('rsa',{modulusLength:1024});
    const issuer='https://synthetic.cloudflareaccess.com',aud='synthetic-audience';
    const jwk={...rsa.publicKey.export({format:'jwk'}),kid:'synthetic-signing-key',alg:'RS256',use:'sig'};
    const weakJwk={...weak.publicKey.export({format:'jwk'}),kid:jwk.kid,alg:'RS256',use:'sig'};
    const now=Math.floor(Date.now()/1000);
    const token=(claims={},header={},pair=rsa)=>{
      const enc=x=>Buffer.from(JSON.stringify(x)).toString('base64url');
      const signed=enc({alg:'RS256',kid:jwk.kid,...header})+'.'+enc({iss:issuer,aud,sub:'synthetic-subject',exp:now+300,iat:now-10,...claims});
      return signed+'.'+c.sign('sha256',Buffer.from(signed),pair.privateKey).toString('base64url');
    };
    const accessEnv=()=>env({RIAI_AI_ALLOW_LOCAL_UNAUTHENTICATED:'false',RIAI_AI_ACCESS_ISSUER:issuer,RIAI_AI_ACCESS_AUD:aud,RIAI_AI_PROVIDER_KEY:''});
    const accessRequest=jwt=>new Request('https://synthetic.example/api/riai/ai-assist',{method:'POST',headers:{'content-type':'application/json','cf-access-jwt-assertion':jwt},body:JSON.stringify({decisionSnapshot:snapshot()})});
    let nonCertCalls=0;
    const testAccess=async(jwt,keys,expected,advance=false)=>{
      const originalNow=Date.now;
      let certCalls=0;
      try{
        global.fetch=async(url)=>{
          if(String(url)!==issuer+'/cdn-cgi/access/certs'){nonCertCalls++;throw Error('unexpected external call');}
          certCalls++;
          if(advance)Date.now=()=> (now+90)*1000;
          return jsonResponse({keys});
        };
        const res=await onRequestPost({request:accessRequest(jwt),env:accessEnv()});
        const payload=await res.json();
        assert.strictEqual(payload.code,expected,JSON.stringify(payload));
        assert.strictEqual(payload.aiModelUsed,false);
        return certCalls;
      }finally{Date.now=originalNow;}
    };
    assert.strictEqual(await testAccess(token(),[jwk],'AI_PROVIDER_NOT_CONFIGURED'),1);
    assert.strictEqual(await testAccess(token(),[jwk,jwk],'AI_ACCESS_SIGNING_KEY_INVALID'),1);
    assert.strictEqual(await testAccess(token(),[{...jwk,d:''}],'AI_ACCESS_SIGNING_KEY_INVALID'),1);
    assert.strictEqual(await testAccess(token(),[{...jwk,key_ops:['verify','sign']}],'AI_ACCESS_SIGNING_KEY_INVALID'),1);
    assert.strictEqual(await testAccess(token({}, {},weak),[weakJwk],'AI_ACCESS_SIGNING_KEY_INVALID'),1);
    assert.strictEqual(await testAccess(token({nbf:'invalid'}),[jwk],'AI_ACCESS_TOKEN_NOT_YET_VALID'),0);
    assert.strictEqual(await testAccess(token({iat:now+300}),[jwk],'AI_ACCESS_TOKEN_INVALID'),0);
    assert.strictEqual(await testAccess(token({}, {crit:['synthetic']}),[jwk],'AI_ACCESS_TOKEN_INVALID'),0);
    assert.strictEqual(await testAccess(token({exp:now+1}),[jwk],'AI_ACCESS_TOKEN_EXPIRED',true),1);
    assert.strictEqual(nonCertCalls,0);
    console.log('RIAI_V75_ACCESS_CERT_BOUNDARY=PASS cases=9 provider_calls=0 synthetic_identity=true');
    for(const sub of [undefined,null,0,'','  ',' synthetic-subject','x'.repeat(257),'synthetic\u0000subject']){
      assert.strictEqual(await testAccess(token({sub,email:'synthetic@example.invalid'}),[jwk],'AI_ACCESS_SUBJECT_INVALID'),0);
    }
    assert.strictEqual(await testAccess(token({iss:[issuer]}),[jwk],'AI_ACCESS_TOKEN_ISSUER_INVALID'),0);
    assert.strictEqual(await testAccess(token({aud:[aud,null]}),[jwk],'AI_ACCESS_TOKEN_AUDIENCE_INVALID'),0);
    assert.strictEqual(await testAccess(token({aud:[aud,'other-synthetic-audience']}),[jwk],'AI_PROVIDER_NOT_CONFIGURED'),1);
    assert.strictEqual(await testAccess('x'.repeat(20001),[jwk],'AI_ACCESS_TOKEN_INVALID'),0);
    // An explicit blank assertion may not fall through to public Turnstile.
    global.fetch=async()=>{nonCertCalls++;throw Error('unexpected network call');};
    const blankAccess=await onRequestPost({request:accessRequest(''),env:{...accessEnv(),RIAI_PUBLIC_AI_ENABLED:'true'}});
    assert.strictEqual((await blankAccess.json()).code,'AI_ACCESS_REQUIRED');
    assert.strictEqual(nonCertCalls,0);
    console.log('RIAI_V76_STABLE_SUBJECT_BOUNDARY=PASS cases=13 provider_calls=0 synthetic_identity=true');
    // Actual handler, actual deadlines, no network and no accelerated clock.
    // Exercise both identity and provider transport with non-cooperative fetch
    // and stalled body streams concurrently. No late result may authorize.
    const receipts={cert:[],provider:[]}, cancelled={certLate:false,certBody:false,providerLate:false,providerBody:false};
    const late={},entered={};
    const firstEntered=Object.fromEntries(['cert','provider'].map(kind=>[kind,new Promise(resolve=>{entered[kind]=resolve;})]));
    global.fetch=(url,options)=>{
      const kind=String(url)===issuer+'/cdn-cgi/access/certs'?'cert':String(url)==='https://api.openai.com/v1/responses'?'provider':null;
      if(!kind)throw Error('unexpected transport destination');
      const list=receipts[kind];list.push(options.signal);
      if(list.length===1)return new Promise(resolve=>{late[kind]=resolve;entered[kind]();});
      if(list.length===2)return Promise.resolve(new Response(new ReadableStream({cancel(){cancelled[kind+'Body']=true;}})));
      throw Error('unexpected transport retry');
    };
    // Handler admission includes asynchronous work. Invocation order alone
    // does not determine which request reaches fetch first. Observe actual
    // entry before starting the corresponding stalled-body scenario.
    let transportWatchdog,transportResults;
    const exercise=async()=>{
      const certLate=onRequestPost({request:accessRequest(token()),env:accessEnv()});
      const providerLate=onRequestPost({request:request(),env:env()});
      await Promise.all(Object.values(firstEntered));
      assert.strictEqual(receipts.cert.length,1);
      assert.strictEqual(receipts.provider.length,1);
      const certBody=onRequestPost({request:accessRequest(token()),env:accessEnv()});
      const providerBody=onRequestPost({request:request(),env:env()});
      return Promise.all([certLate,certBody,providerLate,providerBody]);
    };
    try{
      transportResults=await Promise.race([exercise(),new Promise((_,reject)=>{
        transportWatchdog=setTimeout(()=>reject(Error('AI_TRANSPORT_TEST_WATCHDOG')),22000);
      })]);
    }finally{clearTimeout(transportWatchdog);}
    const expected=['AI_ACCESS_CERTS_UNAVAILABLE','AI_ACCESS_CERTS_INVALID','AI_PROVIDER_TIMEOUT','AI_PROVIDER_TIMEOUT'];
    for(let i=0;i<transportResults.length;i++){
      const payload=await transportResults[i].json();
      assert.strictEqual(transportResults[i].status,i<2?503:502);
      assert.strictEqual(payload.code,expected[i],JSON.stringify(payload));
      assert.strictEqual(payload.aiModelUsed,false);
      assert.strictEqual(payload.providerRequestAttempted,i>=2);
      assert.strictEqual(payload.automaticRetryAllowed,false);
    }
    for(const kind of ['cert','provider']){
      assert.strictEqual(receipts[kind].length,2);
      assert(receipts[kind].every(signal=>signal.aborted));
      late[kind](new Response(new ReadableStream({cancel(){cancelled[kind+'Late']=true;}})));
    }
    await new Promise(resolve=>setImmediate(resolve));
    assert.deepStrictEqual(cancelled,{certLate:true,certBody:true,providerLate:true,providerBody:true});
    console.log('RIAI_PROVIDER_ACCESS_TRANSPORT_DEADLINE=PASS cases=4 mocked_network_only=true no_retry=true');
    console.log('RIAI_GPT6_MODEL_REFRESH=PASS mocked_provider_only=true');
    console.log('RIAI_OPENAI_RESPONSES_ADAPTER=PASS');
    console.log('OPENAI_RESPONSES_STRUCTURED_OUTPUT=PASS');
    console.log('OPENAI_RESPONSES_STORE_FALSE=PASS');
    console.log('PROVIDER_PROTOCOL_FAIL_CLOSED=PASS');
  } finally {
    global.fetch = originalFetch;
  }
}

main().catch((error) => {
  console.error(error && error.stack ? error.stack : error);
  process.exit(1);
});
