'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const crypto=require('node:crypto');
const {makeCustodyReviewHandler,issuerBytes,approvalBytes}=require('../../src/market/custody-review');
const custody=require('../../src/market/signed-evidence-custody');
const witness=require('../../src/market/signed-witness-checkpoint');

const origin='https://review.invalid',path='/v1/custody/review';
const revision='a'.repeat(40),environment='LOCAL',tenantId='TEST-TENANT';
const scope={tenantId,caseRef:'CASE-1',evidenceRef:'EVIDENCE-1',sha256:'b'.repeat(64)};
const now='2026-09-04T08:00:00Z';
function party(id){
 const {privateKey,publicKey}=crypto.generateKeyPairSync('ed25519');
 return {trusted:{id,publicKey,tenantId,signerKeyRef:id,revoked:false,
  validFrom:'2026-09-01',validUntil:'2026-09-05'},
  sign:bytes=>crypto.sign(null,bytes,privateKey).toString('base64')};
}
function fixture(){
 const roots=['ROOT-1','ROOT-2','ROOT-3'].map(party);
 const reviewer=party('REVIEWER'),writer=party('WRITER'),service=party('WITNESS');
 const policy={tenantId,environment,revision,epoch:2,witnessId:service.trusted.id,
  issuer:reviewer.trusted,roots:roots.map(r=>r.trusted)};
 const event={sequence:1,kind:'SEALED',actorRef:'ARCHIVIST',observedAt:'2026-09-04T07:55:00Z',
  signerKeyRef:writer.trusted.id,previousHashSha256:null};
 const signature=writer.sign(custody.custodyEventBytes(scope,event));
 const ledger={scope,version:custody.VERSION,events:[{event,signature}]};
 const checkpoint={revision:1,headHashSha256:custody.custodyEventHash(scope,event,signature)};
 const review={observedAt:'2026-09-04T07:59:00Z',expiresAt:'2026-09-04T09:00:00Z'};
 review.signature=reviewer.sign(approvalBytes(policy,policy.issuer,scope,checkpoint,review));
 const votes=roots.slice(0,2).map(r=>({id:r.trusted.id,signature:r.sign(issuerBytes(policy,policy.issuer))}));
 const user={id:'OBSERVER',tenantId,permission:'CUSTODY_REVIEW_READ',scope:{...scope}};
 const config={origin,revision,environment,clock:()=>new Date(now),authenticate:async()=>user,
  loadPolicy:async()=>policy,loadReview:async()=>({review,votes,ledger}),
  resolveSigner:async()=>({...writer.trusted,purpose:'EVIDENCE_CUSTODY_SIGNING'}),
  resolveWitnessSigner:async()=>({...service.trusted,purpose:'EVIDENCE_WITNESS_SIGNING'}),
  loadReceipt:async({challenge,scope})=>{
   const receipt={version:witness.VERSION,scope,challenge,...checkpoint,observedAt:now,signerKeyRef:service.trusted.id};
   return {receipt,signature:service.sign(witness.witnessReceiptBytes(receipt))};
  }};
 return {config,user,votes,policy,review,ledger,checkpoint,service,writer};
}
async function run(f,status=409,url=path,method='GET'){
 const res=await makeCustodyReviewHandler(f.config)(new Request(origin+url,{method}));
 assert.equal(res.status,status);
 assert.equal(res.headers.get('Cache-Control'),'no-store');
 assert.deepEqual(await res.json(),{decision:'HOLD_NOT_AUTHORIZED',localIntegrityMatched:status===200,
  independentEvidenceAccepted:false,productionAuthorized:false});
}
test('Local signed read-only review matches without accepting evidence',()=>run(fixture(),200));
test('Only the entitled GET reaches storage',async()=>{
 const f=fixture();let reads=0;
 f.config.loadPolicy=async()=>{reads++;return f.policy};
 await run(f,405,path,'POST');
 await run(f,404,path+'?tenant=TEST');
 f.user.permission='OTHER';
 await run(f,403);
 f.user.permission='CUSTODY_REVIEW_READ';f.user.tenantId='OTHER';
 await run(f,403);
 assert.equal(reads,0);
});
for(const [label,change] of Object.entries({
 'missing vote':f=>f.votes.pop(),
 'repeated vote':f=>f.votes[1]=f.votes[0],
 'inactive root':f=>f.policy.roots[0].revoked=true,
 'root key reused':f=>f.policy.roots[2].publicKey=f.policy.roots[0].publicKey,
 'different epoch':f=>f.policy.epoch++,
 'changed build':f=>f.policy.revision='b'.repeat(40),
 'different environment':f=>f.policy.environment='OTHER',
 'inactive reviewer':f=>f.policy.issuer.revoked=true,
 'expired approval':f=>f.config.clock=()=>new Date(f.review.expiresAt),
 'different approval':f=>f.review.signature=f.votes[0].signature,
 'reviewer also reader':f=>f.user.id=f.policy.issuer.id,
 'witness not assigned':f=>f.policy.witnessId='OTHER',
 'witness also writer':f=>f.writer.trusted.id=f.service.trusted.id,
 'service offline':f=>f.config.loadReceipt=async()=>{throw Error('unavailable')},
 'different case':f=>f.user.scope.caseRef='OTHER',
 'different checkpoint':f=>f.checkpoint.headHashSha256='c'.repeat(64),
 'missing ledger':f=>f.ledger.events=[],
 'changed ledger':f=>f.ledger.events[0].event.actorRef='OTHER'
}))test('Review held for '+label,async()=>{const f=fixture();change(f);await run(f);});

test('Loopback HTTP adapter returns only the local review decision',async t=>{
 const http=require('node:http');
 const f=fixture();
 const handle=makeCustodyReviewHandler(f.config);
 // The test adapter represents the trusted HTTPS terminator on loopback.
 const server=http.createServer(async(req,res)=>{
  const result=await handle(new Request(origin+req.url,{method:req.method}));
  res.writeHead(result.status,Object.fromEntries(result.headers));
  res.end(await result.text());
 });
 await new Promise((resolve,reject)=>server.once('error',reject).listen(0,'127.0.0.1',resolve));
 t.after(()=>new Promise(resolve=>server.close(resolve)));
 const url='http://127.0.0.1:'+server.address().port+path;
 for(const [permission,status] of [['CUSTODY_REVIEW_READ',200],['NONE',403]]){
  f.user.permission=permission;
  const response=await fetch(url,{redirect:'error'});
  assert.equal(response.status,status);
  assert.equal(response.headers.get('cache-control'),'no-store');
  assert.deepEqual(await response.json(),{decision:'HOLD_NOT_AUTHORIZED',localIntegrityMatched:status===200,
   independentEvidenceAccepted:false,productionAuthorized:false});
 }
});
