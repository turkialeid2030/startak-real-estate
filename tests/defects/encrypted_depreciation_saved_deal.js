'use strict';
const assert=require('node:assert/strict');
const {args,scope}=require('../fixtures/synthetic-component-depreciation');
const {saveEncryptedDepreciationDraft:save,loadEncryptedDepreciationDraft:load}=require('../../src/cost/encrypted-depreciation-draft');
const map=new Map(),storage={get:async k=>map.get(k)??null,set:async(k,v)=>{map.set(k,v);}};
const deal={id:scope.caseId,name:'Synthetic compound',mode:'building',inputs:{}};
const index=JSON.stringify([{id:deal.id,name:deal.name}]);
map.set('deals-index',index);map.set('deal:'+deal.id,JSON.stringify(deal));
const opts={storage,dealId:deal.id,propertyRef:scope.propertyRef,passphrase:'synthetic-only-passphrase-42',text:JSON.stringify({...args,report:{transactionAuthorized:true}}),confirmed:true};
(async()=>{
 await assert.rejects(()=>save({...opts,confirmed:false}),/CONFIRMATION_REQUIRED/);
 await assert.rejects(()=>save({...opts,passphrase:'short'}),/PASSPHRASE_LENGTH/);
 await assert.rejects(()=>save({...opts,propertyRef:'OTHER'}),/REVIEW_HOLD/);
 const x=await save(opts);assert.equal(x.saved,true);assert.equal(x.transactionAuthorized,false);
 const key=[...map.keys()].find(k=>k.startsWith('c59-encrypted-draft:'));
 const first=map.get(key);assert.ok(first);
 // Reject cancelled reads before work and after the asynchronous review.
 await assert.rejects(()=>load({...opts,isCurrent:()=>false}),/SCOPE_OR_STORAGE_CHANGED/);
 let currentChecks=0;
 await assert.rejects(()=>load({...opts,isCurrent:()=>++currentChecks===1}),/SCOPE_OR_STORAGE_CHANGED/);
 assert.equal(map.get(key),first);
 console.log('CUSTODY_LOAD_CANCELLATION=PASS module=depreciation checks=3');
 // A decimal substring such as 1250000 can also occur in random hex.
 // Validate the entire serialized envelope instead of searching binary fields for digits.
 const stored=JSON.parse(first);
 const {kind,salt,iv,cipher}=stored;
 assert.equal(kind,'C59_LOCAL_ENCRYPTED_DRAFT_V1');
 assert.equal(first,JSON.stringify({kind,salt,iv,cipher}),'Unexpected plaintext or duplicate fields');
 assert.equal(salt.length,32);
 assert.equal(iv.length,24);
 for(const field of [salt,iv,cipher]){
  assert.equal(typeof field,'string');
  assert.match(field,/^[0-9a-f]+$/);
 }
 for(const secret of [scope.propertyRef,opts.passphrase,'allocations','SYNTH-CAUSE'])assert.equal(first.includes(secret),false);
 assert.equal(map.get('deals-index'),index);assert.equal(map.get('deal:'+deal.id),JSON.stringify(deal));
 const result=await load(opts);assert.equal(result.found,true);assert.equal(result.result.costApproachValueIndicationSar,1250000);
 // AES-GCM stores just the canonical payload plus the default 16-byte tag.
 const {packet,allocations,omissionReviews,ageLifeChecks=[]}=JSON.parse(opts.text);
 const expectedPayload=JSON.stringify({packet,allocations,omissionReviews,ageLifeChecks});
 assert.equal(result.text,expectedPayload);
 assert.equal(cipher.length,2*(Buffer.byteLength(expectedPayload,'utf8')+16));
 assert.equal(result.result.transactionAuthorized,false);assert.equal(JSON.parse(result.text).report,undefined);
 await assert.rejects(()=>save(opts),/CONFIRM_OVERWRITE/);
 await assert.rejects(()=>load({...opts,passphrase:'incorrect-passphrase'}),/UNLOCK_FAILED/);
 await assert.rejects(()=>load({...opts,propertyRef:'OTHER'}),/UNLOCK_FAILED/);
 const envelope=JSON.parse(first);envelope.cipher=(envelope.cipher[0]==='0'?'1':'0')+envelope.cipher.slice(1);
 map.set(key,JSON.stringify(envelope));await assert.rejects(()=>load(opts),/UNLOCK_FAILED/);
 map.set(key,first);
 map.set('deal:'+deal.id,JSON.stringify({...deal,name:'Renamed'}));
 await assert.rejects(()=>load(opts),/NAME_MISMATCH/);
 map.set('deals-index',JSON.stringify([{id:deal.id,name:'Renamed'}]));
 await assert.rejects(()=>load(opts),/UNLOCK_FAILED/);
 map.set('deal:'+deal.id,JSON.stringify(deal));map.set('deals-index',index);
 await save({...opts,overwrite:true});assert.notEqual(map.get(key),first);
 // A cancelled scope may not write, even after the caller previously approved saving.
 let raceChecks=0;
 const prior=map.get(key);
 await assert.rejects(()=>save({...opts,overwrite:true,isCurrent:()=>false}),/SCOPE_OR_STORAGE_CHANGED/);
 assert.equal(map.get(key),prior);raceChecks+=2;
 // A concurrent edit to the canonical identity must invalidate the pending write.
 const renamed={...deal,name:'Synthetic concurrent rename'};
 const restore=()=>{map.set('deal:'+deal.id,JSON.stringify(deal));map.set('deals-index',index);};
 let reads=0;
 const changingScope={...storage,get:async k=>{const v=await storage.get(k);if(k===key&&++reads===1){map.set('deal:'+deal.id,JSON.stringify(renamed));map.set('deals-index',JSON.stringify([{id:deal.id,name:renamed.name}]));}return v;}};
 try{await assert.rejects(()=>save({...opts,storage:changingScope,overwrite:true}),/SCOPE_OR_STORAGE_CHANGED/);assert.equal(map.get(key),prior);raceChecks+=2;}finally{restore();}
 // A changed encrypted record must not be replaced or returned as current evidence.
 const changed='synthetic-concurrent-record';
 const changingRecord={...storage,get:async k=>{const v=await storage.get(k);if(k===key)map.set(key,changed);return v;}};
 await assert.rejects(()=>save({...opts,storage:changingRecord,overwrite:true}),/SCOPE_OR_STORAGE_CHANGED/);
 assert.equal(map.get(key),changed);raceChecks+=2;map.set(key,prior);
 await assert.rejects(()=>load({...opts,storage:changingRecord}),/SCOPE_OR_STORAGE_CHANGED/);
 assert.equal(map.get(key),changed);raceChecks+=2;map.set(key,prior);
 // Two first-time saves must never both claim success without overwrite consent.
 map.delete(key);
 const concurrent=await Promise.allSettled([save(opts),save(opts)]);
 assert.equal(concurrent.filter(x=>x.status==='fulfilled').length,1);
 assert.equal(concurrent.filter(x=>x.status==='rejected'&&/CONFIRM_OVERWRITE/.test(x.reason.message)).length,1);
 assert.equal((await load(opts)).result.costApproachValueIndicationSar,1250000);
 assert.equal(map.get('deal:'+deal.id),JSON.stringify(deal));raceChecks+=4;
 console.log('C59_CUSTODY_CONCURRENCY=PASS checks='+raceChecks);
 map.delete('deal:'+deal.id);await assert.rejects(()=>load(opts),/SAVED_DEAL_NOT_FOUND/);
 console.log('C59_ENCRYPTED_LOCAL_SAVED_DEAL=PASS synthetic_only=true production_vault=false');
})().catch(e=>{console.error(e);process.exitCode=1;});
