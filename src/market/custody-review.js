'use strict';
// Server-only review. Trusted adapters supply authenticated scope and the
// current root policy independently of the record being reviewed.
const {KeyObject,verify}=require('node:crypto');
const {strictCalendarDateMs:time}=require('../validation/strict-calendar-instant');
const {makeVerifiedWitnessCheckpointProvider}=require('./signed-witness-checkpoint');
const {verifyCustodyChain}=require('./signed-evidence-custody');

function check(ok){if(!ok)throw Error('CUSTODY_REVIEW_INCOMPLETE');}
function ref(x){
 check(typeof x==='string' && /^[A-Za-z0-9_.:-]{2,128}$/.test(x));
 return x;
}
function keyId(key){
 check(key instanceof KeyObject && key.type==='public' && key.asymmetricKeyType==='ed25519');
 return key.export({format:'der',type:'spki'}).toString('base64');
}
function signed(key,bytes,signature){
 check(typeof signature==='string' && signature.length===88);
 const raw=Buffer.from(signature,'base64');
 check(raw.length===64 && raw.toString('base64')===signature && verify(null,bytes,key,raw));
}
function statement(type,values){
 return Buffer.from('STARTAK:CUSTODY:REVIEW:V1\n'+JSON.stringify([type,...values]));
}
function binding({revision,environment,epoch,tenantId}){
 check(typeof revision==='string' && /^[a-f0-9]{40}$/.test(revision));
 check(Number.isSafeInteger(epoch) && epoch>0);
 return [revision,ref(environment),epoch,ref(tenantId)];
}
function issuerBytes(policy,issuer){
 return statement('ISSUER',[...binding(policy),ref(issuer.id),'INDEPENDENT_ASSURANCE',
  keyId(issuer.publicKey),issuer.validFrom,issuer.validUntil]);
}
function approvalBytes(policy,issuer,scope,checkpoint,review){
 return statement('P0-G',[...binding(policy),ref(issuer.id),ref(scope.caseRef),
  ref(scope.evidenceRef),scope.sha256,checkpoint.revision,checkpoint.headHashSha256,
  review.observedAt,review.expiresAt,'CUSTODY_REVIEWED']);
}
function distinct(actors,keys,party){
 const id=ref(party.id),key=keyId(party.publicKey);
 check(!actors.has(id) && !keys.has(key));
 actors.add(id);keys.add(key);
}
function validAt(party,start,end){
 check(party.revoked===false && time(party.validFrom)<=start && end<=time(party.validUntil));
}
function verifyIssuer(policy,issuer,votes,start,end,actors,keys){
 check(policy.roots.length===3 && votes.length>=2 && votes.length<=3);
 const roots=new Map();
 for(const root of policy.roots){
  distinct(actors,keys,root);
  roots.set(root.id,root);
 }
 distinct(actors,keys,issuer);
 validAt(issuer,start,end);
 const bytes=issuerBytes(policy,issuer);
 for(const vote of votes){
  const root=roots.get(vote.id);
  check(root && roots.delete(vote.id));
  validAt(root,start,end);
  signed(root.publicKey,bytes,vote.signature);
 }
}

// GET carries no record, tenant selector or credentials in the URL. The
// injected authenticator resolves one entitled record, never a caller claim.
function makeCustodyReviewHandler({origin,revision,environment,authenticate,loadPolicy,
 loadReview,loadReceipt,resolveWitnessSigner,resolveSigner,clock=()=>new Date()}){
 check(new URL(origin).origin===origin && origin.startsWith('https://'));
 check([authenticate,loadPolicy,loadReview,loadReceipt,resolveWitnessSigner,resolveSigner,clock]
  .every(fn=>typeof fn==='function'));
 const respond=(status,matched=false)=>Response.json({
  decision:'HOLD_NOT_AUTHORIZED',localIntegrityMatched:matched,
  independentEvidenceAccepted:false,productionAuthorized:false
 },{status,headers:{'Cache-Control':'no-store'}});
 return async function review(request){
  try{
   if(request.url!==origin+'/v1/custody/review')return respond(404);
   if(request.method!=='GET'||request.body!==null)return respond(405);
   const user=await authenticate(request);
   if(!user || user.permission!=='CUSTODY_REVIEW_READ' || user.tenantId!==user.scope?.tenantId)
    return respond(403);
   const scope=Object.freeze({...user.scope});
   const {tenantId,caseRef,evidenceRef,sha256}=scope;
   ref(tenantId);ref(caseRef);ref(evidenceRef);
   check(typeof sha256==='string' && /^[a-f0-9]{64}$/.test(sha256));
   const actors=new Set([ref(user.id)]),keys=new Set();
   const current=await loadPolicy({tenantId,environment,revision});
   check(current.tenantId===tenantId && current.environment===environment && current.revision===revision);
   const policy={tenantId,environment,revision,epoch:current.epoch,roots:current.roots.map(r=>({...r}))};
   binding(policy);
   const witnessId=ref(current.witnessId),issuer={...current.issuer};
   const witness=makeVerifiedWitnessCheckpointProvider({
    clock,loadReceipt,
    resolveWitnessSigner:async query=>{
     const party={...await resolveWitnessSigner(query)};
     check(party.id===witnessId);
     distinct(actors,keys,party);
     return party;
    }
   });
   const checkpoint=await witness.loadCheckpoint(scope);
   check(checkpoint);
   const record=await loadReview(scope);
   const review={...record.review};
   const start=time(review.observedAt),end=time(review.expiresAt),now=clock().getTime();
   check(Number.isFinite(start) && start<=now && now<end && end-start<=86400000);
   verifyIssuer(policy,issuer,record.votes,start,end,actors,keys);
   signed(issuer.publicKey,approvalBytes(policy,issuer,scope,checkpoint,review),review.signature);
   const ledger=structuredClone(record.ledger);
   check(Array.isArray(ledger.events) && ledger.events.length<=1000);
   check(ledger.events.every(({event})=>!actors.has(event.actorRef)));
   const chain=await verifyCustodyChain(ledger,{
    expectedScope:scope,checkpoint,now:new Date(now),maxAgeSeconds:86400,
    resolveSigner:async query=>{
     const party={...await resolveSigner(query)};
     check(!actors.has(ref(party.id)) && !keys.has(keyId(party.publicKey)));
     return party;
    }
   });
   check(chain.integrityVerified && time(ledger.events.at(-1).event.observedAt)<=start);
   const finish=clock().getTime();
   check(finish>=now && finish<end && finish-now<=30000);
   return respond(200,true);
  }catch{return respond(409);}
 };
}
module.exports={makeCustodyReviewHandler,issuerBytes,approvalBytes};
