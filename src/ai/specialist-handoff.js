'use strict';
// Three bounded roles over one registered C22 request. Offline validation only.
// The host derives tenant and request bindings from the authorized case session.
const {buildAiExpertStage,validateAiRoleOutput,AI_ROLE}=require('../decision-intelligence/ai-expert-orchestrator');
const {nativeBinding}=require('./specialist-binding');
const {createGovernedAiRequest,TASK_CLASS}=require('./governed-generative-intelligence');
const {assertPlainJson}=require('../validation/plain-json-boundary');
const {retrieveForReview}=require('./specialist-evidence');
const {specialist}=require('./specialists');
const {TASK}=require('./real-estate-model-candidates');

function narrativeTask(id){
  if(id==='market')return TASK_CLASS.COMPARABLE_EXPLANATION;
  if(id==='report')return TASK_CLASS.EXECUTIVE_DRAFT;
  if(id==='risk')return TASK_CLASS.RISK_SYNTHESIS;
  if(id==='audit')return TASK_CLASS.GAP_ANALYSIS;
  return specialist(id).task===TASK.FINANCIAL_CHALLENGE?TASK_CLASS.SCENARIO_NARRATIVE:TASK_CLASS.EVIDENCE_SUMMARY;
}

// Prepare an offline request, never a provider invocation. The authorized
// host retains the returned request hash separately from submitted outputs.
function prepareNativeRequest(scope,context,template){
  assertPlainJson({scope,context,template});
  const digest=nativeBinding(scope,context);
  const request=createGovernedAiRequest({...template,caseId:scope.caseId,propertyRef:scope.propertyRef,
    taskClass:narrativeTask(scope.specialistId),deterministicDecisionState:'HOLD',
    deterministicOutputHashesSha256:[digest],allowedNumericLiterals:[]});
  const retrieval=retrieveForReview({...scope,requestHashSha256:request.requestHashSha256},
    request,context.documents,context.query);
  if(!retrieval.citations.length)throw Error('NO_CURRENT_SOURCES');
  return request;
}

const roles=Object.freeze([AI_ROLE.ANALYST,AI_ROLE.CHALLENGER,AI_ROLE.SYNTHESIZER]);
function checkHandoff(scope,input,requireReplay){
  const base={decision:'HOLD_NOT_AUTHORIZED',humanDecisionRequired:true,externalProviderCallAuthorized:false,
    transactionAuthorized:false,independentlyVerified:false,productionAuthorized:false};
  const hold=reason=>({...base,status:'ABSTAIN',reason});
  try{
    assertPlainJson({scope,input});
    const {request,documents,query,decisionQuality,dossier,financialModelStatus,outputs}=input;
    const {caseId,projectId,contextVersionId,specialistId}=scope;
    if(financialModelStatus!=='VALID'||request.taskClass!==narrativeTask(specialistId)||scope.projectId!==dossier.projectId||
       decisionQuality.status!=='READY_FOR_HUMAN_REVIEW'||dossier.dossierStatus!=='READY_ANALYTICAL_CASE'||
       !['HIGH','MODERATE'].includes(decisionQuality.reliability?.overallReliability)||
       !Array.isArray(outputs)||outputs.length!==roles.length)return hold('CONTEXT_OR_SEQUENCE');
    const matches=retrieveForReview(scope,request,documents,query);
    const refs=new Set(matches.citations.map(c=>c.evidenceId));
    if(!refs.size)return hold('NO_CURRENT_SOURCES');
    const hashes=request.deterministicOutputHashesSha256;
    const replay=Object.hasOwn(input,'nativePacket')||hashes.length>0||requireReplay;
    if(replay&&(hashes.length!==1||request.deterministicDecisionState!=='HOLD'||
      request.allowedNumericLiterals.length||hashes[0]!==nativeBinding(scope,input)))
      return hold('NATIVE_REPLAY_MISMATCH');
    const priorRoleOutputs=[];
    for(const [i,role] of roles.entries()){
      const output=outputs[i];
      if(!Array.isArray(output.citedEvidenceRefs)||!output.citedEvidenceRefs.length||
        output.citedEvidenceRefs.some(ref=>!refs.has(ref))||
        (output.financialClaims!==undefined&&(!Array.isArray(output.financialClaims)||output.financialClaims.length)))
        return hold('CITATION_OR_NUMERIC_CHANNEL');
      const stage=buildAiExpertStage({caseId,projectId,contextVersionId,role,
        evidenceHash:request.requestHashSha256,decisionQuality:structuredClone(decisionQuality),
        dossier:structuredClone(dossier),priorRoleOutputs,financialModelStatus});
      const validation=validateAiRoleOutput({stage,output});
      if(!validation.accepted)return hold('ROLE_OR_CONTENT_REJECTED');
      priorRoleOutputs.push(validation);
    }
    const disagreementCount=priorRoleOutputs.reduce((n,o)=>n+o.disagreements.length,0);
    return {...base,status:'OFFLINE_HUMAN_REVIEW_REQUIRED',engine:matches.engine,nativeReplayed:replay,
      roleOrder:roles,task:request.taskClass,disagreementCount,
      citedEvidenceIds:[...new Set(priorRoleOutputs.flatMap(o=>o.citedEvidenceRefs))]};
  }catch{return hold('INVALID_HANDOFF');}
}
function validateHandoff(scope,input){
  return checkHandoff(scope,input,false);
}
function validateNativeHandoff(scope,input){
  return checkHandoff(scope,input,true);
}
module.exports={validateHandoff,narrativeTask,prepareNativeRequest,validateNativeHandoff};
