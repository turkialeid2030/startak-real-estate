'use strict';
const assert=require('node:assert/strict');
const {acquireWithBrowserAdapter}=require('../../src/source-intelligence/private-alpha-acquisition-runtime');
const {publicBrowserAdapter}=require('../../tools/private-alpha-source-acquire');
const base={sourceProvider:'REGA_REAL_ESTATE_INDICATORS',sourceUrl:'https://rei.rega.gov.sa/'};
const delay=ms=>new Promise(r=>setTimeout(r,ms));
let checks=0;
const eq=(a,b)=>{assert.equal(a,b);checks++};
function fake({stall=false,launchDelay=0,html='ok'}={}){
 let closeCalls=0,launchCalls=0,options,gotoOptions;
 let rejectGoto;
 const browser={newContext:async()=>({newPage:async()=>({
   goto:async(_url,opts)=>{gotoOptions=opts;if(stall)await new Promise((_r,reject)=>{rejectGoto=reject});},
   url:()=>base.sourceUrl,content:async()=>html,
 })}),close:async()=>{closeCalls++;if(rejectGoto)rejectGoto(Error('closed'));}};
 return {launcher:{launch:async opts=>{launchCalls++;options=opts;if(launchDelay)await delay(launchDelay);return browser;}},state:()=>({closeCalls,launchCalls,options,gotoOptions})};
}
async function rejectCode(fn,code){await assert.rejects(fn,e=>e.code===code);checks++;}
(async()=>{
 const good=fake();
 const out=await acquireWithBrowserAdapter({...base,timeoutMs:500,browserAdapter:publicBrowserAdapter({launcher:good.launcher})});
 eq(out.text,'ok');eq(good.state().closeCalls,1);eq(good.state().options.timeout,500);eq(good.state().gotoOptions.timeout,500);
 const stalled=fake({stall:true});
 await rejectCode(()=>acquireWithBrowserAdapter({...base,timeoutMs:30,browserAdapter:publicBrowserAdapter({launcher:stalled.launcher})}),'C53_FETCH_TIMEOUT');
 await delay(15);eq(stalled.state().closeCalls,1);
 const late=fake({launchDelay:80});
 await rejectCode(()=>acquireWithBrowserAdapter({...base,timeoutMs:20,browserAdapter:publicBrowserAdapter({launcher:late.launcher})}),'C53_FETCH_TIMEOUT');
 await delay(100);eq(late.state().closeCalls,1);eq(late.state().gotoOptions,undefined);
 const large=fake({html:'ع'});
 await rejectCode(()=>acquireWithBrowserAdapter({...base,maxBytes:1,browserAdapter:publicBrowserAdapter({launcher:large.launcher})}),'C53_ARTIFACT_TOO_LARGE');
 eq(large.state().closeCalls,1);
 const c=new AbortController();c.abort(Error('already aborted'));const pre=fake();
 await assert.rejects(()=>publicBrowserAdapter({launcher:pre.launcher})({signal:c.signal,timeoutMs:20,maxBytes:10}));checks++;
 eq(pre.state().launchCalls,0);
 console.log('C53_BROWSER_CLEANUP=PASS checks='+checks);
})().catch(e=>{console.error(e);process.exitCode=1});
