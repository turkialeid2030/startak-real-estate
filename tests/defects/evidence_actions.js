'use strict';
const assert=require('node:assert/strict');
const {specialist}=require('../../src/ai/specialists');
const {marketReview}=require('../../src/lifecycle/price-value-cost');
const {screenUses}=require('../../src/lifecycle/use-screen');
const {actionsFor,snapshot,changes}=require('../../src/lifecycle/evidence-actions');
const asOf='2026-04-01';
const sales=[980,990,1000,1010,5000].map((amount,i)=>({kind:'sale',source:'ref'+i,propertyRef:'lot'+i,amount,
 area:100,matched:true,date:'2026-03-01',knownOn:'2026-03-02',rightsConfirmed:true}));
const x={asOf,propertyRef:'subject',kind:'land',use:'warehouse',source:'register',sourceDate:asOf,area:100,
 first:5,second:6,discount:12,scenarioSource:'offer',market:{location:'district',right:'title',sales}};
const plan={method:'sale',months:12,delay:0,exit:2000,reserve:10,works:5,expenses:10,legalRef:'legal',physicalRef:'survey',basis:'test'};
const study=patch=>({...x,market:{...x.market,...patch}});
const screen=v=>screenUses(v,[{...plan,name:'aa'},{...plan,name:'bb'}]);
const audit=v=>actionsFor(v,marketReview(v),null,screen(v));
const first=screen(x);
assert.equal(first.cases[0].leaders.length,2);
assert.deepEqual(audit(x).items.find(v=>v.code==='outlier').rows,[5]);
for(const item of audit(x).items)for(const id of item.agents)assert.equal(specialist(id).id,id);
assert.equal(audit(x).sourceAuthenticated,false);
const edit=p=>study({sales:[{...sales[0],...p},...sales.slice(1)]});
for(const patch of [{knownOn:asOf},{rightsConfirmed:false},{source:'re\u200bf١'},{kind:'offer'}]){
 const y=edit(patch);
 assert.equal(screen(y).cases[0].leaders.length,0);
 assert(screen(y).cases[0].alternatives[0].holds.includes('salesHold'));
}
const next=edit({rightsConfirmed:false});
assert.deepEqual(audit(next).items.find(v=>v.code==='rights').rows,[1]);
assert.equal(audit(next).additionalSalesNeeded,1);
const a=snapshot(marketReview(x),first),b=snapshot(marketReview(next),screen(next));
assert.equal(changes(a.points,b.points).find(v=>v.key==='sales').delta,null);
assert.equal(changes(a.points,b.points).find(v=>v.key==='supported').delta,-1);
assert.equal(a.scenarios[0].held,false);
assert.equal(b.scenarios[0].held,true);
assert.equal(screen(study({accessState:'restricted'})).cases[1].leaders.length,0);
const site=study({accessState:'checked',accessDate:asOf,accessSource:'plan-private'});
assert.equal(audit(site).site.access,'recorded');
assert(!JSON.stringify(audit(site)).includes('plan-private'));
assert.equal(audit(study({...site.market,accessDate:'2026-04-02'})).site.access,'missing');
const y={...study({compareIncome:true,capRef:'yield',capDate:asOf,independenceRef:'independent'}),
 recordBasis:{date:asOf,area:100,contract:120,cap:10,income:120,expenses:20,noi:100,observed:{due:120,current:110,expenses:20}}};
assert.deepEqual(audit(y).cashCheck,{net:90,difference:-10,capitalizationSensitivity:-100});
assert.equal(audit(y).transactionAuthorized,false);
assert.equal(audit({...y,recordBasis:{...y.recordBasis,observed:null}}).cashCheck,null);
console.log('Rights, duplicates, site restrictions, advisory outliers, row holds, cash sensitivity and missing-data deltas verified');
