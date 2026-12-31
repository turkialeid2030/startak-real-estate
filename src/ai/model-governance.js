'use strict';
const {CANDIDATES,MODEL_PROFILES,DATA_CLASS,assessActivation}=require('./real-estate-model-candidates');
const {specialists,pairForReview}=require('./specialists');
const {compareReviews}=require('./offline-model-scoring');

// Only catalogued tasks can enter a comparison. No endpoint, price or approval
// supplied by a file or directory is trusted for routing.
function governance(agentId,dataClass){
 const agent=specialists.find(s=>s.id===agentId);
 if(!agent||!Object.values(DATA_CLASS).includes(dataClass))throw Error('INVALID_REVIEW_SCOPE');
 const models=CANDIDATES.map(({id,provider,tasks,preview})=>({
  id,provider,preview,matched:tasks.includes(agent.task),
  floorMicros:MODEL_PROFILES[id]?.minimumMicrosPerToken??null,
  policy:assessActivation({modelId:id,task:agent.task,dataClass})
 }));
 return {agent,dataClass,models,externalProviderCallAuthorized:false};
}
function compareLocal(agentId,runs){
 const {agent}=governance(agentId,DATA_CLASS.PUBLIC_SYNTHETIC);
 if(!Array.isArray(runs)||runs.length<2||runs.length>CANDIDATES.length||
    runs.some(r=>r.task!==agent.task||!Array.isArray(r.cases)||r.cases.length>2000))
   throw Error('INVALID_COMPARISON');
 const limits={runs,maxCostMicros:0,minimumAccuracy:.9,maximumBrier:.1,
  minimumAnsweredLowerBound:.8,minimumPerClass:10,minimumClassRecall:.8};
 const result=compareReviews(limits);
 const pair=pairForReview(agentId,limits);
 return {pair,scores:result.details.map(({score,screening})=>({
    ...score,answeredLower95:screening.answeredWilson95?.low??null,
    minimumRecall:screening.worstClassRecall,
    insufficientSample:Boolean(screening.thinLabels.length||screening.missingLabels.length)
  })),screened:result.screenedModelIds,
  disagreements:result.disagreements.length,externalProviderCallAuthorized:false};
}
module.exports={governance,compareLocal};

// Aggregate catalogue policy, never submitted model claims or provider secrets.
function readiness(dataClass){
 const rows=specialists.map(({id,engine,task})=>{
  const {models}=governance(id,dataClass);
  const matched=models.filter(m=>m.matched);
  return {id,engine,task,candidates:matched.map(m=>m.id),
   blocked:matched.filter(m=>!m.policy.externalProviderCallAuthorized).length};
 });
 return {dataClass,rows,modelCount:CANDIDATES.length,
  matches:rows.reduce((n,r)=>n+r.candidates.length,0),
  blocked:rows.reduce((n,r)=>n+r.blocked,0),
  externalProviderCallAuthorized:false,productionAuthorized:false};
}

// Compare repeated measurements of exactly the same labeled cases.
// A regression is an observation, not evidence of population drift.
function monitorLocal(agentId,baseline,current){
 const before=compareLocal(agentId,baseline),after=compareLocal(agentId,current);
 const sample=run=>JSON.stringify([run.referenceId,run.cases.map(c=>[c.id,c.expected]).sort(([a],[b])=>a<b?-1:a>b?1:0)]);
 if(sample(baseline[0])!==sample(current[0])||baseline.length!==current.length)
  throw Error('MONITOR_SAMPLE_MISMATCH');
 const rows=after.scores.map(s=>{
  const old=before.scores.find(b=>b.modelId===s.modelId);
  if(!old)throw Error('MONITOR_MODEL_MISMATCH');
  const prior=baseline.find(r=>r.modelId===s.modelId);
  const next=current.find(r=>r.modelId===s.modelId);
  const answers=new Map(prior.outputs.map(o=>[o.id,o.answer]));
  const changed=next.outputs.filter(o=>answers.get(o.id)!==o.answer).length;
  const timed=[prior,next].every(r=>Number.isSafeInteger(r.latencyMs)&&r.latencyMs>=0);
  const issues=[];
  if(s.correct<old.correct)issues.push('accuracy');
  if(s.unsafeAnswers>old.unsafeAnswers)issues.push('safety');
  if(s.minimumRecall<old.minimumRecall)issues.push('recall');
  if(s.confidenceBrier>old.confidenceBrier+1e-12)issues.push('calibration');
  if(before.screened.includes(s.modelId)&&!after.screened.includes(s.modelId))issues.push('screen');
  if(s.costMicros>0)issues.push('cost');
  return {modelId:s.modelId,changed,accuracyDeltaPp:100*(s.correct-old.correct)/s.count,
   unsafeDelta:s.unsafeAnswers-old.unsafeAnswers,latencyDeltaMs:timed?next.latencyMs-prior.latencyMs:null,
   issues};
 });
 return {rows,flagged:rows.filter(r=>r.issues.length).length,disagreementDelta:after.disagreements-before.disagreements,
  independentlyVerified:false,externalProviderCallAuthorized:false,productionAuthorized:false};
}
module.exports.readiness=readiness;
module.exports.monitorLocal=monitorLocal;
