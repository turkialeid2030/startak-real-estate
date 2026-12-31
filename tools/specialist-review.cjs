#!/usr/bin/env node
'use strict';
// Offline inventory. Read one JSON object on stdin. Never write native packets.
const {reviewBatch}=require('../src/ai/specialist-review');
async function main(){
  const chunks=[];
  let bytes=0;
  for await(const chunk of process.stdin){
    bytes+=chunk.length;
    if(bytes>2*1024*1024)throw Error('INPUT_LIMIT');
    chunks.push(chunk);
  }
  const packets=JSON.parse(Buffer.concat(chunks).toString('utf8'));
  const reviews=reviewBatch(packets);
  process.stdout.write(JSON.stringify({decision:'HOLD_NOT_AUTHORIZED',reviews},null,2)+'\n');
  if(reviews.some(r=>r.state==='REJECTED_INPUT_OR_ENGINE_ERROR'))process.exitCode=2;
}
main().catch(()=>{console.error('INVALID_LOCAL_REVIEW_INPUT');process.exitCode=1;});
