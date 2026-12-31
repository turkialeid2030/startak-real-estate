'use strict';
const {projectStatements}=require('./contract-statements');
const VERSION='PROJECT_CONTRACT_DRAFT_V1';
const LIMIT=512*1024;
const headings=['earned','billed','received','retain','release','cost'];
const debt=['draw','principal','interest'];
function record(x,keys){
  if(!x||typeof x!=='object'||Array.isArray(x)||Object.keys(x).length!==keys.length||
    !keys.every(k=>Object.hasOwn(x,k)))throw Error('INVALID_DRAFT');
}
function amount(value){
  if(typeof value!=='string'||value.length>18)throw Error('INVALID_AMOUNT');
  const normalized=value.trim().replace(/[٠-٩]/g,d=>String(d.charCodeAt(0)-1632)).replace('٫','.');
  if(!/^\d+(?:\.\d{1,2})?$/.test(normalized))throw Error('INVALID_AMOUNT');
  const [whole,frac='']=normalized.split('.');
  const n=Number(whole+frac.padEnd(2,'0'));
  if(!Number.isSafeInteger(n))throw Error('INVALID_AMOUNT');
  return n;
}
function blank(keys){return Object.fromEntries(keys.map(k=>[k,'0']));}
function blankMonth(count){
  return {...blank(debt),activity:Array.from({length:count},()=>blank(headings))};
}
function initial(){
  return {start:'',openingCash:'0',openingDebt:'0',contracts:[{id:'',price:''}],months:[blankMonth(1)]};
}
function period(start,i){
  if(typeof start!=='string'||!/^([1-9]\d{3})-(0[1-9]|1[0-2])$/.test(start))throw Error('INVALID_MONTH');
  const index=Number(start.slice(0,4))*12+Number(start.slice(5))-1+i;
  if(index>=120000)throw Error('INVALID_MONTH');
  return Math.floor(index/12)+'-'+String(index%12+1).padStart(2,'0');
}
function amounts(row,keys){return Object.fromEntries(keys.map(k=>[k,amount(row[k])]));}
function calculate(form){
  record(form,['start','openingCash','openingDebt','contracts','months']);
  if(!Array.isArray(form.contracts)||form.contracts.length<1||form.contracts.length>12||
     !Array.isArray(form.months)||form.months.length<1||form.months.length>60)throw Error('INVALID_DRAFT');
  const contracts=form.contracts.map(c=>{
    record(c,['id','price']);
    if(typeof c.id!=='string'||c.id.length>80)throw Error('INVALID_CONTRACT');
    return {id:c.id.trim(),price:amount(c.price)};
  });
  const months=form.months.map((row,i)=>{
    record(row,[...debt,'activity']);
    if(!Array.isArray(row.activity)||row.activity.length!==contracts.length)throw Error('INVALID_DRAFT');
    const activity=row.activity.map((r,j)=>{
      record(r,headings);
      return {id:contracts[j].id,...amounts(r,headings)};
    });
    return {month:period(form.start,i),activity,...amounts(row,debt)};
  });
  return projectStatements({...amounts(form,['openingCash','openingDebt']),contracts,months});
}
const enc=new TextEncoder();
async function options(scope,phrase,salt,iv){
  if(typeof scope!=='string'||!scope.trim()||scope.length>160||typeof phrase!=='string'||
     phrase.trim().length<12||phrase.length>256)throw Error('DRAFT_INPUT_REQUIRED');
  const subtle=globalThis.crypto.subtle;
  const material=await subtle.importKey('raw',enc.encode(phrase),'PBKDF2',false,['deriveKey']);
  const key=await subtle.deriveKey({name:'PBKDF2',salt,iterations:600000,hash:'SHA-256'},
    material,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
  const algorithm={name:'AES-GCM',iv,additionalData:enc.encode(JSON.stringify([VERSION,scope.trim()]))};
  return {key,algorithm,subtle};
}
// Payload format: 16-byte salt, 12-byte IV, then authenticated ciphertext.
// The file has no plaintext project identifier. Only validated input is stored.
async function saveDraft(form,scope,phrase){
  calculate(form);
  const bytes=enc.encode(JSON.stringify(form));
  if(bytes.length+44>LIMIT)throw Error('INVALID_DRAFT');
  const header=globalThis.crypto.getRandomValues(new Uint8Array(28));
  const {key,algorithm,subtle}=await options(scope,phrase,header.slice(0,16),header.slice(16));
  const sealed=await subtle.encrypt(algorithm,key,bytes);
  const out=new Uint8Array(28+sealed.byteLength);
  out.set(header);out.set(new Uint8Array(sealed),28);
  return out;
}
async function openDraft(data,scope,phrase){
  if(!(data instanceof Uint8Array)||data.length<=44||data.length>LIMIT)throw Error('INVALID_DRAFT');
  const {key,algorithm,subtle}=await options(scope,phrase,data.slice(0,16),data.slice(16,28));
  const decrypted=await subtle.decrypt(algorithm,key,data.slice(28));
  const form=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(decrypted));
  calculate(form);
  return form;
}
module.exports={initial,blankMonth,calculate,period,saveDraft,openDraft,amount,LIMIT,headings,debt};
