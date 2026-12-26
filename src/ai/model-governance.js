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
