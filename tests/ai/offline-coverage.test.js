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

// Overall accuracy can be perfect on a set that tests abstention alone.
const abstainOnly = compare([skip],[skip]).details[0];
assert.equal(abstainOnly.screening.status,'HOLD');
assert.deepEqual(abstainOnly.screening.missingLabels,[yes,no]);
assert.equal(abstainOnly.screening.answeredWilson95,null);
const perfect = compare([yes,no,skip],[yes,no,skip]).details[0].screening;
assert.equal(perfect.status,'OFFLINE_SAMPLE_ONLY');
assert.equal(perfect.balancedAccuracy,1);
assert.ok(Math.abs(perfect.answeredWilson95.low - 0.3423802275066531)<1e-10);
assert.equal(perfect.answeredWilson95.high,1);
assert.equal(r.details[0].screening.balancedAccuracy,0.5);
assert.equal(r.details[0].screening.status,'HOLD');
assert.equal(compare([yes,no,skip],[yes,no,yes]).details[0].screening.status,'HOLD');
assert.equal(perfect.productionAuthorized,false);

// Exercise every declared local candidate/task pairing. These are synthetic
// decisions supplied by the test, not provider outputs or evidence of access.
let pairings=0;
for(const model of CANDIDATES)for(const task of model.tasks){
  const cases=[yes,no,skip].map((expected,i)=>({id:String(i),expected}));
  const run={modelId:model.id,task,dataClass:'PUBLIC_SYNTHETIC',referenceId:'labels-only',cases,
    outputs:cases.map(({id,expected})=>({id,answer:expected,confidence:1,costMicros:0}))};
  const screen=()=>compareReviews({runs:[run],maxCostMicros:0,minimumAccuracy:0,maximumBrier:1});
  assert.deepEqual(screen().screenedModelIds,[model.id]);
  run.outputs[1].answer=skip;
  assert.deepEqual(screen().screenedModelIds,[]);
  assert.deepEqual(screen().details[0].screening.missedLabels,[no]);
  run.outputs[1].answer=no;
  run.outputs[2].answer=yes;
  assert.deepEqual(screen().screenedModelIds,[]);
  pairings++;
}
console.log('SYNTHETIC_MODEL_TASK_CONTRACTS',pairings);

// Descriptive sample limits must never turn a shortlist into deployment approval.
for(const model of CANDIDATES)for(const task of model.tasks){
 const cases=[yes,no,skip].map((expected,i)=>({id:String(i),expected}));
 const run={modelId:model.id,task,dataClass:'PUBLIC_SYNTHETIC',referenceId:'small-sample',cases,
  outputs:cases.map(({id,expected})=>({id,answer:expected,confidence:1,costMicros:0}))};
 const review=limits=>compareReviews({runs:[run],maxCostMicros:0,minimumAccuracy:1,maximumBrier:0,...limits});
 const thin=review({minimumPerClass:2});
 assert.deepEqual(thin.details[0].screening.thinLabels,[yes,no,skip]);
 assert.equal(thin.eligible.length,1);
 assert.deepEqual(thin.screenedModelIds,[]);
 const low=thin.details[0].screening.answeredWilson95.low;
 assert.deepEqual(review({minimumAnsweredLowerBound:low}).screenedModelIds,[model.id]);
 assert.deepEqual(review({minimumAnsweredLowerBound:low+1e-6}).screenedModelIds,[]);
 for(const bad of [0,1.5,NaN,'2'])assert.throws(()=>review({minimumPerClass:bad}),/INVALID_SAMPLE_LIMITS/);
 for(const bad of [-1,1.1,NaN,'1'])assert.throws(()=>review({minimumAnsweredLowerBound:bad}),/INVALID_SAMPLE_LIMITS/);
 assert.deepEqual(review({minimumClassRecall:1}).screenedModelIds,[model.id]);
 for(const bad of [-1,1.1,NaN,'1'])assert.throws(()=>review({minimumClassRecall:bad}),/INVALID_SAMPLE_LIMITS/);
 assert.equal(thin.productionAuthorized,false);
}
console.log('OFFLINE_UNCERTAINTY_LIMITS',pairings);
