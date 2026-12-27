'use strict';
const assert=require('node:assert/strict');
const {backtest,fit,predict}=require('../../src/market/avm-research');
const {researchPanel}=require('../../src/ai/avm-model-research');
const {specialists,candidatesFor}=require('../../src/ai/specialists');
const {spatialLandReview}=require('../../src/market/spatial-land-review');
const {sample}=require('./spatial_land_review');
const r=sample({asOf:'2026-01-01'});
assert.equal(spatialLandReview(r).avm,null);
r.sales.push({...r.sales[0],location:'24.72,46.7',sourceRecordId:'fifth',price:900000});
const a=spatialLandReview(r);
assert.equal(a.avm.totals.baseline,a.total);
assert.equal(a.avm.disagreement,true);
const rates=fit([1,2,3,4,100].map(unit=>({unit,age:5})));
assert.equal(rates.trimmed,3);
assert.throws(()=>predict({...rates,ensemble:99},20));
assert.throws(()=>fit([]));
const base={area:500,price:100000,propertyCount:'1',region:'region',city:'city',district:'district',classification:'c'};
const rows=Array.from({length:6},(_,i)=>({...base,reference:String(i),
 date:i<3?'2025-08-01':i<5?'2025-10-10':'2026-02-08',quarter:i<3?'2025-Q3':i<5?'2025-Q4':'2026-Q1'}));
const b=backtest(rows);
assert.equal(b.scored,1);
assert.equal(b.metrics.ensemble.medianApePct,0);
const test=p=>backtest([...rows.slice(0,-1),{...rows[5],...p}]);
assert.equal(test({price:125000}).metrics.ensemble.within20Pct,100);
assert.equal(test({price:125001}).metrics.ensemble.within20Pct,0);
assert.equal(test({district:'elsewhere'}).scored,0);
assert.equal(test({area:1500}).scored,0);
assert.throws(()=>test({date:'2025-10-01'}));
assert.throws(()=>test({reference:'0'}));
assert.throws(()=>backtest(rows.slice(1,4)));
assert.equal(researchPanel({}).routes.filter(r=>r.status==='MISSING_EVIDENCE').length,16);
const options={},models=new Set();
const cases=['SUPPORTED','CONTRADICTED','ABSTAIN'].map(expected=>({id:expected,expected}));
for(const {id,task} of specialists){
 const runs=candidatesFor(id).map(m=>({modelId:m.id,task,referenceId:'synthetic-only',latencyMs:3,
  dataClass:'PUBLIC_SYNTHETIC',cases,outputs:cases.map(c=>({id:c.id,answer:c.expected,costMicros:1,confidence:1}))}));
 runs.forEach(r=>models.add(r.modelId));
 options[task]={runs,minimumAccuracy:1,maximumBrier:0,maxCostMicros:6,maxLatencyMs:3};
}
assert.equal(models.size,12);
const panel=researchPanel(options);
assert.equal(panel.routes.filter(r=>r.status==='OFFLINE_PAIR_ONLY').length,16);
assert.equal(panel.productionAuthorized,false);
options[specialists[0].task].runs[0].dataClass='INTERNAL_CONFIDENTIAL';
assert.throws(()=>researchPanel(options));
console.log('Synthetic AVM, arithmetic checks, temporal split and offline routing passed');

// Only training observations may trigger a parcel exclusion.
const review=input=>backtest(input,'2026-Q1',{reviewParcels:true}).parcelSensitivity;
assert.equal(review(rows).status,'NO_PARCEL_COVERAGE');
const sales=rows.map((r,i)=>({...r,planNumber:'01',parcelNumber:i===1?'٠٧':i===0?'07':String(i)}));
sales[1].price=200000;
const thin=review(sales);
assert.equal(thin.sameDayPrice.lost,1);
assert.equal(thin.either.paired,null);
assert.equal(thin.area.removed,0);
assert.equal(review(sales.map((r,i)=>i===1?{...r,parcelNumber:'7'}:r)).either.removed,0);
const expanded=[...sales,...[6,7].map(i=>({...sales[3],reference:String(i),parcelNumber:String(i)}))];
const compared=review(expanded);
assert.equal(compared.either.removed,2);
assert.equal(compared.either.paired.before.count,1);
assert.equal(compared.either.paired.after.count,1);
assert.equal(compared.either.lost,0);
assert.equal(review(expanded.map((r,i)=>i===5?{...r,parcelNumber:'07',area:501}:r)).area.removed,0);
const overlap=review(expanded.map((r,i)=>i===1?{...r,area:501}:r));
assert.equal(overlap.area.flaggedKeys,1);
assert.equal(overlap.either.removed,2);
assert.equal(overlap.either.better+overlap.either.worse+overlap.either.unchangedAffected,1);

// Five months fit, one month calibrates. A later sale cannot alter earlier weights.
const labRows=Array.from({length:36},(_,i)=>({...base,reference:'lab'+i,
 date:i<5?'2025-08-01':i<35?'2025-12-01':'2026-01-01',
 quarter:i<5?'2025-Q3':i<35?'2025-Q4':'2026-Q1',price:i<5?100000:120000}));
const lab=input=>backtest(input).accuracyLab;
const first=lab(labRows);
assert.equal(first.frozenInterval.count,1);
assert.equal(first.frozenInterval.hits,1);
assert.equal(first.challenger.medianApePct,0);
assert.equal(first.frozenInterval.pointMetrics.maeSar,20000);
assert.equal(first.markets.length,0);
assert.equal(first.better+first.worse+first.unchanged,first.scored);
assert.deepEqual(lab(labRows.slice().reverse()),first);
assert.equal(lab(labRows.slice(1)).frozenInterval.count,0);
assert.equal(lab(labRows.filter((_,i)=>i!==6)).frozenInterval.coveragePct,null);
const miss=lab(labRows.map((r,i)=>i===35?{...r,price:130000}:r));
assert.equal(miss.frozenInterval.hits,0);
assert.equal(miss.frozenInterval.meanWidthPct,first.frozenInterval.meanWidthPct);
assert.equal(miss.productionAuthorized,false);
assert.equal(lab(labRows.map((r,i)=>i===35?{...r,city:'unseen'}:r)).challenger,null);

// The latest two training sales dominate by recency but not by count.
// A distinct month of earlier validation evidence can change the method.
const switchRows=labRows.map((r,i)=>({...r,
 date:i===3||i===4?'2025-11-30':r.date,quarter:i===3||i===4?'2025-Q4':r.quarter,
 price:i===3||i===4?200000:i>=5&&i<35?100000+i:100000}));
const switched=lab(switchRows);
assert.equal(switched.selection.usage.regression,1);
assert.deepEqual(lab(switchRows.map((r,i)=>i===35?{...r,price:900000}:r)).selection.usage,switched.selection.usage);
assert.equal(lab(switchRows.filter((_,i)=>i!==8)).selection.usage.weighted,1);
assert.equal(lab(switchRows.map((r,i)=>i===8?{...r,price:100009}:r)).selection.usage.weighted,1);
assert.equal(lab(switchRows.map((r,i)=>i===8?{...r,city:'other'}:r)).selection.usage.weighted,1);
assert.deepEqual(switched.frozenInterval,lab(switchRows.slice().reverse()).frozenInterval);

{
 const {monitorMarkets}=require('../../src/market/avm-monitor');
 const stats={count:31,medianApePct:8,mapePct:15,within10Pct:60};
 const segment={targets:40,baseline:stats,selected:{...stats,mapePct:14,within10Pct:59}};
 const input={scored:35,markets:[segment]};
 const review=monitorMarkets(input,50);
 assert.equal(review.unrepresented,4);
 assert.equal(review.coveragePct,70);
 assert.deepEqual(review.flagged[0].issues,['within10Pct']);
 assert.equal(review.flagged[0].meanChange,-1);
 assert.equal(review.productionAuthorized,false);
 assert.equal(monitorMarkets({scored:0,markets:[]},0).coveragePct,null);
 assert.throws(()=>monitorMarkets(input,40),/SEGMENT_TOTAL/);
 assert.throws(()=>monitorMarkets({...input,markets:[{...segment,selected:{...stats,count:32}}]},50),/PAIR/);
}

{
 const {exactDays}=require('../../src/market/avm-exact-days');
 const points=Array.from({length:31},(_,i)=>({area:400,age:i+1,unit:100+i}));
 const batch=Array.from({length:70},()=>({area:400,age:31,unit:9000}));
 const model=exactDays([...points,...batch].reverse());
 assert.deepEqual(model(400),{estimate:45800,days:30,nearestAge:1,oldestAge:30,sales:30});
 assert.equal(model(399),null);
 assert.equal(exactDays([...points.slice(0,8),...batch])(400),null);
 assert.equal(exactDays([...points.slice(0,10),...batch])(400).estimate,42000);
 assert.throws(()=>exactDays([{age:0,area:10,unit:5}]),/EARLIER/);
 const prior=Array.from({length:12},(_,i)=>({...rows[i%5],reference:'earlier-'+i,
  date:i<3?'2025-08-0'+(1+i):'2025-12-'+String(i+1).padStart(2,'0'),quarter:i<3?'2025-Q3':'2025-Q4'}));
 const review=lab([...prior,rows[5],{...rows[5],reference:'other',area:499}]).exactDayReview;
 assert.deepEqual([review.count,review.fallback,review.hybrid.count,review.priorMatched.count],[1,1,2,1]);
 assert.equal(review.matched.within10Count,1);
 assert.equal(review.finalValue,null);
}
