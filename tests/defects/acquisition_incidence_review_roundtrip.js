'use strict';
const assert=require('node:assert/strict');
const {buildAcquisitionIncidenceReviewPacket:build}=require('../../src/app/acquisition-incidence-review-packet');
const {verifyPersonalFinancialStudy,htmlFinancialStudy,digest}=require('../../src/app/personal-financial-study');
const {hydrateUiDeal}=require('../../src/assumptions/ui-integration-controller');
const {buildExportPayload,planRestore,commitRestore}=require('../../src/storage/saved-deals-backup');
const evidence={sourceReference:'synthetic document/page',sourceDate:'2026-11-30',location:'synthetic',reviewerRef:'synthetic recorder',documentDigestSha256:'a'.repeat(64)};
const provider=()=>{const m=new Map();return {get:async k=>m.get(k)??null,set:async(k,v)=>{m.set(k,v)},delete:async k=>m.delete(k)}};
let checks=0;const eq=(a,b)=>{assert.deepEqual(a,b);checks++};const ok=v=>{assert.ok(v);checks++};
(async()=>{
 for(const mode of ['building','land']){
  const inputs=require('../characterization/fixtures/'+(mode==='building'?'RE-GOLD-002-U':'RE-GOLD-001-U')+'.json').input_set;
  const record={id:'legacy-'+mode,name:'synthetic',mode,savedAt:'2026-12-04T12:00:00Z',inputs:{...inputs,...(mode==='building'?{exitTransferFeeRate:.05}:{}),rettRate:.05,rettEconomicBearer:'SELLER',brokerageRate:.025,brokeragePayer:'SHARED',brokerageBuyerShare:.4}};
  const ctx={record,evidenceByCost:{rett:evidence,brokerage:evidence},asOf:'2026-12-04',recordedAt:'2026-12-04T12:00:00Z'};
  const original=JSON.stringify(record),p=build(ctx);
  eq(JSON.stringify(record),original);eq(p.status,'REVIEW_REQUIRED');eq(p.automaticAdoption,false);eq(p.transactionAuthorized,false);
  eq(p.originalReport.financial.results,null);eq(p.originalReport.financial.error.code,'ACQUISITION_INCIDENCE_MIGRATION_REQUIRED');eq(p.originalReport.financial.usesPreviousValidResults,false);
  ok(verifyPersonalFinancialStudy(p.originalReport));ok(verifyPersonalFinancialStudy(p.proposedReport));ok(p.proposedReport.financial.results);
  const {packetHashSha256,...core}=p;eq(digest(core),packetHashSha256);
  const rate=mode==='building'?'transferFeeRate':'landTransferFeeRate';
  eq(p.proposedReport.financial.inputProvenance[rate].status,'USER_SUPPLIED_UNVERIFIED');
  eq(p.proposedReport.financial.inputProvenance[rate].authorityVerified,false);
  for(const locale of ['ar-SA','en']){ok(htmlFinancialStudy(p.proposedReport,{locale}).includes('synthetic document/page'));ok(htmlFinancialStudy(p.originalReport,{locale}).includes('ACQUISITION_INCIDENCE_MIGRATION_REQUIRED'));}
  const store=provider(),index=[{id:record.id,name:record.name,mode,savedAt:record.savedAt}];await store.set('deal:'+record.id,original);
  const payload=await buildExportPayload(index,store);eq(payload.deals[0].inputs,record.inputs);
  const fresh=provider();await commitRestore(planRestore(JSON.parse(JSON.stringify(payload)),[],new Map()),fresh);
  const restored=JSON.parse(await fresh.get('deal:'+record.id));eq(restored.inputs,record.inputs);
  const hydrated=hydrateUiDeal({record:restored,defaultInputs:inputs});eq(hydrated.inputs.rettEconomicBearer,'SELLER');
  eq(build({...ctx,record:restored}).packetHashSha256,packetHashSha256);
  eq(await store.get('deal:'+record.id),original);
 }
 console.log('ACQUISITION_INCIDENCE_REVIEW_ROUNDTRIP=PASS checks='+checks+' automaticAdoption=false');
})().catch(e=>{console.error(e);process.exitCode=1});
