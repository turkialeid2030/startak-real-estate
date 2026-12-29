'use strict';
// Operator-only service. No HTTP route, network client, trust bootstrap or automatic polling.
// Authentication, mount attestation and live custody adapters belong to the trusted host.
const fs=require('node:fs');
const path=require('node:path');
const {createHash,randomUUID}=require('node:crypto');
const {makeCustodyReviewHandler}=require('../market/custody-review');
const {importTransfer}=require('../market/prospective-vault');
const {assertPlainJson}=require('../validation/plain-json-boundary');
const {strictCalendarDateMs:time}=require('../validation/strict-calendar-instant');
const {assessQualificationProgram}=require('../production-readiness/qualification-program-gate');
const program=require('../../governance/qualification-90-day-program-20261027.json');
const ids=program.workstreams.flatMap(w=>w.evidenceRequired.map(e=>w.id+':'+e));
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const digest=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const ref=v=>typeof v==='string'&&/^[A-Za-z0-9_.:-]{2,128}$/.test(v);
const hold={decision:'HOLD_NOT_AUTHORIZED',independentEvidenceAccepted:false,productionAuthorized:false};
const check=v=>{if(!v)throw Error('PRIVATE_REVIEW_HELD');};
const limit=132096;
function mount(dir){
 const repo=path.resolve(__dirname,'../..');
 check(typeof dir==='string'&&path.isAbsolute(dir)&&dir===fs.realpathSync(dir));
 check(dir!==repo&&!dir.startsWith(repo+path.sep)&&!repo.startsWith(dir+path.sep));
 const s=fs.statSync(dir);
 check(s.isDirectory()&&s.uid===process.geteuid()&&(s.mode&0o077)===0);
 return [s.dev,s.ino];
}
function read(file,max,hashOnly=false){
 const fd=fs.openSync(file,fs.constants.O_RDONLY|fs.constants.O_NOFOLLOW|fs.constants.O_NONBLOCK);
 try{
  const s=fs.fstatSync(fd);
  check(s.isFile()&&s.nlink===1&&s.uid===process.geteuid()&&!(s.mode&0o077)&&s.size>0&&s.size<=max);
  const buf=Buffer.alloc(Math.min(65536,s.size)),hash=createHash('sha256'),chunks=[];
  let n,total=0;
  while((n=fs.readSync(fd,buf,0,buf.length,null))){
   total+=n;check(total<=s.size);
   hash.update(buf.subarray(0,n));
   if(!hashOnly)chunks.push(Buffer.from(buf.subarray(0,n)));
  }
  const end=fs.fstatSync(fd);
  check(total===s.size&&end.ctimeMs===s.ctimeMs&&end.size===s.size);
  return {hash:hash.digest('hex'),bytes:hashOnly?null:Buffer.concat(chunks)};
 }finally{fs.closeSync(fd);}
}
function publish(dir,name,bytes){
 const tmp=path.join(dir,'.pending-'+randomUUID()),dest=path.join(dir,name);
 const fd=fs.openSync(tmp,'wx',0o600);
 try{
  try{fs.writeFileSync(fd,bytes);fs.fsyncSync(fd);}finally{fs.closeSync(fd);}
  // A racing writer cannot replace a committed slot.
  fs.linkSync(tmp,dest);
 }finally{fs.unlinkSync(tmp);}
 const parent=fs.openSync(dir,fs.constants.O_DIRECTORY|fs.constants.O_RDONLY);
 try{fs.fsyncSync(parent);}finally{fs.closeSync(parent);}
 check(read(dest,limit).hash===sha(bytes));
}
function transferRef(grant){
 return 'SYNC-'+sha(JSON.stringify([grant.revision,grant.environment,grant.tenantId,grant.caseRef,
  grant.rightsRef,grant.propertyRef,grant.asOf,grant.history.map(r=>[r.cipherSha256,r.witness])]));
}
function createPrivateReviewService({revision,environment,authorize,attestMounts,custody}){
 check(typeof revision==='string'&&/^[a-f0-9]{40}$/.test(revision)&&ref(environment));
 check(typeof authorize==='function'&&typeof attestMounts==='function'&&ids.length===36);
 const origin='https://review.invalid';
 async function access(session,action){
  const grant=assertPlainJson(structuredClone(await authorize(session,action)));
  const {tenantId,caseRef,operatorId,source,target,expiresAt}=grant;
  check(grant.action===action&&grant.revision===revision&&grant.environment===environment);
  check([tenantId,caseRef,operatorId,grant.rightsRef].every(ref)&&grant.permission==='CUSTODY_REVIEW_READ');
  check(grant.country==='SA'&&grant.stage==='REVIEW'&&grant.additionalCost===false);
  const locations=[mount(source)];
  if(action==='FOLLOWUP_SYNC'){
   check(grant.appendPermission==='FOLLOWUP_SYNC_APPEND');
   locations.push(mount(target));
   check(source!==target&&!source.startsWith(target+'/')&&!target.startsWith(source+'/'));
   check(JSON.stringify(locations[0])!==JSON.stringify(locations[1]));
  }
  const valid=()=>check(time(expiresAt)>Date.now()&&time(expiresAt)-Date.now()<=86400000);
  valid();
  check(await attestMounts({grant:structuredClone(grant),locations:structuredClone(locations)})===true);
  valid();
  const current=locations.length===2?[mount(source),mount(target)]:[mount(source)];
  check(JSON.stringify(current)===JSON.stringify(locations));
  return {grant,locations};
 }
 async function verify(grant,evidenceRef,sha256){
  const {tenantId,caseRef,operatorId:id,permission}=grant;
  const scope={tenantId,caseRef,evidenceRef,sha256};
  const handle=makeCustodyReviewHandler({...custody,clock:()=>new Date(),origin,revision,environment,
   authenticate:async()=>({id,permission,tenantId,scope})});
  // Invoke the existing verifier in-process. No request is sent to a remote endpoint.
  const res=await handle(new Request(origin+'/v1/custody/review'));
  check(res.status===200&&(await res.json()).localIntegrityMatched===true);
 }
 async function reviewEvidence(session){
  const initial=await access(session,'EVIDENCE_REVIEW');
  const {grant}=initial,slots=[],seen=new Map();
  const entries=grant.evidence;
  check(entries&&typeof entries==='object'&&!Array.isArray(entries)&&Object.keys(entries).every(k=>ids.includes(k)));
  for(const id of ids){
   const slot={id,status:'MISSING'};slots.push(slot);
   if(!Object.hasOwn(entries,id))continue;
   check(time(grant.expiresAt)>Date.now());
   try{
    const expected=entries[id];
    check(digest(expected));
    const {hash}=read(path.join(grant.source,id.replace(':','--')+'.bin'),128*1024*1024,true);
    check(hash===expected);
    if(seen.has(hash)){
     seen.get(hash).status=slot.status='SHARED_REVIEW_REQUIRED';continue;
    }
    seen.set(hash,slot);
    await verify(grant,id,hash);
    check(read(path.join(grant.source,id.replace(':','--')+'.bin'),128*1024*1024,true).hash===hash);
    slot.status='INTEGRITY_MATCHED';
   }catch{slot.status='HELD';}
  }
  check(JSON.stringify(initial)===JSON.stringify(await access(session,'EVIDENCE_REVIEW')));
  const gate=assessQualificationProgram(program,{}, {asOf:new Date().toISOString().slice(0,10)});
  check(gate.technicalPlanningRegistryValid&&gate.counts.evidenceItems===slots.length);
  return {...hold,revision,slots,matched:slots.filter(s=>s.status==='INTEGRITY_MATCHED').length};
 }
 async function sync(session,passphrase){
  const initial=await access(session,'FOLLOWUP_SYNC');
  const {grant}=initial;
  const {source,target,history,propertyRef,asOf}=grant;
  check(Array.isArray(history)&&history.length>0&&history.length<=102);
  check(history.every(r=>digest(r.cipherSha256)&&digest(r.witness)));
  check(new Set(history.map(r=>r.witness)).size===history.length);
  const scope={propertyRef,asOf,head:revision},last=history.at(-1);
  const input=read(path.join(source,'startak-private-followup.json'),limit);
  check(input.hash===last.cipherSha256);
  const prefix='follow-'+sha(JSON.stringify([grant.tenantId,grant.caseRef,revision,environment]))+'-';
  const name=n=>prefix+String(n).padStart(3,'0')+'.json';
  function inspect(){
   const files=fs.readdirSync(target).filter(f=>f.startsWith(prefix)).sort();
   check(files.length===history.length-1||files.length===history.length);
   files.forEach((f,i)=>check(f===name(i+1)&&read(path.join(target,f),limit).hash===history[i].cipherSha256));
   return files.length;
  }
  const count=inspect();
  await verify(grant,transferRef(grant),input.hash);
  const open=async(file,item,prior)=>{
   check(file.hash===item.cipherSha256);
   const text=new TextDecoder('utf-8',{fatal:true}).decode(file.bytes);
   check(Buffer.from(JSON.stringify(JSON.parse(text))).equals(file.bytes));
   return (await importTransfer(scope,text,passphrase,item.witness,prior)).view;
  };
  const n=history.length;
  const previous=n>1?await open(read(path.join(target,name(n-1)),limit),history[n-2]):null;
  const next=await open(input,last,previous);
  if(previous)check(next.utc===previous.utc&&(next.matched>previous.matched||(!previous.report&&next.report)));
  check(JSON.stringify(initial)===JSON.stringify(await access(session,'FOLLOWUP_SYNC')));
  check(read(path.join(source,'startak-private-followup.json'),limit).hash===input.hash&&inspect()===count);
  check(time(grant.expiresAt)>Date.now());
  if(count<n)publish(target,name(n),input.bytes);
  return {...hold,revision,sequence:n,status:count<n?'COPIED':'CURRENT',cipherSha256:input.hash};
 }
 // Avoid surfacing filenames, private references or provider diagnostics.
 const guard=fn=>async(...args)=>{
  try{return await fn(...args);}catch{throw Error('PRIVATE_REVIEW_HELD');}
 };
 return Object.freeze({sync:guard(sync),reviewEvidence:guard(reviewEvidence)});
}
module.exports={createPrivateReviewService,transferRef};
