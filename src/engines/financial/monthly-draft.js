'use strict';
const {readCanonicalDeal}=require('../../market/saved-deal-study-sidecar');
const {withEncryptedDraftWriteLock}=require('../../storage/encrypted-draft-write-lock');
const {sha256Hex}=require('../../crypto/sha256');
const {prepareWorkspace,evaluateRow}=require('./monthly-workspace');
const enc=new TextEncoder();

function check(ok){if(!ok)throw Error('MONTHLY_DRAFT_HELD');}
const hex=arr=>Array.from(new Uint8Array(arr),b=>b.toString(16).padStart(2,'0')).join('');
async function keyFor(pass,salt){
 check(typeof pass==='string'&&pass.trim().length>=12&&pass.length<=256);
 const k=await crypto.subtle.importKey('raw',enc.encode(pass),'PBKDF2',false,['deriveKey']);
 return crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',salt,iterations:600000},k,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
}
async function scopedDraft(version,verify,{storage,linkedCase,passphrase,isCurrent,action,confirmed,overwrite,draft}){
 const id=linkedCase.caseId;
 const key=version+id;
 async function scope(){
  const {deal}=await readCanonicalDeal(storage,id);
  check(deal.name===linkedCase.name&&deal.mode===linkedCase.mode&&isCurrent());
  return sha256Hex(JSON.stringify([version,id,deal]));
 }
 return withEncryptedDraftWriteLock(key,'MONTHLY_LOCK_REQUIRED',async()=>{
  const stamp=await scope(),prior=await storage.get(key);
  async function unchanged(){check(await scope()===stamp&&await storage.get(key)===prior&&isCurrent());}
  const additionalData=enc.encode(stamp);
  async function unlock(){
   check(typeof prior==='string'&&prior.length>=88&&prior.length<=1000088&&/^[0-9a-f]+$/.test(prior)&&prior.length%2===0);
   const bytes=Uint8Array.from(prior.match(/../g),s=>parseInt(s,16));
   const clear=await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes.slice(16,28),additionalData},
     await keyFor(passphrase,bytes.slice(0,16)),bytes.slice(28));
   return verify(JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(clear)));
  }
  if(action==='save'){
   check(confirmed===true&&(prior==null||overwrite===true));
   if(prior!=null)await unlock();
   const bytes=enc.encode(JSON.stringify(verify(draft)));
   check(bytes.length<=500000);
   const salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12));
   const cipher=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData},await keyFor(passphrase,salt),bytes);
   const raw=hex(salt)+hex(iv)+hex(cipher);
   await unchanged();
   await storage.set(key,raw);
   check(await storage.get(key)===raw&&isCurrent());
   return {saved:true};
  }
  check(action==='load');
  const restored=await unlock();
  await unchanged();
  return restored;
 });
}
function monthlyDraft(options){
 function verify(value){
  check(!Array.isArray(value.input)&&Number.isInteger(value.index));
  const rows=prepareWorkspace(value.input,options.linkedCase.caseId);
  evaluateRow(rows[value.index],value.values);
  return {input:value.input,index:value.index,values:value.values};
 }
 return scopedDraft('monthly-assets:v1:',verify,options);
}
function lifecycleDraft(options){
 return scopedDraft('lifecycle:v1:',value=>{
  const {assess}=require('../../lifecycle/review');
  assess(value,options.linkedCase.caseId);
  return value;
 },options);
}
module.exports={monthlyDraft,lifecycleDraft};
