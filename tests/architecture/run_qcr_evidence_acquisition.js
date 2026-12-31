'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const cp=require('node:child_process');
const root=path.join(__dirname,'../..');
const program=JSON.parse(fs.readFileSync(path.join(root,'governance/qualification-90-day-program-20261027.json'),'utf8'));
const registry=JSON.parse(fs.readFileSync(path.join(root,'governance/qcr-issue-registry-20261027.json'),'utf8'));
const {makeAcquisitionPack}=require('../../src/production-readiness/qcr-evidence-acquisition');
const {markdown,execute}=require('../../tools/qcr-evidence-acquisition');
let count=0;
const x=makeAcquisitionPack(program,registry,{asOf:'2026-10-28'});
assert.equal(x.status,'REQUEST_PACK_READY_NOT_SENT');count++;
assert.equal(x.requestCount,36);assert.equal(x.streamCount,12);count+=2;
assert.equal(x.pendingIndependentEvidence,36);assert.equal(x.independentlyApprovedCount,0);count+=2;
assert.equal(x.requests.length,36);count++;
assert.equal(new Set(x.requests.map(r=>r.requestId)).size,36);count++;
for(const req of x.requests){
 assert.match(req.requestId,/^Q(?:0[1-9]|1[0-2]):[A-Za-z0-9_]+$/);
 assert.equal(req.requestSent,false);
 assert.equal(req.externalEvidenceReceived,false);
 assert.equal(req.independentlyAuthenticated,false);
 assert.equal(req.independentlyApproved,false);
 assert.equal(req.actualPersonAssigned,false);
 assert.equal(req.artifactSha256,null);
 assert.equal(req.protectedEvidenceLocation,null);
 assert.equal(req.status,'REQUEST_PREPARED_NOT_SENT');
 assert.match(req.issueUrl,/^https:\/\/github.com\/turkialeid2030\/startak-real-estate\/issues\/(75\d|76[01])$/);
 assert(req.requestTextAr.includes('لا تُرسل الملفات السرية إلى GitHub العام.'));
 count+=11;
}
assert.equal(x.releaseAuthorized,false);
assert.equal(x.commercialGoLiveAuthorized,false);
assert.equal(x.professionalAppraisalAuthorized,false);
assert.equal(x.productionAiAuthorized,false);
assert.equal(x.transactionAuthorized,false);count+=5;
assert.ok(markdown(x).includes('**الحالة: HOLD / NOT_AUTHORIZED.**'));count++;
assert.equal(execute(['--as-of=2026-10-28','--json']).requestCount,36);count++;
for(const args of [['--markdown','--json'],['--as-of=2026-10-28','--as-of=2026-10-29'],['--bad']]){
 assert.throws(()=>execute(args));count++;
}
assert.equal(makeAcquisitionPack(program,registry,{asOf:'2026-02-31'}).status,'INVALID_QCR_INPUT');count++;
const corrupt=structuredClone(registry);corrupt.mapping[0].issue=760;
assert.equal(makeAcquisitionPack(program,corrupt,{asOf:'2026-10-28'}).status,'INVALID_QCR_INPUT');count++;
const escalate=structuredClone(program);escalate.serviceBoundary.commercialGoLiveAuthorized=true;
assert.equal(makeAcquisitionPack(escalate,registry,{asOf:'2026-10-28'}).status,'INVALID_QCR_INPUT');count++;
const omitted=structuredClone(program);omitted.workstreams[0].evidenceRequired.pop();
const incomplete=makeAcquisitionPack(omitted,registry,{asOf:'2026-10-28'});
assert.equal(incomplete.status,'INVALID_QCR_INPUT');assert.equal(incomplete.requests.length,0);count+=2;
const redirected=structuredClone(registry);redirected.mapping[0].issue=999;redirected.mapping[0].url='https://github.com/turkialeid2030/startak-real-estate/issues/999';
const misrouted=makeAcquisitionPack(program,redirected,{asOf:'2026-10-28'});
assert.equal(misrouted.status,'INVALID_QCR_INPUT');assert.equal(misrouted.requests.length,0);count+=2;
const cli=cp.spawnSync(process.execPath,[path.join(root,'tools/qcr-evidence-acquisition.js'),'--as-of=2026-10-28','--json'],{encoding:'utf8',timeout:15000});
assert.equal(cli.status,0,cli.stderr);assert.equal(JSON.parse(cli.stdout).requestCount,36);count+=2;
const md=cp.spawnSync(process.execPath,[path.join(root,'tools/qcr-evidence-acquisition.js'),'--as-of=2026-10-28','--markdown'],{encoding:'utf8',timeout:15000});
assert.equal(md.status,0,md.stderr);assert(md.stdout.includes('Q12'));count+=2;
const bad=cp.spawnSync(process.execPath,[path.join(root,'tools/qcr-evidence-acquisition.js'),'--as-of=2026-02-31'],{encoding:'utf8',timeout:15000});
assert.equal(bad.status,2);count++;
// Every stream must retain usable scope and acceptance text in its request.
let contentChecks=0;
for(let i=0;i<program.workstreams.length;i++){
 for(const field of ['titleAr','acceptanceAr']){
  for(const value of [undefined,null,42,'','   ','x'.repeat(4097),'a\nb','a|b']){
   const bad=structuredClone(program);
   bad.workstreams[i][field]=value;
   const result=makeAcquisitionPack(bad,registry,{asOf:'2026-11-30'});
   assert.equal(result.status,'INVALID_QCR_INPUT');
   assert.equal(result.requests.length,0);
   assert.equal(result.commercialGoLiveAuthorized,false);
   assert(result.errors.includes('WORKSTREAM_REQUEST_CONTENT_INVALID:'+bad.workstreams[i].id+':'+field));
   contentChecks+=4;
  }
 }
}
console.log('QCR_REQUEST_CONTENT_VALIDATION=PASS checks='+contentChecks);
let scheduleRoleChecks=0;
for(const epoch of [undefined,null,'2026-11-30','2026-02-31','2026-10-27T00:00:00Z','']){
 const bad=structuredClone(program);bad.preparedAt=epoch;
 const result=makeAcquisitionPack(bad,registry,{asOf:'2026-11-30'});
 assert.equal(result.status,'INVALID_QCR_INPUT');assert.equal(result.requests.length,0);
 assert(result.errors.includes('PROGRAM_DATE_ID_MISMATCH'));scheduleRoleChecks+=3;
}
for(let i=0;i<program.workstreams.length;i++){
 for(const field of ['responsibleRole','accountableRole','informedRole']){
  for(const value of [undefined,null,42,'','   ','x'.repeat(513),'a\nb','a|b']){
   const bad=structuredClone(program);bad.workstreams[i][field]=value;
   const result=makeAcquisitionPack(bad,registry,{asOf:'2026-11-30'});
   assert.equal(result.status,'INVALID_QCR_INPUT');assert.equal(result.requests.length,0);
   assert.equal(result.commercialGoLiveAuthorized,false);
   assert(result.errors.includes('WORKSTREAM_ROLE_CONTENT_INVALID:'+bad.workstreams[i].id+':'+field));scheduleRoleChecks+=4;
  }
 }
}
console.log('QCR_SCHEDULE_ROLE_VALIDATION=PASS checks='+scheduleRoleChecks);
console.log('QCR_EVIDENCE_ACQUISITION=PASS request_slots=36 streams=12 checks='+count+' approvals=0 release_authorized=false');

// Coverage is revision-specific and contains no submitted metadata values.
{
 const dir=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'qcr-index-'));
 const file=path.join(dir,'index.json');
 const run=(text)=> {
   fs.writeFileSync(file,text);
   return cp.spawnSync(process.execPath,[path.join(root,'tools/qualification-program-report.js'),'--evidence='+file],{encoding:'utf8'});
 };
 try {
   const probe=JSON.parse(run('{}').stdout);
   const [a,b,c,d,e]=x.requests.map(r=>r.requestId);
   const entry={artifactRef:'SYNTHETIC-REFERENCE',sha256:'c'.repeat(64),observedDate:'2025-01-01'};
   const response=run(JSON.stringify({[a]:entry,[b]:{...entry,candidateCommit:probe.checkoutHead},
     [c]:{...entry,candidateCommit:'invalid'},[d]:{...entry,observedDate:'9999-12-30'},[e]:{...entry,sha256:[entry.sha256]}}));
   assert.equal(response.status,0);
   assert.ok(!response.stdout.includes(entry.artifactRef));
   const result=JSON.parse(response.stdout);
   assert.equal(result.coverage.length,36);
   const state=id=>result.coverage.find(r=>r.requestId===id).state;
   assert.equal(state(a),'UNBOUND_METADATA');
   assert.equal(state(b),probe.checkoutHead?'MATCHED_UNVERIFIED':'UNBOUND_METADATA');
   assert.equal(state(c),probe.checkoutHead?'OTHER_REVISION':'UNBOUND_METADATA');
   assert.equal(state(d),'MISSING_OR_INVALID');
   assert.equal(state(e),'MISSING_OR_INVALID');
   assert.equal(result.counts.independentlyAuthenticatedEvidence,0);
   assert.equal(result.acceptanceGranted,false);
   assert.equal(result.revisionWorkstreams.length,12);
   assert.equal(result.revisionWorkstreams.reduce((n,s)=>n+s.remaining,0),36-result.matchedUnverified);
   const full=Object.fromEntries(x.requests.map(r=>[r.requestId,{...entry,candidateCommit:probe.checkoutHead}]));
   const complete=JSON.parse(run(JSON.stringify(full)).stdout);
   assert.ok(complete.revisionWorkstreams.every(s=>!s.closed&&s.remaining===(probe.checkoutHead?0:3)));
   full[a].candidateCommit='1'.repeat(40);
   const mixed=JSON.parse(run(JSON.stringify(full)).stdout);
   assert.equal(mixed.counts.metadataSubmitted,36);
   assert.ok(mixed.revisionWorkstreams[0].outstanding.includes(a));
   assert.equal(mixed.revisionWorkstreams[0].status,'HOLD_REVISION_EVIDENCE_INCOMPLETE');
   assert.equal(mixed.acceptanceGranted,false);
   const malformed=run('SYNTHETIC-REFERENCE');
   assert.equal(malformed.status,2);
   assert.ok(!malformed.stderr.includes(entry.artifactRef));
 } finally {fs.unlinkSync(file);fs.rmdirSync(dir);}
}
