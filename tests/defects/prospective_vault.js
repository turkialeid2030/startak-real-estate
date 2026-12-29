'use strict';
// Synthetic statuses only. No market records, credentials or network.
const assert=require('node:assert/strict');
const {randomUUID}=require('node:crypto');
const {sha256Hex}=require('../../src/crypto/sha256');
const {propertyTag}=require('../../src/market/prospective-dashboard');
const {pack,importTransfer,unlock,current,commit,keyOf}=require('../../src/market/prospective-vault');
async function run(){
 const scope={caseId:'demo-case',propertyRef:'demo-branch-9',asOf:'2025-02-01',head:'a'.repeat(40)};
 const pass=randomUUID(),other=randomUUID(),seal='b'.repeat(64);
 const storage={raw:null,get:async()=>storage.raw,set:async(k,v)=>{storage.raw=v;},delete:async()=>{storage.raw=null;}};
 function fixture(n){
  const data={version:1,seal,utc:'2025-02-01T12:00:00.000Z',asOf:scope.asOf,head:scope.head,report:null,
   slots:Array.from({length:100},(_,i)=>({tag:propertyTag(seal,'demo-branch-'+i),state:'POINT',range:true,matched:i<n}))};
  return {data,witness:sha256Hex(JSON.stringify(data))};
 }
 const a=fixture(1),b=fixture(2),yes=()=>true;
 assert(!keyOf(scope).includes(scope.propertyRef));
 assert.equal(keyOf(scope),keyOf({...scope,propertyRef:'DEMO-BRANCH-٩'}));
 assert.equal(await current(storage,scope),null);
 const v1=await commit(storage,scope,pass,null,a,yes);
 const raw=storage.raw;
 for(const s of [pass,scope.propertyRef,a.witness,seal,'POINT',scope.asOf])assert(!raw.includes(s));
 assert.equal((await unlock(storage,scope,pass)).view.matched,1);
 await assert.rejects(unlock(storage,scope,other));
 await assert.rejects(unlock(storage,{...scope,caseId:'another'},pass));
 await assert.rejects(importTransfer(scope,raw,pass,a.witness));
 await assert.rejects(commit(storage,scope,pass,v1,b,()=>false));
 await assert.rejects(commit(storage,scope,other,v1,null,yes));
 assert.equal(storage.raw,raw);
 const transfer=await pack(scope,b.data,b.witness,other);
 assert.equal((await importTransfer({...scope,caseId:"another"},transfer,other,b.witness)).view.matched,2);
 for(const patch of [{propertyRef:'demo-branch-8'},{asOf:'2025-02-02'},{head:'d'.repeat(40)}])
  await assert.rejects(importTransfer({...scope,...patch},transfer,other,b.witness));
 await assert.rejects(importTransfer(scope,transfer,other,a.witness));
 const altered=JSON.parse(transfer);
 altered.cipher=(altered.cipher[0]==='0'?'1':'0')+altered.cipher.slice(1);
 await assert.rejects(importTransfer(scope,JSON.stringify(altered),other,b.witness));
 await assert.rejects(pack(scope,b.data,b.witness,'short'));
 const updates=await Promise.allSettled([1,2].map(()=>commit(storage,scope,pass,v1,b,yes)));
 assert.equal(updates.filter(r=>r.status==='fulfilled').length,1);
 const v2=await current(storage,scope);
 await assert.rejects(commit(storage,scope,pass,v2,a,yes));
 await assert.rejects(commit(storage,scope,pass,v1,null,yes));
 assert.equal(await current(storage,scope),v2);
 assert.equal(await commit(storage,scope,pass,v2,null,yes),null);
 assert.equal(storage.raw,null);
 console.log('Synthetic vault round-trip, opacity, transfer scope, stale/concurrent writes, rollback protection, tamper and removal checks passed.');
}
run().catch(e=>{console.error(e.name);process.exitCode=1;});
