'use strict';
const assert=require('node:assert/strict');
const {screenUses,reconcile}=require('../../src/lifecycle/use-screen');
const sales=Array.from({length:5},(_,i)=>({kind:'sale',propertyRef:'other-'+i,source:'tx-'+i,amount:2000,
 area:100,date:'2025-01-01',knownOn:'2025-02-01',matched:true,rightsConfirmed:true}));
const x={asOf:'2025-03-01',propertyRef:'local01',kind:'land',use:'warehouse',source:'file',sourceDate:'2025-01-01',
 area:100,scenarioSource:'study',discount:12,first:10,second:8,market:{location:'district',right:'freehold',sales}};
const p={name:'plan1',basis:'training',method:'lease',capacity:10,rate:5.13,occupancy:80,months:19,delay:3,
 works:10,reserve:5,expenses:20.03,exit:1400,legalRef:'legal01',physicalRef:'survey01'};
const q={...p,name:'plan2',method:'pallet'};
const screen=(patch={})=>screenUses(x,[p,{...q,...patch}]);
const r=screen();
assert.equal(r.transactionAuthorized,false);
assert.equal(r.datedIndication,2000);
for(const c of r.cases)assert.deepEqual(c.leaders,[1]);
for(const patch of [{physicalRef:''},{physicalRef:'LEGAL٠١'},{months:22},{conflict:true},{exit:0,rate:.01}])
 assert.deepEqual(screen(patch).cases[0].leaders,[]);
assert.deepEqual(screen({method:'lease'}).cases[0].leaders,[0,1]);
const a=r.rows[0].results[0];
assert.equal(reconcile(x,p,a),true);
const cash=a.cash.slice();
cash[1]+=1;cash[2]-=1;
assert.equal(reconcile(x,p,{...a,cash}),false);
assert.equal(reconcile(x,p,{...a,npv:a.npv+.01}),false);
for(const patch of [{knownOn:x.asOf},{knownOn:'2025-02-29'},{knownOn:'2024-12-31'},{rightsConfirmed:false}]){
 const report=screenUses({...x,market:{...x.market,sales:[{...sales[0],...patch},...sales.slice(1)]}},[p,q]);
 assert.equal(report.supported,4);
 assert.equal(report.datedIndication,null);
}
console.log('Use screening, disclosure, independent monthly ledger and NPV checks verified');
const {marketReview}=require('../../src/lifecycle/price-value-cost');
const rows=sales.map((s,i)=>({...s,amount:1000+i*100}));
const sensitivity=input=>marketReview({...x,market:{...x.market,sales:input}}).sensitivity;
assert.deepEqual(sensitivity(rows),{low:1150,high:1250});
assert.deepEqual(sensitivity([...rows].reverse()),sensitivity(rows));
assert.equal(sensitivity([{...rows[0],knownOn:x.asOf},...rows.slice(1)]),null);
assert.equal(sensitivity([{...rows[0],rightsConfirmed:false},...rows.slice(1)]),null);
