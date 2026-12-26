'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {review}=require('../../tools/offline-qualification-review.cjs');
const {CANDIDATES}=require('../../src/ai/real-estate-model-candidates');
const replay=require('../../src/replay/historical-replay-readiness');
const {evaluateSaudiHistoricalCohort}=require('../../src/replay/saudi-historical-cohort');
const revision='a'.repeat(40);
function run(input){
 const result=review(input,revision);
 assert.equal(result.productionAuthorized,false);
 assert.equal(result.providerCallAuthorized,false);
 assert.equal(result.qualifiesAsEvidence,false);
 assert.equal(result.independentlyVerified,false);
 assert.equal(result.decision,'HOLD_NOT_AUTHORIZED');
 assert(!JSON.stringify(result).includes('FIXTURE'));
 return result;
}
// All examples, including records exercising the non-synthetic schema branch,
// are invented in memory and never submitted to any evidence registry.
function fixture(){
 const observations=[100,110,80].map((startakValue,i)=>{
  const date='2025-0'+(i+2)+'-01';
  return {caseId:'FIXTURE-C'+i,projectId:'FIXTURE-P'+i,propertyIdentityRef:'FIXTURE-I'+i,
   assetType:'FIXTURE-A',country:'SA',city:'Riyadh',currency:'SAR',basis:'MARKET',
   startakValue,comparatorValue:100,comparatorType:'ACTUAL_TRANSACTION',
   comparatorArtifactSha256:String(i+1).repeat(64),comparatorEvidenceRef:'FIXTURE-T'+i,
   startakEvidenceRef:'FIXTURE-S'+i,reviewerRef:'FIXTURE-R',startakAsOf:date,
   comparatorAsOf:date,modelIssuedAt:date,split:i?'HOLDOUT':'CALIBRATION',synthetic:false};
 });
 const replayPlan=replay.createHistoricalReplayPlan({candidateHeadSha:revision,productScopeRef:'FIXTURE',
  replayMethodRef:'FIXTURE-M',preparedAt:'2025-01-01',validUntil:'2025-12-31',
  predeclaredMeasures:[{measureId:'MAPE',definitionRef:'FIXTURE-D'}]});
 const replayRecord=replay.createExternalHistoricalReplayRecord({candidateHeadSha:revision,
  evidenceId:replay.EVIDENCE_ID,status:replay.EXTERNAL_STATUS.SUPPLIED_VERIFIED,
  evidenceRef:'FIXTURE-E',verifiedByRef:'FIXTURE-V',verifiedAt:'2025-05-01',replayMethodRef:'FIXTURE-M',
  predeclaredMeasuresRef:'FIXTURE-B',materialDeviationDispositionRef:'FIXTURE-Z',evidenceHashSha256:'c'.repeat(64),
  cases:observations.map(r=>({caseId:r.caseId,provenanceRef:'FIXTURE-P',historicalObservationDate:r.comparatorAsOf,
   historicalTruthOutcomeRef:r.comparatorEvidenceRef,systemReplayResultRef:r.startakEvidenceRef,
   deviationReviewRef:'FIXTURE-Y',synthetic:false}))});
 return {mode:'Q02',revision,asOf:'2025-06-01',replayPlan,replayRecord,observations,
  registration:{predeclaredAt:'2025-01-02',calibrationEndDate:'2025-02-15',protocolRef:'FIXTURE-B',
   registeredByRef:'FIXTURE-R',protocolHashSha256:'b'.repeat(64),minHoldoutObservations:2,minSliceObservations:2},
  validationPolicy:{minObservations:2,maxDateGapDays:0,maxMedianAbsolutePercentageError:1,
   maxAbsoluteMedianSignedPercentageError:1}};
}
test('C51/C56 historical API and independent arithmetic',()=>{
 const f=fixture();
 assert.equal(evaluateSaudiHistoricalCohort(f).status,'READY_FOR_EXTERNAL_REVIEW');
 const s=run(f);
 assert.equal(s.overall.count,2);
 assert(Math.abs(s.overall.meanSignedPercentageError+.05)<1e-12);
 assert(Math.abs(s.overall.meanAbsolutePercentageError-.15)<1e-12);
 assert(Math.abs(s.worstSegmentP90-.19)<1e-12);
 f.observations[1].city='Jeddah';
 assert.equal(run(f).thinSegments,2);
 assert.equal(run(f).screen,'HOLD_INDEPENDENT_PERFORMANCE');
});
test('Q02 enforces revisions, sample separation, chronology, evidence references and policy',()=>{
 for(const [field,value] of Object.entries({synthetic:true,comparatorEvidenceRef:'OTHER',
  startakEvidenceRef:'OTHER',projectId:'FIXTURE-P0',propertyIdentityRef:'FIXTURE-I0',
  comparatorArtifactSha256:'1'.repeat(64),currency:'USD',modelIssuedAt:'2025-02-30',
  startakAsOf:'2025-04-20',caseId:'FIXTURE-C0'})){
  const f=fixture();f.observations[1][field]=value;assert.ok(run(f).reason,field);
 }
 const f=fixture();
 assert.equal(run({...f,revision:'b'.repeat(40)}).reason,'REVISION');
 assert.equal(run({...f,observations:f.observations.slice(1)}).reason,'REPLAY_BINDING');
 f.validationPolicy.maxMedianAbsolutePercentageError=.01;
 assert.equal(run(f).screen,'HOLD_INDEPENDENT_PERFORMANCE');
 f.registration.protocolRef='OTHER';
 assert.equal(run(f).reason,'PROTOCOL');
});
function samples(task,models){
 return {mode:'Q07',revision,thresholds:{maxCostMicros:6,minimumAccuracy:0,maximumBrier:1,
  minimumPerClass:1,minimumAnsweredLowerBound:0},batches:[1,2].map(n=>models.map(({id:modelId})=>{
   const cases=['SUPPORTED','CONTRADICTED','ABSTAIN'].map(expected=>({id:'FIXTURE-'+n+expected,expected}));
   return {task,modelId,dataClass:'PUBLIC_SYNTHETIC',cases,referenceId:'FIXTURE-'+n,
    outputs:cases.map(({id,expected})=>({id,answer:expected,confidence:1,costMicros:1}))};
  }))};
}
test('Q07 retains the worst batch and total cost for every catalog task',()=>{
 for(const task of new Set(CANDIDATES.flatMap(m=>m.tasks))){
  const models=CANDIDATES.filter(m=>m.tasks.includes(task));
  const f=samples(task,models);
  assert.equal(run(f).offlineOnly.length,models.length);
  f.thresholds.maxCostMicros=5;
  assert.deepEqual(run(f).offlineOnly,[]);
  f.thresholds.maxCostMicros=6;
  f.batches[1][0].outputs[2].answer='SUPPORTED';
  const result=run(f);
  assert.equal(result.summaries[0].unsafeAnswers,1);
  assert.equal(result.summaries[0].batchesHeld,1);
  assert(!result.offlineOnly.includes(models[0].id));
  f.batches[1][0].cases[0].id=f.batches[0][0].cases[0].id;
  assert.equal(run(f).reason,'REUSED_CASE');
 }
});
test('Q02 opposite biases cannot hide segment failure, even with zero pooled bias',()=>{
 const f=fixture();
 f.registration.minSliceObservations=1;
 f.observations[1].city='Jeddah';
 f.observations[2].startakValue=90;
 f.validationPolicy.maxSegmentAbsoluteBias=.1;
 const ok=run(f);
 assert.equal(ok.overall.meanSignedPercentageError,0);
 assert.equal(ok.screen,'READY_FOR_EXTERNAL_REVIEW');
 assert.equal(ok.worstSegmentAbsoluteBias,.1);
 f.validationPolicy.maxSegmentAbsoluteBias=.099;
 assert.equal(run(f).failedSegments,2);
 assert.deepEqual(run(f).segmentCounts,{biasOnly:2,p90Only:0,both:0});
 assert.equal(run(f).screen,'HOLD_INDEPENDENT_PERFORMANCE');
 f.validationPolicy.maxSegmentAbsoluteBias=.1;
 f.validationPolicy.maxSegmentP90=.09;
 assert.equal(run(f).failedSegments,2);
 assert.deepEqual(run(f).segmentCounts,{biasOnly:0,p90Only:2,both:0});
 f.validationPolicy.maxSegmentAbsoluteBias=.09;
 assert.deepEqual(run(f).segmentCounts,{biasOnly:0,p90Only:0,both:2});
 assert.equal(run(f).failedSegments,2);
 for(const v of [-1,null,'0.1',NaN,Infinity]){
  f.validationPolicy.maxSegmentP90=v;
  assert.equal(run(f).reason,'SEGMENT_LIMITS');
 }
});
test('Q07 measures the weakest class in every batch, with inclusive boundaries',()=>{
 const task=CANDIDATES[0].tasks[0];
 const f=samples(task,CANDIDATES.filter(m=>m.tasks.includes(task)));
 f.thresholds.maxCostMicros=8;
 for(const runs of f.batches)for(const r of runs){
  const id=r.referenceId+'-EXTRA';
  r.cases.push({id,expected:'SUPPORTED'});
  r.outputs.push({id,answer:'SUPPORTED',confidence:1,costMicros:1});
 }
 f.batches[0][0].outputs.at(-1).answer='ABSTAIN';
 f.thresholds.minimumClassRecall=.5;
 const id=f.batches[0][0].modelId;
 assert(run(f).offlineOnly.includes(id));
 f.thresholds.minimumClassRecall=.51;
 const r=run(f);
 assert(!r.offlineOnly.includes(id));
 assert.equal(r.summaries[0].worstClassRecall,.5);
 assert.equal(r.summaries[0].lowRecallBatches,1);
 assert.equal(r.summaries[0].batchesHeld,1);
 for(const v of [null,-1,'0.5',1.1,NaN]){
  f.thresholds.minimumClassRecall=v;
  assert.equal(run(f).reason,'INVALID_RECALL_LIMIT');
 }
});
test('Q07 matched decisions stay aligned across changes in model order',()=>{
 const task=CANDIDATES[0].tasks[0];
 const models=CANDIDATES.filter(m=>m.tasks.includes(task)).slice(0,2);
 const f=samples(task,models);
 f.batches[1][0].outputs[0].answer='ABSTAIN';
 for(const r of f.batches[0])r.outputs[1].answer='ABSTAIN';
 f.batches[1].reverse();
 const {matchedPairs}=run(f);
 assert.equal(matchedPairs.length,1);
 const [p]=matchedPairs;
 assert.deepEqual([p.left,p.right],models.map(m=>m.id).sort());
 assert.equal(p.bothWrong,1);
 assert.equal(p.bothCorrect,4);
 assert.equal(p.leftOnly,Number(p.left===models[1].id));
 assert.equal(p.rightOnly,Number(p.right===models[1].id));
});
test('Q07 separates wrong answers from missed and unnecessary abstentions',()=>{
 const task=CANDIDATES[0].tasks[0];
 const f=samples(task,CANDIDATES.filter(m=>m.tasks.includes(task)));
 const outputs=f.batches[0][0].outputs;
 outputs[0].answer='CONTRADICTED';
 outputs[1].answer='ABSTAIN';
 outputs[2].answer='SUPPORTED';
 const r=run(f).summaries[0];
 assert.deepEqual([r.count,r.correct,r.unsafeAnswers,r.correctAbstentions,r.unnecessaryAbstentions,r.wrongAnswered],[6,3,1,1,1,1]);
});

test('Q07 keeps per-model latency across reordered batches, never imputes missing samples',()=>{
 const task=CANDIDATES[0].tasks[0];
 const pair=CANDIDATES.filter(m=>m.tasks.includes(task)).slice(0,2);
 const f=samples(task,pair);
 assert.equal(run(f).latencyMeasured,false);
 f.thresholds.maxBatchP95LatencyMs=100;
 assert.equal(run(f).reason,'INVALID_LATENCY_SAMPLE');
 for(const batch of f.batches)for(const r of batch)for(const row of r.outputs)row.latencyMs=100;
 f.batches[1].reverse();
 const row=f.batches[1][0].outputs[0];
 row.latencyMs=101;
 const result=run(f);
 assert.deepEqual(result.offlineOnly,[pair[0].id]);
 assert.deepEqual(result.summaries.map(x=>[x.worstBatchP95LatencyMs,x.slowBatches,x.batchesHeld]),[[100,0,0],[101,1,1]]);
 for(const bad of [-1,NaN,null,Infinity,'100',1.5,Number.MAX_SAFE_INTEGER+1]){
  f.thresholds.maxBatchP95LatencyMs=bad;
  assert.equal(run(f).reason,'INVALID_LATENCY_LIMIT');
  delete f.thresholds.maxBatchP95LatencyMs;
  row.latencyMs=bad;
  assert.equal(run(f).reason,'INVALID_LATENCY_SAMPLE');
 }
 delete row.latencyMs;
 assert.equal(run(f).reason,'INVALID_LATENCY_SAMPLE');
});

test('Q07 uses nearest-rank P95 on each batch and counts a held batch only once',()=>{
 const task=CANDIDATES[0].tasks[0];
 const f=samples(task,CANDIDATES.filter(m=>m.tasks.includes(task)).slice(0,2));
 f.thresholds.maxBatchP95LatencyMs=19;
 f.thresholds.maxCostMicros=40;
 for(const [i,batch] of f.batches.entries())for(const r of batch){
  for(let j=3;j<20;j++){
   const id='FIXTURE-extra-'+i+'-'+j;
   r.cases.push({id,expected:'SUPPORTED'});
   r.outputs.push({id,answer:'SUPPORTED',confidence:1,costMicros:1});
  }
  r.outputs.forEach((o,k)=>{o.latencyMs=20-k;});
 }
 assert.equal(run(f).offlineOnly.length,2);
 f.batches[0][0].outputs[1].latencyMs=200;
 f.batches[0][0].outputs[2].answer='SUPPORTED';
 const [first,second]=run(f).summaries;
 assert.deepEqual([first.worstBatchP95LatencyMs,first.slowBatches,first.batchesHeld],[20,1,1]);
 assert.equal(second.worstBatchP95LatencyMs,19);
});

test('Q07 enforces the latency ceiling for each supported model and task',()=>{
 const covered=new Set();
 for(const task of new Set(CANDIDATES.flatMap(m=>m.tasks))){
  const models=CANDIDATES.filter(m=>m.tasks.includes(task));
  const f=samples(task,models);
  f.thresholds.maxBatchP95LatencyMs=50;
  for(const batch of f.batches)for(const r of batch)for(const row of r.outputs)row.latencyMs=50;
  for(const r of f.batches[0]){
   r.outputs[0].latencyMs=51;
   const result=run(f);
   assert.deepEqual(result.offlineOnly,models.filter(m=>m.id!==r.modelId).map(m=>m.id));
   covered.add(r.modelId);
   r.outputs[0].latencyMs=50;
  }
 }
 assert.equal(covered.size,CANDIDATES.length);
});
