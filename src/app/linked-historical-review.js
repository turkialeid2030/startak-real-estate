'use strict';
// Local diagnostics only. Feed engine outputs directly to their downstream
// consumers, and never accept a caller's precomputed readiness assertion.
const {strictCalendarDateMs:time}=require('../validation/strict-calendar-instant');
const {verifyGovernedTitleSurveyPropertyEvidence}=require('../property/governed-title-survey-verification');
const {EVIDENCE_SOURCE_ROLE}=require('../document-intelligence/professional-evidence-chain');
const {evaluateGovernedPlotFeasibility}=require('../planning/governed-plot-feasibility');
const {calculateStrategicAssetIntelligence}=require('../residential-income-acquisition/strategic-asset-intelligence');
const {createHistoricalOperatingCase}=require('../residential-income-acquisition/historical-strategic-profile');
const {evaluateIntegrationQualification}=require('../qualification/governed-integration-qualification');
const {buildSecurityQualificationEnvelope}=require('../security/security-qualification-envelope');
const {buildPerformanceResilienceQualification}=require('../qualification/performance-resilience');
const {buildIndependentReleaseQualification}=require('../qualification/independent-release');
const {evaluateInternalUatReadiness}=require('../uat/human-uat-readiness');
const {buildReleaseCandidatePack}=require('../release/governed-release-candidate');
const {evaluatePrivateAlphaOperatingMode}=require('../release/private-alpha-operating-mode');

function property({title,plot}){
 if(!title||!plot||Object.hasOwn(plot,'titleSurveyVerification'))return {reason:'TITLE_INPUT_REQUIRED'};
 if(title.caseId!==plot.caseId||title.propertyRef!==plot.propertyRef||
    time(title.asOf)!==time(plot.evaluatedAt))return {reason:'PLOT_SCOPE'};
 const result=verifyGovernedTitleSurveyPropertyEvidence(title);
 const titleStatus=result.status;
 if(!result.professionalReviewReady)return {titleStatus,reason:'TITLE_HELD'};
 const survey=title.evidenceRecords.filter(r=>r.sourceRole===EVIDENCE_SOURCE_ROLE.SURVEY&&
   r.fact?.key==='property.land_area');
 if(!survey.length||survey.some(({fact})=>fact.unit!=='sqm'||fact.normalizedValue!==plot.plotGeometry?.landArea)||
   plot.plotGeometry?.areaUnit!=='sqm')return {titleStatus,reason:'SURVEY_AREA'};
 const p=evaluateGovernedPlotFeasibility({...plot,titleSurveyVerification:result});
 const summary={titleStatus,plotStatus:p.status};
 if(!p.professionalPlotReviewReady)return {...summary,reason:'PLOT_HELD'};
 const {governingFootprintCap,farGrossFloorAreaCap}=p.calculations;
 return {...summary,footprintCapSqm:governingFootprintCap,grossFloorCapSqm:farGrossFloorAreaCap};
}

function readiness({integration,uatPlan,asOf,release,controls},head){
 if([integration,uatPlan,release].some(x=>x?.candidateHeadSha!==head))return {reason:'REVISION'};
 if(!Number.isFinite(time(asOf))||time(asOf)!==time(integration.evaluatedAt)||time(asOf)!==time(release.frozenAt))
  return {reason:'REVIEW_TIME'};
 const technical=evaluateIntegrationQualification(integration);
 const uat=evaluateInternalUatReadiness({uatPlan,asOf});
 const pack=buildReleaseCandidatePack(release);
 const alpha=evaluatePrivateAlphaOperatingMode({operatingMode:'PRIVATE_ALPHA',c30Pack:pack,controls});
 return {integrationStatus:technical.status,uatStatus:uat.status,packDecision:pack.decision,
  unresolved:pack.blockerRegister.length,privateDecision:alpha.decision};
}

function assurance({security,performance,review},head){
 if([security,performance,review,review?.releaseEvidence].some(x=>x?.exactCommitSha!==head))return {reason:'REVISION'};
 const at=time(review.assessedAt);
 if(!Number.isFinite(at)||time(security.assessedAt)!==at||time(performance.assessedAt)!==at||
    !security.targetEnvironmentRef||security.targetEnvironmentRef!==performance.environmentRef)
  return {reason:'QUALIFICATION_SCOPE'};
 const securityQualification=buildSecurityQualificationEnvelope(security);
 const performanceQualification=buildPerformanceResilienceQualification(performance);
 const q=buildIndependentReleaseQualification({...review,securityQualification,performanceQualification});
 return {controlStatus:securityQualification.status,performanceStatus:performanceQualification.status,releaseStatus:q.status};
}

function linkedReview(input,head){
 switch(input.workflow){
  case 'TITLE_PLOT':return property(input);
  case 'RELEASE':return readiness(input,head);
  case 'QUALIFICATION':return assurance(input,head);
  case 'STRATEGIC':{
   const result=calculateStrategicAssetIntelligence(createHistoricalOperatingCase(input.operatingCase));
   return {strategicStatus:result.status,subdivisionStatus:result.subdivision?.status??null,
    currentScore:result.currentLocation?.score??null,forwardScore:result.forwardAttraction?.score??null};
  }
  default:return {reason:'UNKNOWN_WORKFLOW'};
 }
}
// Both entry points return the same non-authorizing projection.
function reviewHistorical(input,head){
 const limits={productionAuthorized:false,providerCallAuthorized:false,
  independentlyVerified:false,qualifiesAsEvidence:false,decision:'HOLD_NOT_AUTHORIZED'};
 if(typeof head!=='string'||!/^[a-f0-9]{40}$/.test(head)||input?.revision!==head)
  return {...limits,reason:'REVISION'};
 if(input.mode!=='HISTORICAL')return {...limits,reason:'UNKNOWN_MODE'};
 try{return {...linkedReview(input,head),revision:head,...limits};}
 catch{return {...limits,reason:'INVALID_INPUT'};}
}
module.exports={reviewHistorical};
