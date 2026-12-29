'use strict';
// Schema and tamper tests only. No files, observed transactions or valuation benchmark.
const assert=require('node:assert/strict');
const {freezeCohort,reviewCohort}=require('../../src/market/frozen-cohort-review');
const slots=Array.from({length:100},(_,i)=>i);
const x={revision:'a'.repeat(40),trainingRefs:['training'],closedRefs:slots.map(i=>'excluded'+i),
 rows:slots.map(i=>({propertyRef:'slot'+i,transactionRef:'tx'+i,assetType:'type',rightType:'right',
 city:'city',district:'district',predictedAsOf:'2025-03-01',lastEvidenceDate:'2025-01-31',
 predictedValueSar:null,abstention:'INSUFFICIENT'}))};
const digest=freezeCohort(x);
const edit=v=>({...x,rows:[{...x.rows[0],...v},...x.rows.slice(1)]});
for(const patch of [{executedPriceSar:1},{district:'another'},{propertyRef:'slot١'},{transactionRef:'TX１'},
 {propertyRef:'EXCLUDED٠'},{propertyRef:'training'},{lastEvidenceDate:'2025-03-01'},{abstention:null}])
 assert.throws(()=>freezeCohort(edit(patch)),/COHORT/);
assert.throws(()=>reviewCohort(edit({abstention:'CONFLICT'}),digest,[]),/COHORT/);
assert.notEqual(freezeCohort(edit({abstention:'CONFLICT'})),digest);
assert.throws(()=>reviewCohort(x,digest,[]),/COHORT/);
console.log('Empty-slot contract and invalidation only. No sample scored.');
for(const patch of [{transactionRef:'training'},{transactionRef:'excluded９９'},
 {transactionRef:'tx\u200b1'},{transactionRef:'slot1'},{propertyRef:'tx2'}])
 assert.throws(()=>freezeCohort(edit(patch)),/COHORT/);
const extended={...x,closedRefs:[...x.closedRefs,'prior_cohort']};
assert.notEqual(freezeCohort(extended),digest);
assert.throws(()=>freezeCohort({...extended,rows:edit({transactionRef:'PRIOR_COHORT'}).rows}),/COHORT/);
// Isolated label and threshold boundary checks. No unblinding or cohort scoring.
const {outcomeMatches,researchTargets}=require('../../src/market/frozen-cohort-review');
const one=x.rows[0],label={...one,executionDate:'2025-03-02',propertyCount:1,executedPriceSar:1,
 armLengthConfirmed:true,executedTransactionConfirmed:true,independentlyVerified:true,reuseRightsVerified:true};
assert(outcomeMatches(one,label));
for(const change of [{armLengthConfirmed:false},{propertyCount:2},{rightType:'other'},{district:'another'},
 {executionDate:one.predictedAsOf},{reuseRightsVerified:false}])assert(!outcomeMatches(one,{...label,...change}));
assert.equal(researchTargets(null,0),null);
const bounds={count:90,mapePct:10,medianApePct:7,within10Count:72};
assert(Object.values(researchTargets(bounds,81)).every(Boolean));
assert(!researchTargets({...bounds,count:89},81).coverage);
assert(!researchTargets(bounds,80).within20);
// Isolated arithmetic and seal tests only. No market outcome batch.
const {wilson95,intervalSummary}=require('../../src/market/field-intervals');
const band={lowerSar:80,upperSar:120};
assert.notEqual(freezeCohort(edit(band)),digest);
assert.notEqual(freezeCohort(edit(band)),freezeCohort(edit({...band,upperSar:121})));
for(const change of [{lowerSar:80},{upperSar:90},{...band,lowerSar:121},{...band,upperSar:120.001},
 {...band,abstention:'DISPERSION'},{...band,predictedValueSar:121,abstention:null}])
 assert.throws(()=>freezeCohort(edit(change)),/COHORT/);
assert(freezeCohort(edit({...band,predictedValueSar:80,abstention:null})));
assert.equal(intervalSummary([],100).hitPct,null);
assert.equal(wilson95(0,0),null);
assert.throws(()=>wilson95(2,1));
assert.equal(wilson95(0,10).lowPct,0);
assert.equal(wilson95(10,10).highPct,100);
const stats=intervalSummary([79,80,120,121].map(actual=>({low:80,high:120,actual})),5);
assert.deepEqual([stats.below,stats.above,stats.hits,stats.missing,stats.hitPct,stats.availabilityPct],[1,1,2,1,50,80]);
assert(Math.abs(stats.hitWilson95.lowPct-15.0039)<.001);
assert(Math.abs(stats.hitWilson95.highPct-84.9961)<.001);
assert.equal(intervalSummary([{low:80,high:120,actual:100}],1).meanWidthPctOfActual,40);
console.log('Frozen bounds, missingness, inclusive endpoints and Wilson limits verified.');
for(const patch of [{outcomes:[]},{trainingRefs:['TRAINING','training']},{trainingRefs:['EXCLUDED٠']}])
 assert.throws(()=>freezeCohort({...x,...patch}),/COHORT/);
const unread={...x};
Object.defineProperty(unread,'rows',{get(){throw Error('Accessed before validation');}});
assert.throws(()=>freezeCohort(unread),/COHORT/);

// Pure in-memory arithmetic fixtures, not transaction evidence. No custody files.
const {prepareRangeTrial,reviewRangeTrial}=require('../../src/market/frozen-cohort-review');
const prior={...x,rows:x.rows.map(r=>({...r,...band}))};
const later={...x,rows:x.rows.map((r,i)=>({...r,propertyRef:'new'+i,transactionRef:'next'+i,
 predictedAsOf:'2025-05-01',...(i?band:{})}))};
const labelsFor=(set,date)=>set.rows.map((r,i)=>({...label,propertyRef:r.propertyRef,
 transactionRef:r.transactionRef,executionDate:date,executedPriceSar:i<90?100:150}));
const earlier=labelsFor(prior,'2025-04-30'),w=freezeCohort(prior);
const trial=prepareRangeTrial(prior,w,earlier,later);
assert.equal(trial.rank,91);
assert.equal(trial.factor,1.25);
assert.equal(trial.adjusted.rows[1].lowerSar,64);
assert.equal(trial.adjusted.rows[1].upperSar,150);
assert(!('lowerSar' in trial.adjusted.rows[0]));
const outcome=labelsFor(later,'2025-06-01').reverse();
const comparison=reviewRangeTrial(prior,w,earlier,later,trial.digest,outcome);
assert.equal(comparison.trial.additionalHits,10);
assert.equal(comparison.trial.fullCoverageOfSample,false);
assert.equal(comparison.trial.calibratedScoreSar,86);
assert.equal(comparison.trial.originalScoreSar,40+6000/99);
assert.equal(comparison.metrics,null);
assert.equal(comparison.publishableAccuracyClaim,false);
for(const patch of [{transactionRef:'SLOT٠'},{propertyRef:'ＴＸ１'}])
 assert.throws(()=>prepareRangeTrial(prior,w,earlier,{...later,rows:[{...later.rows[0],...patch},...later.rows.slice(1)]}),/COHORT/);
for(const patch of [{executionDate:'2025-05-01'},{reuseRightsVerified:false},{executedPriceSar:101}])
 assert.throws(()=>reviewRangeTrial(prior,w,[{...earlier[0],...patch},...earlier.slice(1)],later,trial.digest,outcome),/COHORT/);
assert.throws(()=>prepareRangeTrial(prior,w,earlier,{...later,revision:'b'.repeat(40)}),/COHORT/);
assert.throws(()=>prepareRangeTrial(prior,w,earlier,{...later,trainingRefs:['other']}),/COHORT/);
assert.throws(()=>reviewRangeTrial(prior,w,earlier,later,w,outcome),/COHORT/);
console.log('Synthetic arithmetic only. Paired range score, order statistic, missingness, time and separation controls verified.');
