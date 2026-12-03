'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path');
(async()=>{
 const {command}=await import('../../tools/verify-all-stages.mjs');
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'startak-batch-timeout-'));
 let checks=0;
 const run=(id,script,ms=5000)=>command(id,process.execPath,['-e',script],dir,ms);
 try{
  const ok=await run('ok',"console.log('OK')");
  assert.equal(ok.status,'PASS');checks++;
  assert.equal(ok.timedOut,false);checks++;
  assert.equal((await fs.readFile(path.join(dir,ok.logFile),'utf8')).trim(),'OK');checks++;
  const fail=await run('fail','process.exit(7)');
  assert.equal(fail.status,'FAIL');checks++;
  assert.equal(fail.exitCode,7);checks++;
  const started=Date.now();
  const timeout=await run('hang',"process.on('SIGTERM',()=>{});setInterval(()=>{},1000)",500);
  assert.equal(timeout.status,'FAIL');checks++;
  assert.equal(timeout.timedOut,true);checks++;
  assert.ok(Date.now()-started<10000);checks++;
  const overflow=await run('overflow',"process.stdout.write(Buffer.alloc(5*1024*1024,120))");
  assert.equal(overflow.status,'FAIL');checks++;
  assert.equal(overflow.outputLimitExceeded,true);checks++;
  assert.ok((await fs.stat(path.join(dir,overflow.logFile))).size<=4*1024*1024);checks++;
  const missing=await command('missing',path.join(dir,'nonexistent-command'),[],dir,5000);
  assert.equal(missing.status,'FAIL');checks++;
  for(const ms of [0,-1,NaN,Infinity,1.5,'500',1200001]){await assert.rejects(()=>run('invalid','',ms),/BATCH_STAGE_TIMEOUT_INVALID/);checks++;}
  const inheritedStart=Date.now();
  // Node's Windows child job can automatically terminate a non-detached child
  // when its parent exits. Exercise a detached child explicitly on Windows;
  // POSIX keeps the original process-group inherited-pipe case.
  const marker=path.join(dir,'orphan-marker.txt');
  const childScript='console.log("DESCENDANT_STARTED");setTimeout(()=>require("node:fs").writeFileSync('+JSON.stringify(marker)+',"late"),2600)';
  const parentScript='const c=require("node:child_process").spawn(process.execPath,["-e",'+JSON.stringify(childScript)+'],{stdio:["ignore","inherit","inherit"],detached:'+String(process.platform==='win32')+'});c.on("error",()=>process.exitCode=9);console.log("PARENT_DISPATCHED",c.pid);c.unref()';
  const inherited=await run('inherited-pipe',parentScript,1200);
  assert.equal(inherited.status,'FAIL');checks++;
  assert.equal(inherited.timedOut,true);checks++;
  assert.ok(Date.now()-inheritedStart<3500);checks++;
  const inheritedLog=await fs.readFile(path.join(dir,inherited.logFile),'utf8');
  assert.match(inheritedLog,/PARENT_DISPATCHED \d+/);checks++;
  assert.match(inheritedLog,/DESCENDANT_STARTED/);checks++;
  await new Promise(resolve=>setTimeout(resolve,2800));
  await assert.rejects(()=>fs.access(marker),{code:'ENOENT'});checks++;
  const args=['space here','a"b','x\\','& | < > ^ %',''];
  const literal=await command('literal-arguments',process.execPath,['-e','console.log(JSON.stringify(process.argv.slice(1)))','--',...args],dir,5000);
  assert.equal(literal.status,'PASS');checks++;
  assert.deepEqual(JSON.parse(await fs.readFile(path.join(dir,literal.logFile),'utf8')),args);checks++;
  assert.equal((await run('after','process.exit(0)')).status,'PASS');checks++;
  console.log('V7_BATCH_STAGE_TIMEOUT=PASS checks='+checks+' native_child_process=true');
 }finally{await fs.rm(dir,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1;});
