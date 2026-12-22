'use strict';
const {CANDIDATES}=require('../../src/ai/real-estate-model-candidates');
const {compareReviews}=require('../../src/ai/offline-model-scoring');
const assert=require('node:assert/strict');
const c=CANDIDATES[0];
function compare(expected,answers){
 const cases=expected.map((e,i)=>({id:'item'+i,expected:e}));
 const outputs=answers.map((answer,i)=>({id:cases[i].id,answer,costMicros:5,confidence:1})).reverse();
 return compareReviews({runs:[{modelId:c.id,task:c.tasks[0],dataClass:'PUBLIC_SYNTHETIC',referenceId:'synthetic',cases,outputs}],
  maxCostMicros:1000,minimumAccuracy:0,maximumBrier:1});
}
const [yes,no,skip]=['SUPPORTED','CONTRADICTED','ABSTAIN'];
const r=compare([yes,yes,no,skip],[yes,skip,yes,skip]);
const x=r.details[0].coverage;
assert.equal(x.answered,2);assert.equal(x.answeredAccuracy,0.5);
assert.equal(x.costPerCorrectAnswerMicros,20);
assert.equal(x.byLabel.CONTRADICTED.recall,0);
assert.equal(x.byLabel.SUPPORTED.recall,0.5);
assert.equal(x.byLabel.ABSTAIN.recall,1);
const nil=compare([skip],[skip]).details[0].coverage;
assert.equal(nil.answeredAccuracy,null);assert.equal(nil.byLabel.SUPPORTED.recall,null);
assert.equal(nil.costPerCorrectAnswerMicros,null);
assert.equal(compare([skip],[yes]).eligible.length,0);
assert.equal(r.productionAuthorized,false);assert.equal(r.externalProviderCallAuthorized,false);
console.log('OFFLINE_COVERAGE_ONLY');
