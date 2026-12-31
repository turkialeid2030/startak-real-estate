'use strict';
const assert=require('node:assert/strict');
const {multiFixture}=require('../fixtures/synthetic-multi-tenant');
const {reviewProperty}=require('../../src/income/multi-tenant-review');
const fixture=multiFixture();
function run(edit=()=>{}){
 const {rows,result,asOfDate,payload:p}=structuredClone(fixture);
 edit(p,rows,p.forecast,p.receivablesLedger.events);
 return reviewProperty(rows,result,asOfDate,JSON.stringify(p));
}
const a=run();
assert.deepEqual(a.blockers,[]);
assert.equal(a.rents,100000000);
assert.equal(a.income.before,84999999);
assert.equal(a.income.after,79999999);
assert.equal(a.netCash,78999999);
assert.equal(a.cash.overdue,1000000);
assert.equal(a.largestTenant,'A');
assert.equal(a.largestRent,70000000);
assert.equal(a.vacancyArea,200);
assert.deepEqual(a.costs.slots.map(x=>x.operating),[9000001,1000000,3000000,2000000]);
assert.equal(a.costs.slots.at(-1).reserve,1000000);
for(const x of a.costs.trace)assert.equal(x.parts.reduce((n,v)=>n+v,0),x.amountMinor);
const reverse=run((p,r)=>{p.leases.reverse();r.reverse();p.costs.reverse();});
assert.deepEqual(reverse.forecast,a.forecast);
assert.deepEqual(reverse.costs.slots,a.costs.slots);
const [base,tenant,vacant,exit]=a.forecast.scenarios;
assert.equal(base.direct,818750000);
assert.equal(base.years[0].contract,70000000);
assert.equal(base.years[0].unlet,40000000);
assert.equal(base.years[0].vacancy,4000000);
assert.equal(base.years[0].credit,5300000);
assert.equal(base.years[2].contract,0);
assert.equal(base.years[2].unlet,100000000);
assert.equal(tenant.years[0].contract,30000000);
assert.equal(tenant.years[0].credit,3300000);
assert.equal(tenant.years[1].contract,base.years[1].contract);
assert.equal(vacant.years[0].vacancy,6000000);
assert.equal(exit.exitRate,950);
assert.equal(base.dcf,739195228);
assert.equal(base.limit.price,669222454);
assert.equal(base.npv,-32316422);
assert.ok(Math.abs(base.xirr-.101743283)<1e-8);
for(const s of a.forecast.scenarios){
 assert.ok(s.limit.slackMinor>=0&&s.limit.nextMinor<0);
 assert.ok(s.dcf<=base.dcf&&s.limit.price<=base.limit.price);
}
assert.ok(!a.transactionAuthorized&&!a.certifiedValuationEstablished&&!a.financialEngineUpdated);
for(const edit of [
 p=>p.caseId='X',p=>p.incomeEvidencePacketHashSha256='X',p=>p.rentRollHashSha256='X',
 p=>p.leases.pop(),p=>p.leases[2]=p.leases[1],p=>p.leases[0].leaseEvidenceHashSha256='X',
 (p,r)=>r[1].unitRef=r[0].unitRef,(p,r)=>r[1].unitRef=r[0].unitRef.toLowerCase(),
 (p,r)=>r[0].areaSqm++,p=>p.periodStart='2026-02-30',p=>p.periodStart='2024-12-31',
 p=>p.transactionAuthorized=true,p=>p.reviewRef=p.sourceRef
]){
 const x=run(edit);assert.equal(x.forecast,null);assert.equal(x.lines.length,0);
}
for(const edit of [
 (p,r,f,ev)=>ev[2].receiptId='RL2',
 (p,r,f,ev)=>ev[4].reference=' r-l١ ',
 (p,r,f,ev)=>ev[5].amountMinor++,
 (p,r,f,ev)=>{ev.splice(6);p.bankRentStatement.entries.pop();p.bankRentStatement.balances.closingMinor-=30000000;},
 p=>p.bankRentStatement.balances.closingMinor++,
 p=>delete p.bankRentStatement.balances,p=>delete p.receivablesLedger
]){
 const x=run(edit);assert.deepEqual(x.blockers,['COLLECTIONS']);
 assert.equal(x.forecast,null);assert.equal(x.netCash,null);assert.deepEqual(x.income,a.income);
}
for(const edit of [p=>p.costs.pop(),p=>p.costs[1].ref=' shared ',p=>p.costs[0].amountMinor=-1,
 p=>p.costs[1].leaseId='UNKNOWN',p=>p.costs[0].kind='DEBT']){
 const x=run(edit);assert.deepEqual(x.blockers,['COSTS']);assert.equal(x.income,null);assert.equal(x.cash.cash,a.cash.cash);
}
for(const edit of [f=>f.exitBps=0,f=>f.years=[],f=>f.years[0].vacancyBps=-1,f=>f.reviewRef=f.marketRef,
 f=>f.contractBasis='AUTO_RENEW',f=>f.targetBps=null,f=>f.stabilized.sourceRef='',f=>f.years[1].capexMinor=0.1]){
 const x=run((p,r,f)=>edit(f));assert.deepEqual(x.blockers,['FORECAST']);assert.equal(x.forecast,null);
}
const neg=run((p,r,f)=>f.years[0].capexMinor=100000000).forecast.scenarios[0];
assert.equal(neg.limit,null);assert.ok(neg.dcf>0);
const noExit=run((p,r,f)=>f.exit.potentialMinor=0).forecast.scenarios[0];
assert.equal(noExit.dcf,null);assert.equal(noExit.limit,null);
console.log('Multi-tenant synthetic coverage, allocation, arrears, vacancy, XIRR, DCF and halala boundary checks passed');

// One deposit settles parts of two receipts. A second deposit covers
// the remaining halala. Equal aggregate cash does not prove the links.
{
 function split(change=()=>{}){
  return run(({bankRentStatement:{entries}})=>{
   const [x,y]=entries;
   const part=(ledgerEventId,amountMinor)=>({ledgerEventId,amountMinor});
   x.allocations=[part(x.ledgerEventId,x.amountMinor-1),part(y.ledgerEventId,y.amountMinor)];
   y.allocations=[part(x.ledgerEventId,1)];
   x.amountMinor+=y.amountMinor-1;
   y.amountMinor=1;
   delete x.ledgerEventId;
   delete y.ledgerEventId;
   change(x,y,entries[2]);
  });
 }
 const combined=split();
 assert(combined.cash.matched);
 assert.equal(combined.netCash,a.netCash);
 const bank=require('../../src/income/multi-tenant-review').matchedPartition(combined);
 const {checkIncome}=require('../../src/portfolio/field-evidence');
 const verify=entries=>checkIncome({entries},{},{entries:bank.entries}).includes('collections');
 const proof=structuredClone(bank.entries);
 proof[0].allocations.reverse();
 assert(!verify(proof));
 proof[0].allocations[0].amountMinor++;
 proof[0].allocations[1].amountMinor--;
 assert(verify(proof));
 delete proof[0].allocations;
 assert(verify(proof));
 for(const change of [
  x=>x.allocations[0].amountMinor--,x=>x.allocations=null,x=>x.allocations=[],
  x=>x.allocations[0].amountMinor=0,x=>x.ledgerEventId='RL1',
  x=>{x.allocations[0].amountMinor++;x.allocations[1].amountMinor--;},
  x=>x.allocations[1].ledgerEventId='RL1',x=>x.allocations[1].ledgerEventId='UNKNOWN',
  (_,y)=>y.date='2026-10-30',(_,y)=>y.direction='DEBIT',
  (_,y,z)=>y.allocations[0].ledgerEventId=z.ledgerEventId,(_,y)=>y.reference='synth-bank-l١'
 ]){
  const bad=split(change);
  assert(bad.blockers.includes('COLLECTIONS'));
  assert.equal(bad.netCash,null);
 }
}
