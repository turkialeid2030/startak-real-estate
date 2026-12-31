'use strict';
// Run in the clean checkout with a private custody folder and witnessed seal.
// Never read prices. A report requires a separate, externally witnessed hash.
const fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process');
const {createHash}=require('node:crypto');
const {mobileFollowup,matchProspective,freezeCohort}=require('../src/market/frozen-cohort-review');
const {assertPlainJson}=require('../src/validation/plain-json-boundary');
const check=v=>{if(!v)throw Error('HOLD');};
const stamp=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
function run(folder,witness,reportWitness){
 const root=fs.realpathSync(path.resolve(__dirname,'..')),dir=fs.realpathSync(folder);
 check(dir!==root&&!dir.startsWith(root+path.sep)&&(fs.statSync(dir).mode&0o077)===0);
 const git=(...args)=>cp.execFileSync('git',args,{cwd:root,encoding:'utf8'}).trim();
 const head=git('rev-parse','HEAD');
 check(!git('status','--porcelain'));
 function read(name,optional=false){
  let fd;
  try{
   fd=fs.openSync(path.join(dir,name+'.json'),fs.constants.O_RDONLY|fs.constants.O_NOFOLLOW|fs.constants.O_NONBLOCK);
  }catch(e){if(optional&&e.code==='ENOENT')return undefined;throw e;}
  try{
   const st=fs.fstatSync(fd);
   check(st.isFile()&&st.nlink===1&&st.size>0&&st.size<=10485760&&(st.mode&0o077)===0);
   const obj=JSON.parse(fs.readFileSync(fd,'utf8'));
   check(fs.fstatSync(fd).ctimeMs===st.ctimeMs);assertPlainJson(obj);return obj;
  }finally{fs.closeSync(fd);}
 }
 const program=read('enrollment'),seal=read('enrolled'),events=read('events',true)??[];
 check(program.revision===head&&witness===seal.digest&&Array.isArray(events)&&events.length<=100);
 let previous=witness;
 for(let n=1;n<=100;n++){
  const saved=read('progress-'+n,true);
  if(n>events.length)check(saved===undefined);
  else{
   previous=stamp([previous,events[n-1]]);
   check(saved?.digest===previous);
  }
 }
 if(events.length===100){
  const bound=read('follow-up'),progress=matchProspective(program,seal,witness,events);
  check(bound.digest===witness&&bound.binding===progress.binding&&bound.checkpoint===previous);
  check(stamp(progress.forecasts)===stamp(read('predictions'))&&stamp(progress.identity)===stamp(read('identity')));
 }else check(read('follow-up',true)===undefined);
 let report=null;
 if(reportWitness!==undefined){
  check(events.length===100);
  report=read('metrics');
  const follow=read('follow-up');
  check(stamp(report)===reportWitness&&report.cohort?.enrollment===witness&&report.cohort.match===follow.binding);
  const original=freezeCohort(read('predictions'));
  const prior=read('prior-seal');
  check(prior.head===head&&prior.original===original&&report.trial);
  for(const name of ['sealed','consumed']){
   const marker=read(name);
   check(marker.head===head&&marker.digest===report.digest&&marker.original===original&&
    marker.cohort?.enrollment===witness&&marker.cohort.match===follow.binding&&
    marker.rank===report.trial.rank&&marker.factor===report.trial.factor&&
    typeof marker.trialSeal==='string'&&/^[a-f0-9]{64}$/.test(marker.trialSeal)&&
    marker.digest===stamp(['bound-range-v1',marker.trialSeal,marker.cohort,original,marker.rank,marker.factor]));
  }
 }
 const {data,fingerprint}=mobileFollowup(program,seal,witness,events,report);
 const name='mobile-'+fingerprint.slice(0,16)+'.json';
 fs.writeFileSync(path.join(dir,name),JSON.stringify(data),{mode:0o600,flag:'wx'});
 return {name,fingerprint,matched:events.length,pricesRead:false};
}
if(require.main===module){
 try{console.log(JSON.stringify(run(...process.argv.slice(2))));}
 catch{console.error('HOLD — verify custody checkpoints, witnesses, permissions and revision privately.');process.exitCode=1;}
}
