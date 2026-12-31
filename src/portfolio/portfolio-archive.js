'use strict';
const {reviewLocalIncomeAsset}=require('../income/local-income-asset-review');
const {reviewProperty}=require('../income/multi-tenant-review');
const {reviewAsset}=require('../income/asset-performance');
const {activeLeases}=require('../components/lease-review-control');
const {assertPlainJson}=require('../validation/plain-json-boundary');
const {captureAsset}=require('./asset-capital');
const {MAX_ASSETS}=require('./capital-allocation');
const {dated}=require('../lifecycle/study-scope');
const inputs=new WeakMap(),enc=new TextEncoder(),dec=new TextDecoder('utf-8',{fatal:true});
const LIMIT=32*1024*1024;
const kind='STARTAK-INCOME-PORTFOLIO-V1';
function check(ok){if(!ok)throw Error('ARCHIVE');}
// Private replay inputs follow the lifetime of their snapshots. No storage
// side effects. A portable copy is produced only by an explicit user action.
function remember(snapshot,{source,register,raw,meta}){
 const {leaseRecords,incomeEvidencePacket,rentRollSnapshot,tenantStrengthAssessments,reviewPolicyId,governedReviewPolicies}=JSON.parse(source);
 const income=JSON.stringify({leaseRecords,incomeEvidencePacket,rentRollSnapshot,tenantStrengthAssessments,reviewPolicyId,
  governedReviewPolicies:{[reviewPolicyId]:governedReviewPolicies[reviewPolicyId]}});
 inputs.set(snapshot,JSON.stringify({income,register,raw,meta,property:snapshot.property}));
}
function context({caseId,asOf}){
 check(typeof caseId==='string'&&caseId.trim()&&caseId.length<=160&&dated(asOf));
 return enc.encode(JSON.stringify([kind,caseId,asOf]));
}
async function derive(pass,salt){
 check(typeof pass==='string'&&pass.trim().length>=12&&pass.length<=256&&globalThis.crypto?.subtle);
 const material=await globalThis.crypto.subtle.importKey('raw',enc.encode(pass),'PBKDF2',false,['deriveKey']);
 return globalThis.crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:600000,hash:'SHA-256'},material,
  {name:'AES-GCM',length:256},false,['encrypt','decrypt']);
}
function validateForm(form){
 check(form&&typeof form==='object'&&!Array.isArray(form));
 for(const [k,v] of Object.entries(form)){
  if(k==='land'){
   check(v&&typeof v==='object'&&!Array.isArray(v)&&Object.values(v).every(s=>typeof s==='string'&&s.length<=16384));
  }else check(typeof v==='string'&&v.length<=160);
 }
}
async function sealPortfolio(assets,form,scope,pass){
 const additionalData=context(scope);
 check(assets.length&&assets.length<=MAX_ASSETS);
 validateForm(form);
 let length=0;
 const records=assets.map(a=>{
  const record=inputs.get(a);
  check(record&&a.caseId===scope.caseId&&a.asOf===scope.asOf);
  length+=record.length;check(length<=LIMIT);
  return record;
 });
 const data=enc.encode(JSON.stringify({form,records}));
 check(data.length<=LIMIT);
 const salt=globalThis.crypto.getRandomValues(new Uint8Array(16)),iv=globalThis.crypto.getRandomValues(new Uint8Array(12));
 const key=await derive(pass,salt);
 const cipher=await globalThis.crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData},key,data);
 const file=new Uint8Array(28+cipher.byteLength);
 file.set(salt);file.set(iv,16);file.set(new Uint8Array(cipher),28);
 return file;
}
async function restorePortfolio(file,scope,pass,isCurrent=()=>true){
 const additionalData=context(scope);
 check(file instanceof Uint8Array&&file.length>44&&file.length<=LIMIT+44&&isCurrent());
 const key=await derive(pass,file.slice(0,16));
 const data=await globalThis.crypto.subtle.decrypt({name:'AES-GCM',iv:file.slice(16,28),additionalData},key,file.slice(28));
 const {records,form}=assertPlainJson(JSON.parse(dec.decode(data)));
 validateForm(form);
 check(Array.isArray(records)&&records.length&&records.length<=MAX_ASSETS);
 const assets=[];
 for(const record of records){
  check(isCurrent()&&typeof record==='string');
  const {income,property,register,raw,meta}=assertPlainJson(JSON.parse(record));
  const result=await reviewLocalIncomeAsset({text:income,expectedCaseId:scope.caseId,expectedPropertyRef:property,asOfDate:scope.asOf});
  const rows=activeLeases(income,result);
  check(rows.length);
  const out=reviewProperty(rows,result,scope.asOf,register);
  const captured=captureAsset(assets,out,reviewAsset(out,rows,raw),rows,meta);
  check(captured.status==='REVIEW'&&captured.snapshot.property===property);
  remember(captured.snapshot,{source:income,register,raw,meta});
  assets.push(captured.snapshot);
 }
 check(isCurrent());
 return {assets,form,transactionAuthorized:false,sourceVerified:false};
}
module.exports={remember,sealPortfolio,restorePortfolio,MAX_FILE:LIMIT+44};
