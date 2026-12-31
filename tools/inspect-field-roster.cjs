'use strict';
// Local preflight. No write access, no filenames, values, case IDs or sale
// references in the summary. A blank template is the only input emitted.
const fs=require('node:fs');
const {execFileSync}=require('node:child_process');
const {inspectRoster,template,MAX_BYTES}=require('../src/portfolio/field-roster');
function run(){
 if(process.argv.length!==3)throw Error();
 if(process.argv[2]==='--template')return template();
 if(process.argv[2]!=='--summary')throw Error();
 const git=(...args)=>execFileSync('git',args,{encoding:'utf8',stdio:['ignore','pipe','ignore']}).trim();
 const head=git('rev-parse','HEAD');
 if(!/^[a-f0-9]{40}$/.test(head)||git('status','--porcelain')||fs.realpathSync(git('rev-parse','--show-toplevel'))!==fs.realpathSync(__dirname+'/..'))throw Error();
 const data=Buffer.alloc(MAX_BYTES+1);
 let bytes=0;
 while(bytes<=MAX_BYTES){
  const count=fs.readSync(0,data,bytes,data.length-bytes,null);
  if(!count)break;
  bytes+=count;
 }
 if(bytes>MAX_BYTES)throw Error();
 // Without separately entered case and date, no real-world binding is asserted.
 const review=inspectRoster(new TextDecoder('utf-8',{fatal:true}).decode(data.subarray(0,bytes)));
 return {head,scopeBound:false,counts:review.counts,controlsMatched:review.controlsMatched,
  slots:review.cards.map(({slot,issues,proofGaps})=>({slot,issues,proofGaps})),
  alternatives:review.plans.map(({slot,issues})=>({slot,issues})),independentlyVerified:false,transactionAuthorized:false};
}
try{console.log(JSON.stringify(run(),null,2));}
catch{console.error('FIELD_ROSTER_HELD');process.exitCode=2;}
