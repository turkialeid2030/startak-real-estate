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

// Private, offline comparison. The two cohorts must share a frozen
// specification, but no property or transaction (even across roles).
function prepareRangeTrial(calibration,calibrationWitness,priorLabels,test){
 check(freezeCohort(calibration)===calibrationWitness);
 const original=freezeCohort(test);
 check(calibration.revision===test.revision);
 for(const field of ['trainingRefs','closedRefs']){
  const canonical=x=>JSON.stringify(x[field].map(ref).sort());
  check(canonical(calibration)===canonical(test));
 }
 const first=calibration.rows[0];
 for(const k of ['city','district','assetType','rightType'])check(ref(first[k])===ref(test.rows[0][k]));
 const prior=new Set(calibration.rows.flatMap(r=>[ref(r.propertyRef),ref(r.transactionRef)]));
 check(test.rows.every(r=>!prior.has(ref(r.propertyRef))&&!prior.has(ref(r.transactionRef))));
 check(Array.isArray(priorLabels)&&isPlainJson(priorLabels)&&priorLabels.length===100);
 const labels=new Map(priorLabels.map(l=>[ref(l.transactionRef),l]));
 check(labels.size===100);
 const cutoff=test.rows.map(r=>r.predictedAsOf).sort()[0];
 // Multiplicative nonconformity, clipped at one to preserve the evidence
 // envelope. Use exact ratios and round outwards in integer halalas.
 const cents=n=>BigInt(Math.round(n*100));
 const compare=([a,b],[c,d])=>a*d===b*c?0:a*d<b*c?-1:1;
 const scores=calibration.rows.map(r=>{
  const l=labels.get(ref(r.transactionRef));
  check(outcomeMatches(r,l)&&l.executionDate<cutoff&&'lowerSar' in r);
  const y=cents(l.executedPriceSar);
  return [[1n,1n],[cents(r.lowerSar),y],[y,cents(r.upperSar)]].sort(compare)[2];
 }).sort(compare);
 const rank=Math.ceil((scores.length+1)*9/10);
 const [a,b]=scores[rank-1];
 const rows=test.rows.map(r=>{
  if(!('lowerSar' in r))return r;
  const low=cents(r.lowerSar)*b/a,high=(cents(r.upperSar)*a+b-1n)/b;
  check(low>0n&&high<=1000000000000000n);
  return {...r,lowerSar:Number(low)/100,upperSar:Number(high)/100};
 });
 const adjusted={...test,rows};
 const adjustedDigest=freezeCohort(adjusted);
 check(rows.some(r=>'lowerSar' in r));
 const source=calibration.rows.map(r=>{
  const l=labels.get(ref(r.transactionRef));
  return [l.executionDate,l.executedPriceSar];
 });
 const digest=createHash('sha256').update(JSON.stringify(['range-v1',90,calibrationWitness,source,
  original,adjustedDigest])).digest('hex');
 return {digest,original,adjustedDigest,adjusted,nominalPct:90,rank,factor:Number(a)/Number(b)};
}

function reviewRangeTrial(calibration,calibrationWitness,priorLabels,test,witness,outcomes){
 const trial=prepareRangeTrial(calibration,calibrationWitness,priorLabels,test);
 check(trial.digest===witness);
 const baseline=reviewCohort(test,trial.original,outcomes);
 const calibrated=reviewCohort(trial.adjusted,trial.adjustedDigest,outcomes);
 const actual=new Map(outcomes.map(l=>[ref(l.transactionRef),l.executedPriceSar]));
 // Central 90% interval score. Penalize misses at 2/alpha, in SAR.
 function score(rows){
  let sum=0;
  for(const r of rows){
   if(!('lowerSar' in r))continue;
   const y=actual.get(ref(r.transactionRef));
   sum+=r.upperSar-r.lowerSar+20*Math.max(0,r.lowerSar-y,y-r.upperSar);
  }
  return sum/baseline.intervals.count;
 }
 const before=score(test.rows),after=score(trial.adjusted.rows);
 return {...baseline,trial:{nominalPct:trial.nominalPct,rank:trial.rank,factor:trial.factor,
  calibrated:calibrated.intervals,additionalHits:calibrated.intervals.hits-baseline.intervals.hits,
  originalScoreSar:before,calibratedScoreSar:after,scoreChangeSar:after-before,
  fullCoverageOfSample:baseline.intervals.count===100,guaranteed:false}};
}
module.exports.prepareRangeTrial=prepareRangeTrial;
module.exports.reviewRangeTrial=reviewRangeTrial;

// Offline custodian intake. Never infer a parcel, unit, or legal right from
// the consideration, date, neighbourhood, area or a city-wide indicator.
const {marketIdentityGate}=require('./owner-market-identity-gate');
const hashRecord=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const only=(o,fields)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).every(k=>fields.includes(k));
const identifier=v=>{
 if(typeof v!=='string')return null;
 try{
  const id=ref(v);
  return /^(?:n\/a|none|missing|غير متاح|مجهول|غير معروف|بدون)$/u.test(id)?null:id;
 }catch{return null;}
};
function stageIdentityCohort(input){
 check(isPlainJson(input)&&only(input,['revision','city','district','assetType','predictedAsOf',
  'trainingRefs','closedRefs','ledgerRef','sourceRef','reviewRef','rows']));
 const scalar=v=>v===null||typeof v!=='object';
 check(Object.entries(input).every(([k,v])=>['rows','trainingRefs','closedRefs'].includes(k)||scalar(v)));
 const {revision,city,district,assetType,predictedAsOf,trainingRefs,closedRefs,rows}=input;
 check(/^[0-9a-f]{40}$/.test(revision)&&typeof revision==='string'&&identifier(city)&&identifier(district));
 check(Array.isArray(rows)&&rows.length>0&&Array.isArray(trainingRefs)&&Array.isArray(closedRefs));
 const blocked=[],counts={},frequency=new Map(),excluded=new Set();
 if(!['APARTMENT','VILLA','RESIDENTIAL_LAND','RESIDENTIAL_BUILDING'].includes(assetType))blocked.push('SUBTYPE');
 if(!day(predictedAsOf))blocked.push('FORECAST_DATE');
 if(!identifier(input.sourceRef)||!identifier(input.reviewRef)||identifier(input.sourceRef)===identifier(input.reviewRef))blocked.push('PROVENANCE');
 for(const v of [...trainingRefs,...closedRefs]){
  const k=identifier(v);
  check(k&&!excluded.has(k));excluded.add(k);
 }
 if(!identifier(input.ledgerRef)||!trainingRefs.length||closedRefs.length<100)blocked.push('EXCLUSION_LEDGER');
 const cases=rows.map(r=>{
  check(only(r,['transactionRef','executionDate','areaSqm','city','district','assetClass','propertyCount',
   'propertyRef','aliases','assetType','rightType','identityProof','rightProof','locationProof','lastEvidenceDate',
   'armLengthConfirmed','independentlyVerified','reuseRightsVerified','predictionSealRef']));
  check(Object.entries(r).every(([k,v])=>k==='aliases'||scalar(v)));
  check(r.aliases===undefined||(Array.isArray(r.aliases)&&r.aliases.every(v=>typeof v==="string")));
  const keys=[r.propertyRef,r.transactionRef,...(r.aliases||[])].map(identifier);
  for(const k of keys)if(k)frequency.set(k,(frequency.get(k)||0)+1);
  return {r,keys};
 });
 const accepted=[];
 const today=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Riyadh',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
 for(const {r,keys} of cases){
  const reasons=[];
  if(keys.some(k=>!k))reasons.push('IDENTITY');
  if(keys.some(k=>frequency.get(k)>1))reasons.push('COLLISION');
  if(keys.some(k=>excluded.has(k)))reasons.push('EXCLUDED');
  if(identifier(r.city)!==identifier(city)||identifier(r.district)!==identifier(district)||!identifier(r.locationProof))reasons.push('LOCATION');
  if(r.propertyCount!==1||!Number.isFinite(r.areaSqm)||r.areaSqm<=0)reasons.push('SCOPE');
  if(r.assetClass!=='RESIDENTIAL'||!r.assetType||r.assetType!==assetType)reasons.push('SUBTYPE');
  if(!identifier(r.identityProof)||!identifier(r.rightProof)||r.rightType!=='FULL_OWNERSHIP')reasons.push('TITLE');
  if(!day(r.lastEvidenceDate)||!day(r.executionDate)||r.executionDate>today||!day(predictedAsOf)||
     !(r.lastEvidenceDate<predictedAsOf&&predictedAsOf<r.executionDate)||!identifier(r.predictionSealRef))reasons.push('TIME');
  if(![r.armLengthConfirmed,r.independentlyVerified,r.reuseRightsVerified].every(v=>v===true))reasons.push('VERIFICATION');
  for(const reason of reasons)counts[reason]=(counts[reason]||0)+1;
  if(!reasons.length&&!blocked.length)accepted.push(r);
 }
 if(!blocked.length&&!marketIdentityGate({valuationPurpose:'SALE_STUDY',name:district,
  valuationDate:predictedAsOf,propertyRight:'FULL_OWNERSHIP'}).allow)blocked.push('MARKET_SCOPE');
 // Order independent of file position and labels. Register the source,
 // cut-off, exclusions and inclusion rule externally before selection.
 const order=r=>hashRecord([ref(r.propertyRef),ref(r.transactionRef)]);
 accepted.sort((a,b)=>order(a)<order(b)?-1:1);
 const ready=!blocked.length&&accepted.length>=100;
 const selected=ready?accepted.slice(0,100).map(r=>({propertyRef:r.propertyRef,transactionRef:r.transactionRef,
  assetType,rightType:r.rightType,city,district,predictedAsOf,lastEvidenceDate:r.lastEvidenceDate})):null;
 return {blocked,counts,total:rows.length,eligible:blocked.length?0:accepted.length,selected,
  identityDigest:ready?hashRecord(['identity-v1',input,selected]):null,
  independentCustodyVerified:false,publishableAccuracyClaim:false};
}
function bindIdentityCohort(input,identityWitness,forecasts){
 const staged=stageIdentityCohort(input);
 check(staged.selected&&staged.identityDigest===identityWitness);
 const frozen=freezeCohort(forecasts);
 check(input.revision===forecasts.revision);
 for(const field of ['trainingRefs','closedRefs'])
  check(JSON.stringify(input[field].map(ref).sort())===JSON.stringify(forecasts[field].map(ref).sort()));
 const byTx=new Map(forecasts.rows.map(r=>[ref(r.transactionRef),r]));
 for(const slot of staged.selected){
  const row=byTx.get(ref(slot.transactionRef));
  check(row&&Object.keys(slot).every(k=>slot[k]===row[k]));
 }
 return hashRecord(['identity-forecast-v1',identityWitness,frozen]);
}
module.exports.stageIdentityCohort=stageIdentityCohort;
module.exports.bindIdentityCohort=bindIdentityCohort;
function bindIdentityTrial(prior,test){
 const bind=x=>bindIdentityCohort(x.input,x.witness,x.forecasts);
 const older=bind(prior),newer=bind(test);
 const keys=x=>x.input.rows.flatMap(r=>[r.propertyRef,r.transactionRef,...(r.aliases||[])]).map(identifier).filter(Boolean);
 const occupied=new Set(keys(prior));
 check(!keys(test).some(k=>occupied.has(k)));
 const first=test.input.predictedAsOf;
 const selected=new Set(prior.forecasts.rows.map(r=>ref(r.transactionRef)));
 check(prior.input.rows.every(r=>!selected.has(identifier(r.transactionRef))||r.executionDate<first));
 for(const k of ['revision','assetType','city','district'])check(prior.input[k]===test.input[k]);
 for(const field of ['trainingRefs','closedRefs'])
  check(JSON.stringify(prior.input[field].map(ref).sort())===JSON.stringify(test.input[field].map(ref).sort()));
 return hashRecord(['identity-trial-v1',older,newer]);
}
module.exports.bindIdentityTrial=bindIdentityTrial;
