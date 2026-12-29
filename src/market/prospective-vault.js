'use strict';
// One encrypted checkpoint per release, property and measurement date.
// File transport is user-mediated. No network client or plaintext fallback.
const {sha256Hex}=require('../crypto/sha256');
const {propertyKey}=require('./paired-errors');
const {readDashboard}=require('./prospective-dashboard');
const {withEncryptedDraftWriteLock}=require('../storage/encrypted-draft-write-lock');
const KIND='STARTAK_FOLLOWUP_V1';
const MAX_BYTES=65536;
const enc=new TextEncoder(),dec=new TextDecoder('utf-8',{fatal:true});
function check(ok){if(!ok)throw Error('FOLLOWUP_VAULT_HOLD');}
function keyOf({head,propertyRef,asOf,caseId=null}){
 check(typeof propertyRef==='string'&&propertyRef.trim().length>=2&&propertyRef.length<=128&&
  typeof head==='string'&&/^[a-f0-9]{40}$/.test(head)&&typeof asOf==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(asOf));
 const id=propertyKey(propertyRef).replace(/[\u200b-\u200f\u061c\ufeff]/gu,'').replace(/\s+/gu,' ').trim();
 return KIND+':'+sha256Hex(JSON.stringify([head,id,asOf,caseId]));
}
const hex=bytes=>Array.from(new Uint8Array(bytes),n=>n.toString(16).padStart(2,'0')).join('');
function decode(s,n){
 check(typeof s==='string'&&s.length===n*2&&/^[0-9a-f]+$/.test(s));
 return Uint8Array.from(s.match(/../g),x=>parseInt(x,16));
}
async function derive(pass,salt){
 check(typeof pass==='string'&&pass.trim().length>=12&&pass.length<=256&&globalThis.crypto?.subtle);
 const base=await globalThis.crypto.subtle.importKey('raw',enc.encode(pass),'PBKDF2',false,['deriveKey']);
 return globalThis.crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',iterations:600000,salt},base,
  {name:'AES-GCM',length:256},false,['encrypt','decrypt']);
}
function cipherParams(scope,iv,local){
 return {name:'AES-GCM',iv,additionalData:enc.encode(local?keyOf(scope):"transfer:"+keyOf({...scope,caseId:null}))};
}
async function pack(scope,data,witness,pass,local=false){
 readDashboard(data,witness,scope);
 const bytes=enc.encode(JSON.stringify({data,witness}));
 check(bytes.length<=MAX_BYTES+256);
 const salt=globalThis.crypto.getRandomValues(new Uint8Array(16));
 const iv=globalThis.crypto.getRandomValues(new Uint8Array(12));
 const key=await derive(pass,salt);
 const cipher=await globalThis.crypto.subtle.encrypt(cipherParams(scope,iv,local),key,bytes);
 return JSON.stringify({kind:KIND,salt:hex(salt),iv:hex(iv),cipher:hex(cipher)});
}
async function unpack(scope,text,pass,previous,local=false){
 check(typeof text==='string'&&text.length<=MAX_BYTES*2+1024);
 const e=JSON.parse(text);
 check(e.kind===KIND&&Object.keys(e).sort().join(',')==='cipher,iv,kind,salt'&&typeof e.cipher==='string'&&e.cipher.length>32);
 const salt=decode(e.salt,16),iv=decode(e.iv,12),cipher=decode(e.cipher,e.cipher.length/2);
 check(e.cipher.length%2===0);
 const key=await derive(pass,salt);
 const plain=await globalThis.crypto.subtle.decrypt(cipherParams(scope,iv,local),key,cipher);
 const textValue=dec.decode(plain);
 const {data,witness}=JSON.parse(textValue);
 check(JSON.stringify({data,witness})===textValue);
 return {data,witness,view:readDashboard(data,witness,scope,previous)};
}
async function importTransfer(scope,text,pass,witness,previous){
 const result=await unpack(scope,text,pass,previous);
 check(witness===result.witness);
 return result;
}
const version=text=>text===null?null:sha256Hex(text);
async function current(storage,scope){return version(await storage.get(keyOf(scope)));}
async function unlock(storage,scope,pass,previous){
 const key=keyOf(scope),text=await storage.get(key);
 const result=await unpack(scope,text,pass,previous,true);
 check(text===await storage.get(key));
 return {...result,version:version(text)};
}
async function commit(storage,scope,pass,expected,record,isCurrent){
 const key=keyOf(scope);
 return withEncryptedDraftWriteLock(key,'FOLLOWUP_LOCK_REQUIRED',async()=>{
  const old=await storage.get(key);
  check(isCurrent()&&version(old)===expected);
  const prior=old===null?null:await unpack(scope,old,pass,null,true);
  let next=null;
  if(record===null)check(prior);
  else{
   readDashboard(record.data,record.witness,scope,prior?.view);
   next=await pack(scope,record.data,record.witness,pass,true);
  }
  check(await storage.get(key)===old&&isCurrent());
  if(next===null)await storage.delete(key);
  else await storage.set(key,next);
  check(await storage.get(key)===next);
  return version(next);
 });
}
module.exports={keyOf,current,unlock,commit,pack,importTransfer};
