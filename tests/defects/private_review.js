'use strict';
// Local simulations only. Signatures use ephemeral keys, never customer records.
const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),crypto=require('node:crypto');
const {createPrivateReviewService,transferRef}=require('../../src/server/private-review');
const {approvalBytes,issuerBytes}=require('../../src/market/custody-review');
const custody=require('../../src/market/signed-evidence-custody');
const witness=require('../../src/market/signed-witness-checkpoint');
const {pack}=require('../../src/market/prospective-vault');
const {propertyTag}=require('../../src/market/prospective-dashboard');
const program=require('../../governance/qualification-90-day-program-20261027.json');
const ids=program.workstreams.flatMap(w=>w.evidenceRequired.map(e=>w.id+':'+e));
const revision='a'.repeat(40),environment='DISPOSABLE',tenantId='LOCAL';
const iso=delta=>new Date(Date.now()+delta).toISOString();
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
function party(id,purpose){
 const {privateKey,publicKey}=crypto.generateKeyPairSync('ed25519');
 return {pub:{id,publicKey,tenantId,signerKeyRef:id,purpose,validFrom:iso(-600000),validUntil:iso(600000),revoked:false},
  sign:b=>crypto.sign(null,b,privateKey).toString('base64')};
}
function fixture(root){
 const source=path.join(root,'source'),target=path.join(root,'target');
 for(const dir of [source,target])fs.mkdirSync(dir,{mode:0o700});
 const roots=['ROOT1','ROOT2','ROOT3'].map(id=>party(id,'ROOT'));
 const writer=party('WRITER','EVIDENCE_CUSTODY_SIGNING'),reviewer=party('REVIEWER','INDEPENDENT_ASSURANCE');
 const service=party('WITNESS','EVIDENCE_WITNESS_SIGNING');
 const policy={tenantId,revision,environment,epoch:1,roots:roots.map(x=>x.pub),issuer:reviewer.pub,witnessId:service.pub.id};
 const votes=roots.slice(0,2).map(x=>({id:x.pub.id,signature:x.sign(issuerBytes(policy,policy.issuer))}));
 const grant={source,target,revision,environment,tenantId,caseRef:'DEMO',operatorId:'READER',rightsRef:'SIMULATED',
  permission:'CUSTODY_REVIEW_READ',appendPermission:'FOLLOWUP_SYNC_APPEND',country:'SA',stage:'REVIEW',additionalCost:false,expiresAt:iso(300000),
  propertyRef:'demo-1',asOf:'2025-02-01',history:[],evidence:{}};
 const records=new Map();
 function approve(evidenceRef,sha256){
  const scope={tenantId,caseRef:grant.caseRef,evidenceRef,sha256};
  const event={sequence:1,kind:'SEALED',actorRef:'WRITER',signerKeyRef:'WRITER',observedAt:iso(-5000),previousHashSha256:null};
  const signature=writer.sign(custody.custodyEventBytes(scope,event));
  const ledger={version:custody.VERSION,scope,events:[{event,signature}]};
  const checkpoint={revision:1,headHashSha256:custody.custodyEventHash(scope,event,signature)};
  const review={observedAt:iso(-1000),expiresAt:iso(300000)};
  review.signature=reviewer.sign(approvalBytes(policy,policy.issuer,scope,checkpoint,review));
  records.set(evidenceRef,{checkpoint,ledger,review,votes});
 }
 const config={revision,environment,authorize:async(session,action)=>session===true?{...grant,action}:null,
  attestMounts:async()=>true,custody:{loadPolicy:async()=>policy,loadReview:async s=>records.get(s.evidenceRef),
   resolveSigner:async()=>writer.pub,resolveWitnessSigner:async()=>service.pub,
   loadReceipt:async({scope,challenge})=>{
    const receipt={version:witness.VERSION,scope,challenge,...records.get(scope.evidenceRef).checkpoint,
     observedAt:iso(0),signerKeyRef:service.pub.id};
    return {receipt,signature:service.sign(witness.witnessReceiptBytes(receipt))};
   }}};
 return {grant,config,approve,records,service,source,target,api:createPrivateReviewService(config)};
}
async function run(root){
 const {source,target,grant,config,approve,records,service,api}=fixture(root);
 const secret=crypto.randomUUID(),seal='c'.repeat(64);
 const inbound=path.join(source,'startak-private-followup.json');
 const denied=p=>assert.rejects(p,/^Error: PRIVATE_REVIEW_HELD$/);
 async function stage(n){
  const data={version:1,head:revision,asOf:grant.asOf,utc:'2025-02-01T11:00:00.000Z',seal,report:null,
   slots:Array.from({length:100},(_,i)=>({tag:propertyTag(seal,'demo-'+i),matched:i<n,state:'POINT',range:true}))};
  const witness=sha(JSON.stringify(data));
  const text=await pack({propertyRef:grant.propertyRef,head:revision,asOf:grant.asOf},data,witness,secret);
  fs.writeFileSync(inbound,text,{mode:0o600});
  grant.history.push({cipherSha256:sha(text),witness});
  approve(transferRef(grant),sha(text));return text;
 }
 const first=await stage(2);
 const replayed={...config,custody:{...config.custody,loadReceipt:async q=>config.custody.loadReceipt({...q,challenge:'b'.repeat(64)})}};
 await denied(createPrivateReviewService(replayed).sync(true,secret));
 const replaced={...config,attestMounts:async()=>{
  fs.renameSync(target,target+'-old');fs.mkdirSync(target,{mode:0o700});return true;
 }};
 await denied(createPrivateReviewService(replaced).sync(true,secret));
 fs.rmdirSync(target);fs.renameSync(target+'-old',target);
 await denied(api.sync(false,secret));
 for(const [key,value] of Object.entries({country:'OTHER',stage:'PRODUCTION',additionalCost:true,expiresAt:iso(-2000),
   appendPermission:'READ_ONLY',tenantId:'OTHER',revision:'d'.repeat(40),target:source,permission:'OTHER'})){
  const old=grant[key];grant[key]=value;await denied(api.sync(true,secret));grant[key]=old;
 }
 await denied(createPrivateReviewService({...config,attestMounts:async()=>false}).sync(true,secret));
 service.pub.revoked=true;await denied(api.sync(true,secret));service.pub.revoked=false;
 const ref=transferRef(grant),record=records.get(ref),original=record.review.signature;
 record.review.signature=record.votes[0].signature;await denied(api.sync(true,secret));record.review.signature=original;
 await denied(api.sync(true,crypto.randomUUID()));
 assert.equal(fs.readdirSync(target).length,0);
 const done=await api.sync(true,secret);
 assert.equal(done.status,'COPIED');assert.equal(done.productionAuthorized,false);
 assert.equal((await api.sync(true,secret)).status,'CURRENT');
 const out=path.join(target,fs.readdirSync(target)[0]);
 assert.equal(fs.readFileSync(out,'utf8'),first);
 assert.equal(fs.statSync(out).mode&0o077,0);
 await stage(1);await denied(api.sync(true,secret));grant.history.pop();
 const second=await stage(3);
 const revoke={...config};let calls=0;
 revoke.authorize=async(...args)=>++calls===1?config.authorize(...args):null;
 await denied(createPrivateReviewService(revoke).sync(true,secret));
 assert.equal(fs.readdirSync(target).length,1);
 fs.writeFileSync(inbound,second+' ');await denied(api.sync(true,secret));
 fs.writeFileSync(inbound,second);
 const results=await Promise.allSettled([api.sync(true,secret),api.sync(true,secret)]);
 assert.equal(results.filter(x=>x.value?.status==='COPIED').length,1);
 assert.equal(fs.readdirSync(target).length,2);
 assert.equal(fs.readFileSync(out,'utf8'),first);
 grant.history.pop();fs.writeFileSync(inbound,first);await denied(api.sync(true,secret));
 console.log('Local encrypted sync, replay, downgrade, concurrency, scope, revocation, signature and mutation checks passed.');
 const file=id=>path.join(source,id.replace(':','--')+'.bin');
 for(const id of ids){
  fs.writeFileSync(file(id),id,{mode:0o600});grant.evidence[id]=sha(id);approve(id,sha(id));
 }
 const all=await api.reviewEvidence(true);
 assert.equal(all.matched,36);assert.equal(all.independentEvidenceAccepted,false);
 assert.equal(all.decision,'HOLD_NOT_AUTHORIZED');
 fs.unlinkSync(file(ids[0]));fs.symlinkSync(file(ids[1]),file(ids[0]));
 for(const id of ids.slice(2,4)){fs.writeFileSync(file(id),'shared');grant.evidence[id]=sha('shared');approve(id,sha('shared'));}
 delete grant.evidence[ids[4]];fs.chmodSync(file(ids[5]),0o644);
 const partial=await api.reviewEvidence(true);
 assert.equal(partial.matched,31);
 assert.deepEqual(partial.slots.slice(0,6).map(s=>s.status),['HELD','INTEGRITY_MATCHED','SHARED_REVIEW_REQUIRED','SHARED_REVIEW_REQUIRED','MISSING','HELD']);
 console.log('36 synthetic signed slots exercised; shared, missing, linked and non-private artifacts held without approval.');
}
const root=fs.mkdtempSync(path.join(os.tmpdir(),'private-review-'));
run(root).catch(err=>{console.error(err);process.exitCode=1;}).finally(()=>fs.rmSync(root,{recursive:true,force:true}));
