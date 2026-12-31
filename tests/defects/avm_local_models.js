'use strict';
const assert=require('node:assert/strict');
const {localFit}=require('../../src/market/avm-local-models');
const {spatialLandReview}=require('../../src/market/spatial-land-review');
const {sample}=require('./spatial_land_review');
const {backtest}=require('../../src/market/avm-research');
const {parseQuarter}=require('../../src/market/saudi-open-data-research');
const r=sample({asOf:'2026-01-01'});
r.sales.push({...r.sales[0],location:'24.72,46.7',sourceRecordId:'fifth',price:250000});
const profile={streetWidth:30,frontage:20,sides:2,zoning:'R'};
const details={subject:profile,sales:r.sales.map(()=>profile)};
const result=spatialLandReview({...r,details});
assert.equal(result.parcel.matched,5);
assert.equal(result.parcel.weightedTotal,150000);
assert.equal(result.parcel.areaModels.neighbors,150000);
assert.equal(result.parcel.transactionAuthorized,false);
for(const patch of [{zoning:'C'},{streetWidth:0},{sides:5},{frontage:-1}]){
 const alternate=spatialLandReview({...r,details:{subject:profile,sales:[{...profile,...patch},...details.sales.slice(1)]}});
 assert.equal(alternate.parcel.weightedTotal,null);
 assert.equal(alternate.total,result.total);
}
const points=Array.from({length:11},(_,i)=>({area:200,unit:i+1}));
assert.equal(localFit(points)(200).neighbors,1200);
assert.deepEqual(localFit(points)(200),localFit([...points].reverse())(200));
assert.throws(()=>localFit(points)(0));
const base={area:500,price:100000,propertyType:'villa',propertyCount:'1',region:'r',city:'c',district:'d',classification:'s'};
const rows=Array.from({length:6},(_,i)=>({...base,reference:String(i),
 date:i<3?'2024-08-01':i<5?'2024-10-10':'2025-02-08',quarter:i<3?'2024-Q3':i<5?'2024-Q4':'2025-Q1'}));
const run=x=>backtest(x,'2025-Q1');
assert.equal(run(rows).metrics.regression.maeSar,0);
assert.equal(run(rows).metrics.neighbors.maeSar,0);
assert.equal(run([...rows.slice(0,-1),{...rows[5],propertyType:'flat'}]).scored,0);
assert.throws(()=>backtest(rows));
assert.throws(()=>parseQuarter('city,district,date,price,area\nc,d,2024/06/01,100000,200',{quarter:'2025-Q2'}),/QUARTER_MISMATCH/);
const {researchWindow}=require('../../src/market/avm-research');
assert.throws(()=>researchWindow('2025-Q2'));
assert.deepEqual(researchWindow('2024-Q1').quarters,['2023-Q3','2023-Q4','2024-Q1']);
assert.equal(researchWindow('2024-Q2').cutoff,'2024-03-31');
const changed=rows.map((r,i)=>({...r,quarter:['2023-Q2','2023-Q3','2023-Q4'][i<3?0:i<5?1:2],
 date:i<3?'2023-04-01':i<5?'2023-07-01':'2023-10-01',propertyType:i===5?'':'villa'}));
const disjoint=backtest(changed,'2023-Q4');
assert.equal(disjoint.abstained,1);
assert.equal(disjoint.typeCoverage.disjoint,true);
assert.equal(disjoint.treeReview.areaPattern,null);
console.log('Parcel, area model, use, property type and quarter isolation checks passed');

// Synthetic guard checks only. Never read or score an evaluation cohort.
{
 const subject={...profile,plan:'١٢',parcel:'001',depth:25,corner:'CORNER',condition:'VACANT',
  evidence:'doc',known:'2025-12-31',basis:'index'};
 const sales=r.sales.map((s,i)=>({...s,date:'2025-12-01',price:100000+5000*i}));
 const profiles=sales.map((_,i)=>({...subject,parcel:String(i+2),timeFactor:1.1,spaceFactor:0.9,saleKind:'INDEPENDENT'}));
 const check=(patch={},target={},rows=sales)=>{
  const parcel=spatialLandReview({...r,sales:rows,details:{review:true,subject:{...subject,...target},
   sales:[{...profiles[0],...patch},...profiles.slice(1)]}}).parcel;
  assert.equal(parcel.weightedTotal,null);
  assert.equal(parcel.review.finalValue,null);
  return parcel.review;
 };
 const ok=check();
 assert.equal(ok.matched,5);
 assert.deepEqual([ok.range.low,ok.range.high].map(Math.round),[99000,118800]);
 for(const patch of [{condition:'BUILT'},{corner:''},{evidence:''},{known:r.date},{plan:''}]){
  assert.equal(check({},patch).hold,'SUBJECT');
 }
 for(const [patch,reason] of [[{plan:'12',parcel:'۱'},'SELF'],[{parcel:'03'},'REPEAT'],[{depth:40},'FIT'],
   [{saleKind:'OTHER'},'SALE'],[{condition:'DEVELOPED'},'SALE'],[{plan:'13'},'TYPE'],[{corner:'OTHER'},'TYPE'],
   [{known:'2025-11-30'},'DATE'],[{known:r.date},'FIELDS'],[{spaceFactor:''},'BASIS'],[{basis:'other'},'BASIS']]){
  const out=check(patch);
  assert.equal(out.rows[0].reason,reason);
  assert.equal(out.range,null);
 }
 assert.equal(check({timeFactor:3}).hold,'SPREAD');
 assert.equal(check({timeFactor:2.2},{},[{...sales[0],price:50000},...sales.slice(1)]).hold,"COMPRESSION");
 assert.equal(check({basis:"none"},{basis:"none"}).range,null);
 assert.equal(check({evidence:"غير محدد"}).range,null);
 assert.equal(check({}, {},[{...sales[0],date:r.date},...sales.slice(1)]).rows[0].reason,'DATE');
 assert.equal(check({}, {},[{...sales[0],location:r.subject.location},...sales.slice(1)]).rows[0].reason,'SELF');
 assert.equal(check({}, {},[{...sales[0],date:'2025-05-01'},...sales.slice(1)]).rows[0].reason,'FIT');
}
