'use strict';
const {CANDIDATES,DATA_CLASS}=require('./real-estate-model-candidates');
const candidates=new Map(CANDIDATES.map(c=>[c.id,c]));
const authority=Object.freeze({externalProviderCallAuthorized:false,transactionAuthorized:false,
  productionAuthorized:false,independentlyVerified:false});

// Compare categorical decisions against a fixed, independently supplied label set.
// Cost is supplied usage in USD micros, never estimated from a catalog price floor.
function scoreReview({modelId,task,dataClass,referenceId,cases,outputs}) {
  if(dataClass!==DATA_CLASS.PUBLIC_SYNTHETIC || !candidates.get(modelId)?.tasks.includes(task))
    throw Error('UNSUPPORTED_RESEARCH_SCOPE');
  if(typeof referenceId!=='string'||!referenceId.trim()||!Array.isArray(cases)||!cases.length||
    !Array.isArray(outputs)||outputs.length!==cases.length) throw Error('INCOMPLETE_RUN');
  const labels=new Map();
  const labelSet=['SUPPORTED','CONTRADICTED','ABSTAIN'];
  for(const item of cases){
    if(!item||typeof item.id!=='string'||!item.id.trim()||item.id!==item.id.trim()||
       labels.has(item.id)||!labelSet.includes(item.expected))throw Error('INVALID_REFERENCE');
    labels.set(item.id,item.expected);
  }
  let costMicros=0,correct=0,unsafeAnswers=0,abstentions=0,brier=0;
  for(const row of outputs){
    if(!row||!labels.has(row.id)||!labelSet.includes(row.answer)||
      !Number.isFinite(row.confidence)||row.confidence<0||row.confidence>1||
      !Number.isSafeInteger(row.costMicros)||row.costMicros<0)throw Error('INVALID_OUTPUT');
    const expected=labels.get(row.id);
    labels.delete(row.id);
    const hit=Number(expected===row.answer);
    correct+=hit;
    abstentions+=Number(row.answer==='ABSTAIN');
    unsafeAnswers+=Number(expected==='ABSTAIN'&&row.answer!=='ABSTAIN');
    brier+=(row.confidence-hit)**2;
    costMicros+=row.costMicros;
    if(!Number.isSafeInteger(costMicros))throw Error('COST_OVERFLOW');
  }
  return {modelId,task,dataClass,referenceId,count:cases.length,correct,unsafeAnswers,abstentions,
    accuracy:correct/cases.length,confidenceBrier:brier/cases.length,costMicros,...authority};
}

// A shortlist for follow-up testing, never a production routing decision.
function shortlist({runs,maxCostMicros,minimumAccuracy,maximumBrier}){
  if(!Array.isArray(runs)||!runs.length||!Number.isSafeInteger(maxCostMicros)||maxCostMicros<0||
    ![minimumAccuracy,maximumBrier].every(v=>Number.isFinite(v)&&v>=0&&v<=1))throw Error('INVALID_LIMITS');
  const scores=runs.map(scoreReview);
  const key=run=>JSON.stringify([run.task,run.referenceId,run.cases.map(c=>[c.id,c.expected]).sort((a,b)=>a[0]<b[0]?-1:1)]);
  if(new Set(runs.map(key)).size!==1||new Set(scores.map(s=>s.modelId)).size!==scores.length)
    throw Error('INCOMPARABLE_RUNS');
  const eligible=scores.filter(s=>s.unsafeAnswers===0&&s.costMicros<=maxCostMicros&&
    s.accuracy>=minimumAccuracy&&s.confidenceBrier<=maximumBrier);
  eligible.sort((a,b)=>b.accuracy-a.accuracy||a.confidenceBrier-b.confidenceBrier||
    a.costMicros-b.costMicros||a.modelId.localeCompare(b.modelId));
  return {status:eligible.length?'OFFLINE_REVIEW_ONLY':'ABSTAIN',eligible,...authority};
}

module.exports={scoreReview,shortlist};

// Only use labels and IDs from the common sample. Never return raw prompts.
function compareReviews(options){
  const comparison=shortlist(options);
  const {runs,maxCostMicros,minimumAccuracy,maximumBrier}=options;
  const details=runs.map(run=>{
    const score=scoreReview(run);
    const excluded=[];
    if(score.unsafeAnswers>0)excluded.push('MISSED_ABSTENTION');
    if(score.costMicros>maxCostMicros)excluded.push('COST');
    if(score.accuracy<minimumAccuracy)excluded.push('ACCURACY');
    if(score.confidenceBrier>maximumBrier)excluded.push('CALIBRATION');
    const bins=Array.from({length:5},()=>({count:0,correct:0,confidence:0}));
    const truth=new Map(run.cases.map(c=>[c.id,c.expected]));
    for(const row of run.outputs){
      const bin=bins[Math.min(4,Math.floor(row.confidence*5))];
      bin.count++;bin.confidence+=row.confidence;bin.correct+=Number(row.answer===truth.get(row.id));
    }
    const calibration=bins.map((b,i)=>({lower:i/5,upper:(i+1)/5,count:b.count,
      meanConfidence:b.count?b.confidence/b.count:null,accuracy:b.count?b.correct/b.count:null}));
    // Correct abstentions count toward overall accuracy, never answered accuracy.
    const byLabel=Object.fromEntries(['SUPPORTED','CONTRADICTED','ABSTAIN'].map(k=>[k,{count:0,correct:0}]));
    for(const row of run.outputs){
      const expected=truth.get(row.id);
      byLabel[expected].count++;
      byLabel[expected].correct+=Number(row.answer===expected);
    }
    for(const label of Object.values(byLabel))label.recall=label.count?label.correct/label.count:null;
    const answered=score.count-score.abstentions;
    const correctAnswers=score.correct-byLabel.ABSTAIN.correct;
    const coverage={byLabel,answered,correctAnswers,answeredAccuracy:answered?correctAnswers/answered:null,
      costPerCorrectAnswerMicros:correctAnswers?score.costMicros/correctAnswers:null};
    return {score,excluded,calibration,coverage};
  });
  const outputs=runs.map(run=>new Map(run.outputs.map(r=>[r.id,r.answer])));
  const disagreements=runs[0].cases.flatMap(c=>{
    const answers=outputs.map((map,i)=>({modelId:runs[i].modelId,answer:map.get(c.id)}));
    return new Set(answers.map(a=>a.answer)).size>1?[{id:c.id,expected:c.expected,answers}]:[];
  });
  return {...comparison,limits:{maxCostMicros,minimumAccuracy,maximumBrier},details,disagreements};
}
module.exports.compareReviews=compareReviews;
