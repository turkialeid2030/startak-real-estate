'use strict';
// Isolated arithmetic and routing contracts only. No transaction data.
const assert=require('node:assert/strict');
const {roster,compare,scenario,linkedReview,sensitivity}=require('../../src/lifecycle/academy');
const x={propertyRef:'٠١/A',kind:'land',sourceDate:'2025-01-01',asOf:'2025-03-01',use:'study',source:'ref',
 area:100,discount:12,scenarioSource:'plan',first:10,second:8,limit:7};
const p={name:'A1',method:'lease',basis:'unit',capacity:10,rate:5,occupancy:80,months:12,delay:0,
 works:10,reserve:5,expenses:20,exit:1400};
const a=scenario(x,p,10);
assert.equal(a.revenue,40);
assert.equal(a.cash.length,13);
const npv=rate=>a.cash.reduce((total,cash,m)=>total+cash/(1+rate)**(m/12),0);
assert(Math.abs(npv(.12)-a.npv)<1e-7);
assert(Math.abs(npv(a.annualIrr))<.001);
assert.equal(a.negotiation,7);
assert(a.target!==a.negotiation);
assert(scenario(x,p,a.target).npv>=0&&scenario(x,p,a.target+.01).npv<0);
assert.equal(scenario(x,{...p,delay:12},10).cash[1],-1.67);
assert.equal(sensitivity(x,p,10).length,5);
assert.equal(scenario(x,{...p,method:'pallet'},10).revenue,480);
assert.equal(scenario(x,{...p,method:'sale'},10).revenue,0);
for(const [kind,method,revenue] of [['station','litre',480],['hotel','room',14600],['complex','unit',480],['warehouse','lease',40],['commercial','lease',40]]){
 assert.equal(scenario({...x,kind},{...p,method},10).revenue,revenue);
}
for(const method of ['instalment','asking','unknown',''])assert(scenario(x,{...p,method},10).issues.includes('method'));
assert(scenario(x,{...p,occupancy:null},10).issues.includes('occupancy'));
assert(scenario({...x,sourceDate:'2025-02-29'},p,10).issues.length);
assert(scenario({...x,sourceDate:'2026-01-01'},p,10).issues.length);
assert.deepEqual(roster([x,{...x,propertyRef:'01/a'},{...x,propertyRef:'1/a'}]).map(v=>v.issues.length),[1,1,0]);
const plans=compare(x,[p,{...p,name:'A2',conflict:true},{},{},{}]);
assert.equal(plans[0].results.length,2);assert(plans[1].issues.includes('conflict'));assert(plans[2].issues.includes('method'));
assert.equal(compare(x,[p,p])[0].results.length,0);
assert.equal(compare({...x,second:null},[p])[0].results[1].issues[0],'price');
assert.equal(a.finalValue,null);assert.equal(a.transactionAuthorized,false);
const terms={...x,termsSource:'terms'};
const record={...x,leverage:50,loanBasis:'price',interest:0,tenor:2,exitCap:5};
const linked=linkedReview(terms,p,10,record);
assert.equal(linked.capitalized,400);assert.equal(linked.debt.loan,500);
assert.equal(linked.debt.equity[0],-515);
assert.equal(linkedReview(x,p,10,record).debt,null);
assert.equal(linkedReview(terms,p,10,{...record,propertyRef:'other'}).debt,null);

// A residential villa uses a monthly rate per rentable unit, never a price per m².
const villa={...x,kind:'villa'},rent={...p,method:'unit',capacity:2,rate:1500,occupancy:75};
assert.equal(scenario(villa,rent,10).revenue,27000);
for(const method of ['lease','sale','pallet','instalment']){
 assert(scenario(villa,{...rent,method},10).issues.includes('method'));
}
assert(scenario(villa,{...rent,capacity:1.5},10).issues.includes('capacity'));
assert(scenario(villa,{...rent,occupancy:null},10).issues.includes('occupancy'));
console.log('Academy arithmetic and villa routing verified');
