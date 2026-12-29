'use strict';
// Private offline handoff. Operational independence and durable storage belong to the custodian.
const fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process');

const {sealProspective,matchProspective,stageIdentityCohort,bindIdentityTrial,freezeCohort,prepareRangeTrial,reviewRangeTrial}=require('../src/market/frozen-cohort-review');
const {assertPlainJson}=require('../src/validation/plain-json-boundary');
const check=ok=>{if(!ok)throw Error('HOLD');};
const head=cp.execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
function safe(s){
 check(s.isFile()&&s.nlink===1&&s.size>0&&s.size<=10*1024*1024&&(s.mode&0o077)===0);
}
function read(dir,name){
 const fd=fs.openSync(path.join(dir,name),fs.constants.O_RDONLY|fs.constants.O_NOFOLLOW|fs.constants.O_NONBLOCK);
 try{
  const stat=fs.fstatSync(fd);
  safe(stat);
  const obj=JSON.parse(fs.readFileSync(fd,'utf8'));
  const end=fs.fstatSync(fd);safe(end);
  check(stat.size===end.size&&stat.ctimeMs===end.ctimeMs&&stat.mtimeMs===end.mtimeMs);
  assertPlainJson(obj);return obj;
 }finally{fs.closeSync(fd);}
}
function run(mode,folder,witness){
 check(['enroll','follow','identity','preflight','seal-prior','seal','reveal'].includes(mode));
 const dir=fs.realpathSync(folder);
 check(!dir.startsWith(fs.realpathSync(process.cwd())+'/')&&dir!==fs.realpathSync(process.cwd())&&
  (fs.statSync(dir).mode&0o077)===0);
 check(fs.realpathSync(process.cwd())===fs.realpathSync(path.join(__dirname,'..'))&&!cp.execFileSync('git',['status','--porcelain'],{encoding:'utf8'}).trim());
 const file=name=>path.join(dir,name);
 const absent=name=>{try{fs.lstatSync(file(name));return false}catch(e){return e.code==='ENOENT'}};
 check(absent('metrics.json')&&absent('consumed.json'));
 if(mode!=='reveal')check(absent('outcomes.json')&&absent('sealed.json'));
 const today=new Date().toISOString().slice(0,10);
 const once=(name,data)=>fs.writeFileSync(file(name),JSON.stringify(data,null,2),{mode:0o600,flag:'wx'});
 const {createHash}=require('node:crypto');
 const stamp=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
 if(mode==='enroll'||mode==='follow'){
  for(const name of ['identity','predictions','prior-outcomes','prior-seal'])check(absent(name+'.json'));
  const program=read(dir,'enrollment.json');
  check(program.revision===head);
  if(mode==='enroll'){
   check(absent('events.json')&&absent('follow-up.json'));
   const sealed=sealProspective(program);
   once('enrolled.json',sealed);
   return {head,...sealed};
  }
  const sealed=read(dir,'enrolled.json'),events=read(dir,'events.json');
  const matched=matchProspective(program,sealed,witness,events);
  // Immutable checkpoints pin the ordered prefix, never the event prices.
  let previous=sealed.digest;
  for(let i=1;i<=100;i++){
   const name='progress-'+i+'.json';
   if(i>events.length){check(absent(name));continue;}
   previous=stamp([previous,events[i-1]]);
   if(absent(name))once(name,{digest:previous});
   else check(read(dir,name).digest===previous);
  }
  const status={head,matched:matched.matched,pending:matched.pending,checkpoint:previous,pricesRead:false};
  if(matched.pending)return status;
  once('follow-up.json',{binding:matched.binding,digest:sealed.digest,checkpoint:previous});
  once('identity.json',matched.identity);
  once('predictions.json',matched.forecasts);
  return {...status,identityDigest:matched.identityDigest,binding:matched.binding};
 }
 let cohort;
 if(!absent('enrollment.json')||!absent('enrolled.json')||!absent('follow-up.json')){
  const saved=read(dir,'follow-up.json');
  const matched=matchProspective(read(dir,'enrollment.json'),read(dir,'enrolled.json'),saved.digest,read(dir,'events.json'));
  cohort={enrollment:saved.digest,match:matched.binding};
  check(!matched.pending&&saved.binding===matched.binding&&stamp(matched.identity)===stamp(read(dir,'identity.json'))&&
   stamp(matched.forecasts)===stamp(read(dir,'predictions.json')));
 }
 if(mode==='identity'){
  check(absent('prior-outcomes.json'));
  return ['prior-identity.json','identity.json'].map(file=>{
   const ledger=read(dir,file);check(ledger.revision===head);
   const {total,eligible,counts,blocked,identityDigest}=stageIdentityCohort(ledger);
   return {file,total,eligible,counts,blocked,identityDigest};
  });
 }
 const input=read(dir,'predictions.json');
 check(input.revision===head&&Object.keys(input).sort().join(',')==='closedRefs,revision,rows,trainingRefs');
 const original=freezeCohort(input);
 check(input.rows.every(r=>r.predictedAsOf<=today));
 const counts={slots:input.rows.length,points:input.rows.filter(r=>r.predictedValueSar!==null).length,
  intervals:input.rows.filter(r=>r.lowerSar!==undefined).length};
 if(mode==='preflight')return {head,digest:original,...counts,pricesRead:false};

 const prior=read(dir,'calibration.json');
 check(prior.revision===head&&prior.rows.every(r=>r.predictedAsOf<=today&&r.lowerSar!==undefined));
 const priorDigest=freezeCohort(prior);
 const older=read(dir,'prior-identity.json'),newer=read(dir,'identity.json');
 const prove=(input,forecasts)=>({input,forecasts,witness:stageIdentityCohort(input).identityDigest});
 const binding=bindIdentityTrial(prove(older,prior),prove(newer,input));
 const sealDigest=value=>require('node:crypto').createHash('sha256').update(JSON.stringify([value,binding])).digest('hex');
 function matchDates(registry,labels){
  const dates=new Map(registry.rows.map(r=>[r.transactionRef,r.executionDate]));
  check(labels.every(l=>l.executionDate===dates.get(l.transactionRef)));
 }
 if(mode==='seal-prior'){
  check(witness===[stageIdentityCohort(older).identityDigest,stageIdentityCohort(newer).identityDigest].join(','));
  check(absent('prior-outcomes.json'));
  once('prior-seal.json',{head,original,binding,digest:sealDigest(priorDigest),utc:new Date().toISOString()});
  return {head,digest:sealDigest(priorDigest),pricesRead:false};
 }
 const priorSeal=read(dir,'prior-seal.json');
 check(priorSeal.head===head&&priorSeal.original===original&&priorSeal.binding===binding&&priorSeal.digest===sealDigest(priorDigest));
 if(mode==='seal')check(witness===priorSeal.digest);
 const priorLabels=read(dir,'prior-outcomes.json');
 matchDates(older,priorLabels);
 const {digest:raw,rank,factor}=prepareRangeTrial(prior,priorDigest,priorLabels,input);
 const trialSeal=sealDigest(raw);
 const digest=cohort?stamp(['bound-range-v1',trialSeal,cohort,original,rank,factor]):trialSeal;
 const marker={head,digest,trialSeal,original,rank,factor,...(cohort?{cohort}:{})};
 if(mode==='seal'){
  check(!fs.existsSync(file('outcomes.json'))&&!fs.existsSync(file('consumed.json')));
  once('sealed.json',{...marker,utc:new Date().toISOString()});
  return {head,digest,rank,factor,testPricesRead:false,independentCustodyVerified:false};
 }
 // Inspect permissions before consuming. Only read prices after the exclusive lock.
 safe(fs.lstatSync(file('outcomes.json')));
 const seal=read(dir,'sealed.json');
 check(Object.entries(marker).every(([k,v])=>stamp(seal[k])===stamp(v))&&witness===digest&&fs.lstatSync(file('outcomes.json')).isFile());
 once('consumed.json',{...marker,utc:new Date().toISOString()});
 const labels=read(dir,'outcomes.json');
 check(labels.every(l=>l.executionDate<=today));
 matchDates(newer,labels);
 const result=reviewRangeTrial(prior,priorDigest,priorLabels,input,raw,labels);
 const {city,district,assetType,rightType}=input.rows[0];
 const record={head,digest,...(cohort?{cohort}:{}),segment:{city,district,assetType,rightType},...result};
 once('metrics.json',record);
 return {head,digest,coveragePct:record.coveragePct,privateMetricsSaved:true,publishableAccuracyClaim:false};
}
if(require.main===module){
 try{console.log(JSON.stringify(run(...process.argv.slice(2)),null,2));}
 catch{console.error('HOLD — check custody and completeness privately. Never reset a reveal lock.');process.exitCode=1;}
}
