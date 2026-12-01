'use strict';
const assert=require('node:assert/strict');
const {args,caseId,marketScopeRef,asOf,evaluate}=require('../fixtures/synthetic-policy-shock');
const {saveEncryptedPolicyShockDraft:save,loadEncryptedPolicyShockDraft:load}=require('../../src/market/encrypted-policy-shock-draft');
const map=new Map(),storage={get:async k=>map.get(k)??null,set:async(k,v)=>{map.set(k,v);}};
const dealId=caseId,deal={id:dealId,name:'Synthetic policy shock',mode:'building',inputs:{}};
const index=JSON.stringify([{id:dealId,name:deal.name}]),record=JSON.stringify(deal);
map.set('deals-index',index);map.set('deal:'+dealId,record);
const input=args(),opts={storage,dealId,marketScopeRef,assetType:'OFFICE',city:'SYNTH-CITY',transactionType:'SALE',asOfDate:asOf,passphrase:'synthetic-policy-shock-passphrase-42',text:JSON.stringify({...input,report:{transactionAuthorized:true}}),confirmed:true};
(async()=>{
 await assert.rejects(()=>save({...opts,confirmed:false}),/CONFIRMATION_REQUIRED/);
 await assert.rejects(()=>save({...opts,passphrase:'short'}),/PASSPHRASE_LENGTH/);
 await assert.rejects(()=>save({...opts,city:'OTHER'}),/REVIEW_HOLD/);
 await assert.rejects(()=>save({...opts,isCurrent:()=>false}),/SCOPE_OR_STORAGE_CHANGED/);
 const key='c19-encrypted-draft:v1:'+dealId;assert.equal(map.has(key),false);
 assert.equal((await save(opts)).saved,true);
 const first=map.get(key);assert.ok(first);
 // Reject cancelled reads before work and after the asynchronous review.
 await assert.rejects(()=>load({...opts,isCurrent:()=>false}),/SCOPE_OR_STORAGE_CHANGED/);
 let currentChecks=0;
 await assert.rejects(()=>load({...opts,isCurrent:()=>++currentChecks===1}),/SCOPE_OR_STORAGE_CHANGED/);
 assert.equal(map.get(key),first);
 console.log('CUSTODY_LOAD_CANCELLATION=PASS module=policy_shock checks=3');
 for(const secret of [opts.city,marketScopeRef,opts.passphrase,'shockEvidence'])assert.equal(first.includes(secret),false);
 assert.equal(map.get('deals-index'),index);assert.equal(map.get('deal:'+dealId),record);
 const restored=await load(opts);assert.equal(restored.found,true);assert.deepEqual(restored.result.scenarioImpacts,evaluate(input).scenarioImpacts);
 assert.equal(restored.result.transactionAuthorized,false);assert.equal(JSON.parse(restored.text).report,undefined);
 await assert.rejects(()=>save(opts),/CONFIRM_OVERWRITE/);
 for(const change of [{passphrase:'incorrect-passphrase'},{city:'OTHER'},{marketScopeRef:'OTHER'},{assetType:'OTHER'},{transactionType:'RENT'},{asOfDate:'2026-10-30'}])await assert.rejects(()=>load({...opts,...change}),/UNLOCK_FAILED/);
 const envelope=JSON.parse(first);envelope.cipher=(envelope.cipher[0]==='0'?'1':'0')+envelope.cipher.slice(1);
 map.set(key,JSON.stringify(envelope));await assert.rejects(()=>load(opts),/UNLOCK_FAILED/);
 map.set(key,first);map.set('deal:'+dealId,JSON.stringify({...deal,name:'Renamed'}));map.set('deals-index',JSON.stringify([{id:dealId,name:'Renamed'}]));
 await assert.rejects(()=>load(opts),/UNLOCK_FAILED/);
 map.set('deal:'+dealId,record);map.set('deals-index',index);
 const secondId='SYNTH-C19-OTHER';map.set('deals-index',JSON.stringify([{id:dealId,name:deal.name},{id:secondId,name:deal.name}]));
 map.set('deal:'+secondId,JSON.stringify({...deal,id:secondId}));map.set('c19-encrypted-draft:v1:'+secondId,first);
 await assert.rejects(()=>load({...opts,dealId:secondId}),/UNLOCK_FAILED/);
 map.delete('deal:'+secondId);map.delete('c19-encrypted-draft:v1:'+secondId);map.set('deals-index',index);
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
 console.log('CUSTODY_SERIALIZATION=PASS module=policy_shock checks='+concurrencyChecks);
 map.delete('deal:'+dealId);await assert.rejects(()=>load(opts),/SAVED_DEAL_NOT_FOUND/);
 console.log('C19_ENCRYPTED_LOCAL_SAVED_DEAL=PASS synthetic_only=true production_vault=false');
})().catch(e=>{console.error(e);process.exitCode=1;});
