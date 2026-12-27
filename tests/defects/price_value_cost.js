'use strict';
// Controlled arithmetic examples only. No accuracy cohort is loaded.
const assert=require('node:assert/strict');
const {marketReview}=require('../../src/lifecycle/price-value-cost');
const {compare}=require('../../src/lifecycle/academy');
const asOf='2025-03-01';
const item=(kind,amount)=>({source:kind,amount,date:asOf,kind});
const sales=[9,10,11,12,13].map((v,i)=>({
 kind:'sale',date:'2025-02-28',area:100,amount:100*v,propertyRef:'asset-'+i,source:'transfer-'+i,matched:true
}));
const market={price:item('sale',19000000),value:{...item('market',18000000),checkRef:'cell-2',readback:18000000},cost:item('construction',15000000),
 location:'district',right:'freehold',safety:0,sales};
const x={asOf,propertyRef:'case01',kind:'land',use:'storage',source:'file',sourceDate:'2025-01-01',
 area:100,scenarioSource:'study',discount:12,first:1150,second:1050,limit:1100,market};
const review=patch=>marketReview({...x,market:{...market,...patch}});
const r=review({});
assert.deepEqual(r.issues,[]);
assert.deepEqual([r.priceGap,r.valueCost,r.priceCost],[1e6,3e6,4e6]);
assert.equal(r.premiumPct,100/18);
assert.deepEqual([r.count,r.low,r.high,r.indication],[5,10,12,1100]);
assert.equal(review({price:{...market.price,source:'Market'}}).priceGap,null);
assert.equal(review({price:{...market.price,date:'2025-02-29'}}).valueCost,3e6);
assert.equal(review({cost:item('rent',55)}).cost,null);
assert.equal(review({value:item('offer',22)}).value,null);
assert.equal(review({right:''}).price,null);
assert.equal(review({sales:sales.slice(0,4)}).indication,null);
const wide=review({sales:sales.map((s,i)=>i<3?s:{...s,amount:2000})});
assert.equal(wide.spread,2);
assert.equal(wide.indication,null);
const extra=patch=>review({sales:[...sales,{...sales[0],source:'another',propertyRef:'more',...patch}]});
for(const [patch,reason] of [[{kind:'offer'},'notSale'],[{date:asOf},'date'],[{date:'2023-01-01'},'date'],
 [{date:'2025-03-02'},'date'],[{area:126},'match'],[{matched:false},'match'],[{amount:null},'missing'],
 [{propertyRef:'CASE٠١'},'self'],[{source:'sale'},'self'],[{source:'TRANSFER-١'},'duplicate'],
 [{propertyRef:'Asset-۲'},'duplicate']])assert.equal(extra(patch).checks.at(-1),reason);
assert.equal(extra({area:75}).count,6);
assert.equal(extra({area:125}).count,6);
const p={name:'plan1',basis:'training',method:'lease',capacity:10,rate:5,occupancy:80,months:12,
 delay:0,works:10,reserve:5,expenses:20,exit:140000};
const plans=[p,{...p,name:'plan2',method:'pallet'},...['3','4','5'].map(n=>({...p,name:'plan'+n,method:'sale'}))];
const result=compare(x,plans);
assert.equal(result.flatMap(o=>o.results).length,10);
const [a,b]=result[0].results;
assert.equal(a.decision.total,115015);
assert.equal(a.decision.safeUnit,a.target);
assert.equal(a.decision.pallet,null);
assert.equal(result[1].results[0].decision.pallet,11501.5);
assert.equal(a.decision.holds.includes('owner'),true);
assert.equal(b.decision.holds.includes('owner'),false);
assert.ok(Math.abs(b.npv-a.npv-100*x.area)<.01);
assert.equal(a.decision.budget,b.decision.budget);
assert.equal(a.decision.finalValue,null);
assert.equal(a.decision.transactionAuthorized,false);
assert.equal(compare({...x,market:{}},[p])[0].results[0].npv,a.npv);
assert.ok(compare({...x,market:{...market,safety:10}},[p])[0].results[0].decision.safeUnit<a.target);
assert.equal(compare(x,[{...p,conflict:true},plans[1]])[1].results.length,2);
console.log('PVC arithmetic, exclusions, dispersion, 5 x 2 scenarios, unit separation and holds OK');
const {scenario}=require('../../src/lifecycle/academy');
const exit=a.decision.exitBreakEven;
assert.ok(scenario(x,{...p,exit},x.first).npv>=0);
assert.ok(scenario(x,{...p,exit:exit-.01},x.first).npv<0);
console.log('Minimum net exit verified to one halala');

// Independent reading, discrepant rates and timing of renewal.
const {screenUses}=require('../../src/lifecycle/use-screen');
const checked={...market.value,dcf:true,discount:10,discountCheck:10,cap:8,capCheck:8};
const lease={...p,remaining:6,renewRate:10,renewRef:'renewal',legalRef:'legal',physicalRef:'physical'};
const screen=(value,plan=lease)=>screenUses({...x,discount:0,market:{...market,value}},[plan]);
for(const [patch,reason] of [
 [{readback:null},'reading'],[{checkRef:' MARKET '},'reading'],[{readback:17999999.99},'amountConflict'],
 [{discountCheck:10.25},'discountConflict'],[{capCheck:8.25},'capConflict'],[{capCheck:null},'rateMissing']
]){
 const v={...checked,...patch};
 assert(review({value:v}).audit.issues.includes(reason));
 assert(screen(v).cases.every(c=>c.alternatives[0].holds.includes('valuation')));
}
const audited=screen(checked);
const flat=audited.rows[0].results[0],risk=flat.decision.risk;
assert.deepEqual(audited.cases[0].alternatives[0].holds,[]);
assert.equal(risk.renewal,flat.npv+20);
assert.equal(risk.combined,flat.npv+20-14000);
assert.equal(risk.noExit,flat.npv-140000);
assert.equal(risk.exitPV,140000);
assert.equal(screen(checked,{...lease,remaining:12}).rows[0].results[0].decision.risk.renewal,undefined);
const delayed=screen(checked,{...lease,delay:9}).rows[0].results[0];
assert.equal(Math.round((delayed.decision.risk.renewal-delayed.npv)*100),999);
assert(screen(checked,{...lease,renewRef:''}).cases[0].alternatives[0].holds.includes('renewal'));
assert.equal(flat.decision.transactionAuthorized,false);
