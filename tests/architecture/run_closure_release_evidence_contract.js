'use strict';
const assert=require('node:assert/strict');
const {REQUIRED,EXTERNAL,create,compare}=require('../../tools/closure-release-evidence');
const ctx={commit:'a'.repeat(40),tree:'b'.repeat(40),lockDigest:'c'.repeat(64),run:'123',attempt:'1',node:'v22.1.0',platform:'linux',arch:'x64'};
const log=['REGRESSION_TOTAL=2 PASSED=2','PACKAGE_REGRESSION_TOTAL=2 PASSED=2 FAILED=0','PACKAGE_FINAL_ASSET_MANIFEST=PASS assets=43','REGRESSION_EVIDENCE_PASS=tests/defects/a.js','REQUIRED_REGRESSION_EVIDENCE_TOTAL=1',...REQUIRED.map(s=>s+': PASS'),...EXTERNAL.map(s=>s+': NOT_EVALUATED'),'RELEASE_VERIFY_RESULT=PASS'].join('\n');
let checks=0;
const packet=create(log,2,ctx);
assert.equal(compare(packet,log,2,ctx).status,'PASS');checks++;
assert.equal(packet.productionAuthorized,false);checks++;
assert.equal(packet.independentApproval,false);checks++;
for(const bad of [
 log.replace('RELEASE_VERIFY_RESULT=PASS','RELEASE_VERIFY_RESULT=FAIL'),
 log.replace('REGRESSION_TOTAL=2 PASSED=2','REGRESSION_TOTAL=2 PASSED=1'),
 log.replace('FAILED=0','FAILED=1'),
 log.replace('PRODUCTION_BUILD: PASS','PRODUCTION_BUILD: NOT_EVALUATED'),
 log.replace('CANONICAL_SOURCE_HASH_VERIFICATION: NOT_EVALUATED','CANONICAL_SOURCE_HASH_VERIFICATION: FAIL'),
 log.replace('PACKAGE_FINAL_ASSET_MANIFEST=PASS assets=43',''),
 log.replace('REQUIRED_REGRESSION_EVIDENCE_TOTAL=1','REQUIRED_REGRESSION_EVIDENCE_TOTAL=2'),
 log+'\nRELEASE_VERIFY_RESULT=PASS',
 log.replace('REGRESSION_EVIDENCE_PASS=tests/defects/a.js',''),
 log.replace('VERIFY_PACKAGE: PASS','')
]){assert.throws(()=>create(bad,2,ctx));checks++;}
for(const [key,value] of [['commit','d'.repeat(40)],['tree','d'.repeat(40)],['lockDigest','d'.repeat(64)],['run','456'],['attempt','2'],['node','v24.1.0'],['platform','win32'],['arch','arm64']]){
 assert.throws(()=>compare(packet,log,2,{...ctx,[key]:value}));checks++;
}
assert.throws(()=>compare(packet,log,3,ctx));checks++;
assert.throws(()=>compare({...packet,productionAuthorized:true},log,2,ctx));checks++;
assert.throws(()=>compare({...packet,digest:'0'.repeat(64)},log,2,ctx));checks++;
assert.throws(()=>compare(packet,log+'\nother output',2,ctx));checks++;
console.log('CLOSURE_RELEASE_EVIDENCE_CONTRACT=PASS checks='+checks+' diagnosticOnly=true');
