'use strict';
const assert=require('node:assert/strict');
const {liquidityFixture}=require('../fixtures/synthetic-liquidity');
const {reviewLiquidity}=require('../../src/income/monthly-liquidity');
const fixture=liquidityFixture();
function run(edit=()=>{},source=fixture){
 const {out,base,raw}=structuredClone(source);
 edit(raw,base,out);
 return reviewLiquidity(out,base,raw);
}
const r=run(),[current,alternative,refi]=r.options;
assert.ok(!r.actualScheduleVerified&&!r.loanApproved&&!r.externalSubmission&&!r.transactionAuthorized);
assert.deepEqual(r.options.map(o=>o.price),[583675247,585418758,585908153]);
assert.equal(current.reserveDriver,'STRESS');
assert.equal(current.buffer,51102463);
assert.equal(current.initial,490352463);
assert.equal(current.available,60750000);
const [normal,tenant,vacancy,exit,rate,both,late,repair,worst]=current.scenarios;
assert.equal(normal.required,14832500);assert.equal(normal.peakMonth,6);
assert.equal(worst.peakMonth,8);assert.equal(worst.firstShortfall,null);
assert.equal(normal.npv,-29456735);
assert.equal(normal.rows[0].advance,2375000);
assert.equal(normal.rows[2].costs-normal.rows[0].costs,2000000);
assert.equal(late.rows[2].advance,normal.rows[0].advance);
assert.equal(late.outside,14249999);
assert.equal(repair.required,normal.required+25000000);
assert.equal(worst.outside,13458333);
assert.equal(exit.required,normal.required);
assert.equal(tenant.rows[0].advance,0);
assert.ok(rate.required>normal.required&&both.required>vacancy.required);
assert.equal(alternative.initial,491226047);
assert.equal(refi.scenarios[0].rolled,286754410);
assert.equal(refi.scenarios[0].refiCost,5835088);
assert.equal(refi.scenarios[0].rows[11].payment,2451250);
assert.equal(refi.scenarios[0].rows[12].payment,2510616);
assert.equal(refi.scenarios[0].settlement,249213875);
const sum=(arr,k)=>arr.reduce((a,b)=>a+b[k],0);
for(const o of r.options){
 assert.equal(o.scenarios.length,9);
 for(const s of o.scenarios){
  assert.equal(s.rows.length,36);
  assert.equal(s.rows[15].through,'2028-02-29');
  assert.equal(s.rows[16].from,'2028-03-01');
  assert.equal(sum(s.rows,'due'),sum(s.rows,'advance')+sum(s.rows,'arrears')+s.outside);
  assert.equal(sum(s.rows,'refinance'),s.refiCost);
  assert.equal(sum(s.flows,'amount'),o.buffer+s.sale+sum(s.rows,'due')-s.outside-sum(s.rows,'costs')-
    sum(s.rows,'payment')-sum(s.rows,'emergency')-s.refiCost);
  assert.ok(s.rows.every(m=>s.required+m.trough>=0));
  assert.ok(s.rows.some(m=>s.required+m.trough===0));
  assert.ok(s.limit.slackMinor>=0&&s.limit.nextMinor<0);
 }
}
assert.equal(normal.rows[0].from,'2026-11-01');
assert.equal(normal.rows.at(-1).through,'2029-10-31');
for(const [k,v]of Object.entries({delay:'0',repairMonth:'37',ref:'',capexMonth:'13',repair:'1.001',cycles:[]})){
 assert.equal(run(t=>t[k]=v).status,'HOLD');
}
assert.equal(run(t=>t.cycles[1].leaseId='L1').field,'cycles');
assert.equal(run((t,b)=>b.identity={...b.identity}).field,'PROPERTY');
const partial=run(t=>{t.refinance.after='36';t.offer.quoteRef='synth-terms';});
assert.deepEqual(partial.options[0],current);
assert.deepEqual(partial.options.slice(1).map(o=>o.status),['HOLD','HOLD']);
assert.equal(run(t=>t.refinance.value='4000000').options[2].field,'COLLATERAL');
const low=run(t=>{t.delay='٢';t.repair='٢٥٠٠٠٠٫٠٠';delete t.offer;delete t.refinance;},liquidityFixture(undefined,{budget:'4600000'}));
assert.equal(low.options.length,1);
assert.equal(low.options[0].additionalEquity,30352463);
assert.equal(low.options[0].scenarios[8].firstShortfall,4);
const mature=run(t=>t.refinance.after='24',liquidityFixture(undefined,{years:'2',rate:'0',loan:'400000'}));
assert.equal(mature.options[2].status,'HOLD');
assert.equal(mature.options[0].scenarios[0].rows[24].payment,0);
const noSale=run(()=>{},liquidityFixture(p=>p.forecast.exit.potentialMinor=0));
assert.ok(noSale.options.every(o=>!o.price&&o.scenarios[0].npv===null));
const high=run(()=>{},liquidityFixture(undefined,{loan:'4500000'}));
assert.equal(high.options[0].price,null);
assert.ok(high.options[0].scenarios[1].holds.includes('DSCR'));
console.log('Synthetic monthly liquidity, annual tie-out, delayed receipts, reserve, loan comparison and replacement checks passed');
