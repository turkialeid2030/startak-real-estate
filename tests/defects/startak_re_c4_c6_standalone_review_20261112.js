'use strict';
const assert=require('node:assert/strict');
const {buildC6SavedDeal}=require('../fixtures/c6-governed-saved-deal');
const {C6_REVIEW_RECOMMENDATION}=require('../../src/contracts/governed-human-review');
const {
 buildGovernedHumanReview,validateGovernedHumanReview,
 withGovernedHumanReview,evaluateControlledHumanReviewState,
 buildGovernedReviewedDecisionExport,verifyGovernedReviewedDecisionExport
}=require('../../src/decision-intelligence/governed-human-review');
const {computeSavedDealStateHash}=require('../../src/app/governed-decision-operational');
const {validateGovernedDealDecisionSnapshot}=require('../../src/decision-intelligence/governed-deal-decision');
const now=new Date('2026-09-30T10:00:00.000Z');
const saved=buildC6SavedDeal({now});
const original=JSON.parse(JSON.stringify(saved));
assert.equal(validateGovernedDealDecisionSnapshot(saved.governedDealDecision),true);
const ready=evaluateControlledHumanReviewState({savedDealRecord:saved,asOf:now});
assert.equal(ready.status,'READY_FOR_HUMAN_REVIEW');
assert.equal(ready.canRecordReview,true);
assert.equal(ready.canExportReviewedOutput,false);
assert.equal(ready.transactionAuthorized,false);
const review=buildGovernedHumanReview({
 savedDealRecord:saved,reviewerId:'SYNTHETIC-REVIEWER',
 recommendation:C6_REVIEW_RECOMMENDATION.REQUEST_MODIFICATION,
 rationale:'Request documented remediation, not approval or property valuation certification.',
 reviewedAt:now
});
assert.equal(validateGovernedHumanReview(review,{savedDealRecord:saved}),true);
assert.equal(review.approvalAuthorized,false);
assert.equal(review.transactionAuthorized,false);
assert.equal(review.certifiedValuationEstablished,false);
const recorded=withGovernedHumanReview(saved,review);
const {validateSavedDealRecord}=require('../../src/validation/saved-deal-schema');
assert.equal(require('../../src/app/historical-review-bridge').validateSavedDealRecord,validateSavedDealRecord);
for(const value of [saved,recorded,JSON.parse(JSON.stringify(recorded))]){
 const before=JSON.stringify(value);
 assert.equal(validateSavedDealRecord(value),value);
 assert.equal(JSON.stringify(value),before);
}
function rejectChange(reasonCode,change){
 const value=JSON.parse(JSON.stringify(recorded));
 change(value);
 assert.throws(()=>validateSavedDealRecord(value),{reasonCode});
}
rejectChange('INVALID_GOVERNED_DEAL_DECISION',r=>r.governedDealDecision.reconciliationSummary.analyticalValueIndicationSar++);
rejectChange('INVALID_GOVERNED_DEAL_DECISION',r=>r.governedDealDecision.authorityBoundary.transactionAuthority=true);
rejectChange('GOVERNED_DECISION_PROJECT_MISMATCH',r=>r.valuationCase.projectId='OTHER-PROJECT');
rejectChange('GOVERNED_DECISION_REQUIRES_BUILDING_MODE',r=>r.mode='land');
rejectChange('GOVERNED_DECISION_REQUIRES_VALUATION_CASE',r=>delete r.valuationCase);
rejectChange('GOVERNED_HUMAN_REVIEW_REQUIRES_DECISION',r=>delete r.governedDealDecision);
rejectChange('INVALID_GOVERNED_HUMAN_REVIEW',r=>r.governedHumanReview.approvalAuthorized=true);
rejectChange('INVALID_GOVERNED_HUMAN_REVIEW',r=>r.inputs.buildingPrice=12345);
for(const field of ['governedHumanReview','governedDealDecision']){
 rejectChange('GOVERNED_METADATA_IN_ECONOMIC_INPUTS',r=>r.inputs[field]=r[field]);
}
assert.equal(computeSavedDealStateHash(recorded),computeSavedDealStateHash(saved));
assert.deepEqual(saved,original); // source data not mutated by review
const persisted=require('../../src/app/valuation-saved-deal-bridge');
const loadedCase=persisted.valuationCaseFromSavedDeal(recorded);
const updated=persisted.withValuationCase({...recorded,name:'Renamed'},loadedCase);
assert.deepEqual(updated.governedDealDecision,recorded.governedDealDecision);
assert.deepEqual(updated.governedHumanReview,recorded.governedHumanReview);
assert.equal(validateSavedDealRecord(updated),updated);
const invalidated=persisted.withValuationCase({...recorded,inputs:{...recorded.inputs,buildingPrice:12345}},loadedCase);
assert.equal(persisted.governedDecisionOperationalContextFromValuationCase(loadedCase),null);
for(const edited of [invalidated,persisted.withValuationCase(recorded,loadedCase),
 persisted.withValuationCase(recorded,null),persisted.withValuationCase(recorded,structuredClone(recorded.valuationCase))]){
 assert.equal(Object.hasOwn(edited,'governedDealDecision'),false);
 assert.equal(Object.hasOwn(edited,'governedHumanReview'),false);
}
const state=evaluateControlledHumanReviewState({savedDealRecord:recorded,asOf:new Date('2026-09-30T10:05:00Z')});
assert.equal(state.status,'REVIEW_RECORDED');
assert.equal(state.canRecordReview,false);
assert.equal(state.canExportReviewedOutput,true);
const envelope=buildGovernedReviewedDecisionExport({
 savedDealRecord:recorded,reportId:'REPORT-RE-STANDALONE-C6',
 generatedAt:'2026-09-30T10:05:00.000Z'
});
assert.equal(envelope.approvalAuthorized,false);
assert.equal(envelope.transactionAuthorized,false);
assert.equal(envelope.publicAiAuthorized,false);
assert.equal(envelope.commercialGoLive,'HOLD');
assert.equal(verifyGovernedReviewedDecisionExport(envelope),true);
const clone=JSON.parse(JSON.stringify(envelope));
clone.review.recommendation='APPROVE_TRANSACTION';
assert.equal(verifyGovernedReviewedDecisionExport(clone),false);
assert.throws(()=>buildGovernedHumanReview({
 savedDealRecord:recorded,reviewerId:'ANOTHER-REVIEWER',
 recommendation:C6_REVIEW_RECOMMENDATION.CONTINUE_DUE_DILIGENCE,
 rationale:'Second review should fail closed',
 reviewedAt:new Date('2026-09-30T10:06:00Z')
}),e=>e&&e.code==='C6_REVIEW_ALREADY_RECORDED');
assert.throws(()=>buildGovernedHumanReview({
 savedDealRecord:saved,reviewerId:'SYNTHETIC-REVIEWER',
 recommendation:'APPROVE_TRANSACTION',
 rationale:'Never grant purchase or certified market valuation authority.',
 reviewedAt:now
}),e=>e&&e.code==='C6_RECOMMENDATION_INVALID');
const tampered=JSON.parse(JSON.stringify(recorded));
tampered.inputs.buildingPrice=15000000;
assert.equal(evaluateControlledHumanReviewState({
 savedDealRecord:tampered,asOf:new Date('2026-09-30T10:05:00Z')
}).canExportReviewedOutput,false);
console.log('STARTAK_RE_C4_C5_C6_STANDALONE_REVIEW=PASS');
