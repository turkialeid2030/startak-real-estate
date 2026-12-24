'use strict';
const assert=require('node:assert/strict');
const {backtest}=require('../../src/market/avm-research');
const {parseQuarter}=require('../../src/market/saudi-open-data-research');
const base={area:300,price:300000,region:'r',city:'c',district:'d',classification:'residential',
 propertyCount:'1',propertyType:'land'};
function batch(date,count,price){
 return Array.from({length:count},(_,i)=>({...base,date,price,reference:date+'-'+i,
  quarter:date.slice(0,4)+'-Q'+Math.ceil(Number(date.slice(5,7))/3)}));
}
const train=batch('2025-07-02',10,300000);
for(const row of train.slice(5)){row.price=600000;row.area=400;}
const adjust=batch('2025-11-02',30,330000);
const calibrate=batch('2025-12-02',30,363000);
const test=batch('2026-01-01',31,330000);
const rows=[...train,...adjust,...calibrate,...test];
const run=r=>backtest(r).treeReview;
const report=run(rows);
// Aligned date and area partitions give equal gains. Area takes priority even
// when the later date would send a small test parcel to the high-price leaf.
const tied=train.map((row,i)=>({...row,date:i<5?"2025-07-02":"2025-08-02"}));
assert.equal(run([...tied,...adjust,...calibrate,...test]).tree.maeSar,30000);
assert.deepEqual(report.counts,[10,30,30,31]);
assert.equal(report.tree.maeSar,30000);
assert.equal(report.adjusted.maeSar,0);
assert.equal(report.coveragePct,100);
assert.equal(report.productionAuthorized,false);
assert.equal(report.segments.length,4);
assert.deepEqual(run(rows.slice().reverse()),report);
const changed=run([...train,...adjust,...calibrate,...test.map(r=>({...r,price:500000}))]);
assert.equal(changed.coveragePct,0);
assert.equal(changed.medianWidthPct,report.medianWidthPct);
assert.equal(changed.adjusted.maeSar,170000);
assert.equal(run([...train,...adjust,...calibrate.slice(1),...test]).intervals,0);
assert.equal(run([...train,...adjust.slice(1),...calibrate,...test]).adjusted.maeSar,30000);
for(const key of ['city','district','propertyType','classification','region']){
 const excluded=run([...train,...adjust,...calibrate,...test.map(r=>({...r,[key]:'other'}))]);
 assert.equal(excluded.count,0);assert.equal(excluded.abstained,31);
}
assert.equal(run([...train,...adjust,...calibrate,...test.slice(2)]).segments.length,0);
const csv='رقم مرجعي,المنطقة,المدينة,الحي,التاريخ,تصنيف العقار,نوع العقار,عدد العقارات,السعر بالريال السعودي,المساحة\n1,r,c,d,2/20/2023,residential,land,1,300000,300';
const parsed=parseQuarter(csv,{quarter:'2023-Q1'});
assert.equal(parsed.records[0].date,'2023-02-20');
assert.throws(()=>parseQuarter(csv.replace('2/20','4/20'),{quarter:'2023-Q1'}));
assert.equal(report.intervalTarget,'adjusted');
assert.equal(report.selectionGroups,1);
assert.equal(report.selected.count,31);
assert.equal(run([...train,...adjust,...calibrate.slice(2),...test]).selected.maeSar,report.baseline.maeSar);
assert.equal(require('../../src/market/saudi-open-data-research').isoDate('2026-01-02xyz'),null);
// The later two pre-test months enter the six-month benchmark only.
assert.equal(report.sixMonth.maeSar,16500);
assert.equal(report.fineAreaCount,31);
assert.equal(changed.areaPeer.biasSar-report.areaPeer.biasSar,-170000);
const sparse=run([...train,...adjust,...calibrate,...test.map(r=>({...r,area:350}))]);
assert.equal(sparse.fineAreaCount,0);
assert.deepEqual(sparse.areaPeer,sparse.sixMonth);
// Identical date, price and area do not establish parcel identity. Keep all
// test sales, and fall back when fewer than five training patterns remain.
assert.equal(report.repeatedTrainingRows,66);
assert.equal(report.patternFallback,31);
assert.deepEqual(report.patternMedian,report.sixMonth);
const diverse=train.map((r,i)=>({...r,price:300000+1000*i}));
const distinct=run([...diverse,...adjust,...calibrate,...test]);
assert.equal(distinct.patternFallback,0);
assert.equal(distinct.patternMedian.count,31);
assert.equal(distinct.repeatedTrainingRows,58);
assert.equal(distinct.patternMedian.maeSar,29500);
// Repetition alone cannot satisfy the five-pattern narrow-band threshold.
assert.equal(report.areaPatternCount,0);
assert.deepEqual(report.areaPattern,report.sixMonth);
assert.equal(distinct.areaPatternCount,31);
assert.equal(distinct.areaPattern.maeSar,27000);
const broader=run([...diverse,...adjust,...calibrate,...test.map(r=>({...r,area:350}))]);
assert.equal(broader.areaPatternCount,0);
assert.deepEqual(broader.areaPattern,broader.patternMedian);
const shifted=run([...diverse,...adjust,...calibrate,...test.map(r=>({...r,price:500000}))]);
assert.equal(shifted.areaPattern.biasSar-distinct.areaPattern.biasSar,-170000);
assert.deepEqual(run([...diverse,...adjust,...calibrate,...test].reverse()),distinct);
console.log('Tree time split, calibration and repeat-pattern sensitivity verified');
