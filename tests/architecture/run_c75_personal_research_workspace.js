'use strict';
const assert=require('node:assert/strict');
const gold=require('../reference/RE-GOLD-baseline.json');
const {calculateInvestmentCase,STUDY_TYPE}=require('../../src/engines');
const {evaluateExistingBuildingValuation}=require('../../src/app/existing-building-valuation-runtime');
const {buildPersonalResearchReport,verifyPersonalResearchReport,htmlReport,STATE}
 =require('../../src/app/personal-investment-research-report');
const legacyInput=gold['RE-GOLD-002_existing_building'].inputs;
const legacyResult=calculateInvestmentCase({
 studyType:STUDY_TYPE.EXISTING_BUILDING,inputs:legacyInput,leverageEnabled:false,
});
const config={
 schemaVersion:1,projectId:'PERS-CASE-001',
 classification:{assetClass:'OFFICE',lifecycleStage:'STABILIZED',
  investmentStrategy:'CORE_INCOME',incomeModel:'LEASE_INCOME'},
 incomePolicy:{expenseTreatment:'ACTUAL_LANDLORD_OPEX',basis:'MARKET_VALUE',
  currency:'SAR',valuationDate:'2026-10-09'},
};
const stamp=new Date('2026-10-09T10:00:00.000Z');
let checks=0;
function yes(x,n){assert.ok(x,n);checks++;}
function equals(a,b,n){assert.deepEqual(a,b,n);checks++;}
const options=(runtime,valuationCase=config)=>({runtime,valuationCase,generatedAt:stamp});
const report=(runtime,valuationCase=config)=>buildPersonalResearchReport(options(runtime,valuationCase));
(function noConfigCanExportPersonalDraft(){
 const runtime=evaluateExistingBuildingValuation({
  caseId:'CASE-PERSONAL-NONE',legacyInput,legacyResult,valuationCase:null,
 });
 const r=report(runtime,null);
 equals(r.reportStatus,STATE.INPUTS_REQUIRED,'no V1 policy is still exportable as personal draft');
 equals(r.preliminaryValue,null,'no hidden legacy value promoted into certified appraisal');
 yes(r.warnings.includes('PERSONAL_VALUATION_CONFIGURATION_REQUIRED'),'missing configuration explicitly recorded');
 yes(verifyPersonalResearchReport(r),'draft has self-consistent export hash');
 yes(htmlReport(r).includes('دراسة استثمار عقاري شخصية'),'Arabic report available with no governance token');
})();
(function realComputedValuationIsExportableWithoutP0Approval(){
 // The real estate computational engine runs; the C62 institutional HOLD
 // must NOT prevent user's personal study export.
 const runtime=evaluateExistingBuildingValuation({
  caseId:'CASE-PERSONAL-V1',legacyInput,legacyResult,valuationCase:config,
 });
 const r=report(runtime);
 yes(r.reportHashSha256.length===64,'computed draft has deterministic hash');
 yes(r.evidenceVerificationStatus.includes('NOT_INDEPENDENTLY_VERIFIED'),'sources not silently upgraded');
 equals(r.professionalAppraisalClaim,false,'no professional appraisal claim');
 equals(r.transactionAuthorityClaim,false,'no transaction authorization claim');
 equals(r.externalGoLiveGateRequiredForPersonalExport,false,'commercial gates not blocking personal export');
 yes(verifyPersonalResearchReport(r),'real model draft export integrity');
 yes(!htmlReport(r,{locale:'en'}).includes('<script>'),'export contains no embedded scripts');
})();
(function stageHoldDoesNotCreateFakeFinalValue(){
 const runtime={mode:'VALUATION_V1',caseId:'CASE-STAGE-HOLD',projectId:config.projectId,
  stage:{status:'HOLD_POLICY',readyForDecisionControl:false,finalValue:9850000,
   reasonCodes:['RECONCILIATION_POLICY_REQUIRED'],evidenceGaps:['LEASE_EVIDENCE_MISSING'],
   methods:[{method:'INCOME_DIRECT_CAPITALIZATION',state:'AVAILABLE',
    indication:{value:9850000,weakestEvidenceGrade:'H_CLIENT_SUPPLIED_UNVERIFIED'}}]}};
 const r=report(runtime);
 equals(r.reportStatus,STATE.METHOD_INDICATIONS,'method-only stage not disguised as final');
 equals(r.preliminaryValue,null,'HOLD disables final even if raw final present');
 equals(r.methods[0].diagnosticValue,9850000,'valid individual numeric diagnostic exposed');
 yes(r.warnings.includes('RECONCILIATION_POLICY_REQUIRED')&&
  r.warnings.includes('LEASE_EVIDENCE_MISSING'),'real gaps retained');
 yes(htmlReport(r).includes('9850000')===false || htmlReport(r).includes('9,850,000') ||
  htmlReport(r).includes('٩٬٨٥٠٬٠٠٠'),'HTML diagnostic evidence can be printed');
})();
(function misleadingHoldMethodNumericNeverPresentedAsQualified(){
 const r=report({caseId:'C',stage:{status:'HOLD_EVIDENCE',readyForDecisionControl:false,
  finalValue:99999999,reasonCodes:[],evidenceGaps:[],
  methods:[{method:'MARKET_COMPARABLE',state:'HOLD_INPUTS',
   indication:{value:99999999}}]}});
 equals(r.preliminaryValue,null,'stage HOLD never grants final value');
 equals(r.methods[0].diagnosticValue,null,'unqualified method never grants a value');
 equals(r.reportStatus,STATE.INPUTS_REQUIRED,'deficient stage reports missing inputs');
})();
(function incompleteSpecialistStillExportsPersonalEvidenceDraft(){
 const v={...config,classification:{...config.classification,assetClass:'HOSPITALITY'}};
 // Mainline deliberately does not offer a certified hotel operating-business adapter.
 const r=report({caseId:'HOTEL-PERSONAL-1',projectId:v.projectId,
  stage:null,specialistRoute:{blockers:['SPECIALIST_HOTEL_ADAPTER_NOT_IMPLEMENTED']}},v);
 equals(r.reportStatus,STATE.SPECIALIST_INPUTS,'hotel personal intake allowed');
 equals(r.preliminaryValue,null,'no office rental formula disguised as a hotel valuation');
 yes(r.warnings.includes('SPECIALIST_HOTEL_ADAPTER_NOT_IMPLEMENTED'),
  'specialized method gap explicitly visible');
 yes(htmlReport(r).includes('SPECIALIST_HOTEL_ADAPTER_NOT_IMPLEMENTED'),
  'specialized warnings survive printable export');
})();
(function validPreliminaryValueOnlyWhenStageReady(){
 const runtime={caseId:'CASE-FINAL',projectId:'PERS-CASE-001',
  stage:{status:'READY_FOR_DECISION_CONTROL',readyForDecisionControl:true,
   finalValue:1234567.89,reasonCodes:[],evidenceGaps:[],
   methods:[{method:'INCOME_DIRECT_CAPITALIZATION',state:'AVAILABLE',
    indication:{value:1234567.89}}]}};
 const r=report(runtime);
 equals(r.reportStatus,STATE.PRELIMINARY_VALUE,'eligible deterministic final figure');
 equals(r.preliminaryValue,1234567.89,'value faithfully follows stage not generated');
 yes(verifyPersonalResearchReport(r),'calculations included in export hash');
 const changed={...r,preliminaryValue:1234567.88};
 yes(!verifyPersonalResearchReport(changed),'manual edits to numeric value detected');
 const forged={...r,professionalAppraisalClaim:true};
 yes(!verifyPersonalResearchReport(forged),'cannot turn personal study into professional appraisal');
 const imported={...r,transactionAuthorityClaim:true};
 yes(!verifyPersonalResearchReport(imported),'cannot claim transaction authority');
})();
(function htmlSafelyEscapesUntrustedFields(){
 const v={...config,projectId:'PROJECT-<img src=x onerror=alert(1)>'};
 const r=report({caseId:'CASE-<script>alert(1)</script>',stage:null},v);
 const h=htmlReport(r);
 yes(!h.includes('<img src=x onerror=alert(1)>')&&!h.includes('<script>alert(1)</script>'),
  'unsafe project/case strings never run as HTML');
 yes(h.includes('&lt;img')&&h.includes('&lt;script'),'visible escaped untrusted HTML');
 yes(h.includes('Content-Security-Policy'),'exported report also ships CSP');
})();
(function reportNeverMutatesRuntimeOrEconomicInput(){
 const before=JSON.stringify(config),n=legacyResult.NOI;
 const r=report({caseId:'C',stage:null});
 yes(Object.isFrozen(r)&&Object.isFrozen(r.methods)&&Object.isFrozen(r.warnings),
  'report immutable snapshot');
 equals(JSON.stringify(config),before,'case economic inputs unchanged');
 equals(legacyResult.NOI,n,'base financial calculation unaffected');
 assert.throws(()=>buildPersonalResearchReport({runtime:'invalid',generatedAt:stamp}),/C75_RUNTIME_INVALID/);
 checks++;
 assert.throws(()=>buildPersonalResearchReport({runtime:null,generatedAt:'invalid-date'}),/C75_GENERATED_DATE_INVALID/);
 checks++;
})();
console.log('C75_PERSONAL_ANALYTICAL_DRAFT_EXPORT=PASS checks='+checks);
console.log('C75_PERSONAL_CAN_EXPORT_WITHOUT_ENTERPRISE_P0_APPROVAL=TRUE');
console.log('C75_OFFICIAL_APPRAISAL_CLAIM=FALSE');


(function reportScopeAndSemanticIntegrity(){
 const rt={caseId:'SCOPE-C75',projectId:config.projectId,stage:{status:'READY_FOR_DECISION_CONTROL',readyForDecisionControl:true,finalValue:1000000,methods:[{method:'MARKET_COMPARABLE',state:'AVAILABLE',indication:{value:1000000}}]}};
 const valid=report(rt);
 const hash=require('node:crypto').createHash;
 const canonical=v=>Array.isArray(v)?v.map(canonical):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])])):v;
 function rehash(patch){const changed={...valid,...patch};delete changed.reportHashSha256;changed.reportHashSha256=hash('sha256').update(JSON.stringify(canonical(changed))).digest('hex');return changed;}
 for(const patch of [{reportLabelAr:'تقييم معتمد'},{reportLabelEn:'Certified appraisal'},{evidenceVerificationStatus:'VERIFIED'},{preliminaryValue:'1000000'},{stageStatus:'HOLD_POLICY'},{methods:[]},{methods:[{...valid.methods[0],state:'HOLD'}]},{generatedAt:'2026-02-30'},{valuationDate:'2026-10-09T00:00:00'}]){
  assert.equal(verifyPersonalResearchReport(rehash(patch)),false);
 }
 assert.throws(()=>report({...rt,projectId:'OTHER'}),/C75_REPORT_SCOPE_MISMATCH/);
 assert.throws(()=>report({...rt,stage:{...rt.stage,caseId:'OTHER'}}),/C75_REPORT_SCOPE_MISMATCH/);
 assert.throws(()=>report(rt,{...config,incomePolicy:{...config.incomePolicy,valuationDate:'2026-02-30'}}),/C75_VALUATION_DATE_INVALID/);
 assert.throws(()=>buildPersonalResearchReport({...options(rt),generatedAt:'2026-10-09T00:00:00'}),/C75_GENERATED_DATE_INVALID/);
 assert.equal(report({...rt,stage:{...rt.stage,methods:[]}}).preliminaryValue,null);
 let reads=0;
 const bad=Object.defineProperty({...valid},'reportHashSha256',{enumerable:true,get(){reads++;return valid.reportHashSha256;}});
 assert.equal(verifyPersonalResearchReport(bad),false);assert.equal(reads,0);
 assert.equal(verifyPersonalResearchReport(JSON.parse(JSON.stringify(valid))),true);
 assert.equal(valid.preliminaryValue,1000000);
 console.log('C75_REPORT_SCOPE_AND_SEMANTICS=PASS negative=15 positive=1');
})();


(function canonicalMethodScopeDoesNotInheritIncomePolicy(){
 const indication={value:2000000,basis:'FAIR_VALUE',currency:'USD',valuationDate:'2026-10-08'};
 const method={method:'COST_DEPRECIATED_REPLACEMENT',state:'AVAILABLE',indication};
 const runtime={caseId:'SCOPE-METHOD',projectId:config.projectId,stage:{status:'READY_FOR_DECISION_CONTROL',readyForDecisionControl:true,finalValue:2000000,methods:[method]}};
 const r=report(runtime);
 assert.equal(r.currency,'USD');assert.equal(r.basis,'FAIR_VALUE');assert.equal(r.valuationDate,'2026-10-08');
 assert.equal(r.preliminaryValue,2000000);assert.equal(verifyPersonalResearchReport(r),true);
 assert.ok(htmlReport(r,{locale:'en'}).includes('2,000,000 USD'));
 const mix=(second)=>report({...runtime,stage:{...runtime.stage,methods:[method,second]}});
 const other={method:'MARKET_COMPARABLE',state:'AVAILABLE',indication:{...indication}};
 for(const patch of [{currency:'SAR'},{basis:'MARKET_VALUE'},{valuationDate:'2026-10-09'},{valuationDate:'2026-02-30'},{currency:undefined}]){
  const mixed=mix({...other,indication:{...indication,...patch}});
  assert.equal(mixed.preliminaryValue,null);assert.equal(mixed.methods.every(m=>m.diagnosticValue===null),true);
  assert.ok(mixed.warnings.includes('C75_METHOD_SCOPE_MISMATCH'));
  assert.equal(verifyPersonalResearchReport(mixed),true);
 }
 // B10: an explicitly missing canonical valuation date cannot inherit the case date.
 for(const valuationDate of [null,undefined,'','2026-02-30']){
  const undated={...method,indication:{...indication,valuationDate}};
  if(valuationDate===undefined)delete undated.indication.valuationDate;
  for(const methods of [[undated],[undated,{...other,indication:{...undated.indication}}],[method,undated]]){
   const blocked=report({...runtime,stage:{...runtime.stage,methods}});
   assert.equal(blocked.preliminaryValue,null);
   assert.equal(blocked.valuationDate,null);
   assert.equal(blocked.currency,null);
   assert.ok(blocked.methods.every(m=>m.diagnosticValue===null));
   assert.ok(blocked.warnings.includes('C75_METHOD_SCOPE_MISMATCH'));
   assert.equal(verifyPersonalResearchReport(JSON.parse(JSON.stringify(blocked))),true);
   assert.ok(!htmlReport(blocked,{locale:'en'}).includes('2,000,000'));
  }
 }
 console.log('B10_UNDATED_CANONICAL_SCOPE=PASS scenarios=12');
 const partial=mix({...other,indication:{value:1000000}});
 assert.equal(partial.preliminaryValue,null);assert.equal(partial.currency,null);
 const same=mix(other);assert.equal(same.currency,'USD');assert.equal(verifyPersonalResearchReport(same),true);
 const {digest,buildPersonalFinancialStudy,verifyPersonalFinancialStudy,htmlFinancialStudy}=require('../../src/app/personal-financial-study');
 const combined=buildPersonalFinancialStudy({mode:'building',inputs:legacyInput,assumptionModelVersion:'LEGACY',valuationCase:config,runtime,generatedAt:stamp});
 assert.equal(combined.currency,'SAR');assert.equal(combined.valuationReport.currency,'USD');
 assert.equal(verifyPersonalFinancialStudy(combined),true);
 assert.ok(htmlFinancialStudy(combined,{locale:'en'}).includes('2,000,000 USD'));
 console.log('C75_CANONICAL_METHOD_SCOPE=PASS mixed_and_partial_scope_rejected=true separate_financial_currency=true');
})();


(function invalidC62BoundaryCannotReplayPersonalReportValues(){
 const {assessInstitutionalValuationDecisionBoundary}=require('../../src/app/institutional-valuation-decision-boundary');
 const method='INCOME_DIRECT_CAPITALIZATION';
 const stage={caseId:'SYNTH-B14',projectId:config.projectId,status:'READY_FOR_DECISION_CONTROL',readyForDecisionControl:true,finalValue:1000000,
  methods:[{method,state:'AVAILABLE',indication:{value:1000000,basis:'MARKET_VALUE',currency:'SAR',valuationDate:'2026-10-09'}}]};
 const request={caseId:stage.caseId,projectId:stage.projectId,projectProfile:{assetClasses:['OFFICE'],jurisdiction:{city:'Riyadh'}},
  methodInputs:{[method]:{valuationDate:'2026-10-09',capitalizationRate:0.08}}};
 const make=(req,evidence=null)=>report({caseId:stage.caseId,projectId:stage.projectId,stage,
  institutionalDecision:assessInstitutionalValuationDecisionBoundary({request:req,stage,institutionalEvidence:evidence})});
 const malformed=[[{...request,methodInputs:{}}],[{...request,methodInputs:{[method]:null}}],
  [{...request,methodInputs:{[method]:'invalid'}}],[{...request,caseId:'OTHER'}],[request,[]]];
 for(const [req,evidence] of malformed){
  const blocked=make(req,evidence);
  assert.equal(blocked.preliminaryValue,null);
  assert.deepEqual(blocked.methods,[]);
  assert.equal(blocked.stageStatus,null);
  assert.equal(blocked.reportStatus,STATE.INPUTS_REQUIRED);
  assert.ok(blocked.warnings.includes('C75_C62_INVALID_RUNTIME_WITHHELD'));
  assert.equal(verifyPersonalResearchReport(JSON.parse(JSON.stringify(blocked))),true);
  assert.ok(!htmlReport(blocked,{locale:'en'}).includes('1,000,000'));
 }
 const valid=make(request);
 assert.equal(valid.preliminaryValue,1000000);
 assert.equal(valid.professionalAppraisalClaim,false);
 assert.ok(valid.warnings.includes('C62_INSTITUTIONAL_APPROVAL_AND_OFFICIAL_EXPORT_WITHHELD'));
 assert.equal(verifyPersonalResearchReport(valid),true);
 const forged={...valid,warnings:[...valid.warnings,'C75_C62_INVALID_RUNTIME_WITHHELD']};
 delete forged.reportHashSha256;
 const canonical=v=>Array.isArray(v)?v.map(canonical):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])])):v;
 forged.reportHashSha256=require('node:crypto').createHash('sha256').update(JSON.stringify(canonical(forged))).digest('hex');
 assert.equal(verifyPersonalResearchReport(forged),false);
 console.log('B14_C62_C75_INVALID_RUNTIME_HANDOFF=PASS negative=5 positive=1 semantic_forgery=1');
})();
