'use strict';
const {sha256Hex} = require('../crypto/sha256');
const {qualifyAuditedEvidence} = require('./audit-evidence');
const CLASSES = Object.freeze(['TENANT_HIGH_RISK','TENANT_ANALYTICAL_CONDITIONAL','TENANT_ANALYTICAL_FAVOURABLE']);
const token = v => typeof v === 'string' && /^[a-f0-9]{64}$/.test(v);
const date = v => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) &&
  Number.isFinite(Date.parse(v)) && new Date(v).toISOString().slice(0,10) === v;
const digest = v => sha256Hex(JSON.stringify(v));
const admitted = new WeakSet();
const classify = (score, {lower,upper}) => CLASSES[score < lower ? 0 : score < upper ? 1 : 2];

// Deterministic empirical fit, using training data ONLY. Equal accuracy
// resolves towards the more conservative (higher) cutoffs.
function fitBands(rows) {
  if (!Array.isArray(rows) || rows.length < 3 || rows.length > 2000 ||
      rows.some(r=>!Number.isFinite(r.score) || r.score<0 || r.score>100 || !CLASSES.includes(r.referenceClass)) ||
      !CLASSES.every(c=>rows.some(r=>r.referenceClass===c))) throw Error('INVALID_TRAINING_CLASSES');
  const values=[...new Set(rows.map(r=>r.score))].sort((a,b)=>a-b);
  if(values.length<3) throw Error('INSUFFICIENT_SCORE_VARIATION');
  const bins=values.map(()=>[0,0,0]), indices=new Map(values.map((v,i)=>[v,i]));
  for(const r of rows) bins[indices.get(r.score)][CLASSES.indexOf(r.referenceClass)]++;
  const prefix=[[0,0,0]];
  for(const b of bins) prefix.push(b.map((n,k)=>n+prefix[prefix.length-1][k]));
  let best=null;
  const midpoint=(a,b)=>a+(b-a)/2;
  for(let i=1;i<values.length-1;i++) for(let j=i+1;j<values.length;j++) {
    const lower=midpoint(values[i-1],values[i]), upper=midpoint(values[j-1],values[j]);
    if(lower<=values[i-1] || upper<=values[j-1] || lower>=upper) continue;
    const correct=prefix[i][0]+prefix[j][1]-prefix[i][1]+prefix[values.length][2]-prefix[j][2];
    if(!best || correct>best.correct || (correct===best.correct && (upper>best.upper || (upper===best.upper&&lower>best.lower))))
      best={lower,upper,correct};
  }
  if(!best) throw Error('NO_VALID_BANDS');
  return best;
}

function metrics(rows,bands) {
  const matrix=CLASSES.map(()=>CLASSES.map(()=>0));
  for(const r of rows) matrix[CLASSES.indexOf(r.referenceClass)][CLASSES.indexOf(classify(r.score,bands))]++;
  const correct=matrix.reduce((n,r,i)=>n+r[i],0);
  return {count:rows.length,correct,accuracy:correct/rows.length,confusionMatrix:matrix,
    recall:matrix.map((r,i)=>r[i]/r.reduce((a,b)=>a+b,0))};
}

// Custodian supplies pre-decision engine inputs and independently adjudicated
// reference classes. Hashes and attestations do NOT prove authenticity.
// Keep validation and blind-holdout records out of training.
function fitCompanyCalibration({training,validation,referenceDefinitionHash,referenceCustodianHash}) {
  const {assessTenant: assess} = require('./index');
  if(!token(referenceDefinitionHash)||!token(referenceCustodianHash))
    throw Error('REFERENCE_PROTOCOL_REQUIRED');
  if(!Array.isArray(training)||!Array.isArray(validation)||[training,validation].some(a=>a.length<30||a.length>2000))
    throw Error('MINIMUM_30_PER_CALIBRATION_SPLIT');
  const tenant=new Set(),group=new Set(),doc=new Set(),cases=new Set();
  const collect=rows=>rows.map(r=>{
    if(!r||r.sourceClass!=='REAL_LEASE_RECORDS'||![r.caseId,r.tenantHash,r.groupHash,r.referenceEvidenceHash].every(token)||
      !Array.isArray(r.documentHashes)||!r.documentHashes.length||!r.documentHashes.every(token)||
      new Set(r.documentHashes).size!==r.documentHashes.length||r.documentHashes.includes(r.referenceEvidenceHash)||
      !CLASSES.includes(r.referenceClass)||!date(r.referenceDate)||!date(r.observedThrough)||
      !r.input||r.input.tenantId!==r.tenantHash||r.input.lease?.profile!=='REFERENCE_V3'||
      !date(r.input.lease.asOf)||r.observedThrough>r.input.lease.asOf||r.referenceDate<r.input.lease.asOf||
      !Array.isArray(r.input.facts)||!r.input.facts.length||r.input.facts.some(f=>f.tenantId!==r.tenantHash||
        !r.documentHashes.includes(f.sourceRef)||!date(f.observedAt?.slice(0,10))||
        f.observedAt.slice(0,10)>r.observedThrough)||Object.hasOwn(r.input,'calibration'))
      throw Error('UNQUALIFIED_CALIBRATION_RECORD');
    if(!qualifyAuditedEvidence(r)) throw Error('AUDIT_EVIDENCE_REQUIRED');
    if(tenant.has(r.tenantHash)||group.has(r.groupHash)||cases.has(r.caseId)||
      [...r.documentHashes,r.referenceEvidenceHash].some(h=>doc.has(h))) throw Error('CALIBRATION_OVERLAP');
    tenant.add(r.tenantHash);group.add(r.groupHash);cases.add(r.caseId);
    [...r.documentHashes,r.referenceEvidenceHash].forEach(h=>doc.add(h));
    const result=assess(r.input);
    if(result.assessedWeight!==100||result.score===null||result.evidenceGaps.length||
      result.conflicts.length||result.legalReviewFlags.length||result.transactionAuthorized!==false)
      throw Error('ENGINE_EVIDENCE_GATE_FAILED');
    return {score:result.rawWeightedPoints,referenceClass:r.referenceClass};
  });
  const train=collect(training), valid=collect(validation);
  if(!CLASSES.every(c=>valid.some(r=>r.referenceClass===c))) throw Error('VALIDATION_CLASS_MISSING');
  const bands=fitBands(train);
  const trainingMetrics=metrics(train,bands),validationMetrics=metrics(valid,bands);
  const result={policyId:'REFERENCE_LEASE_REVIEW_V3',version:3,
    referenceDefinitionHash,referenceCustodianHash,
    calibrationInputHash:digest({training,validation}),
    bands:{lower:bands.lower,upper:bands.upper},trainingMetrics,validationMetrics,
    excludedTenants:[...tenant].sort(),excludedGroups:[...group].sort(),
    excludedCaseIds:[...cases].sort(),excludedDocuments:[...doc].sort(),
    predictiveReady:validationMetrics.accuracy>=0.95,
    independentlyVerified:false,accepted:false,scope:'INTERNAL_REFERENCE_CLASS_ONLY'};
  result.calibrationHash=digest(result);
  const deepFreeze=o=>{if(o&&typeof o==='object'){Object.values(o).forEach(deepFreeze);Object.freeze(o);}return o;};
  deepFreeze(result);
  if(result.predictiveReady) admitted.add(result);
  return result;
}

function isReady(profile){return !!profile&&admitted.has(profile);}
module.exports={fitBands,metrics,classify,fitCompanyCalibration,isReady,CLASSES};
