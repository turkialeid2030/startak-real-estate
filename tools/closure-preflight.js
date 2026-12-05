'use strict';
// Cheap fail-closed preflight, separate from the canonical full release gate.
// Every selector is a known discovered script. No arbitrary command execution,
// skip flag, cached PASS, or transfer of approval between candidates.
const path=require('node:path');
const {discoverRegressionTests}=require('./regression-test-discovery');
const {runRegressionScript}=require('./regression-process-boundary');
const {selectTargetedTests}=require('./v7-ci-acceleration');
const {performance}=require('node:perf_hooks');
const ROOT=path.resolve(__dirname,'..');
const BASE=Object.freeze([
 'tests/saved-deals/run_sdi002_invalid_update_block.js',
 'tests/saved-deals/run_sdi002_full_closure.js',
 'tests/defects/acquisition_incidence_legacy_boundary.js',
 'tests/defects/acquisition_incidence_review.js',
 'tests/defects/acquisition_incidence_review_roundtrip.js',
 'tests/defects/acquisition_incidence_research_copy.js',
]);
function plan(files,extra=[]){
 if(!Array.isArray(extra))throw Error('PREFLIGHT_SELECTORS_INVALID');
 return selectTargetedTests(files,[...BASE,...extra]);
}
function execute(root=ROOT,extra=[],runner=runRegressionScript){
 const files=discoverRegressionTests(root),selected=plan(files,extra),start=performance.now(),results=[];
 for(const file of selected){
  const t=performance.now();let status='PASS';
  try{runner(root,file);}catch(e){status=e?.code==='ETIMEDOUT'?'TIMEOUT':'FAIL';}
  results.push({file:file.split(path.sep).join('/'),status,elapsedMs:Math.round(performance.now()-t)});
 }
 return {status:results.every(r=>r.status==='PASS')?'PASS':'FAIL',discovered:files.length,selected:results.length,results,elapsedMs:Math.round(performance.now()-start),fullReleaseQualification:false,productionAuthorized:false};
}
if(require.main===module){
 try{const result=execute(ROOT,process.argv.slice(2));console.log('CLOSURE_PREFLIGHT='+JSON.stringify(result));process.exitCode=result.status==='PASS'?0:1;}
 catch(e){console.error('CLOSURE_PREFLIGHT_FAILED');process.exitCode=1;}
}
module.exports={BASE,plan,execute};
