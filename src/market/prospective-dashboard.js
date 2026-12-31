'use strict';
// Only pseudonymous status data reaches the mobile dashboard. The witness is
// delivered independently. Integrity does not establish identity or authority.
const {sha256Hex}=require('../crypto/sha256');
const {assertPlainJson}=require('../validation/plain-json-boundary');
const {strictCalendarDateMs}=require('../validation/strict-calendar-instant');
const {propertyKey}=require('./paired-errors');
const {fieldSummary}=require('./field-summary');
const hex=(s,n=64)=>typeof s==='string'&&s.length===n&&/^[0-9a-f]+$/.test(s);
const check=v=>{if(!v)throw Error('FOLLOWUP_INVALID');};
function keys(v,names){
 const fields=names.split(' ');
 check(v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===fields.length&&fields.every(k=>Object.hasOwn(v,k)));
}
function propertyTag(seal,reference){
 check(typeof reference==='string'&&reference.trim().length>=2&&reference.length<=128);
 return sha256Hex(JSON.stringify(['slot-v1',seal,propertyKey(reference).replace(/[\u200b-\u200f\u061c\ufeff]/gu,'').replace(/\s+/gu,' ').trim()]));
}
const states=['POINT','INSUFFICIENT','CONFLICT','DISPERSION'];
function readDashboard(data,witness,{head,propertyRef,asOf},previous=null){
 assertPlainJson(data,{maxNodes:850,maxDepth:7});
 keys(data,'asOf head report seal slots utc version');
 check(hex(witness)&&sha256Hex(JSON.stringify(data))===witness);
 check(data.version===1&&hex(head,40)&&data.head===head&&hex(data.seal));
 check(typeof asOf==='string'&&Number.isFinite(strictCalendarDateMs(asOf))&&asOf===data.asOf);
 check(typeof data.utc==='string'&&Number.isFinite(Date.parse(data.utc))&&new Date(data.utc).toISOString()===data.utc&&Date.parse(data.utc)<=Date.now());
 const day=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Riyadh',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(data.utc));
 check(day===asOf&&Array.isArray(data.slots)&&data.slots.length===100);
 const tags=new Set(),exclusions={};
 let points=0,ranges=0,matched=0;
 if(previous)check(data.utc===previous.utc&&data.seal===previous.seal&&(!previous.report||JSON.stringify(previous.report)===JSON.stringify(data.report)));
 data.slots.forEach((s,i)=>{
  keys(s,'matched range state tag');
  check(hex(s.tag)&&!tags.has(s.tag)&&states.includes(s.state)&&typeof s.range==='boolean'&&typeof s.matched==='boolean');
  check(!s.range||s.state==='POINT'||s.state==='INSUFFICIENT');
  tags.add(s.tag);
  if(s.state==='POINT')points++;
  else exclusions[s.state]=(exclusions[s.state]||0)+1;
  if(s.range)ranges++;
  if(s.matched)matched++;
  if(previous){
   const old=previous.slots[i];
   check(old.tag===s.tag&&old.state===s.state&&old.range===s.range&&(!old.matched||s.matched));
  }
 });
 const tag=propertyTag(data.seal,propertyRef);
 check(tags.has(tag));
 if(data.report!==null){
  check(matched===100);
  const report=fieldSummary(data.report);
  check(report.cohort?.enrollment===data.seal&&report.head===head&&report.coveragePct===points&&report.intervals.count===ranges);
  for(const k of states.slice(1))check(report.exclusions[k]===exclusions[k]);
 }
 return {...data,points,ranges,matched,exclusions,index:data.slots.findIndex(s=>s.tag===tag)};
}
module.exports={readDashboard,propertyTag};
