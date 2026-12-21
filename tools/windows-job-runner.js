'use strict';
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {execFileSync}=require('node:child_process');
let helper;
function prepareWindowsRunner(){
 if(helper)return helper;
 // Use the installed .NET Framework compiler, not downloaded executables.
 // A private temporary build is reused only within this process.
 const systemRoot=process.env.SystemRoot||process.env.WINDIR;
 if(typeof systemRoot!=='string'||!path.win32.isAbsolute(systemRoot))throw Error('WINDOWS_SYSTEM_ROOT_REQUIRED');
 const compiler=['Framework64','Framework'].map(dir=>path.join(systemRoot,'Microsoft.NET',dir,'v4.0.30319','csc.exe')).find(file=>{try{return fs.statSync(file).isFile();}catch{return false;}});
 if(!compiler)throw Error('WINDOWS_JOB_COMPILER_UNAVAILABLE');
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'startak-job-runner-'));
 const executable=path.join(dir,'startak-job-runner.exe');
 try{
  execFileSync(compiler,['/nologo','/target:exe','/out:'+executable,path.join(__dirname,'windows-job-runner.cs')],{stdio:'pipe',timeout:30000,windowsHide:true});
  if(!fs.statSync(executable).isFile())throw Error('WINDOWS_JOB_RUNNER_MISSING');
  helper=executable;
  process.once('exit',()=>{try{fs.rmSync(dir,{recursive:true,force:true});}catch{}});
  return helper;
 }catch(error){try{fs.rmSync(dir,{recursive:true,force:true});}catch{}throw error;}
}
function jobInvocation(command,args){
 if(typeof command!=='string'||!command||!Array.isArray(args)||args.some(arg=>typeof arg!=='string'))throw TypeError('JOB_INVOCATION_INVALID');
 if(process.platform!=='win32')return {command,args:[...args]};
 // Atomic job assignment precedes execution. Killing the runner closes its
 // non-inherited job handle, which terminates contained descendants.
 return {command:prepareWindowsRunner(),args:[command,...args]};
}
module.exports={jobInvocation};
