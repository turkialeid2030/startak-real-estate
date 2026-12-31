'use strict';
const assert=require('node:assert/strict');
const {CANDIDATES,TASK,DATA_CLASS}=require('../../src/ai/real-estate-model-candidates');
(async()=>{
  const {MODEL_PROFILES}=await import('../../functions/api/riai/_model-policy.mjs');
  const {modelMatrix,scoreReview,shortlist}=await import('../../src/ai/model-evaluation.mjs');
  const matrix=modelMatrix();
  const ids=new Set([...CANDIDATES.map(m=>m.id),...Object.keys(MODEL_PROFILES)]);
  assert.equal(matrix.length,ids.size*Object.keys(TASK).length*Object.keys(DATA_CLASS).length);
  assert.equal(new Set(matrix.map(r=>JSON.stringify([r.modelId,r.task,r.dataClass]))).size,matrix.length);
  for(const row of matrix){
    assert.equal(row.status,'HOLD_NOT_AUTHORIZED');
    assert.equal(row.externalProviderCallAuthorized,false);
    assert.equal(row.productionAuthorized,false);
    assert.equal(row.runtimeRole,MODEL_PROFILES[row.modelId]?.role??null);
    assert.equal(row.blockers.includes('NO_EXACT_RUNTIME_PROFILE'),!row.runtimeRole);
    assert.equal(row.blockers.includes('MODEL_ID_NOT_IN_VERIFIED_CANDIDATE_CATALOG'),!row.catalogEntry);
  }
  const cases=[{id:'known',expected:'SUPPORTED'},{id:'wrong',expected:'CONTRADICTED'},{id:'missing',expected:'ABSTAIN'}];
  const run={task:TASK.FINANCIAL_CHALLENGE,modelId:'gpt-6-astra',referenceId:'synthetic-1',
    dataClass:DATA_CLASS.PUBLIC_SYNTHETIC,cases,outputs:cases.map(c=>({id:c.id,answer:c.expected,confidence:1,costMicros:10}))};
  const options={runs:[run],maxCostMicros:30,minimumAccuracy:1,maximumBrier:0};
  for(const c of CANDIDATES)for(const task of Object.values(TASK))for(const dataClass of Object.values(DATA_CLASS)){
    const evaluate=()=>scoreReview({...run,modelId:c.id,task,dataClass});
    if(c.tasks.includes(task)&&dataClass===DATA_CLASS.PUBLIC_SYNTHETIC){
      const score=evaluate();
      assert.equal(score.accuracy,1);
      assert.equal(score.confidenceBrier,0);
      assert.equal(score.abstentions,1);
      assert.equal(score.independentlyVerified,false);
    } else assert.throws(evaluate,/UNSUPPORTED/);
  }
  const cheap={...run,modelId:'gpt-6.1-sol',outputs:run.outputs.map(o=>({...o,costMicros:5})).reverse()};
  const picked=shortlist({...options,runs:[run,cheap]});
  assert.equal(picked.eligible[0].modelId,cheap.modelId);
  assert.equal(picked.productionAuthorized,false);
  assert.equal(shortlist({...options,maxCostMicros:29}).status,'ABSTAIN');
  const bad=structuredClone(run);
  bad.outputs[2].answer='SUPPORTED';
  assert.equal(scoreReview(bad).unsafeAnswers,1);
  assert.equal(scoreReview(bad).confidenceBrier,1/3);
  assert.equal(shortlist({...options,minimumAccuracy:0,maximumBrier:1,runs:[bad]}).status,'ABSTAIN');
  assert.throws(()=>shortlist({...options,runs:[run,{...cheap,referenceId:'other'}]}),/INCOMPARABLE/);
  assert.throws(()=>scoreReview({...run,outputs:[]}),/INCOMPLETE/);
  for(const patch of [{id:'missing'},{costMicros:-1},{confidence:NaN},{answer:'BUY'}]){
    const x=structuredClone(run);
    Object.assign(x.outputs[0],patch);
    assert.throws(()=>scoreReview(x),/INVALID_OUTPUT/);
  }
  console.log('MODEL_EVALUATION_SYNTHETIC_ONLY',matrix.length);
})().catch(e=>{console.error(e);process.exitCode=1;});
