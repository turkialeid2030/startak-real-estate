'use strict';
const assert=require('node:assert/strict');
const {prepareWorkspace,evaluateRow}=require('../../src/engines/financial/monthly-workspace');
const {monthlyDraft}=require('../../src/engines/financial/monthly-draft');
const gold=require('../reference/RE-GOLD-baseline.json');
const deal={id:'CASE-TEST',name:'TEST-LOCAL',mode:'building',inputs:gold['RE-GOLD-002_existing_building'].inputs,savedAt:'2026-10-10T00:00:00Z'};
function asset(assetId){
 const cf=Array(121).fill(0);cf[0]=-100;cf[12]=125;
 return {assetId,sourceRef:'test-only',flow:{id:assetId+'-project',rate:0,cf},
 plan:{basis:'UNLEVERED_BEFORE_LISTED_CHARGES',contracts:[{kind:'MURABAHA',ref:'A',start:0,payoff:0,fees:1,proceeds:50,profit:10,transfer:0,payments:[60]}],
 charges:[{month:0,kind:'RETT',amount:2,included:false,ref:'B'}],units:2}};
}
const input={schema:'LOCAL_MONTHLY_ASSETS_1',caseId:deal.id,currency:'SAR',asOf:'2026-10-10',assets:[asset('one'),asset('two')]};
const values=['0','200','0','0'];
async function run(){
 const prepare=x=>prepareWorkspace(x,deal.id);
 const rows=prepare(input);
 assert.equal(rows[2].base.npv,24);
 assert.equal(rows[0].contract.npvPerUnit,6);
 const review=evaluateRow(rows[2],values);
 assert.equal(review.openingSar,-106);
 assert.equal(review.annualNetSar[0],130);
 assert.equal(review.result.gap,26);
 assert.equal(review.result.firstGap,1);
 for(const change of [x=>x.caseId='other',x=>x.currency='USD',x=>x.asOf='2026-02-30',
 x=>x.assets[1]=x.assets[0],x=>x.assets[0].flow.rate=.1,x=>x.assets[0].flow.cf.pop(),
 x=>x.assets[0].flow.id='one-equity',x=>x.assets[0].plan.charges.push(x.assets[0].plan.charges[0])]){
   const bad=structuredClone(input);change(bad);assert.throws(()=>prepare(bad));
 }
 const data=new Map([['deal:'+deal.id,JSON.stringify(deal)],['deals-index',JSON.stringify([deal])]]);
 const storage={get:async k=>data.get(k)??null,set:async(k,v)=>data.set(k,v)};
 const draft={input,values,index:2};
 const opts={draft,linkedCase:{caseId:deal.id,name:deal.name,mode:deal.mode},passphrase:'test-only-draft-pass',isCurrent:()=>true,action:'save',storage,confirmed:true};
 const call=x=>monthlyDraft({...opts,...x});
 await assert.rejects(call({confirmed:false}));
 await assert.rejects(call({isCurrent:()=>false}));
 await call({});
 const key='monthly-assets:v1:'+deal.id,raw=data.get(key);
 assert(raw&&!raw.includes('test-only')&&!raw.includes(opts.passphrase));
 await assert.rejects(call({}));
 await assert.rejects(call({overwrite:true,passphrase:'not-the-original-pass'}));
 assert.equal(data.get(key),raw);
 const load={action:'load'};
 assert.deepEqual(await call(load),draft);
 await assert.rejects(call({...load,passphrase:'another-test-only'}));
 data.set(key,raw.slice(0,-2)+(raw.endsWith('00')?'01':'00'));
 await assert.rejects(call(load));data.set(key,raw);
 data.set('deal:'+deal.id,JSON.stringify({...deal,savedAt:'2026-10-11T00:00:00Z'}));
 await assert.rejects(call(load));
 console.log('Synthetic monthly asset workspace, pooled financing and scoped draft checks passed');
}
if(require.main===module)run().catch(e=>{console.error(e);process.exitCode=1;});
module.exports={input,deal};
