'use strict';
const assert=require('node:assert/strict');
const {projectStatements,checkBalance}=require('../../src/engines/financial/contract-statements');
const input={openingCash:10000,openingDebt:4000,contracts:[{id:'A',price:10000},{id:'B',price:8000}],
  months:[{month:'2026-12',draw:2000,interest:200,activity:[
    {id:'A',earned:6000,billed:4000,retain:400,received:3600,cost:1000},
    {id:'B',billed:3000,received:3000}]},
  {month:'2027-01',principal:1000,interest:150,activity:[
    {id:'A',earned:4000,billed:6000,release:400,received:6400,cost:1500},
    {id:'B',earned:3000}]}]};
const run=fn=>{const x=structuredClone(input);fn(x.months[0].activity[0],x.months[1],x);return projectStatements(x);};
const out=projectStatements(input);
const [a,b]=out.statements;
assert.deepEqual(a.income,{revenue:6000,costs:1000,interest:200,profit:4800});
assert.deepEqual(a.balance,{cash:17400,receivables:400,contractAssets:2000,contractLiabilities:3000,
  debt:6000,equity:10800,assets:19800,liabilities:9000});
assert.equal(a.contracts[0].retained,400);
assert.equal(b.contracts[0].retained,0);
assert.deepEqual(b.borrowing,{opening:6000,draw:0,principal:1000,closing:5000});
assert.deepEqual(b.cashflow,{opening:17400,collections:6400,operating:4750,financing:-1000,closing:21150});
assert.equal(b.balance.cash,21150);
assert.equal(b.balance.equity,16150);
assert.equal(b.balance.contractLiabilities,0);
assert.equal(out.transactionAuthorized,false);
assert.deepEqual(projectStatements(input),out);
assert.equal(checkBalance({assets:10000,liabilities:4000,equity:6000}),true);
assert.equal(checkBalance({assets:10001,liabilities:4000,equity:6000}),false);
const late=run((r,m)=>{r.received-=100;m.activity[0].received+=100;}).statements;
assert.equal(late[0].balance.cash,a.balance.cash-100);
assert.deepEqual(late[0].income,a.income);
assert.deepEqual(late[1].balance,b.balance);
assert.equal(late[1].cashflow.collections,b.cashflow.collections+100);
assert.equal(late[1].cashflow.opening,b.cashflow.opening-100);
assert.throws(()=>run(r=>r.earned++),/LIMIT_EXCEEDED/);
assert.throws(()=>run(r=>r.received++),/COLLECTION/);
assert.throws(()=>run(r=>r.cost=25000),/DEFICIT/);
assert.throws(()=>run(r=>r.earned=0.1),/INVALID_HALALAS/);
assert.throws(()=>run(r=>r.cost=null),/INVALID_HALALAS/);
assert.throws(()=>run((r,m)=>m.activity[0].release++),/RETENTION/);
assert.throws(()=>run((r,m)=>m.principal=6001),/PRINCIPAL/);
assert.throws(()=>run((r,m)=>m.month='2027-02'),/MONTH/);
assert.throws(()=>run((r,m)=>m.activity.push(r)),/DUPLICATE/);
assert.throws(()=>run(r=>r.earnedd=1),/FIELDS/);
assert.throws(()=>run((r,m,x)=>x.openingCash=Number.MAX_SAFE_INTEGER),/OVERFLOW/);
