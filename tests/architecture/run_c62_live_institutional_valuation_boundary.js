'use strict';

const assert = require('assert');
const { calculateInvestmentCase, STUDY_TYPE } = require('../../src/engines');
const {
  VALUATION_METHOD,
  VALUATION_STAGE_STATUS,
  VALUATION_CASE_SCHEMA_VERSION,
} = require('../../src/valuation-intelligence');
const {
  VALUATION_RUNTIME_MODE,
  evaluateExistingBuildingValuation,
} = require('../../src/app/existing-building-valuation-runtime');
const gold = require('../reference/RE-GOLD-baseline.json');

function valuationCase() {
  return {
    schemaVersion: VALUATION_CASE_SCHEMA_VERSION,
    projectId: 'PROJECT-RUNTIME-001',
    classification: {
      assetClass: 'OFFICE',
      lifecycleStage: 'STABILIZED',
      investmentStrategy: 'CORE_INCOME',
      incomeModel: 'LEASE_INCOME',
      jurisdiction: { country: 'SA', city: 'Riyadh' },
    },
    incomePolicy: {
      expenseTreatment: 'MARKET_ESTIMATE',
      basis: 'MARKET_VALUE',
      currency: 'SAR',
      valuationDate: '2026-09-05',
    },
    evidencePolicy: {
      minEvidenceCount: 3,
      maxAssumptionBurdenRatio: 1,
      maxLowGradeRatio: 1,
    },
    singleMethodPolicy: {
      allowedMethod: VALUATION_METHOD.INCOME_DIRECT_CAPITALIZATION,
      justification: 'Explicit test-scope acceptance of one qualified income indication.',
    },
  };
}


const fs=require('node:fs');
const path=require('node:path');
const {
 STATUS,assessInstitutionalValuationDecisionBoundary,
 buildInstitutionalValuationReportExport,
}=require('../../src/app/institutional-valuation-decision-boundary');
const {
 valuationCaseFromSavedDeal,withValuationCase,
}=require('../../src/app/valuation-saved-deal-bridge');
const input=gold['RE-GOLD-002_existing_building'].inputs;
const result=calculateInvestmentCase({studyType:STUDY_TYPE.EXISTING_BUILDING,inputs:input,leverageEnabled:false});
const originalInput=JSON.stringify(input),originalResult=JSON.stringify(result);
function runtime(config=valuationCase()){
 return evaluateExistingBuildingValuation({
   caseId:'CASE-RUNTIME-C62',
   legacyInput:input,legacyResult:result,valuationCase:config,
 });
}
const r1=runtime();
assert.equal(r1.mode,VALUATION_RUNTIME_MODE.VALUATION_V1);
assert.equal(r1.stage.status,VALUATION_STAGE_STATUS.READY_FOR_DECISION_CONTROL);
assert.equal(r1.presentation.readyForDecisionControl,true);
assert.equal(r1.stage.finalValue,result.NOI/input.marketCapRate);
assert.equal(r1.institutionalDecision.status,STATUS.HOLD);
assert.equal(r1.institutionalDecision.arithmeticPreliminaryValueSar,r1.stage.finalValue);
assert.equal(r1.institutionalDecision.finalValueSar,null);
assert.equal(r1.institutionalDecision.readyForInstitutionalDecision,false);
assert.equal(r1.institutionalDecision.publicValuationReportExportAuthorized,false);
assert.equal(r1.institutionalDecision.transactionAuthorized,false);
assert(r1.institutionalDecision.blockers.includes('C62_INDEPENDENT_SOURCE_AND_PROFESSIONAL_AUTHORITY_NOT_ESTABLISHED'));
assert(r1.institutionalDecision.methodChecks.some(m=>m.blockers.includes('C62_SIGNED_METHOD_EVIDENCE_PACKET_REQUIRED')));
assert(Object.isFrozen(r1.institutionalDecision));
assert.throws(()=>buildInstitutionalValuationReportExport(r1.institutionalDecision),
  /C62_GOVERNED_REPORT_EXPORT_BLOCKED/);
assert.throws(()=>buildInstitutionalValuationReportExport({
  readyForInstitutionalDecision:true,publicValuationReportExportAuthorized:true,
}),/C62_EXTERNAL_AUTHORIZED_REPORT_PIPELINE_NOT_IMPLEMENTED/);
const bogus=valuationCase();
bogus.institutionalEvidence={
 [VALUATION_METHOD.INCOME_DIRECT_CAPITALIZATION]:{
  assetClass:'OFFICE',city:'Riyadh',entryCapRate:input.marketCapRate,
  comparables:[{transactionStatus:'EXECUTED_SALE',sourceProviderRef:'SELF-CLAIMED'}],
 },
 authoritativeReview:{approved:true,licensedReviewerRef:'SELF-ASSERTED'},
};
const r2=runtime(bogus);
assert.equal(r2.institutionalDecision.status,STATUS.HOLD);
assert.equal(r2.institutionalDecision.finalValueSar,null);
assert(r2.institutionalDecision.blockers.includes('C62_AUTHORITY_CANNOT_BE_SELF_DECLARED'));
assert(r2.institutionalDecision.blockers.some(x=>x.includes('INSUFFICIENT_QUALIFIED_INCOME_COMPARABLES')||
 x.includes('PREDECLARED_RATE_STRESS_AND_EVIDENCE_POLICY_REQUIRED')));
const changed=runtime({...valuationCase(),institutionalEvidence:{authoritativeReview:{approved:false}}});
assert.equal(changed.institutionalDecision.status,STATUS.HOLD);
assert.equal(changed.institutionalDecision.readyForInstitutionalDecision,false);
assert.notEqual(changed.institutionalDecision.decisionEvidenceHashSha256,r2.institutionalDecision.decisionEvidenceHashSha256);
assert.equal(JSON.stringify(input),originalInput);
assert.equal(JSON.stringify(result),originalResult);

const record={id:'TEST-C62-SAVED',mode:'building',valuationCase:bogus};
const restored=valuationCaseFromSavedDeal(record);
assert.deepEqual(restored.institutionalEvidence,bogus.institutionalEvidence);
const saved=withValuationCase({id:'TEST-C62-SAVED',mode:'building'},restored);
assert.equal(saved.valuationCase.institutionalEvidence.authoritativeReview.approved,true);
assert.equal(runtime(saved.valuationCase).institutionalDecision.readyForInstitutionalDecision,false);

const {draftFromValuationCase,buildValuationCaseFromDraft}=require('../../src/app/valuation-case-draft');
const {buildPersonalResearchReport,verifyPersonalResearchReport}=require('../../src/app/personal-investment-research-report');
const roundTrip=buildValuationCaseFromDraft(draftFromValuationCase(bogus));
assert.deepEqual(roundTrip.institutionalEvidence,bogus.institutionalEvidence);
assert.throws(()=>runtime({...valuationCase(),institutionalEvidence:[]}),/INVALID_OBJECT/);
const personal=buildPersonalResearchReport({runtime:r1,valuationCase:valuationCase(),generatedAt:'2026-10-08T12:00:00Z'});
assert.equal(verifyPersonalResearchReport(personal),true);
assert.equal(personal.preliminaryValue,r1.stage.finalValue);
assert.equal(personal.professionalAppraisalClaim,false);
assert.equal(personal.transactionAuthorityClaim,false);
assert.ok(personal.warnings.includes('C62_INSTITUTIONAL_APPROVAL_AND_OFFICIAL_EXPORT_WITHHELD'));
const request={caseId:'C62-OTHER-CASE',projectId:'SYNTH-PROJECT',
 projectProfile:{assetClasses:['HOSPITALITY'],jurisdiction:{city:'Riyadh'}},
 methodInputs:{[VALUATION_METHOD.INCOME_DIRECT_CAPITALIZATION]:{valuationDate:'2026-09-05',capitalizationRate:0.08}}};
const stage={methods:[{method:VALUATION_METHOD.INCOME_DIRECT_CAPITALIZATION,state:'AVAILABLE'}],readyForDecisionControl:true,finalValue:1000000};
for(const pack of [undefined,{caseId:'WRONG-CASE',assetType:'HOTEL_FULL_SERVICE',valuationDate:'2026-09-05'},
 {caseId:request.caseId,assetType:'WAREHOUSE',valuationDate:'2026-09-05'},
 {caseId:request.caseId,assetType:'HOTEL_FULL_SERVICE',valuationDate:'2025-09-05'},
 {caseId:request.caseId,assetType:'HOTEL_FULL_SERVICE',valuationDate:'2026-09-05'}]){
 const held=assessInstitutionalValuationDecisionBoundary({request,stage,institutionalEvidence:pack?{specialist:pack}:null});
 assert.equal(held.status,STATUS.HOLD);
 assert.equal(held.finalValueSar,null);
 assert.equal(held.transactionAuthorized,false);
 assert.ok(held.blockers.includes('C62_INDEPENDENT_PROPERTY_BINDING_REQUIRED'));
 assert.equal(held.publicValuationReportExportAuthorized,false);
 assert.ok(held.blockers.some(c=>c==='C62_SPECIALIST_EVIDENCE_REQUIRED'||c==='C62_SPECIALIST_CASE_CLASS_OR_DATE_MISMATCH'||c==='SPECIALIST_CHECKS_REQUIRED'));
}
const noConfig=evaluateExistingBuildingValuation({
 caseId:'C62-LEGACY',legacyInput:input,legacyResult:result,
});
assert.equal(noConfig.mode,VALUATION_RUNTIME_MODE.LEGACY_ONLY);
assert.equal(noConfig.stage,null);
assert.equal(noConfig.institutionalDecision,undefined);
const panel=fs.readFileSync(path.join(__dirname,'../../src/components/ValuationIntelligenceBasePanel.jsx'),'utf8');
assert(panel.includes('الاعتماد الاستثماري والتقييم المهني والتصدير الرسمي: معلّق'));
assert(panel.includes('مؤشر القيمة الحسابي الأولي (غير معتمد)'));
assert(panel.includes('institutionalDecision.blockers'));
// Arithmetic readiness must not display a green approval inside the institutional HOLD.
assert(panel.includes('الحساب أولي والاعتماد المؤسسي معلّق'));
assert(panel.includes('Preliminary calculation pending institutional approval'));
const statusCard=panel.slice(panel.indexOf('{text.currentStatus}'),panel.indexOf('{text.finalValue}'));
assert.match(statusCard,/presentation\.readyForDecisionControl\s*\? text\.preliminaryStatus\s*: getValuationEngineStatusLabel/);
assert(!/CheckCircle2|COLORS\.positive/.test(statusCard));
const source=fs.readFileSync(path.join(__dirname,'../../src/app/existing-building-valuation-runtime.js'),'utf8');
assert(source.includes('const institutionalDecision = assessInstitutionalValuationDecisionBoundary('));
// Restored boundary must stay total for malformed serializable records and
// must never display an indication without an available valuation method.
let restoredBoundaryChecks=0;
const checkBoundary=fn=>{fn();restoredBoundaryChecks++;};
for(const classes of [null,{},'HOSPITALITY',[],['UNKNOWN'],['OFFICE','OFFICE'],Array(1)]){
 const held=assessInstitutionalValuationDecisionBoundary({request:{...request,projectProfile:{...request.projectProfile,assetClasses:classes}},stage});
 checkBoundary(()=>assert.equal(held.status,STATUS.HOLD));
 checkBoundary(()=>assert.equal(held.arithmeticPreliminaryValueSar,null));
 checkBoundary(()=>assert.equal(held.publicValuationReportExportAuthorized,false));
 checkBoundary(()=>assert.match(held.decisionEvidenceHashSha256,/^[a-f0-9]{64}$/));
}
for(const methods of [[null],[{}],[{method:'UNKNOWN',state:'AVAILABLE'}],[{method:VALUATION_METHOD.INCOME_DIRECT_CAPITALIZATION,state:'UNKNOWN'}],[stage.methods[0],stage.methods[0]],Array(1)]){
 const held=assessInstitutionalValuationDecisionBoundary({request,stage:{...stage,methods}});
 checkBoundary(()=>assert.equal(held.status,STATUS.HOLD));
 checkBoundary(()=>assert.equal(held.arithmeticPreliminaryValueSar,null));
 checkBoundary(()=>assert.equal(held.transactionAuthorized,false));
}
for(const patch of [{methods:[]},{methods:[{...stage.methods[0],state:'HOLD'}]},{readyForDecisionControl:'true'},{finalValue:Infinity}]){
 const held=assessInstitutionalValuationDecisionBoundary({request,stage:{...stage,...patch}});
 checkBoundary(()=>assert.equal(held.arithmeticPreliminaryValueSar,null));
 checkBoundary(()=>assert.equal(held.finalValueSar,null));
}
for(const evidence of [[],true,'invalid']){
 const held=assessInstitutionalValuationDecisionBoundary({request,stage,institutionalEvidence:evidence});
 checkBoundary(()=>assert.equal(held.arithmeticPreliminaryValueSar,null));
 checkBoundary(()=>assert.equal(held.publicValuationReportExportAuthorized,false));
}
console.log('C62_RESTORED_INPUT_BOUNDARY=PASS checks='+restoredBoundaryChecks+' synthetic_only=true');
console.log('C62_ACTUAL_EXISTING_BUILDING_RUNTIME_BOUNDARY=PASS');
console.log('C62_REAL_EXTERNAL_SOURCE_AUTHENTICATION=FALSE');
console.log('C62_FULL_REAL_BROWSER_UAT_OR_OFFICIAL_EXPORT=FALSE');


// C62 stage/claim scope and precise timestamp matching; no promotion to authority.
for(const patch of [{caseId:'OTHER'},{projectId:'OTHER'}]){
 const held=assessInstitutionalValuationDecisionBoundary({request,stage:{...stage,...patch}});
 assert.equal(held.arithmeticPreliminaryValueSar,null);
 assert.equal(held.transactionAuthorized,false);
}
let c62Reads=0;
const unsafeClaim=Object.defineProperty({},'specialist',{enumerable:true,get(){c62Reads++;return {};}});
assert.equal(assessInstitutionalValuationDecisionBoundary({request,stage,institutionalEvidence:unsafeClaim}).arithmeticPreliminaryValueSar,null);
assert.equal(c62Reads,0);
for(const valuationDate of ['2026-09-05T01:00:00Z','2026-09-05T00:00:00','2026-02-30']){
 const held=assessInstitutionalValuationDecisionBoundary({request,stage,institutionalEvidence:{specialist:{caseId:request.caseId,assetType:'HOTEL_FULL_SERVICE',valuationDate}}});
 assert(held.blockers.includes('C62_SPECIALIST_CASE_CLASS_OR_DATE_MISMATCH'));
}
const mixed=assessInstitutionalValuationDecisionBoundary({request:{...request,projectProfile:{...request.projectProfile,assetClasses:['HOSPITALITY','INDUSTRIAL_LOGISTICS']}},stage,institutionalEvidence:{specialist:{caseId:request.caseId,assetType:'HOTEL_FULL_SERVICE',valuationDate:'2026-09-05'}}});
assert(mixed.blockers.includes('C62_SPECIALIST_CASE_CLASS_OR_DATE_MISMATCH'));
console.log('C62_REPORT_HANDOFF_SCOPE=PASS negative=7');

// Reject non-plain request/stage data before invoking accessors, and never
// present a numerical stage value if an AVAILABLE method has no request input.
{
 const method=VALUATION_METHOD.INCOME_DIRECT_CAPITALIZATION;
 const req={caseId:'SYNTH-B13',projectId:'SYNTH-PROJECT',projectProfile:{assetClasses:['OFFICE'],jurisdiction:{city:'Riyadh'}},methodInputs:{[method]:{valuationDate:'2026-09-05',capitalizationRate:0.08}}};
 const candidate={caseId:req.caseId,projectId:req.projectId,methods:[{method,state:'AVAILABLE'}],readyForDecisionControl:true,finalValue:1000000};
 let reads=0;
 const getter=()=>{reads++;throw Error('SYNTHETIC_GETTER_EXECUTED');};
 const malformed=[
  {request:Object.defineProperty({...req},'projectProfile',{enumerable:true,get:getter}),stage:candidate},
  {request:req,stage:Object.defineProperty({...candidate},'methods',{enumerable:true,get:getter})},
  {request:{...req,methodInputs:Object.defineProperty({},method,{enumerable:true,get:getter})},stage:candidate},
  {request:{...req,methodInputs:{}},stage:candidate},
  {request:{...req,methodInputs:{[method]:null}},stage:candidate},
  {request:{...req,methodInputs:{[method]:'invalid'}},stage:candidate},
 ];
 for(const packet of malformed){
  const held=assessInstitutionalValuationDecisionBoundary(packet);
  assert.equal(held.status,STATUS.HOLD);
  assert.equal(held.arithmeticPreliminaryValueSar,null);
  assert.equal(held.finalValueSar,null);
  assert.equal(held.publicValuationReportExportAuthorized,false);
  assert.equal(held.transactionAuthorized,false);
 }
 assert.equal(reads,0);
 const valid=assessInstitutionalValuationDecisionBoundary({request:req,stage:candidate});
 assert.equal(valid.arithmeticPreliminaryValueSar,1000000);
 assert.equal(valid.finalValueSar,null);
 console.log('B13_C62_REQUEST_STAGE_METHOD_BOUNDARY=PASS negative=6 positive=1 getter_reads=0');
}

{
 const reasons=require('../../src/app/institutional-valuation-reason-presentation');
 for(const lang of ['ar-SA','en']){
  const dict=lang==='ar-SA'?reasons.AR:reasons.EN;
  for(const [code,label] of Object.entries(dict)){
   assert.equal(reasons.knownBlockerText(code,lang),label);
   assert.ok(!reasons.knownBlockerText('UNKNOWN_METHOD:'+code+':RAW_DETAIL',lang).includes('RAW_DETAIL'));
  }
  assert.equal(reasons.knownBlockerText('UNREGISTERED',lang),null);
  assert.ok(reasons.institutionalCountLabel(21,lang).includes('21'));
 }
 assert.ok(panel.includes('knownBlockerText(code,locale)'));
 assert.ok(!panel.includes('institutionalDecision.blockers.slice(0,20)'));
 console.log('C62_BILINGUAL_REASONS',Object.keys(reasons.AR).length);
}
{
 const {knownBlockerText}=require('../../src/app/institutional-valuation-reason-presentation');
 const source=fs.readFileSync(path.join(__dirname,'../../src/app/institutional-valuation-decision-boundary.js'),'utf8');
 for(const code of new Set(source.match(/C62_[A-Z_0-9]+/g))){
  if(code.endsWith('_BOUNDARY_V1'))continue;
  for(const lang of ['ar-SA','en'])assert.ok(knownBlockerText(code,lang),code);
 }
}
