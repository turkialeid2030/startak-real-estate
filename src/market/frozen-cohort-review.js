'use strict';
// Offline only. A separate custodian must establish independence, freeze
// predictions before unblinding and enforce one use. This is not a custody store.
const {propertyKey,errorAt,summarize}=require('./paired-errors');
const {strictCalendarDateMs}=require('../validation/strict-calendar-instant');
const {wilson95,intervalSummary,researchTargets}=require('./field-intervals');
const {isPlainJson}=require('../validation/plain-json-boundary');
const {createHash}=require('node:crypto');
const check=ok=>{if(!ok)throw Error('COHORT_EVIDENCE_INCOMPLETE');};
function ref(s){
 check(typeof s==='string');
 const k=propertyKey(s).replace(/[\u200b-\u200f\u061c\ufeff]/gu,'').replace(/\s+/gu,' ').trim();
 check(k.length>=2&&k.length<=128&&/[\p{N}\p{L}]/u.test(k)&&! /^(?:0+|null|none|unknown|غير محدد)$/.test(k));
 return k;
}
const amount=n=>Number.isFinite(n)&&n>0&&n<=1e13&&Math.round(n*100)/100===n;
const day=s=>typeof s==='string'&&s.length===10&&Number.isFinite(strictCalendarDateMs(s));
function freezeCohort(input){
 // Prevent labels hidden alongside predictions or omitted by serialization.
 check(input&&isPlainJson(input)&&Object.keys(input).sort().join(',')==='closedRefs,revision,rows,trainingRefs');
 const {revision,rows,trainingRefs,closedRefs}=input;
 check(typeof revision==='string'&&/^[a-f0-9]{40}$/.test(revision));
 check(Array.isArray(rows)&&rows.length===100&&Array.isArray(trainingRefs)&&trainingRefs.length>0);
 check(Array.isArray(closedRefs)&&closedRefs.length>=100&&new Set(closedRefs.map(ref)).size===closedRefs.length);
 const training=trainingRefs.map(ref),closed=closedRefs.map(ref);
 const occupied=new Set([...training,...closed]),transactions=new Set();
 check(occupied.size===training.length+closed.length);
 let category;
 const normalized=Array.from(rows,r=>{
  check(r&&Object.keys(r).every(k=>['propertyRef','transactionRef','assetType','rightType','city','district',
   'predictedAsOf','lastEvidenceDate','predictedValueSar','abstention','lowerSar','upperSar'].includes(k)));
  const property=ref(r.propertyRef),transaction=ref(r.transactionRef);
  check(property!==transaction&&!occupied.has(property)&&!occupied.has(transaction)&&
   !transactions.has(property)&&!transactions.has(transaction));
  occupied.add(property);transactions.add(transaction);
  const segment=[r.assetType,r.rightType,r.city,r.district].map(ref);
  category??=JSON.stringify(segment);
  check(category===JSON.stringify(segment)&&day(r.predictedAsOf)&&day(r.lastEvidenceDate)&&r.lastEvidenceDate<r.predictedAsOf);
  const predicted=r.predictedValueSar;
  check(predicted===null?['INSUFFICIENT','CONFLICT','DISPERSION'].includes(r.abstention):amount(predicted)&&r.abstention==null);
  const slot=[property,transaction,segment,r.predictedAsOf,r.lastEvidenceDate,predicted,r.abstention??null];
  // Keep legacy digests unchanged. Never infer a point forecast from a range.
  if('lowerSar' in r||'upperSar' in r){
   const {lowerSar:low,upperSar:high}=r;
   check(amount(low)&&amount(high)&&low<=high);
   check(predicted===null?r.abstention==='INSUFFICIENT':low<=predicted&&predicted<=high);
   slot.push(low,high);
  }
  return slot;
 });
 const manifest=[revision,normalized,training.sort(),closed.sort()];
 return createHash('sha256').update(JSON.stringify(manifest)).digest('hex');
}
// Validate the independently held outcome against the frozen segment.
// Confirmation flags are custodian assertions, not proof of custody.
function outcomeMatches(r,l){
 return Boolean(l&&ref(l.propertyRef)===ref(r.propertyRef)&&day(l.executionDate)&&
  l.executionDate>r.predictedAsOf&&l.armLengthConfirmed===true&&l.propertyCount===1&&
  ['city','district','assetType','rightType'].every(k=>ref(l[k])===ref(r[k]))&&
  l.executedTransactionConfirmed===true&&l.independentlyVerified===true&&
  l.reuseRightsVerified===true&&amount(l.executedPriceSar));
}
function reviewCohort(input,witnessDigest,labels){
 check(freezeCohort(input)===witnessDigest&&Array.isArray(labels)&&labels.length===100&&isPlainJson(labels));
 const keyed=new Map(labels.map(l=>[ref(l.transactionRef),l]));
 check(keyed.size===100);
 const errors=[],exclusions={},intervals=[];
 let bias=0;
 input.rows.forEach((r,i)=>{
  const l=keyed.get(ref(r.transactionRef));
  check(outcomeMatches(r,l));
  if('lowerSar' in r)intervals.push({low:r.lowerSar,high:r.upperSar,actual:l.executedPriceSar});
  if(r.predictedValueSar===null){exclusions[r.abstention]=(exclusions[r.abstention]||0)+1;return;}
  const e=errorAt(r.predictedValueSar,l.executedPriceSar,i);
  errors.push(e);bias+=100*e.signedErrorSar/l.executedPriceSar;
 });
 const metrics=summarize(errors),within20Count=errors.filter(e=>e.within20).length;
 return {coveragePct:errors.length,exclusions,metrics,targets:researchTargets(metrics,within20Count),
  biasPct:errors.length?bias/errors.length:null,within20Count,
  intervals:intervalSummary(intervals,input.rows.length),
  within10Wilson95:wilson95(metrics?.within10Count??0,errors.length),
  direction:{over:errors.filter(e=>e.signedErrorSar>0).length,under:errors.filter(e=>e.signedErrorSar<0).length,
   exact:errors.filter(e=>e.signedErrorSar===0).length},
  certified:false,publishableAccuracyClaim:false,independentCustodyVerified:false};
}
module.exports={freezeCohort,reviewCohort,outcomeMatches,researchTargets};
