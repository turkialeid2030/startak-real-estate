// Offline evaluation only. The research catalog and runtime policy have different
// purposes. Never infer an alias between generations or dispatch provider calls.
import catalog from './real-estate-model-candidates.js';
import {MODEL_PROFILES} from '../../functions/api/riai/_model-policy.mjs';
const {CANDIDATES,TASK,DATA_CLASS,assessActivation}=catalog;
const candidates=new Map(CANDIDATES.map(c=>[c.id,c]));
const ids=[...new Set([...candidates.keys(),...Object.keys(MODEL_PROFILES)])].sort();
const authority=Object.freeze({externalProviderCallAuthorized:false,transactionAuthorized:false,
  productionAuthorized:false,independentlyVerified:false});

export function modelMatrix(){
  return ids.flatMap(modelId=>Object.values(TASK).flatMap(task=>Object.values(DATA_CLASS).map(dataClass=>{
    const candidate=candidates.get(modelId);
    const profile=Object.hasOwn(MODEL_PROFILES,modelId)?MODEL_PROFILES[modelId]:null;
    const gate=assessActivation({modelId,task,dataClass});
    return {modelId,task,dataClass,catalogEntry:!!candidate,taskListed:!!candidate?.tasks.includes(task),
      runtimeRole:profile?.role??null,minimumMicrosPerToken:profile?.minimumMicrosPerToken??null,
      status:gate.status,blockers:[...gate.blockerCodes,...(profile?[]:['NO_EXACT_RUNTIME_PROFILE'])],...authority};
  })));
}

// Compare categorical decisions against a fixed, independently supplied label set.
// Cost is supplied usage in USD micros, never estimated from a catalog price floor.
export function scoreReview({modelId,task,dataClass,referenceId,cases,outputs}) {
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
export function shortlist({runs,maxCostMicros,minimumAccuracy,maximumBrier}){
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
