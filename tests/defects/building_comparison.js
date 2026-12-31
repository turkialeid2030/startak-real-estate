'use strict';
const assert=require('node:assert/strict');
const {reviewBuilding,buildingCandidates}=require('../../src/market/building-comparison');
const {selectedSales}=require('../../src/market/instant-market-study');
const subject={assetType:'RESIDENTIAL_VILLA',builtArea:500,landArea:500,
 location:'24.7,46.7',city:'city',district:'district'};
const date='2026-06-01';
const sales=Array.from({length:6},(_,i)=>({...subject,price:(i+1)*500000,location:'24.70'+i+',46.7',
 status:'EXECUTED',sourceRecordId:'id'+i,sourceUrl:'https://example.org/sales',date:'2026-05-01'}));
const profile={built:'٢٠٢٠',use:'R1',streetWidth:20,frontage:15,reference:'ref-101'};
const profiles={subject:profile,...sales.map((_,i)=>({...profile,reference:'sale-'+i}))};
const run=extra=>reviewBuilding({subject,sales,date,profiles,...extra});
const result=run({});
assert.equal(result.matched,6);
assert.equal(result.transactionAuthorized,false);
assert.equal(result.bands[0].medianSarPerSqm,3500);
assert.deepEqual(result.bands[0].sensitivity,{low:3000,high:4000});
for(const [k,patch] of Object.entries({age:{built:2014},street:{streetWidth:25},
 frontage:{frontage:11},use:{use:'B'},missing:{built:2027}})){
 const changed=run({profiles:{...profiles,0:{...profile,...patch}}});
 assert.equal(changed.rejected[k],1);
 assert.equal(changed.bands[2].medianSarPerSqm,4000);
 assert.equal(changed.bands[2].sensitivity,null);
}
assert.equal(run({profiles:{...profiles,0:{...profile,built:2015,streetWidth:24,frontage:12}}}).matched,6);
assert.equal(run({profiles:{subject:profile}}).hold,'SAMPLE');
assert.equal(run({profiles:{}}).hold,'SUBJECT');
assert.equal(run({date:null}).hold,'SCOPE');
assert.equal(run({subject:{...subject,assetType:'HOTEL'}}).hold,'SCOPE');
assert.equal(run({sales:[...sales,{...sales[0],price:400}]}).hold,'SOURCE');
assert.equal(run({sales:[...sales,{...sales[0],sourceRecordId:'other'}]}).hold,'COLLISION');
const past=run({sales:sales.map((s,i)=>i?s:{...s,date:'2025-06-01'}),
 profiles:{...profiles,0:{...profile,built:2014}}});
assert.equal(past.matched,6); // 11 years at sale, not 12 at the valuation date.
assert.equal(past.bands[0].count,5);
assert.equal(past.bands[2].count,6);
const pick=patch=>selectedSales({subject,sales:[{...sales[0],...patch}],asOf:new Date(date+'T18:00:00Z')}).eligibleSales.length;
assert.equal(pick({location:'bad'}),0);
assert.equal(pick({location:''}),1);
assert.equal(pick({date:'2025-06-01'}),1);
assert.equal(pick({date:'2025-05-31'}),0);
assert.equal(buildingCandidates(subject,sales.map(r=>({...r,location:''})),date).points.length,0);
assert.equal(run({sales:sales.slice(0,4)}).bands[2].medianSarPerSqm,null);
console.log('Building comparison age, scope, size, source, distance and disclosure checks passed');
