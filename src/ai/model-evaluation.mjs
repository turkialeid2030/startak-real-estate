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

import scoring from './offline-model-scoring.js';
export const {scoreReview,shortlist}=scoring;
