'use strict';
// Opt-in local integration exercise. No external cluster or real evidence.
const assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process');
const crypto=require('node:crypto');
const fs=require('node:fs');
const path=require('node:path');
const {Pool}=require('pg');
const {makePostgresCustodyStore}=require('../src/market/postgres-custody-store');
const chain=require('../src/market/signed-evidence-custody');
const {makeRecoveryCustodian}=require('./disposable-recovery-custodian.cjs');
const inventory=require('../src/market/signed-restore-inventory');
const {makeCustodyReviewHandler,issuerBytes,approvalBytes}=require('../src/market/custody-review');

const root=path.resolve(__dirname,'..');
const git=(...args)=>execFileSync('git',args,{cwd:root,encoding:'utf8'}).trim();
const digest=data=>crypto.createHash('sha256').update(data).digest('hex');
const iso=delta=>new Date(Date.now()+delta).toISOString();
const role='drill_reader_writer',database='postgres',port=5432;
const tenantId='TEST-A',environment='DISPOSABLE',origin='https://review.invalid';
const scope={tenantId,caseRef:'CASE-1',evidenceRef:'DOC-1',sha256:digest('Synthetic document A')};

function signer(id,purpose){
 const {privateKey,publicKey}=crypto.generateKeyPairSync('ed25519');
 const trusted={tenantId,id,signerKeyRef:id,purpose,publicKey,revoked:false,
  validFrom:iso(-3600000),validUntil:iso(3600000)};
 return {trusted,sign:data=>crypto.sign(null,data,privateKey).toString('base64')};
}
function append(writer,recordScope,previous,actorRef,observedAt){
 const events=previous?.ledger.events??[];
 const event={sequence:events.length+1,kind:previous?'RECHECKED':'SEALED',actorRef,observedAt,
  signerKeyRef:writer.trusted.id,previousHashSha256:previous?.checkpoint.headHashSha256??null};
 const signature=writer.sign(chain.custodyEventBytes(recordScope,event));
 return {
  ledger:{version:chain.VERSION,scope:recordScope,events:[...events,{event,signature}]},
  checkpoint:{revision:event.sequence,headHashSha256:chain.custodyEventHash(recordScope,event,signature)}
 };
}
function reviewFixture(revision,checkpoint,service){
 const roots=['ROOT-1','ROOT-2','ROOT-3'].map(id=>signer(id,'ROOT'));
 const issuer=signer('REVIEWER','INDEPENDENT_ASSURANCE');
 const policy={tenantId,environment,revision,epoch:1,roots:roots.map(x=>x.trusted),
  issuer:issuer.trusted,witnessId:service.id};
 const votes=roots.slice(0,2).map(x=>({id:x.trusted.id,signature:x.sign(issuerBytes(policy,policy.issuer))}));
 const review={observedAt:iso(0),expiresAt:iso(1800000)};
 review.signature=issuer.sign(approvalBytes(policy,policy.issuer,scope,checkpoint,review));
 return async(store,writer,available)=>{
  const handle=makeCustodyReviewHandler({
   origin,revision,environment,authenticate:async()=>({id:'READER',permission:'CUSTODY_REVIEW_READ',tenantId,scope}),
   loadPolicy:async()=>policy,resolveSigner:async()=>writer.trusted,resolveWitnessSigner:service.resolve,
   loadReview:async s=>({votes,review,ledger:await store.loadLedger(s)}),
   loadReceipt:service.loadReceipt
  });
  const response=await handle(new Request(origin+'/v1/custody/review'));
  assert.equal(response.status,available?200:409);
  assert.deepEqual(await response.json(),{decision:'HOLD_NOT_AUTHORIZED',localIntegrityMatched:available,
   independentEvidenceAccepted:false,productionAuthorized:false});
 };
}

async function run(){
 assert.equal(process.argv[2],'--disposable-local');
 assert.equal(process.platform,'linux');
 assert.notEqual(process.getuid(),0);
 const bin=process.env.STARTAK_PG_BIN;
 assert(bin&&path.isAbsolute(bin));
 const revision=git('rev-parse','HEAD');
 assert.equal(git('status','--porcelain','--','src','tools','docs/recovery/sql'),'');
 const rootDir=fs.mkdtempSync('/tmp/startak-drill-');
 const env={HOME:rootDir,LC_ALL:'C',PATH:'/usr/bin:/bin'};
 const command=(name,args)=>execFileSync(path.join(bin,name),args,{env,stdio:['ignore','pipe','pipe']});
 const evidence={revision,localOnly:true,synthetic:true,productionAuthorized:false,
  independentlyQualified:false,decision:'HOLD_NOT_AUTHORIZED',steps:[],witnessRecoveries:[]};
 const service=makeRecoveryCustodian(rootDir,revision);
 let active,pool,store;
 const dump=path.join(rootDir,'backup.dump');
 const connection=['-h',rootDir,'-p',String(port),'-U','postgres','-d',database];
 const control=(dir,...args)=>command('pg_ctl',['-D',dir,'-w',...args]);
 function start(name,initialize){
  const dir=path.join(rootDir,name);
  if(initialize)command('initdb',['-D',dir,'--no-locale','-E','UTF8','-U','postgres','--auth-local=trust','--auth-host=reject']);
  active=dir;
  control(dir,'-l',dir+'/server.log','-o',"-k "+rootDir+" -c listen_addresses='' -p "+port,'start');
 }
 async function stop(){
  if(pool){await pool.end();pool=null;}
  if(active&&fs.existsSync(active+'/postmaster.pid'))control(active,'-m','fast','stop');
  active=null;
 }
 function admin(sql){return command('psql',[...connection,'-X','-v','ON_ERROR_STOP=1','-Atc',sql]).toString().trim();}
 function prepare(){
  assert.equal(admin('SHOW listen_addresses'),'');
  admin('CREATE ROLE '+role+' LOGIN NOSUPERUSER NOBYPASSRLS NOINHERIT NOCREATEDB NOCREATEROLE');
 }
 function connect(){
  pool=new Pool({host:rootDir,port,user:role,database,max:3,ssl:false,connectionTimeoutMillis:5000,statement_timeout:5000});
  store=makePostgresCustodyStore({pool,expectedDatabase:database,expectedRole:role});
 }
 const grant=()=>admin('GRANT USAGE ON SCHEMA public TO '+role+'; GRANT SELECT, INSERT, UPDATE ON public.startak_evidence_custody TO '+role);
 const write=(s,next,previous)=>store.compareAndAppend({scope:s,candidate:next.ledger,
  expectedRevision:previous?.checkpoint.revision??0,expectedHeadHashSha256:previous?.checkpoint.headHashSha256??null});
 try{
  evidence.engine=command('postgres',['--version']).toString().trim();
  start('primary',true);
  prepare();
  admin(fs.readFileSync(path.join(root,'docs/recovery/sql/controlled-custody-ledger-v1.sql'),'utf8'));
  grant();connect();
  const writer=signer('WRITER','EVIDENCE_CUSTODY_SIGNING');
  const first=append(writer,scope,null,'AUTHOR',iso(-30000));
  assert.equal(await write(scope,first),true);
  const other={...scope,tenantId:'TEST-B',sha256:digest('Synthetic document B')};
  assert.equal(await store.loadLedger(other),null);
  const second=append(signer('WRITER-B','EVIDENCE_CUSTODY_SIGNING'),other,null,'AUTHOR-B',iso(-30000));
  assert.equal(await write(other,second),true);
  const contenders=['CHECK-A','CHECK-B'].map(id=>append(writer,scope,first,id,iso(-20000)));
  const results=await Promise.all(contenders.map(c=>write(scope,c,first)));
  assert.deepEqual([...results].sort(),[false,true]);
  const winner=contenders[results.indexOf(true)];
  await service.provision(scope,winner.checkpoint);
  assert.equal(await service.resolve({tenantId:other.tenantId,signerKeyRef:service.id}),null);
  assert.equal(await service.resolve({tenantId,signerKeyRef:'UNKNOWN'}),null);
  const review=reviewFixture(revision,winner.checkpoint,service);
  await review(store,writer,true);
  await assert.rejects(service.loadReceipt({scope:other,challenge:'a'.repeat(64)}),/WITNESS_REFUSED/);
  evidence.steps.push('INITIAL_SIGNED_REVIEW_AND_SCOPE_BINDING');
  evidence.steps.push('ONE_APPEND_COMMITTED_OF_TWO');
  async function confirm(stage){
   assert.deepEqual(await store.loadLedger(scope),winner.ledger);
   assert.deepEqual(await store.loadLedger(other),second.ledger);
   assert.equal(await store.loadLedger({...scope,caseRef:'EMPTY'}),null);
   await service.stop();
   await review(store,writer,false);
   if(!evidence.missingBackupHeld){
    await service.checkMissingBackup();
    await review(store,writer,false);
    evidence.missingBackupHeld=true;
   }
   const started=performance.now();
   await service.restore();
   await review(store,writer,true);
   evidence.witnessRecoveries.push({stage,samePublicKey:true,checkpointConfirmed:true,
    offlineReviewHeld:true,restoreAndReviewMs:Math.round(performance.now()-started)});
   evidence.steps.push(stage);
  }
  await confirm('PRIMARY_SCOPES_AND_SIGNED_REVIEW');
  const before=admin('SELECT pg_postmaster_start_time()');
  const restart=performance.now();
  await stop();start('primary',false);connect();
  assert.notEqual(admin('SELECT pg_postmaster_start_time()'),before);
  await confirm('RESTART_SCOPES_AND_SIGNED_REVIEW');
  evidence.restartAndReviewMs=Math.round(performance.now()-restart);
  const snapshotAt=iso(0);
  command('pg_dump',[...connection,'--format=custom','--no-owner','--no-acl','--file',dump]);
  const backupRef=digest(fs.readFileSync(dump));
  const auditor=signer('AUDITOR','BACKUP_INVENTORY_SIGNING');
  const manifest={version:inventory.VERSION,tenantId,caseRef:scope.caseRef,inventoryRef:'LOCAL-1',
   backupRef,snapshotAt,signedAt:iso(0),signerKeyRef:auditor.trusted.id,
   entries:[{evidenceRef:scope.evidenceRef,sha256:scope.sha256}]};
  const signed={inventory:manifest,signature:auditor.sign(inventory.signedInventoryBytes(manifest))};
  await stop();
  const restore=performance.now();
  const proof=await inventory.verifySignedRestoreInventory(signed,{tenantId,caseRef:scope.caseRef,
   inventoryRef:manifest.inventoryRef,resolveSigner:async()=>auditor.trusted,maxAgeSeconds:600});
  assert.equal(proof.signatureVerified,true);
  assert.equal(proof.inventory.backupRef,digest(fs.readFileSync(dump)));
  evidence.steps.push('SIGNED_BACKUP_REFERENCE');
  start('restored',true);prepare();
  command('pg_restore',[...connection,'--exit-on-error','--no-owner','--no-acl',dump]);
  grant();connect();
  await confirm('FRESH_CLUSTER_SCOPES_AND_SIGNED_REVIEW');
  const recovered=await store.loadLedger(scope);
  assert.deepEqual(proof.inventory.entries,[{evidenceRef:recovered.scope.evidenceRef,sha256:recovered.scope.sha256}]);
  assert.equal(await write(scope,contenders[results.indexOf(false)],first),false);
  evidence.steps.push('STALE_APPEND_REFUSED_AFTER_RESTORE');
  evidence.restoreAndReviewMs=Math.round(performance.now()-restore);
  await service.dispose();
  await assert.rejects(service.restore(),/CUSTODIAN_OFFLINE/);
  assert.equal(await service.resolve({tenantId,signerKeyRef:service.id}),null);
  await review(store,writer,false);
  evidence.steps.push('CUSTODIAN_EXIT_HOLDS_REVIEW');
  evidence.custodian={separateProcess:true,registrationPinned:true,
   wrongTenantRejected:true,unknownSignerRejected:true,closedReviewHeld:true,
   externalIdentityVerified:false,hostLossRecoveryTested:false};
  evidence.backupSha256=backupRef;
  evidence.completedAt=new Date().toISOString();
 }finally{
  try{await service.dispose();}finally{await stop();}
  fs.rmSync(rootDir,{recursive:true});
 }
 evidence.temporaryClusterRemoved=!fs.existsSync(rootDir);
 console.log(JSON.stringify(evidence,null,2));
}
run().catch(e=>{
 console.error('LOCAL_DRILL_INCOMPLETE',e.code||e.name,e.stack?.match(/custody-restart-drill\.cjs:\d+/)?.[0]);
 process.exitCode=1;
});
