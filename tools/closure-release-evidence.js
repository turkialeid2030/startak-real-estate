'use strict';
// Diagnostic evidence only: a digest is integrity, not an independent signature.
// The canonical command and all existing acceptance gates remain mandatory.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),{execFileSync}=require('node:child_process');
const {discoverRegressionTests}=require('./regression-test-discovery');
const REQUIRED=['TEST_DISCOVERY_AND_REGRESSION','PRODUCTION_BUILD','VERIFY_PACKAGE','NPM_AUDIT_RELEASE_THRESHOLD','CANONICAL_BASELINE_REGISTRY_VERIFICATION'];
const EXTERNAL=['COMPOSITE_BASELINE_SHADOW_VERIFICATION','FRESH_COMPOSITE_SHADOW_VERIFICATION','SUCCESSOR_FRESH_COMPOSITE_SHADOW_VERIFICATION','COMPOSITE_BASELINE_CUTOVER_SAFETY_GUARD','CANONICAL_SOURCE_HASH_VERIFICATION'];
const sha=x=>crypto.createHash('sha256').update(x).digest('hex');
const fail=code=>{throw Error(code)};
function validateContext(ctx){
 if(!ctx||!['commit','tree'].every(k=>/^[a-f0-9]{40}$/.test(ctx[k]||''))||!/^[a-f0-9]{64}$/.test(ctx.lockDigest||'')||!/^\d+$/.test(ctx.run||'')||!/^[1-9]\d*$/.test(ctx.attempt||'')||!/^v\d+\.\d+\.\d+$/.test(ctx.node||'')||!['linux','win32','darwin'].includes(ctx.platform)||!['x64','arm64'].includes(ctx.arch))fail('EVIDENCE_CONTEXT_INVALID');
 return ctx;
}
function parse(log,expectedCount){
 if(typeof log!=='string'||!Number.isSafeInteger(expectedCount)||expectedCount<1||log.length>20_000_000)fail('EVIDENCE_INPUT_INVALID');
 const lines=log.split(/\r?\n/).map(l=>l.trim());
 const one=re=>{const matches=lines.map(l=>l.match(re)).filter(Boolean);if(matches.length!==1)fail('EVIDENCE_MISSING_OR_DUPLICATE');return matches[0]};
 if(one(/^RELEASE_VERIFY_RESULT=(PASS|FAIL)$/)[1]!=='PASS')fail('CANONICAL_RELEASE_FAILED');
 const pre=one(/^REGRESSION_TOTAL=(\d+) PASSED=(\d+)$/);
 const post=one(/^PACKAGE_REGRESSION_TOTAL=(\d+) PASSED=(\d+) FAILED=(\d+)$/);
 if([pre[1],pre[2],post[1],post[2]].some(n=>Number(n)!==expectedCount)||Number(post[3])!==0)fail('REGRESSION_COUNT_MISMATCH');
 const stages={};
 for(const stage of [...REQUIRED,...EXTERNAL]){
  const status=one(new RegExp('^'+stage+': (PASS|NOT_EVALUATED|FAIL)(?: -- .*)?$'))[1];
  if(status==='FAIL'||(REQUIRED.includes(stage)&&status!=='PASS'))fail('STAGE_NOT_PASSED');
  stages[stage]=status;
 }
 const assets=Number(one(/^PACKAGE_FINAL_ASSET_MANIFEST=PASS assets=(\d+)$/)[1]);
 if(!Number.isSafeInteger(assets)||assets<1)fail('ASSET_EVIDENCE_INVALID');
 const named=lines.map(l=>l.match(/^REGRESSION_EVIDENCE_PASS=(tests\/[A-Za-z0-9_./-]+\.js)$/)).filter(Boolean).map(m=>m[1]).sort();
 const requiredNamed=Number(one(/^REQUIRED_REGRESSION_EVIDENCE_TOTAL=(\d+)$/)[1]);
 if(!requiredNamed||new Set(named).size!==named.length||named.length!==requiredNamed)fail('NAMED_EVIDENCE_INCOMPLETE');
 return {pre:expectedCount,post:expectedCount,assets,stages,named,logDigest:sha(log)};
}
function create(log,expectedCount,ctx){
 validateContext(ctx);
 const core={version:1,context:ctx,qualification:parse(log,expectedCount),diagnosticOnly:true,productionAuthorized:false,independentApproval:false};
 return {...core,digest:sha(JSON.stringify(core))};
}
function compare(packet,log,expectedCount,expectedContext){
 // Recompute rather than trusting mutable counters in a supplied packet.
 // Only the original log and independently supplied checkout/run context
 // can establish this diagnostic comparison, not a packet alone.
 const expected=create(log,expectedCount,expectedContext);
 if(JSON.stringify(packet)!==JSON.stringify(expected))fail('EVIDENCE_PACKET_MISMATCH');
 return {status:'PASS',diagnosticOnly:true,productionAuthorized:false};
}
function context(root){
 const git=(...a)=>execFileSync('git',a,{cwd:root,encoding:'utf8'}).trim();
 return validateContext({commit:git('rev-parse','HEAD'),tree:git('rev-parse','HEAD^{tree}'),lockDigest:sha(fs.readFileSync(path.join(root,'package-lock.json'))),run:process.env.GITHUB_RUN_ID||'',attempt:process.env.GITHUB_RUN_ATTEMPT||'',node:process.version,platform:process.platform,arch:process.arch});
}
if(require.main===module){
 try{
  const [mode,logPath,packetPath]=process.argv.slice(2);
  if(!['produce','compare'].includes(mode)||!logPath||!packetPath)fail('EVIDENCE_ARGUMENTS_INVALID');
  const root=path.resolve(__dirname,'..'),ctx=context(root),count=discoverRegressionTests(root).length;
  const log=fs.readFileSync(logPath,'utf8');
  if(mode==='produce'){
   const packet=create(log,count,ctx);
   fs.mkdirSync(path.dirname(packetPath),{recursive:true});
   fs.writeFileSync(packetPath,JSON.stringify(packet,null,2),{flag:'wx'});
   console.log('RELEASE_EVIDENCE_PACKET=PASS tests='+count+' diagnostic_only=true');
  }else{
   compare(JSON.parse(fs.readFileSync(packetPath,'utf8')),log,count,ctx);
   console.log('RELEASE_EVIDENCE_COMPARISON=PASS diagnostic_only=true');
  }
 }catch(e){console.error('RELEASE_EVIDENCE_REJECTED');process.exitCode=1;}
}
module.exports={REQUIRED,EXTERNAL,create,compare,parse};
