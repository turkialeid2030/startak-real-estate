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
