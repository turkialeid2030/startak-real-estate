'use strict';
const assert=require('node:assert/strict');
const {args,scope,asOf,evaluate}=require('../fixtures/synthetic-urban-growth');
const {saveEncryptedUrbanGrowthDraft:save,loadEncryptedUrbanGrowthDraft:load}=require('../../src/geospatial/encrypted-urban-growth-draft');
const map=new Map(),storage={get:async k=>map.get(k)??null,set:async(k,v)=>{map.set(k,v);}};
const dealId=scope.caseId,deal={id:dealId,name:'Synthetic urban growth',mode:'building',inputs:{}};
const index=JSON.stringify([{id:dealId,name:deal.name}]),record=JSON.stringify(deal);
map.set('deals-index',index);map.set('deal:'+dealId,record);
const input=args(),opts={storage,dealId,propertyRef:scope.propertyRef,marketScopeRef:scope.marketScopeRef,asOfDate:asOf,passphrase:'synthetic-urban-growth-passphrase-42',text:JSON.stringify({...input,report:{transactionAuthorized:true}}),confirmed:true};
(async()=>{
 await assert.rejects(()=>save({...opts,confirmed:false}),/CONFIRMATION_REQUIRED/);
 await assert.rejects(()=>save({...opts,passphrase:'short'}),/PASSPHRASE_LENGTH/);
 await assert.rejects(()=>save({...opts,propertyRef:'OTHER'}),/REVIEW_HOLD/);
 await assert.rejects(()=>save({...opts,isCurrent:()=>false}),/SCOPE_OR_STORAGE_CHANGED/);
 const key='c20-encrypted-draft:v1:'+dealId;assert.equal(map.has(key),false);
 assert.equal((await save(opts)).saved,true);
 const first=map.get(key);assert.ok(first);
 // Reject cancelled reads before work and after the asynchronous review.
 await assert.rejects(()=>load({...opts,isCurrent:()=>false}),/SCOPE_OR_STORAGE_CHANGED/);
 let currentChecks=0;
 await assert.rejects(()=>load({...opts,isCurrent:()=>++currentChecks===1}),/SCOPE_OR_STORAGE_CHANGED/);
 assert.equal(map.get(key),first);
 console.log('CUSTODY_LOAD_CANCELLATION=PASS module=urban_growth checks=3');
 for(const secret of [opts.propertyRef,opts.marketScopeRef,opts.passphrase,'reviewPolicy'])assert.equal(first.includes(secret),false);
 assert.equal(map.get('deals-index'),index);assert.equal(map.get('deal:'+dealId),record);
 const restored=await load(opts);assert.equal(restored.found,true);assert.deepEqual(restored.result.review,evaluate(input).review);
 assert.equal(restored.result.transactionAuthorized,false);assert.equal(JSON.parse(restored.text).report,undefined);
 await assert.rejects(()=>save(opts),/CONFIRM_OVERWRITE/);
 for(const change of [{passphrase:'incorrect-passphrase'},{propertyRef:'OTHER'},{marketScopeRef:'OTHER'},{asOfDate:'2026-10-30'}])await assert.rejects(()=>load({...opts,...change}),/UNLOCK_FAILED/);
 const envelope=JSON.parse(first);envelope.cipher=(envelope.cipher[0]==='0'?'1':'0')+envelope.cipher.slice(1);
 map.set(key,JSON.stringify(envelope));await assert.rejects(()=>load(opts),/UNLOCK_FAILED/);
 map.set(key,first);map.set('deal:'+dealId,JSON.stringify({...deal,name:'Renamed'}));map.set('deals-index',JSON.stringify([{id:dealId,name:'Renamed'}]));
 await assert.rejects(()=>load(opts),/UNLOCK_FAILED/);
 map.set('deal:'+dealId,record);map.set('deals-index',index);
 const secondId='SYNTH-C20-OTHER';map.set('deals-index',JSON.stringify([{id:dealId,name:deal.name},{id:secondId,name:deal.name}]));
 map.set('deal:'+secondId,JSON.stringify({...deal,id:secondId}));map.set('c20-encrypted-draft:v1:'+secondId,first);
 await assert.rejects(()=>load({...opts,dealId:secondId}),/UNLOCK_FAILED/);
 map.delete('deal:'+secondId);map.delete('c20-encrypted-draft:v1:'+secondId);map.set('deals-index',index);
 await save({...opts,overwrite:true});assert.notEqual(map.get(key),first);
 assert.equal(map.get('deal:'+dealId),record);assert.equal(map.get('deals-index'),index);
 // Concurrent first-time saves must serialize and require explicit overwrite consent.
 let concurrencyChecks=0;
 const original=map.get(key);
 await assert.rejects(()=>save({...opts,overwrite:1}),/CONFIRM_OVERWRITE/);
 assert.equal(map.get(key),original);concurrencyChecks+=2;
 map.delete(key);
 const concurrent=await Promise.allSettled([save(opts),save(opts)]);
 assert.equal(concurrent.filter(x=>x.status==='fulfilled').length,1);
 assert.equal(concurrent.filter(x=>x.status==='rejected'&&/CONFIRM_OVERWRITE/.test(x.reason.message)).length,1);
 assert.equal((await load(opts)).result.transactionAuthorized,false);
 assert.equal(map.get('deal:'+opts.dealId),record);concurrencyChecks+=4;
 const retained=map.get(key);
 // A browser without cooperative locks must refuse mutation, never fall back silently.
 const wd=Object.getOwnPropertyDescriptor(globalThis,'window'),nd=Object.getOwnPropertyDescriptor(globalThis,'navigator');
 try{
  Object.defineProperty(globalThis,'window',{value:{},configurable:true});
  Object.defineProperty(globalThis,'navigator',{value:{},configurable:true});
  await assert.rejects(()=>save({...opts,overwrite:true}),/CROSS_TAB_LOCK_UNAVAILABLE/);
  assert.equal(map.get(key),retained);concurrencyChecks+=2;
 }finally{if(wd)Object.defineProperty(globalThis,'window',wd);else delete globalThis.window;if(nd)Object.defineProperty(globalThis,'navigator',nd);else delete globalThis.navigator;}
 console.log('CUSTODY_SERIALIZATION=PASS module=urban_growth checks='+concurrencyChecks);
 map.delete('deal:'+dealId);await assert.rejects(()=>load(opts),/SAVED_DEAL_NOT_FOUND/);
 console.log('C20_ENCRYPTED_LOCAL_SAVED_DEAL=PASS synthetic_only=true production_vault=false');
})().catch(e=>{console.error(e);process.exitCode=1;});
