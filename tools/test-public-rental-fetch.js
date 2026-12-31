'use strict';
const assert=require('node:assert/strict');
const {get}=require('./refresh-public-rental-data');
async function test(){
 const file='data/registry_files.csv';
 const delays=[],wait=async ms=>delays.push(ms);
 let calls=0;
 const raw=await get(file,async(url,options)=>{
  assert.equal(url,'https://raw.githubusercontent.com/civillizard/Saudi-Real-Estate-Data/main/'+file);
  assert.equal(options.redirect,'error');
  return ++calls===3?new Response('fixture'):new Response('unavailable',{status:503,headers:{'Retry-After':'2'}});
 },wait);
 assert.equal(raw.toString(),'fixture');
 assert.equal(delays.length,2);
 assert(delays.every(v=>v>=2000));
 for(const [status,limit] of [[502,7],[503,7],[504,7],[403,1],[404,1],[429,1]]){
  calls=0;
  await assert.rejects(get(file,async()=>{calls++;return new Response(null,{status});},wait),new RegExp('HTTP_'+status));
  assert.equal(calls,limit);
 }
 await assert.rejects(get(file,async()=>new Response(null,{status:503,headers:{'Retry-After':'60'}}),wait),/HTTP_503/);
 await assert.rejects(get('../bad',async()=>assert.fail(),wait),/UNAPPROVED_PATH/);
 await assert.rejects(get(file,async()=>new Response(new Uint8Array(4194305)),wait),/SIZE_LIMIT/);
 console.log('Bounded upstream retries, retry delays, size and path rejection verified.');
}
test().catch(e=>{console.error(e);process.exitCode=1;});
