'use strict';
const {readFileSync}=require('node:fs');
const {researchPanel}=require('../src/ai/avm-model-research');
try{
 const input=readFileSync(0,'utf8');
 if(input.length>5000000)throw Error();
 console.log(JSON.stringify(researchPanel(JSON.parse(input)),null,2));
}catch{
 console.error('AVM_INVALID_OFFLINE_EVIDENCE');
 process.exitCode=1;
}
