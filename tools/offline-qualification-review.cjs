#!/usr/bin/env node
'use strict';
// Read-only supporting calculations. No upload, program evidence submission or approval.
const {execFileSync}=require('node:child_process');
const {strictCalendarDateMs:time}=require('../src/validation/strict-calendar-instant');
const {evaluateSaudiHistoricalCohort,STATUS}=require('../src/replay/saudi-historical-cohort');
const replay=require('../src/replay/historical-replay-readiness');
const {compareReviews}=require('../src/ai/offline-model-scoring');
const limits={productionAuthorized:false,providerCallAuthorized:false,
 independentlyVerified:false,qualifiesAsEvidence:false,decision:'HOLD_NOT_AUTHORIZED'};
const fail=reason=>({...limits,reason});
const validId=s=>typeof s==='string' && s.length>0 && s.trim()===s;

function market(input,head){
 const {observations:rows,replayRecord:record,replayPlan:plan,registration,asOf}=input;
 if(!Array.isArray(rows)||!rows.length||rows.length>10000)return fail('CASE_COUNT');
 if(plan?.candidateHeadSha!==head||record?.candidateHeadSha!==head)return fail('REVISION');
 // Reconstruct both projections, excluding user-supplied authority and derived fields.
 if(!replay.verifyHistoricalReplayPlan(plan)||!replay.verifyExternalHistoricalReplayRecord(record)||
    replay.createHistoricalReplayPlan(plan).planHashSha256!==plan.planHashSha256||
    !Array.isArray(record.cases)||rows.length!==record.cases.length||
    replay.createExternalHistoricalReplayRecord(record).recordHashSha256!==record.recordHashSha256)
  return fail('REPLAY_BINDING');
 const dates=[plan.preparedAt,registration.predeclaredAt,registration.calibrationEndDate,record.verifiedAt,asOf].map(time);
 if(dates.some((d,i)=>!Number.isFinite(d)||(i>0&&d<dates[i-1]))||
    registration.protocolRef!==record.predeclaredMeasuresRef)return fail('PROTOCOL');
 const cases=new Map(record.cases.map(c=>[c.caseId,c]));
 const seen=new Set();
 for(const row of rows){
  const c=cases.get(row.caseId);
  if(!c||row.synthetic!==false||row.currency!=='SAR'||row.basis!==rows[0].basis||
    row.comparatorType!==rows[0].comparatorType||
    c.historicalTruthOutcomeRef!==row.comparatorEvidenceRef||
    c.systemReplayResultRef!==row.startakEvidenceRef||
    time(c.historicalObservationDate)!==time(row.comparatorAsOf))return fail('CASE_BINDING');
  cases.delete(row.caseId);
  const datesRow=[row.startakAsOf,row.modelIssuedAt,row.comparatorAsOf,record.verifiedAt].map(time);
  if(datesRow.some((d,i)=>!Number.isFinite(d)||(i>0&&d<datesRow[i-1]))||
     (row.split==='HOLDOUT'&&time(row.modelIssuedAt)<dates[2]))return fail('CHRONOLOGY');
  for(const key of ['propertyIdentityRef','projectId','comparatorEvidenceRef','startakEvidenceRef','comparatorArtifactSha256']){
   if(!validId(row[key]))return fail('IDENTITY');
   const id=key+'|'+row[key].toLowerCase();
   if(seen.has(id))return fail('REUSED_OBSERVATION');
   seen.add(id);
  }
 }
 if(!input.validationPolicy||typeof registration.protocolHashSha256!=='string')return fail('POLICY');
 const {maxSegmentP90,maxSegmentAbsoluteBias}=input.validationPolicy;
 if([maxSegmentP90,maxSegmentAbsoluteBias].some(v=>v!==undefined&&(!Number.isFinite(v)||v<0)))
  return fail('SEGMENT_LIMITS');
 const result=evaluateSaudiHistoricalCohort(input);
 if(result.status===STATUS.HOLD)return fail('COHORT_NOT_READY');
 const slices=Object.values(result.byCityAndAssetType);
 const metrics=[result.overall,...slices];
 if(metrics.some(m=>!Object.values(m).every(x=>typeof x==='boolean'||Number.isFinite(x))))return fail('INVALID_METRIC');
 // Evaluate each slice before aggregation so opposite biases cannot cancel.
 // Disjoint counts are safe to report without row IDs or segment names.
 const segmentCounts={p90Only:0,biasOnly:0,both:0};
 for(const slice of slices){
  const tail=maxSegmentP90!==undefined&&slice.p90AbsolutePercentageError>maxSegmentP90;
  const bias=maxSegmentAbsoluteBias!==undefined&&Math.abs(slice.meanSignedPercentageError)>maxSegmentAbsoluteBias;
  if(tail&&bias)segmentCounts.both++;
  else if(tail)segmentCounts.p90Only++;
  else if(bias)segmentCounts.biasOnly++;
 }
 const failedSegments=segmentCounts.both+segmentCounts.p90Only+segmentCounts.biasOnly;
 return {...limits,revision:head,screen:failedSegments?STATUS.HOLD_PERFORMANCE:result.status,overall:result.overall,
  failedSegments,segmentCounts,segmentLimits:{maxSegmentP90,maxSegmentAbsoluteBias},
  worstSegmentAbsoluteBias:Math.max(...slices.map(s=>Math.abs(s.meanSignedPercentageError))),
  segmentCount:slices.length,thinSegments:slices.filter(s=>s.insufficientSliceSize).length,
  worstSegmentP90:Math.max(...slices.map(s=>s.p90AbsolutePercentageError))};
}

function models(input,head){
 const {batches}=input;
 const {minimumClassRecall=0}=input.thresholds||{};
 if(!Number.isFinite(minimumClassRecall)||minimumClassRecall<0||minimumClassRecall>1)
  return fail('INVALID_RECALL_LIMIT');
 if(!Array.isArray(batches)||batches.length<2||batches.length>50)return fail('BATCH_COUNT');
 // Once measurements are supplied, require the same coverage for every
 // model and every batch. A missing observation must never act as zero.
 const latencyLimit=input.thresholds?.maxBatchP95LatencyMs;
 if(latencyLimit!==undefined&&(!Number.isSafeInteger(latencyLimit)||latencyLimit<0))
  return fail('INVALID_LATENCY_LIMIT');
 const timed=latencyLimit!==undefined||batches.some(batch=>Array.isArray(batch)&&batch.some(run=>
  Array.isArray(run?.outputs)&&run.outputs.some(row=>row&&Object.hasOwn(row,'latencyMs'))));
 const ids=new Set(),references=new Set();
 const scores=new Map(),matched=new Map();
 let task,roster;
 for(const runs of batches){
  if(!Array.isArray(runs)||runs.length<2||runs.length>20)return fail('MODEL_COUNT');
  const first=runs[0],key=JSON.stringify(runs.map(r=>r.modelId).sort());
  task??=first.task;
  roster??=key;
  if(task!==first.task||key!==roster)return fail('INCOMPARABLE_BATCHES');
  if(!validId(first.referenceId)||references.has(first.referenceId))return fail('REUSED_REFERENCE');
  references.add(first.referenceId);
  for(const item of first.cases){
   if(ids.has(item.id))return fail('REUSED_CASE');
   ids.add(item.id);
  }
  const result=compareReviews({...input.thresholds,runs});
  // A roster can arrive in a different order in each batch.
  for(const pair of result.pairs){
   const swapped=pair.left>pair.right;
   const [left,right]=swapped?[pair.right,pair.left]:[pair.left,pair.right];
   const key=JSON.stringify([left,right]);
   const total=matched.get(key)||{left,right,bothCorrect:0,leftOnly:0,rightOnly:0,bothWrong:0};
   total.bothCorrect+=pair.bothCorrect;
   total.bothWrong+=pair.bothWrong;
   total.leftOnly+=swapped?pair.rightOnly:pair.leftOnly;
   total.rightOnly+=swapped?pair.leftOnly:pair.rightOnly;
   matched.set(key,total);
  }
  const timings=new Map();
  if(timed)for(const run of runs){
   const times=run.outputs.map(row=>row.latencyMs);
   if(times.some(ms=>!Number.isSafeInteger(ms)||ms<0))return fail('INVALID_LATENCY_SAMPLE');
   times.sort((a,b)=>a-b);
   timings.set(run.modelId,times[Math.ceil(0.95*times.length)-1]);
  }
  for(const {score,screening} of result.details){
   const lowest=screening.worstClassRecall;
   const id=score.modelId;
   const entry=scores.get(id)||{modelId:id,count:0,correct:0,costMicros:0,unsafeAnswers:0,correctAbstentions:0,unnecessaryAbstentions:0,wrongAnswered:0,
    batchesHeld:0,lowRecallBatches:0,worstClassRecall:1,worstAccuracy:1,worstAnsweredLowerBound:1};
   for(const k of ['count','correct','costMicros','unsafeAnswers'])entry[k]+=score[k];
   // Distinguish answering when abstention was required from a wrong
   // answer on an answerable case. Never publish case IDs or raw labels.
   const required=runs[0].cases.filter(c=>c.expected==='ABSTAIN').length;
   const correctAbstentions=required-score.unsafeAnswers;
   const unnecessary=score.abstentions-correctAbstentions;
   entry.correctAbstentions+=correctAbstentions;
   entry.unnecessaryAbstentions+=unnecessary;
   entry.wrongAnswered+=score.count-score.correct-score.unsafeAnswers-unnecessary;
   if(!Number.isSafeInteger(entry.costMicros))return fail('COST_OVERFLOW');
   if(lowest<minimumClassRecall)entry.lowRecallBatches++;
   const slow=latencyLimit!==undefined&&timings.get(id)>latencyLimit;
   if(timed){
    entry.worstBatchP95LatencyMs=Math.max(entry.worstBatchP95LatencyMs??0,timings.get(id));
    entry.slowBatches=(entry.slowBatches??0)+Number(slow);
   }
   if(slow||!result.screenedModelIds.includes(id))entry.batchesHeld++;
   entry.worstClassRecall=Math.min(entry.worstClassRecall,lowest);
   entry.worstAccuracy=Math.min(entry.worstAccuracy,score.accuracy);
   entry.worstAnsweredLowerBound=Math.min(entry.worstAnsweredLowerBound,screening.answeredWilson95?.low??0);
   scores.set(id,entry);
  }
 }
 const summaries=[...scores.values()];
 return {...limits,revision:head,task,batches:batches.length,minimumClassRecall,
  latencyMeasured:timed,maxBatchP95LatencyMs:latencyLimit??null,summaries,matchedPairs:[...matched.values()],
  offlineOnly:summaries.filter(s=>!s.batchesHeld&&s.costMicros<=input.thresholds.maxCostMicros).map(s=>s.modelId)};
}

function review(input,head){
 try{
  if(typeof head!=='string'||!/^[a-f0-9]{40}$/.test(head)||input.revision!==head)return fail('REVISION');
  if(input.mode==='HISTORICAL')return require('./linked-historical-review.cjs').linkedReview(input,head);
  if(input.mode==='Q02')return market(input,head);
  if(input.mode==='Q07')return models(input,head);
  return fail('UNKNOWN_MODE');
 }catch{return fail('INVALID_INPUT');}
}
module.exports={review};
if(require.main===module)(async()=>{
 const parts=[];
 let count=0;
 for await(const chunk of process.stdin){
  count+=chunk.length;
  if(count>16*1024*1024)throw Error('INPUT_LIMIT');
  parts.push(chunk);
 }
 const git=(...args)=>execFileSync('git',args,{cwd:__dirname,encoding:'utf8',stdio:['ignore','pipe','ignore']}).trim();
 if(git('status','--porcelain','--untracked-files=normal','--','../src','../tools'))throw Error('DIRTY');
 const result=review(JSON.parse(Buffer.concat(parts).toString('utf8')),git('rev-parse','HEAD'));
 console.log(JSON.stringify(result,null,2));
 if(result.reason)process.exitCode=2;
})().catch(()=>{console.error('INPUT_OR_CHECKOUT_INVALID');process.exitCode=2;});
