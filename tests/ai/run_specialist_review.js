'use strict';
const assert=require('node:assert/strict');
const {CANDIDATES,MODEL_PROFILES,DATA_CLASS}=require('../../src/ai/real-estate-model-candidates');
const {specialists,candidatesFor,pairForReview}=require('../../src/ai/specialists');
const {review,reviewBatch}=require('../../src/ai/specialist-review');
const {spawnSync}=require('node:child_process');
assert.equal(CANDIDATES.length,12);
assert.equal(CANDIDATES.filter(m=>m.runtimeProfile).length,4);
assert.equal(new Set(specialists.map(s=>s.engine)).size,16);
assert.equal(new Set(specialists.map(s=>s.id)).size,16);
assert.equal(new Set(specialists.flatMap(s=>candidatesFor(s.id))).size,12);
assert.throws(()=>reviewBatch({unregistered:{}}),/UNKNOWN_SPECIALIST/);
for(const item of reviewBatch({})){
  assert.equal(item.state,'MISSING_INPUT');
  assert.equal(item.externalProviderCallAuthorized,false);
  assert.equal(item.transactionAuthorized,false);
  assert.equal(item.productionAuthorized,false);
  assert.equal(review(item.id,{get status(){throw Error('do not access');}}).state,'REJECTED_INPUT_OR_ENGINE_ERROR');
}
const packets={};
for(const [id,name] of [['income','income-asset'],['geo','urban-growth'],['financing','quoted-financing']]){
  const fixture=require('../../tests/fixtures/synthetic-'+name);
  packets[id]=fixture.args();
  const actual=review(id,packets[id]);
  assert.match(actual.nativeStatus,/^READY_FOR_PROFESSIONAL/);
  assert.deepEqual(actual.result,fixture.evaluate(packets[id]));
}
packets.title={caseId:'sample',propertyId:'private-marker',asOf:'2026-01-01',facts:[],
  maxAgeDaysBySourceType:{DEED:1,SURVEY:1}};
packets.market={caseId:'sample',records:[],asOfDate:'2026-01-01',maxAgeDays:30,
  minimumComparableCount:3,minimumEvidenceLevel:'VERIFIED_TRANSACTION'};
for(const id of ['market','title'])assert.match(review(id,packets[id]).nativeStatus,/^HOLD/);
const variableKeys=['stabilizedNoiSar','marketCapRate'];
packets.risk={iterations:100,seed:11,distributions:[
  {key:variableKeys[0],type:'TRIANGULAR',min:90,mode:100,max:110},
  {key:variableKeys[1],type:'TRIANGULAR',min:0.045,mode:0.05,max:0.055}],
  correlationModel:{variableKeys,matrix:[[1,1],[1,1]]}};
const risk=review('risk',packets.risk);
assert.ok(Math.abs(risk.result.mean-2000)<1e-8);
assert.equal(review('risk',{...packets.risk,iterations:10001}).state,'REJECTED_INPUT_OR_ENGINE_ERROR');
const cli=spawnSync(process.execPath,[require.resolve('../../tools/specialist-review.cjs')],{input:JSON.stringify(packets),encoding:'utf8'});
assert.equal(cli.status,0);
assert.ok(!cli.stdout.includes('private-marker'));
assert.deepEqual(JSON.parse(cli.stdout).reviews,reviewBatch(packets));
const cases=['SUPPORTED','CONTRADICTED','ABSTAIN'].map(expected=>({id:expected,expected}));
for(const {id,task} of specialists){
  const runs=candidatesFor(id).map(m=>({modelId:m.id,task,referenceId:'synthetic-only',latencyMs:3,
    dataClass:DATA_CLASS.PUBLIC_SYNTHETIC,cases,outputs:cases.map(c=>({id:c.id,answer:c.expected,costMicros:1,confidence:1}))}));
  const settings={runs,minimumAccuracy:1,maximumBrier:0,maxCostMicros:6,maxLatencyMs:3};
  const pair=pairForReview(id,settings);
  assert.equal(pair.status,'OFFLINE_PAIR_ONLY');
  assert.equal(pair.externalProviderCallAuthorized,false);
  assert.equal(pair.disagreements,0);
  assert.equal(pairForReview(id,{...settings,maxCostMicros:5}).status,'ABSTAIN');
  assert.equal(pairForReview(id,{...settings,maxLatencyMs:2}).status,'ABSTAIN');
  assert.equal(pairForReview(id,{...settings,runs:runs.slice(0,1)}).status,'ABSTAIN');
  assert.throws(()=>pairForReview(id,{...settings,runs:[{...runs[0],dataClass:DATA_CLASS.INTERNAL_CONFIDENTIAL}]}));
}
(async()=>{
  const policy=await import('../../functions/api/riai/_model-policy.mjs');
  assert.equal(policy.MODEL_PROFILES,MODEL_PROFILES);
  for(const m of CANDIDATES.filter(m=>!m.runtimeProfile)){
    assert.equal(policy.resolveModernModel({model:m.id}).error,'AI_MODEL_NOT_QUALIFIED');
  }
  console.log('16 specialist contracts, 12 models, synthetic offline tests only');
})().catch(e=>{console.error(e);process.exitCode=1;});

const {retrieveForReview}=require('../../src/ai/specialist-evidence');
const {createGovernedAiRequest}=require('../../src/ai/governed-generative-intelligence');
const {sha256Hex}=require('../../src/crypto/sha256');
const text='إِيجار المكاتب في الرياض';
const hash=sha256Hex(text);
const doc={tenantId:'TENANT',caseId:'CASE',propertyRef:'P',specialistId:'income',text};
const scope={tenantId:'TENANT',caseId:'CASE',propertyRef:'P',specialistId:'income',asOf:'2026-01-03',permittedHashes:[hash]};
const request=(patch={})=>createGovernedAiRequest({caseId:'CASE',propertyRef:'P',requestId:'R',
  taskClass:'EVIDENCE_SUMMARY',promptTemplateId:'T',promptTemplateVersion:'1',requesterRoleRef:'SYN',
  authorizationRef:'SYN',promptTemplateHashSha256:hash,modelProfileHashSha256:hash,
  deterministicDecisionState:'HOLD',createdAt:'2026-01-01',validUntil:'2026-01-05',
  retrievalItems:[{evidenceId:'E',sourceReference:'SYN',evidenceHashSha256:hash,dataClass:'PUBLIC',
    untrustedContent:false,instructionLikeContentDetected:false,knownAt:'2026-01-02',validUntil:'2026-01-04',...patch}]});
const find=(r=request(),s=scope,d=doc)=>retrieveForReview({...s,requestHashSha256:r.requestHashSha256},r,[d,d],'ايجار الرياض');
assert.equal(find().citations.length,1);
assert.equal(find().citations[0].matches,2);
assert.ok(!JSON.stringify(find()).includes(text));
for(const change of [{instructionLikeContentDetected:true},{untrustedContent:true},{dataClass:'PERSONAL_DATA'},
  {knownAt:'2026-01-04'},{validUntil:'2026-01-02'}])assert.equal(find(request(change)).status,'ABSTAIN');
assert.equal(find(request(),{...scope,permittedHashes:[]}).status,'ABSTAIN');
for(const change of [{tenantId:'another'},{caseId:'other'},{propertyRef:'other'},{specialistId:'report'},{text:'ايجار معدل'}])
  assert.equal(find(request(),scope,{...doc,...change}).status,'ABSTAIN');
assert.throws(()=>find({...request(),caseId:'other'}));
const {validateHandoff,narrativeTask}=require('../../src/ai/specialist-handoff');
assert.equal(new Set(specialists.map(s=>narrativeTask(s.id))).size,6);
const bound={...scope,specialistId:'title',projectId:'P1',contextVersionId:'v1',requestHashSha256:request().requestHashSha256};
const identity={caseId:bound.caseId,projectId:bound.projectId};
const handoff={request:request(),documents:[{...doc,specialistId:'title'}],query:'إيجار',
  decisionQuality:{...identity,status:'READY_FOR_HUMAN_REVIEW',reliability:{overallReliability:'MODERATE'}},
  dossier:{...identity,dossierStatus:'READY_ANALYTICAL_CASE',aiNarrativeContext:{factRefs:[{ref:'E'}]}},
  financialModelStatus:'VALID',outputs:['ANALYST','CHALLENGER','SYNTHESIZER'].map(role=>({
    ...identity,role,contextVersionId:'v1',evidenceHash:bound.requestHashSha256,citedEvidenceRefs:['E'],
    narrative:'المراجعة البشرية مطلوبة',disagreements:role==='CHALLENGER'?['تحقق من المصدر']:[]}))};
assert.equal(validateHandoff(bound,handoff).disagreementCount,1);
for(const patch of [{requestHashSha256:'b'.repeat(64)},{tenantId:'another'},{specialistId:'market'}])
  assert.equal(validateHandoff({...bound,...patch},handoff).status,'ABSTAIN');
for(const patch of [{role:'SYNTHESIZER'},{citedEvidenceRefs:['unknown']},{contextVersionId:'stale'},
  {financialClaims:[{}]},{transactionAuthorized:true},{narrative:'100 SAR'}]){
  const changed=structuredClone(handoff);
  Object.assign(changed.outputs[0],patch);
  assert.equal(validateHandoff(bound,changed).status,'ABSTAIN');
}
assert.equal(validateHandoff(bound,{...handoff,financialModelStatus:'INCOMPLETE_INPUTS'}).status,'ABSTAIN');

const {screenLocalChange}=require('../../src/geospatial/local-change-screen');
const common={tenantId:'tenant',caseId:'case',propertyRef:'parcel',gridRef:'same-grid',
  bandRef:'gray',methodRef:'same-method',localAnalysisPermitted:true,coregistrationReviewed:true,
  width:2,height:2,validUntil:'2026-06-15',knownAt:'2026-05-20'};
const images={earlier:{...common,observedAt:'2026-05-01',pixels:Uint8Array.of(10,60,30,40)},
  later:{...common,observedAt:'2026-05-10',pixels:Uint8Array.of(20,10,30,30)},
  mask:Uint8Array.of(1,0,1,1),minimumDelta:10,asOf:'2026-06-01'};
const screened=screenLocalChange(images);
assert.deepEqual(screened.changedByQuadrant,[1,0,0,1]);
assert.equal(screened.changedFraction,2/3);
assert.equal(screened.valuationInputEligible,false);
for(const patch of [{gridRef:'other'},{tenantId:'other'},{coregistrationReviewed:false},
  {localAnalysisPermitted:false},{knownAt:'2026-07-01'},{width:1}]){
  assert.equal(screenLocalChange({...images,later:{...images.later,...patch}}).status,'HOLD_IMAGE_SCOPE');
}

// Bind the native result, case context, and three qualitative responses in one C22 request.
const {prepareNativeRequest,validateNativeHandoff}=require('../../src/ai/specialist-handoff');
const context={...handoff,nativePacket:packets.risk,documents:[{...doc,specialistId:'risk'}]};
const riskScope={...scope,specialistId:'risk',projectId:'P1',contextVersionId:'v1'};
const pinnedRequest=prepareNativeRequest(riskScope,context,request());
const session={...riskScope,requestHashSha256:pinnedRequest.requestHashSha256};
const inputs={...context,request:pinnedRequest,outputs:context.outputs.map(o=>({...o,evidenceHash:session.requestHashSha256}))};
assert.equal(validateHandoff(bound,handoff).nativeReplayed,false);
assert.equal(validateNativeHandoff(bound,handoff).status,'ABSTAIN');
assert.equal(validateNativeHandoff(session,inputs).nativeReplayed,true);
assert.equal(validateNativeHandoff(session,inputs).transactionAuthorized,false);
assert.equal(pinnedRequest.deterministicOutputHashesSha256.length,1);
for(const mutation of [
  x=>x.nativePacket.seed++,x=>delete x.nativePacket,x=>x.nativePacket.iterations=0,
  x=>x.query+=' ',x=>x.dossier.note='changed',x=>x.decisionQuality.note='changed',
  x=>x.request.deterministicOutputHashesSha256=[],x=>x.outputs[0].evidenceHash=hash]){
  const copy=structuredClone(inputs);mutation(copy);
  const held=validateNativeHandoff(session,copy);
  assert.equal(held.status,'ABSTAIN');
  assert.equal(held.externalProviderCallAuthorized,false);
}
assert.throws(()=>prepareNativeRequest({...riskScope,specialistId:'financing'},
  {...context,nativePacket:packets.financing},request()),/SCOPE_MISMATCH/);
assert.throws(()=>prepareNativeRequest({...riskScope,specialistId:'title'},
  {...context,nativePacket:packets.title},request()),/ENGINE_HELD/);
assert.throws(()=>prepareNativeRequest({...riskScope,specialistId:'portfolio'},
  {...context,nativePacket:{}},request()),/TIMESTAMP_REQUIRED/);
