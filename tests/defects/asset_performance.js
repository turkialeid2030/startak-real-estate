'use strict';
const assert=require('node:assert/strict');
const {assetFixture}=require('../fixtures/synthetic-asset-performance');
const {reviewAsset}=require('../../src/income/asset-performance');
const fixture=assetFixture();
function run(edit=()=>{}){
 const {out,raw,rows}=structuredClone(fixture);
 edit(raw,raw.strategy,out,rows);
 return reviewAsset(out,rows,raw);
}
const r=run();
assert.deepEqual(r.blockers,[]);
assert.equal(r.actual.noi,79500000);
assert.equal(r.cash,99000000);assert.equal(r.receiptsGap,3000000);
assert.equal(r.rentGap,-4000000);assert.equal(r.expenseGap,1499999);
assert.equal(r.comparisons.budget.variance,-10500000);
assert.equal(r.comparisons.budget.occupancy,-5000000);
assert.equal(r.comparisons.budget.mix,-4000000);
assert.equal(r.comparisons.budget.maintenance,1000000);
assert.equal(r.comparisons.budget.other,500000);
assert.equal(r.comparisons.study.variance,-14500000);
for(const c of Object.values(r.comparisons)){
 assert.equal(c.variance,c.occupancy+c.mix-c.maintenance-c.other);
 assert.equal(c.engine,'REAL_ESTATE_EFFICIENCY_V1');
}
assert.ok(r.warnings.some(w=>w.code==='RECONCILE'));
assert.ok(r.warnings.some(w=>w.code==='ARREARS'));
assert.equal(r.opportunity.vacantPotential,20000000);
assert.equal(r.opportunity.renewals[0].gap,-20000000);
assert.ok(!r.opportunity.adopted&&!r.valuationChanged&&!r.spendingAuthorized&&!r.transactionAuthorized);
const opts=r.strategies.options;
assert.equal(opts.length,7);
const [sell,hold,refi,renovate]=opts;
assert.equal(sell.pv,397000000);assert.equal(sell.settlement,303000000);
assert.equal(hold.pv,426406392);assert.equal(hold.deltaSell,29406392);
assert.equal(refi.deltaHold,3509450);assert.equal(refi.initial,6100000);
assert.equal(renovate.dcfChange,165619158);
assert.equal(renovate.deltaHold,146290689);
for(const project of opts.slice(3)){
 assert.equal(project.incomeEffect+project.capEffect,project.grossExitChange);
 assert.equal(project.schedule[0].cash,project.schedule[0].revenue-project.schedule[0].downtime-
  project.schedule[0].operating-project.schedule[0].reserve-project.schedule[0].capex-project.schedule[0].payment);
}
assert.deepEqual(run(x=>{x.actual.revenue='٩٦٠٠٠٠٫٠٠';x.strategy.rate='٥٫٥';}),r);
const noPlan=run(x=>x.budget.date='2025-11-02');
assert.deepEqual(noPlan.blockers,['budget']);assert.deepEqual(noPlan.comparisons.study,r.comparisons.study);
assert.deepEqual(noPlan.strategies,r.strategies);
assert.equal(run(x=>x.study.occupancy='0').comparisons.study.mix,null);
assert.equal(run(x=>x.actual.maintenance='200000').status,'HOLD');
assert.equal(run(x=>x.actual.date='2026-10-30').status,'HOLD');
assert.equal(run(x=>x.actual.occupancy='100.01').status,'HOLD');
assert.equal(run(x=>x.actual.revenue='100.001').status,'HOLD');
assert.deepEqual(run(x=>x.study.ref=' plan ').blockers,['study']);
const noForecast=run((x,s,out)=>{out.forecast=null;out.cash=null;});
assert.equal(noForecast.cash,null);assert.equal(noForecast.strategies,undefined);
assert.equal(noForecast.comparisons.budget.variance,-10500000);
const debtFree=run((x,s)=>s.balance='0').strategies;
assert.equal(debtFree.options[0].pv,700000000);
assert.equal(debtFree.options[1].settlement,0);
assert.deepEqual(debtFree.held,[{code:'REFI',field:'balance'}]);
const noSale=run((x,s)=>s.sale.net='').strategies;
assert.equal(noSale.options[0].code,'HOLD');assert.equal(noSale.options[0].deltaSell,null);
for(const change of [s=>s.REHAB.rights='',s=>s.REHAB.cap='0',s=>s.REHAB.years.pop(),
 s=>s.REHAB.years[0].downtime='5000000',s=>s.REHAB.ref=s.RENOVATE.ref,
 s=>s.REHAB.upfront='0',s=>s.REHAB.terminal='-500']){
 const v=run((x,s)=>change(s)).strategies;
 assert.deepEqual(v.options,opts.filter(o=>o.code!=='REHAB'));assert.equal(v.held[0].code,'REHAB');
}
const distress=run((x,s)=>s.RENOVATE.years[1].capex='3000000').strategies.options[3];
assert.deepEqual(distress.deficits,['2028-10-31']);assert.ok(distress.incrementalXirr<0);
const mixed=run((x,s)=>{s.RENOVATE.years[0].downtime='0';s.RENOVATE.years[1].capex='3000000';}).strategies.options[3];
assert.equal(mixed.incrementalXirr,null);assert.ok(mixed.irrHolds.includes('MULTIPLE_IRR_AMBIGUITY'));
assert.equal(run((x,s)=>s.months='361').strategies.status,'HOLD');
assert.equal(run((x,s)=>s.months='6').strategies.options[1].settlement,0);
console.log('Asset performance period, variance, opportunity, alternative isolation and owner cash flow checks passed');
