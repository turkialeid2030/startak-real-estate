'use strict';
// Isolated arithmetic fixture. No valuation cohort, custody or market result.
const assert=require('node:assert/strict');
const {fieldSummary}=require('../../src/market/field-summary');
const {wilson95,intervalSummary,researchTargets}=require('../../src/market/field-intervals');
const {summarize,errorAt}=require('../../src/market/paired-errors');
function example(){
 const metrics=summarize([errorAt(110,100,0)]);
 return {head:'a'.repeat(40),digest:'b'.repeat(64),segment:{city:'TEST',district:'TEST',assetType:'TEST',rightType:'TEST'},
  coveragePct:1,metrics,exclusions:{INSUFFICIENT:99},targets:researchTargets(metrics,1),within20Count:1,
  intervals:intervalSummary([{low:90,high:110,actual:100}],100),biasPct:10,within10Wilson95:wilson95(1,1),
  direction:{over:1,under:0,exact:0},certified:false,publishableAccuracyClaim:false,independentCustodyVerified:false};
}
module.exports={example};
if(require.main===module){
 const x=example();
 assert.equal(fieldSummary(x),x);
 const noPoint={...x,metrics:null,targets:null,coveragePct:0,exclusions:{INSUFFICIENT:100},biasPct:null,
  within20Count:0,within10Wilson95:null,direction:{over:0,under:0,exact:0}};
 assert.equal(fieldSummary(noPoint).metrics,null);
 assert.equal(fieldSummary({...x,intervals:intervalSummary([],100)}).intervals.hitPct,null);
 for(const patch of [{rows:[]},{metrics:{...x.metrics,within10Pct:1}},{certified:true},{publishableAccuracyClaim:true},
  {targets:{...x.targets,coverage:true}},{independentCustodyVerified:true},{exclusions:{OTHER:99}},{biasPct:-10},
  {direction:{over:1,under:1,exact:0}},{intervals:{...x.intervals,hits:0}},{segment:{...x.segment,city:'a\u202eb'}},
  {within10Wilson95:{lowPct:0,highPct:100}},{digest:'bad'},{coveragePct:2}])
  assert.throws(()=>fieldSummary({...x,...patch}));
 console.log('Summary arithmetic, interval-only, point-only, scope, unsupported claims and raw record rejection verified.');
}
if(require.main===module){
 const base=example();
 const trial={nominalPct:90,rank:91,factor:1.2,calibrated:intervalSummary([{low:80,high:132,actual:100}],100),
  additionalHits:0,originalScoreSar:20,calibratedScoreSar:52,scoreChangeSar:32,fullCoverageOfSample:false,guaranteed:false};
 assert.equal(fieldSummary({...base,trial}).trial,trial);
 for(const patch of [{guaranteed:true},{additionalHits:1},{fullCoverageOfSample:true},{rank:90},{scoreChangeSar:2},
  {calibrated:{...trial.calibrated,hitPct:1}},{prices:[]}]){
  assert.throws(()=>fieldSummary({...base,trial:{...trial,...patch}}));
 }
 console.log('Paired aggregate schema and inconsistent calibration rejection verified.');
}
if(require.main===module){
 const x=example();
 const cohort={enrollment:'a'.repeat(64),match:'b'.repeat(64)};
 assert.deepEqual(fieldSummary({...x,cohort}).cohort,cohort);
 for(const change of [{cohort:{...cohort,match:'invalid'}},{cohort:{...cohort,price:20}},
  {metrics:{...x.metrics,biasSar:0}},{metrics:{...x.metrics,medianApePct:11}},
  {metrics:{...x.metrics,within10Count:0,outside10Count:1,within10Pct:0,mapePct:1,medianApePct:1}},
  {intervals:{...x.intervals,missing:'99'}}])
  assert.throws(()=>fieldSummary({...x,...change}));
 const trial={nominalPct:90,rank:91,factor:1,calibrated:x.intervals,additionalHits:0,originalScoreSar:20,
  calibratedScoreSar:20,scoreChangeSar:0,fullCoverageOfSample:false,guaranteed:false};
 assert.equal(fieldSummary({...x,trial,cohort}).trial,trial);
 assert.throws(()=>fieldSummary({...x,trial:{...trial,calibratedScoreSar:10,scoreChangeSar:-10}}));
 console.log('Cohort binding shape, direction, median, count type and unchanged interval score verified.');
}
