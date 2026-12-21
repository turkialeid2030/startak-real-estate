'use strict';
const assert=require('node:assert/strict');
const {buildAcquisitionIncidenceReviewPacket:build,prepareAcquisitionResearchCopy:prepare}=require('../../src/app/acquisition-incidence-review-packet');
const {saveNewSavedDeal,readSavedDealRecord,buildExportPayload,planRestore,commitRestore}=require('../../src/storage/saved-deals-backup');
const e={sourceReference:'synthetic evidence',sourceDate:'2026-11-30',location:'synthetic',reviewerRef:'synthetic',documentDigestSha256:'a'.repeat(64)};
let checks=0;const eq=(a,b)=>{assert.deepEqual(a,b);checks++};
const provider=()=>{const m=new Map();return {get:async k=>m.get(k)??null,set:async(k,v)=>m.set(k,v),delete:async k=>m.delete(k)}};
(async()=>{
 for(const mode of ['building','land']){
 const inputs=require('../characterization/fixtures/'+(mode==='building'?'RE-GOLD-002-U':'RE-GOLD-001-U')+'.json').input_set;
 const record={id:'legacy-'+mode,name:'original',mode,savedAt:'2026-12-04T12:00:00Z',inputs:{...inputs,...(mode==='building'?{exitTransferFeeRate:.05}:{}),rettRate:.05,rettEconomicBearer:'SELLER',brokerageRate:.025,brokeragePayer:'SHARED',brokerageBuyerShare:.4}};
 const args={record,evidenceByCost:{rett:e,brokerage:e},asOf:'2026-12-04',recordedAt:'2026-12-04T12:00:00Z'},packet=build(args);
 const request={args,expectedPacketHash:packet.packetHashSha256,confirmed:true,name:'research copy',id:'research-'+mode};
 for(const [patch,code] of [[{confirmed:false},'INCIDENCE_EXPLICIT_COPY_CONFIRMATION_REQUIRED'],[{expectedPacketHash:'0'.repeat(64)},'INCIDENCE_REVIEW_STALE'],[{id:record.id},'INCIDENCE_COPY_ID_OR_NAME_INVALID'],[{name:''},'INCIDENCE_COPY_ID_OR_NAME_INVALID']]){
 assert.throws(()=>prepare({...request,...patch}),{code});checks++;
 }
 assert.throws(()=>build({...args,record:{...record,assumptionRegistry:[{id:'x',value:1,override:true,overrideReason:'synthetic'}]}}),{code:'INCIDENCE_ASSUMPTION_REGISTRY_REVIEW_REQUIRED'});checks++;
 const store=provider();await saveNewSavedDeal(record,store);const raw=await readSavedDealRecord(record.id,store);
 const copy=prepare(request);eq(copy.transactionAuthorized,false);eq(copy.record.inputs,packet.review.proposedRecord.inputs);eq(copy.record.inputProvenance,packet.review.proposedRecord.inputProvenance);
 const saved=await saveNewSavedDeal(copy.record,store);eq(saved.id,copy.record.id);eq(await readSavedDealRecord(record.id,store),raw);
 const payload=await buildExportPayload(saved.index,store);eq(payload.deals.length,2);
 const fresh=provider();await commitRestore(planRestore(JSON.parse(JSON.stringify(payload)),[],new Map()),fresh);
 eq(JSON.parse(await readSavedDealRecord(copy.record.id,fresh)),copy.record);eq(JSON.parse(await readSavedDealRecord(record.id,fresh)),record);
 }
 console.log('ACQUISITION_RESEARCH_COPY=PASS checks='+checks+' automaticAdoption=false transactionAuthority=false');
})().catch(e=>{console.error(e);process.exitCode=1});
