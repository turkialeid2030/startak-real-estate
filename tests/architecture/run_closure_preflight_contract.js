'use strict';
const assert=require('node:assert/strict'),path=require('node:path');
const {BASE,plan,execute}=require('../../tools/closure-preflight');
const {discoverRegressionTests}=require('../../tools/regression-test-discovery');
const root=path.resolve(__dirname,'../..'),files=discoverRegressionTests(root);
let checks=0;const ok=x=>{assert.ok(x);checks++};
const norm=x=>x.split(path.sep).join('/');
const selected=plan(files).map(norm);
ok(selected.length===BASE.length);ok(BASE.every(x=>selected.includes(x)));
ok(plan(files,[BASE[0]]).length===BASE.length);
ok(plan(files,['tests/architecture/run_v7_acceleration_contract.js']).length===BASE.length+1);
for(const selector of ['../outside.js','tests/defects/missing.js','suite:missing']){assert.throws(()=>plan(files,[selector]));checks++;}
assert.throws(()=>plan(files.filter(x=>norm(x)!==BASE[0])));checks++;
let executed=[];
const bad=execute(root,[],(root,file)=>{executed.push(norm(file));if(norm(file)===BASE[0])throw Error('synthetic failure');if(norm(file)===BASE[1])throw Object.assign(Error('synthetic timeout'),{code:'ETIMEDOUT'});});
ok(bad.status==='FAIL');ok(bad.results.length===BASE.length);ok(executed.length===BASE.length);ok(bad.results.filter(x=>x.status==='FAIL').length===1);ok(bad.results.filter(x=>x.status==='TIMEOUT').length===1);
ok(bad.fullReleaseQualification===false&&bad.productionAuthorized===false);
const good=execute(root,[],()=>{});ok(good.status==='PASS');ok(good.productionAuthorized===false);
console.log('CLOSURE_PREFLIGHT_CONTRACT=PASS checks='+checks);
