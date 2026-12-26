'use strict';
// Local test fixture only. The child has no database connection or network
// endpoint. Only synthetic checkpoint data is persisted, with an encrypted
// signing key. The recovery secret and snapshot pin live in the custodian process.
const assert=require('node:assert/strict');
const {fork}=require('node:child_process');
const crypto=require('node:crypto');
const {once}=require('node:events');
const fs=require('node:fs');
const path=require('node:path');
const {VERSION,witnessReceiptBytes}=require('../src/market/signed-witness-checkpoint');

const digest=bytes=>crypto.createHash('sha256').update(bytes).digest('hex');
const publicDer=key=>crypto.createPublicKey(key).export({format:'der',type:'spki'});
const keyRef='DRILL-WITNESS';

function childMain(){
 assert(process.send && process.argv[2]==='--local-witness-child');
 let state;
 function initialize({file,passphrase,pin,seed}){
  assert(!state);
  try{
   if(seed){
    assert.equal(pin,undefined);
    const {privateKey}=crypto.generateKeyPairSync('ed25519');
    const encrypted=privateKey.export({format:'pem',type:'pkcs8',cipher:'aes-256-cbc',passphrase});
    fs.writeFileSync(file,JSON.stringify({...seed,encrypted}),{flag:'wx',mode:0o600,flush:true});
   }
   const raw=fs.readFileSync(file);
   if(!seed)assert.equal(digest(raw),pin);
   const {encrypted,scope,checkpoint,revision}=JSON.parse(raw);
   const privateKey=crypto.createPrivateKey({key:encrypted,format:'pem',passphrase});
   state={scope,checkpoint,privateKey};
   return {pin:digest(raw),revision,publicKey:publicDer(privateKey)};
  }finally{passphrase.fill(0);}
 }
 function respond({scope,challenge}){
  assert(state);
  assert.deepEqual(scope,state.scope);
  const receipt={version:VERSION,scope:state.scope,challenge,...state.checkpoint,
   signerKeyRef:keyRef,observedAt:new Date().toISOString()};
  const signature=crypto.sign(null,witnessReceiptBytes(receipt),state.privateKey);
  return {receipt,signature:signature.toString('base64')};
 }
 process.on('message',message=>{
  try{
   const value=message.op==='init'?initialize(message):respond(message);
   process.send({ok:true,value});
  }catch{process.send({ok:false});}
 });
 process.on('disconnect',()=>process.exit(0));
}

function makeDisposableWitness(directory,revision){
 const file=path.join(directory,'witness-backup.json');
 const passphrase=crypto.randomBytes(32);
 let child,pin,identity,busy=false;
 async function exchange(message){
  if(!child?.connected)throw Error('WITNESS_OFFLINE');
  assert(!busy);
  busy=true;
  const worker=child;
  try{
   return await new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>fail(),5000);
    function clear(){
     clearTimeout(timer);
     worker.off('message',receive);
     worker.off('exit',fail);
     worker.off('error',fail);
    }
    function fail(){clear();reject(Error('WITNESS_NOT_AVAILABLE'));}
    function receive(reply){
     clear();
     if(reply.ok)resolve(reply.value);
     else reject(Error('WITNESS_REFUSED'));
    }
    worker.once('exit',fail).once('error',fail).once('message',receive);
    worker.send(message,error=>{if(error)fail();});
   });
  }finally{busy=false;}
 }
 async function stop(){
  if(!child)return;
  const worker=child;
  child=undefined;
  if(worker.exitCode!==null||worker.signalCode!==null)return;
  const exited=once(worker,'exit');
  if(worker.connected)worker.disconnect();
  const timer=setTimeout(()=>worker.kill(),3000);
  try{await exited;}finally{clearTimeout(timer);}
 }
 async function start(seed){
  assert(!child);
  assert.equal(Boolean(seed),!pin);
  child=fork(__filename,['--local-witness-child'],{
   env:{},execArgv:[],serialization:'advanced',stdio:['ignore','ignore','ignore','ipc']
  });
  try{
   const result=await exchange({op:'init',file,passphrase,pin,seed});
   assert.equal(result.revision,revision);
   if(seed){
    pin=result.pin;
    identity=Object.freeze({tenantId:seed.scope.tenantId,id:keyRef,signerKeyRef:keyRef,
     purpose:'EVIDENCE_WITNESS_SIGNING',revoked:false,
     validFrom:new Date(Date.now()-60000).toISOString(),validUntil:new Date(Date.now()+3600000).toISOString(),
     publicKey:crypto.createPublicKey({key:result.publicKey,type:'spki',format:'der'})});
   }else{
    assert.equal(result.pin,pin);
    assert.deepEqual(result.publicKey,identity.publicKey.export({format:'der',type:'spki'}));
   }
  }catch(error){await stop();throw error;}
 }
 return {
  provision:(scope,checkpoint)=>start({scope,checkpoint,revision}),
  restore:()=>start(),stop,
  loadReceipt:({scope,challenge})=>exchange({op:'receipt',scope,challenge}),
  resolve:async({tenantId,signerKeyRef})=>tenantId===identity.tenantId&&signerKeyRef===keyRef?identity:null,
  id:keyRef,
  async checkMissingBackup(){
   assert(!child && pin);
   fs.renameSync(file,file+'.offline');
   try{await assert.rejects(start(),/WITNESS_REFUSED/);}
   finally{fs.renameSync(file+'.offline',file);}
  },
  async dispose(){try{await stop();}finally{passphrase.fill(0);}}
 };
}
if(require.main===module)childMain();
module.exports={makeDisposableWitness};
