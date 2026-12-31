'use strict';
// STARTAK REAL ESTATE ONLY. Research candidates, not a live-provider router.
const POLICY_VERSION = 'STARTAK_RE_AI_CANDIDATES_20261223_V3';
const PROVIDER = Object.freeze({OPENAI:'OPENAI',ANTHROPIC:'ANTHROPIC',GOOGLE:'GOOGLE'});
const TASK = Object.freeze({
  FINANCIAL_CHALLENGE:'FINANCIAL_CHALLENGE',
  EVIDENCE_AND_DOCUMENT_REVIEW:'EVIDENCE_AND_DOCUMENT_REVIEW',
  SOURCE_SUMMARIZATION:'SOURCE_SUMMARIZATION',
  BOUNDED_HIGH_VOLUME_CLASSIFICATION:'BOUNDED_HIGH_VOLUME_CLASSIFICATION'
});
const DATA_CLASS = Object.freeze({
  PUBLIC_SYNTHETIC:'PUBLIC_SYNTHETIC',
  INTERNAL_CONFIDENTIAL:'INTERNAL_CONFIDENTIAL',
  PERSONAL_OR_REGULATED:'PERSONAL_OR_REGULATED'
});
const source = Object.freeze({
  OPENAI:'https://developers.openai.com/api/docs/models',
  ANTHROPIC:'https://platform.claude.com/docs/en/models/overview',
  GOOGLE:'https://ai.google.dev/gemini-api/docs/models'
});
// Published standard token prices, USD micros per token; reviewed 2026-11-24.
// These are minimum floors, not a billing guarantee or activation authorization.
const MODEL_CATALOG_REVIEW_DATE='2026-11-24';
const MODEL_CATALOG_SOURCE='https://developers.openai.com/api/docs/models';
const MODEL_PROFILES=Object.freeze({
 'gpt-6.2-sol':Object.freeze({role:'PRIMARY_QUALITATIVE_REVIEW',minimumMicrosPerToken:10,effort:'low'}),
 'gpt-6.2-astra':Object.freeze({role:'COMPLEX_QUALITATIVE_REVIEW',minimumMicrosPerToken:40,effort:'low'}),
 'gpt-6.1-terra':Object.freeze({role:'EFFICIENT_QUALITATIVE_REVIEW',minimumMicrosPerToken:5,effort:'low'}),
 'gpt-6-luna':Object.freeze({role:'BOUNDED_CLASSIFICATION_REVIEW',minimumMicrosPerToken:1,effort:'low'}),
});
const entry=(id,provider,tasks,sourceUrl,preview=false,restrictions={})=>Object.freeze({
 id,provider,tasks:Object.freeze(tasks),sourceUrl,preview,
 runtimeProfile:MODEL_PROFILES[id]??null,
 zeroDataRetentionNotAvailableByDefault:restrictions.zeroDataRetentionNotAvailableByDefault===true,
 minimumDocumentedRetentionDays:restrictions.minimumDocumentedRetentionDays??null,
 documentedModelReleaseDate:restrictions.documentedModelReleaseDate??null,
 modelExistenceVerifiedInPublicDocs:true,
 customerAccountAvailabilityVerified:false,
 saudiInferenceResidencyVerified:false,
 trainingAndRetentionContractVerified:false,
 permittedProcessingRegionVerified:false,
 benchmarkQualified:false,
 productionEnabled:false
});
const CANDIDATES=Object.freeze([
 entry('gpt-6-astra',PROVIDER.OPENAI,[TASK.FINANCIAL_CHALLENGE,TASK.EVIDENCE_AND_DOCUMENT_REVIEW],source.OPENAI),
 entry('gpt-6.1-sol',PROVIDER.OPENAI,[TASK.FINANCIAL_CHALLENGE,TASK.SOURCE_SUMMARIZATION],source.OPENAI),
 entry('gpt-6.1-terra',PROVIDER.OPENAI,[TASK.EVIDENCE_AND_DOCUMENT_REVIEW,TASK.SOURCE_SUMMARIZATION],source.OPENAI),
 entry('gpt-6-luna',PROVIDER.OPENAI,[TASK.BOUNDED_HIGH_VOLUME_CLASSIFICATION,TASK.SOURCE_SUMMARIZATION],source.OPENAI),
 entry('claude-fable-5-2',PROVIDER.ANTHROPIC,[TASK.FINANCIAL_CHALLENGE,TASK.EVIDENCE_AND_DOCUMENT_REVIEW],source.ANTHROPIC,false,{zeroDataRetentionNotAvailableByDefault:true,minimumDocumentedRetentionDays:30,documentedModelReleaseDate:'2026-11-09'}),
 entry('claude-opus-5-5',PROVIDER.ANTHROPIC,[TASK.FINANCIAL_CHALLENGE,TASK.EVIDENCE_AND_DOCUMENT_REVIEW],source.ANTHROPIC),
 entry('claude-sonnet-5-5',PROVIDER.ANTHROPIC,[TASK.EVIDENCE_AND_DOCUMENT_REVIEW,TASK.SOURCE_SUMMARIZATION],source.ANTHROPIC),
 entry('claude-haiku-5-5',PROVIDER.ANTHROPIC,[TASK.BOUNDED_HIGH_VOLUME_CLASSIFICATION],source.ANTHROPIC),
 entry('gemini-3.8-flash',PROVIDER.GOOGLE,[TASK.EVIDENCE_AND_DOCUMENT_REVIEW,TASK.BOUNDED_HIGH_VOLUME_CLASSIFICATION],source.GOOGLE),
 entry('gemini-3.1-pro-preview',PROVIDER.GOOGLE,[TASK.FINANCIAL_CHALLENGE],source.GOOGLE,true),
 entry('gpt-6.2-sol',PROVIDER.OPENAI,[TASK.SOURCE_SUMMARIZATION,TASK.EVIDENCE_AND_DOCUMENT_REVIEW],source.OPENAI),
 entry('gpt-6.2-astra',PROVIDER.OPENAI,[TASK.FINANCIAL_CHALLENGE,TASK.EVIDENCE_AND_DOCUMENT_REVIEW],source.OPENAI)
]);
const byId=new Map(CANDIDATES.map(m=>[m.id,m]));
if(byId.size!==CANDIDATES.length||Object.keys(MODEL_PROFILES).some(id=>byId.get(id)?.provider!==PROVIDER.OPENAI))
 throw Error('INCONSISTENT_MODEL_CATALOG');
function candidateFor(id){return byId.get(id)??null;}
function listResearchCandidates(task){
  if(!Object.values(TASK).includes(task))return Object.freeze([]);
  return Object.freeze(CANDIDATES.filter(m=>m.tasks.includes(task)));
}
function assessActivation({modelId,task,dataClass,verifiedRights=false,
 independentEvaluatorApproved=false,contractualNoTraining=false,
 regionEvidenceVerified=false,piiDlpApproved=false,ownerApproved=false,
 vendorRetentionExceptionVerified=false}={}){
 const candidate=candidateFor(modelId);
 const blockers=[];
 if(!candidate)blockers.push('MODEL_ID_NOT_IN_VERIFIED_CANDIDATE_CATALOG');
 if(!Object.values(TASK).includes(task))blockers.push('TASK_CLASS_UNSUPPORTED');
 if(candidate&&!candidate.tasks.includes(task))blockers.push('MODEL_TASK_NOT_BENCHMARKED');
 if(!Object.values(DATA_CLASS).includes(dataClass))blockers.push('DATA_CLASS_REQUIRED');
 if(verifiedRights!==true)blockers.push('SOURCE_RIGHTS_NOT_VERIFIED');
 if(independentEvaluatorApproved!==true)blockers.push('MODEL_BENCHMARK_NOT_INDEPENDENTLY_APPROVED');
 if(contractualNoTraining!==true)blockers.push('PROVIDER_NO_TRAINING_CONTRACT_NOT_VERIFIED');
 if(regionEvidenceVerified!==true)blockers.push('PROCESSING_REGION_NOT_VERIFIED');
 if(piiDlpApproved!==true)blockers.push('DLP_AND_PRIVACY_NOT_APPROVED');
 if(ownerApproved!==true)blockers.push('OWNER_APPROVAL_NOT_VERIFIED');
 if(candidate?.preview)blockers.push('PREVIEW_MODEL_NOT_STABLE_FOR_PRODUCTION');
 if(candidate?.zeroDataRetentionNotAvailableByDefault && vendorRetentionExceptionVerified!==true)
  blockers.push('ZERO_DATA_RETENTION_UNAVAILABLE_WITHOUT_VENDOR_EXCEPTION');
 // No production invocation path is activated by this advisory-only catalog.
 blockers.push('PRODUCTION_PROVIDER_ACTIVATION_OUTSIDE_CATALOG_SCOPE');
 return Object.freeze({
  policyVersion:POLICY_VERSION,
  modelId:candidate?.id||null,task:Object.values(TASK).includes(task)?task:null,dataClass:Object.values(DATA_CLASS).includes(dataClass)?dataClass:null,
  status:'HOLD_NOT_AUTHORIZED',
  externalProviderCallAuthorized:false,
  transactionAuthority:false,valuationCertificateAuthorized:false,
  deterministicEngineRemainsAuthoritative:true,
  blockerCodes:Object.freeze([...new Set(blockers)])
 });
}
module.exports=Object.freeze({MODEL_PROFILES,MODEL_CATALOG_SOURCE,MODEL_CATALOG_REVIEW_DATE,candidateFor,POLICY_VERSION,PROVIDER,TASK,DATA_CLASS,CANDIDATES,listResearchCandidates,assessActivation});
