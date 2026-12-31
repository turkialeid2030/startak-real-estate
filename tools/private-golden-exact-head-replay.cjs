'use strict';
// Local-only replay. No network calls, no fixture identifiers/values, no
// claim of independently authenticated sources, UAT or commercial approval.
const fs=require('node:fs');
const path=require('node:path');
const {execFileSync}=require('node:child_process');
const {createHash}=require('node:crypto');
const {assertPlainJson}=require('../src/validation/plain-json-boundary');
const {replayPrivateFixture}=require('./private-golden-engine-replay.cjs');
const MAX_BYTES=16*1024*1024;
const fail=code=>{throw new Error(code);};
const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
function assertCandidateState(expectedSha,headSha,porcelain){
 if(typeof expectedSha!=='string'||!/^[a-f0-9]{40}$/.test(expectedSha))fail('EXPECTED_CANDIDATE_SHA_INVALID');
 if(headSha!==expectedSha)fail('CANDIDATE_SHA_MISMATCH');
 if(typeof porcelain!=='string'||porcelain!=='')fail('WORKTREE_NOT_CLEAN');
}
function readCandidate(root,expectedSha){
 const git=(args)=>execFileSync('git',['-C',root,...args],{encoding:'utf8',stdio:['ignore','pipe','ignore'],timeout:30000,maxBuffer:4*1024*1024});
 try{
  if(fs.realpathSync(git(['rev-parse','--show-toplevel']).trim())!==root)fail('REPOSITORY_ROOT_MISMATCH');
  assertCandidateState(expectedSha,git(['rev-parse','HEAD']).trim(),git(['status','--porcelain=v1','--untracked-files=all','--ignore-submodules=none']));
 }catch(e){
  if(['REPOSITORY_ROOT_MISMATCH','EXPECTED_CANDIDATE_SHA_INVALID','CANDIDATE_SHA_MISMATCH','WORKTREE_NOT_CLEAN'].includes(e.message))throw e;
  fail('GIT_IDENTITY_UNAVAILABLE');
 }
}
function parsePrivateBytes(bytes,expectedSha){
 if(typeof expectedSha!=='string'||!/^[a-f0-9]{64}$/.test(expectedSha))fail('EXPECTED_FIXTURE_SHA_INVALID');
 if(!Buffer.isBuffer(bytes)||!bytes.length||bytes.length>MAX_BYTES)fail('FIXTURE_BYTE_LIMIT');
 if(digest(bytes)!==expectedSha)fail('FIXTURE_SHA_MISMATCH');
 let fixture;
 try{fixture=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));assertPlainJson(fixture,{maxNodes:500000});}
 catch{fail('FIXTURE_JSON_INVALID');}
 return fixture;
}
function readPrivateFile(root,filename){
 let file,fd;
 try{
  file=fs.realpathSync(filename);
  const rel=path.relative(root,file);
  if(rel===''||(!rel.startsWith('..'+path.sep)&&rel!=='..'&&!path.isAbsolute(rel)))fail('FIXTURE_MUST_BE_OUTSIDE_REPOSITORY');
  fd=fs.openSync(file,'r');
  const st=fs.fstatSync(fd);
  if(!st.isFile()||st.size<=0||st.size>MAX_BYTES)fail('FIXTURE_BYTE_LIMIT');
  const buffer=Buffer.alloc(st.size+1);
  let offset=0,n;
  while(offset<buffer.length&&(n=fs.readSync(fd,buffer,offset,buffer.length-offset,null))>0)offset+=n;
  if(offset!==st.size)fail('FIXTURE_CHANGED_DURING_READ');
  return buffer.subarray(0,offset);
 }catch(e){
  if(['FIXTURE_MUST_BE_OUTSIDE_REPOSITORY','FIXTURE_BYTE_LIMIT','FIXTURE_CHANGED_DURING_READ'].includes(e.message))throw e;
  fail('FIXTURE_UNAVAILABLE');
 }finally{if(fd!==undefined)fs.closeSync(fd);}
}
function summarize(fixture,candidateSha,fixtureSha){
 const r=replayPrivateFixture(fixture);
 return Object.freeze({candidateSha,fixtureSha256:fixtureSha,
  propertyCases:r.propertyCases,propertyValueMatches:r.valueMatches,
  derivedRentMatches:r.derivedRentMatches,propertyModuleCases:r.propertyModuleCases,
  adoptedLandOnlyCases:r.adoptedLandOnlyCases,auxiliaryCases:r.auxiliaryCases,
  auxiliaryEngineMatches:r.auxiliaryEngineMatches,commercialScenarioBasisBlocked:r.commercialScenarioBasisBlocked,
  mismatchCount:r.caseMismatchOrdinals.length+r.auxiliaryMismatchOrdinals.length,
  sourceAuthenticityIndependentlyVerified:false,rentalEvidenceIndependent:false,
  independentExecutionAttestation:false,exactFixtureEngineParityEstablished:false,
  irrSourceMappingVerified:false,browserJourneyVerified:false,professionalApproval:false,
  releaseAuthorized:false,decision:'HOLD'});
}
function parseArgs(args){
 const opts=Object.create(null);
 for(const arg of args){
  const m=/^--(fixture|fixture-sha256|candidate-sha)=(.+)$/.exec(arg);
  if(!m||Object.hasOwn(opts,m[1]))fail('ARGUMENTS_INVALID');
  opts[m[1]]=m[2];
 }
 if(!opts.fixture||!opts['fixture-sha256']||!opts['candidate-sha'])fail('REQUIRED_PRIVATE_INPUTS_MISSING');
 return opts;
}
function main(args){
 const opts=parseArgs(args),root=fs.realpathSync(path.resolve(__dirname,'..'));
 readCandidate(root,opts['candidate-sha']);
 const bytes=readPrivateFile(root,opts.fixture);
 const fixture=parsePrivateBytes(bytes,opts['fixture-sha256']);
 const result=summarize(fixture,opts['candidate-sha'],opts['fixture-sha256']);
 readCandidate(root,opts['candidate-sha']);
 // Re-read to detect source replacement during execution. No file path or
 // source data is emitted. A matching digest is not independent provenance.
 parsePrivateBytes(readPrivateFile(root,opts.fixture),opts['fixture-sha256']);
 console.log('PRIVATE_EXACT_HEAD_REPLAY '+JSON.stringify(result));
 return result.mismatchCount?1:2;
}
const SAFE_ERRORS=new Set(['ARGUMENTS_INVALID','REQUIRED_PRIVATE_INPUTS_MISSING',
 'EXPECTED_CANDIDATE_SHA_INVALID','CANDIDATE_SHA_MISMATCH','WORKTREE_NOT_CLEAN',
 'REPOSITORY_ROOT_MISMATCH','GIT_IDENTITY_UNAVAILABLE','EXPECTED_FIXTURE_SHA_INVALID',
 'FIXTURE_BYTE_LIMIT','FIXTURE_SHA_MISMATCH','FIXTURE_JSON_INVALID',
 'FIXTURE_MUST_BE_OUTSIDE_REPOSITORY','FIXTURE_CHANGED_DURING_READ','FIXTURE_UNAVAILABLE']);
if(require.main===module){
 try{process.exitCode=main(process.argv.slice(2));}
 catch(e){const code=SAFE_ERRORS.has(e?.message)?e.message:'PRIVATE_REPLAY_VALIDATION_FAILED';console.log('PRIVATE_EXACT_HEAD_REPLAY HOLD '+code);process.exitCode=code==='REQUIRED_PRIVATE_INPUTS_MISSING'?2:1;}
}
module.exports={assertCandidateState,parsePrivateBytes,readPrivateFile,summarize,parseArgs};
