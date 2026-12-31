'use strict';
// Synthetic drill only. The reviewer has a private IPC channel to the
// custodian, not to the signing worker. No external service is contacted.
const assert=require('node:assert/strict');
const {fork}=require('node:child_process');
const {once}=require('node:events');
const crypto=require('node:crypto');
const {makeDisposableWitness}=require('./disposable-witness.cjs');

const ID='DRILL-WITNESS';
function runCustodian(){
 assert(process.send && process.argv[2]==='--local-custodian');
 let service,tenantId,closed=false;
 async function perform(request){
  if(closed)throw Error('CLOSED');
  switch(request.op){
   case 'provision':{
    assert(!service);
    service=makeDisposableWitness(request.directory,request.revision);
    tenantId=request.scope.tenantId;
    await service.provision(request.scope,request.checkpoint);
    break;
   }
   case 'restore':await service.restore();break;
   case 'stop':await service.stop();return null;
   case 'missing':await service.checkMissingBackup();return null;
   case 'receipt':{
    const {receipt,signature}=await service.loadReceipt(request);
    return {receipt,signature};
   }
   case 'close':
    closed=true;
    await service?.dispose();
    return null;
   default:throw Error('UNKNOWN_OPERATION');
  }
  // Project only public registration data, never the recovery state.
  const signer=await service.resolve({tenantId,signerKeyRef:ID});
  return {id:ID,tenantId,validFrom:signer.validFrom,validUntil:signer.validUntil,
   der:signer.publicKey.export({type:'spki',format:'der'})};
 }
 let pending=Promise.resolve();
 process.on('message',request=>{
  pending=pending.then(async()=>{
   try{
    const value=await perform(request);
    if(process.connected)process.send({ok:true,value});
   }catch{
    if(process.connected)process.send({ok:false});
   }
  });
 });
 process.once('disconnect',async()=>{
  await pending;
  if(!closed)await service?.dispose();
 });
}

function makeRecoveryCustodian(directory,revision){
 let child,identity,pending=false,closed=false;
 async function send(message){
  if(closed||!child?.connected)throw Error('CUSTODIAN_OFFLINE');
  assert(!pending);
  pending=true;
  try{
   return await new Promise((resolve,reject)=>{
    function clear(){
     clearTimeout(timer);
     child.off('message',receive);
     child.off('exit',fail);
     child.off('error',fail);
    }
    function fail(){
     clear();
     if(child.connected)child.disconnect();
     reject(Error('CUSTODIAN_OFFLINE'));
    }
    function receive(reply){
     clear();
     if(reply.ok)resolve(reply.value);
     else reject(Error('WITNESS_REFUSED'));
    }
    const timer=setTimeout(fail,12000);
    child.once('message',receive).once('exit',fail).once('error',fail);
    child.send(message,err=>{if(err)fail();});
   });
  }finally{pending=false;}
 }
 async function provision(scope,checkpoint){
  assert(!child&&!closed);
  child=fork(__filename,['--local-custodian'],{
   env:{},execArgv:[],serialization:'advanced',stdio:['ignore','ignore','ignore','ipc']
  });
  assert.notEqual(child.pid,process.pid);
  const registration=await send({op:'provision',directory,revision,scope,checkpoint});
  assert.deepEqual(Object.keys(registration).sort(),['der','id','tenantId','validFrom','validUntil']);
  assert.equal(registration.tenantId,scope.tenantId);
  assert.equal(registration.id,ID);
  const publicKey=crypto.createPublicKey({key:registration.der,type:'spki',format:'der'});
  assert.equal(publicKey.asymmetricKeyType,'ed25519');
  identity=Object.freeze({tenantId:scope.tenantId,id:ID,signerKeyRef:ID,publicKey,
   purpose:'EVIDENCE_WITNESS_SIGNING',revoked:false,
   validFrom:registration.validFrom,validUntil:registration.validUntil});
 }
 async function restore(){
  const registration=await send({op:'restore'});
  assert.deepEqual(registration,{id:ID,tenantId:identity.tenantId,
   validFrom:identity.validFrom,validUntil:identity.validUntil,
   der:identity.publicKey.export({type:'spki',format:'der'})});
 }
 async function dispose(){
  if(closed)return;
  try{
   if(child?.connected)await send({op:'close'});
  }finally{
   closed=true;
   if(child && child.exitCode===null && child.signalCode===null){
    const exited=once(child,'exit');
    if(child.connected)child.disconnect();
    const timer=setTimeout(()=>child.kill(),5000);
    try{await exited;}finally{clearTimeout(timer);}
   }
  }
 }
 return Object.freeze({
  id:ID,provision,restore,dispose,
  stop:()=>send({op:'stop'}),checkMissingBackup:()=>send({op:'missing'}),
  loadReceipt:({scope,challenge})=>send({op:'receipt',scope,challenge}),
  resolve:async({tenantId,signerKeyRef})=>!closed&&identity&&tenantId===identity.tenantId&&signerKeyRef===ID?identity:null
 });
}
if(require.main===module)runCustodian();
module.exports={makeRecoveryCustodian};
