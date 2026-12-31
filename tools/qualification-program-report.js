#!/usr/bin/env node
'use strict';
// Read-only qualification status; never exports or accepts commercial authority.
const fs=require('node:fs');
const path=require('node:path');
const {assessQualificationProgram}=require('../src/production-readiness/qualification-program-gate');
const root=path.join(__dirname,'..');
const program=JSON.parse(fs.readFileSync(path.join(root,'governance/qualification-90-day-program-20261027.json'),'utf8'));
const MAX_EVIDENCE_INDEX_BYTES=65536;
let evidence={};
if(process.argv.length>3||process.argv[2]&&!process.argv[2].startsWith('--evidence=')){
 console.error('Usage: node tools/qualification-program-report.js [--evidence=/private/path/metadata.json]');
 process.exit(2);
}
if(process.argv[2]){
 const evidencePath=process.argv[2].slice('--evidence='.length);
 if(!path.isAbsolute(evidencePath)||!fs.existsSync(evidencePath)){console.error('Private metadata file must exist at an absolute path.');process.exit(2);}
 const stat=fs.statSync(evidencePath);
 if(!stat.isFile()||stat.size>MAX_EVIDENCE_INDEX_BYTES){
   console.error('Evidence metadata index invalid or exceeds 64 KiB; provide a sanitized index only.');
   process.exit(2);
 }
 try { evidence=JSON.parse(fs.readFileSync(evidencePath,'utf8')); }
 catch { console.error('EVIDENCE_INDEX_UNREADABLE');process.exit(2); }
}
// The reporting day and evidence slots must match the acquisition pack.
// Old unbound metadata can be inventoried, never attributed to this checkout.
const pack=require('./qcr-evidence-acquisition').execute([]);
if(pack.status!=='REQUEST_PACK_READY_NOT_SENT') {
 console.error('QCR_REQUEST_PACK_UNAVAILABLE');process.exit(2);
}
let head=null;
try {
 const git=require('node:child_process').execFileSync;
 const revision=git('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8',stdio:['ignore','pipe','ignore']}).trim();
 if(/^[a-f0-9]{40}$/.test(revision))head=revision;
} catch { /* Source archive without a checkout. */ }
const status=assessQualificationProgram(program,evidence,{asOf:pack.asOf});
const missing=new Set(status.missingEvidenceIds||[]);
const coverage=status.status!=='HOLD_NOT_AUTHORIZED'?[]:pack.requests.map(({requestId,streamId})=>{
 const row=evidence[requestId];
 const state=missing.has(requestId)?'MISSING_OR_INVALID':
  !head||!row.candidateCommit?'UNBOUND_METADATA':
  row.candidateCommit===head?'MATCHED_UNVERIFIED':'OTHER_REVISION';
 return {requestId,streamId,state};
});
// Keep submitted metadata inventory separate from this revision's outstanding slots.
const revisionWorkstreams=(status.workstreams||[]).map(({id,required})=>{
 const slots=coverage.filter(item=>item.streamId===id);
 const matched=slots.filter(item=>item.state==='MATCHED_UNVERIFIED').length;
 return {id,required,matchedUnverified:matched,remaining:required-matched,
  outstanding:slots.filter(item=>item.state!=='MATCHED_UNVERIFIED').map(item=>item.requestId),
  status:matched===required?'INDEPENDENT_REVIEW_REQUIRED':'HOLD_REVISION_EVIDENCE_INCOMPLETE',
  closed:false};
});
console.log(JSON.stringify({...status,asOf:pack.asOf,checkoutHead:head,coverage,revisionWorkstreams,
 matchedUnverified:coverage.filter(item=>item.state==='MATCHED_UNVERIFIED').length,
 acceptanceGranted:false},null,2));
// HOLD due to genuine outstanding external evidence is a correct program
// state, not a software-test failure. Invalid policy must fail.
if(status.status==='INVALID_PROGRAM'||status.status==='INVALID_EVIDENCE_INDEX')process.exitCode=2;
