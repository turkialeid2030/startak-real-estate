'use strict';
const assert=require('node:assert/strict');
const {args,caseId,propertyRef,asOfDate,evaluate}=require('../fixtures/synthetic-income-asset');
const {saveEncryptedIncomeAssetDraft:save,loadEncryptedIncomeAssetDraft:load}=require('../../src/income/encrypted-income-asset-draft');
const map=new Map(),storage={get:async k=>map.get(k)??null,set:async(k,v)=>{map.set(k,v);}};
const deal={id:caseId,name:'Synthetic income asset',mode:'building',inputs:{}};
const index=JSON.stringify([{id:caseId,name:deal.name}]),record=JSON.stringify(deal);
map.set('deals-index',index);map.set('deal:'+caseId,record);
const input=args(),opts={storage,dealId:caseId,propertyRef,asOfDate,passphrase:'synthetic-income-passphrase-42',text:JSON.stringify({...input,report:{transactionAuthorized:true}}),confirmed:true};
(async()=>{
 await assert.rejects(()=>save({...opts,confirmed:false}),/CONFIRMATION_REQUIRED/);
 await assert.rejects(()=>save({...opts,passphrase:'short'}),/PASSPHRASE_LENGTH/);
 await assert.rejects(()=>save({...opts,propertyRef:'OTHER'}),/REVIEW_HOLD/);
 await assert.rejects(()=>save({...opts,isCurrent:()=>false}),/SCOPE_OR_STORAGE_CHANGED/);
 const key='c11-encrypted-draft:v1:'+caseId;assert.equal(map.has(key),false);
 assert.equal((await save(opts)).saved,true);
 const first=map.get(key);assert.ok(first);
 // Reject cancelled reads before work and after the asynchronous review.
 await assert.rejects(()=>load({...opts,isCurrent:()=>false}),/SCOPE_OR_STORAGE_CHANGED/);
 let currentChecks=0;
 await assert.rejects(()=>load({...opts,isCurrent:()=>++currentChecks===1}),/SCOPE_OR_STORAGE_CHANGED/);
 assert.equal(map.get(key),first);
 console.log('CUSTODY_LOAD_CANCELLATION=PASS module=income_asset checks=3');
 for(const secret of [propertyRef,opts.passphrase,'leaseRecords','SYNTH-REVIEWER'])assert.equal(first.includes(secret),false);
 assert.equal(map.get('deals-index'),index);assert.equal(map.get('deal:'+caseId),record);
 const restored=await load(opts);assert.equal(restored.found,true);assert.deepEqual(restored.result.metrics,evaluate(input).metrics);
 assert.equal(restored.result.transactionAuthorized,false);assert.equal(JSON.parse(restored.text).report,undefined);
 await assert.rejects(()=>save(opts),/CONFIRM_OVERWRITE/);
 await assert.rejects(()=>load({...opts,passphrase:'incorrect-passphrase'}),/UNLOCK_FAILED/);
 await assert.rejects(()=>load({...opts,propertyRef:'OTHER'}),/UNLOCK_FAILED/);
 await assert.rejects(()=>load({...opts,asOfDate:'2026-10-30'}),/UNLOCK_FAILED/);
 const envelope=JSON.parse(first);envelope.cipher=(envelope.cipher[0]==='0'?'1':'0')+envelope.cipher.slice(1);
 map.set(key,JSON.stringify(envelope));await assert.rejects(()=>load(opts),/UNLOCK_FAILED/);
 map.set(key,first);map.set('deal:'+caseId,JSON.stringify({...deal,name:'Renamed'}));map.set('deals-index',JSON.stringify([{id:caseId,name:'Renamed'}]));
 await assert.rejects(()=>load(opts),/UNLOCK_FAILED/);
 map.set('deal:'+caseId,record);map.set('deals-index',index);
 await save({...opts,overwrite:true});assert.notEqual(map.get(key),first);
 assert.equal(map.get('deal:'+caseId),record);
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
 console.log('CUSTODY_SERIALIZATION=PASS module=income_asset checks='+concurrencyChecks);
 map.delete('deal:'+caseId);await assert.rejects(()=>load(opts),/SAVED_DEAL_NOT_FOUND/);
 console.log('C11_ENCRYPTED_LOCAL_SAVED_DEAL=PASS synthetic_only=true production_vault=false');
})().catch(e=>{console.error(e);process.exitCode=1;});
