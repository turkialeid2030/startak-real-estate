'use strict';
const {specialists,pairForReview}=require('./specialists');
const {assertPlainJson}=require('../validation/plain-json-boundary');
const {sha256Hex}=require('../crypto/sha256');

// Archived public/synthetic challenges only. Never send transaction records to a model.
function researchPanel(optionsByTask){
 assertPlainJson(optionsByTask);
 const known=new Set(specialists.map(s=>s.task));
 if(!optionsByTask||Array.isArray(optionsByTask)||typeof optionsByTask!=='object'||
    Object.keys(optionsByTask).some(task=>!known.has(task)))throw Error('INVALID_RESEARCH_TASK');
 const decisions=new Map();
 const routes=specialists.map(({id,task})=>{
  if(!Object.hasOwn(optionsByTask,task))return {id,task,status:'MISSING_EVIDENCE'};
  if(!decisions.has(task)){
   const options=optionsByTask[task];
   const pair=pairForReview(id,options);
   const status=pair.disagreements?'DISAGREEMENT_REVIEW':pair.status;
   decisions.set(task,{...pair,status,evidenceDigest:sha256Hex(JSON.stringify(options))});
  }
  return {id,task,...decisions.get(task)};
 });
 return {routes,decision:'HOLD_NOT_AUTHORIZED',externalProviderCallAuthorized:false,
  independentlyVerified:false,productionAuthorized:false,humanReviewRequired:true};
}
module.exports={researchPanel};
