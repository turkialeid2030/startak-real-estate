'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {makeRecoveryCustodian}=require('../../tools/disposable-recovery-custodian.cjs');
const {makeVerifiedWitnessCheckpointProvider}=require('../../src/market/signed-witness-checkpoint');

test('local custodian restores the witness but cannot be omitted from the review',async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'custody-process-'));
 const service=makeRecoveryCustodian(dir,'a'.repeat(40));
 const scope={tenantId:'TEST-A',caseRef:'CASE-1',evidenceRef:'DOC-1',sha256:'b'.repeat(64)};
 const head={revision:1,headHashSha256:'c'.repeat(64)};
 const provider=makeVerifiedWitnessCheckpointProvider({
  loadReceipt:service.loadReceipt,resolveWitnessSigner:service.resolve
 });
 try{
  await service.provision(scope,head);
  const original=await provider.loadCheckpoint(scope);
  assert.equal(original.headHashSha256,head.headHashSha256);
  assert.equal(await service.resolve({tenantId:'TEST-B',signerKeyRef:service.id}),null);
  await service.stop();
  await assert.rejects(provider.loadCheckpoint(scope),/WITNESS_REFUSED/);
  await service.checkMissingBackup();
  await service.restore();
  assert.deepEqual(await provider.loadCheckpoint(scope),original);
  await service.dispose();
  await assert.rejects(provider.loadCheckpoint(scope),/CUSTODIAN_OFFLINE/);
  await assert.rejects(service.restore(),/CUSTODIAN_OFFLINE/);
 }finally{
  await service.dispose();
  fs.rmSync(dir,{recursive:true});
 }
});
