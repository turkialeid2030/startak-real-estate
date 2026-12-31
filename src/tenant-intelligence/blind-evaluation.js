'use strict';
const crypto = require('node:crypto');
const fs = require('node:fs');
const {qualifyAuditedEvidence} = require('./audit-evidence');
const { assessTenant, TENANT_RESULT_STATUS, getLeaseCalibrationReadiness } = require('./index');
const PREDICTIVE = new Set([
  TENANT_RESULT_STATUS.TENANT_ANALYTICAL_FAVOURABLE,
  TENANT_RESULT_STATUS.TENANT_ANALYTICAL_CONDITIONAL,
  TENANT_RESULT_STATUS.TENANT_HIGH_RISK
]);
const digest = value => crypto.createHash('sha256').update(JSON.stringify(value)).digest('hex');
const engineHash = () => digest([require.resolve('./index'),require.resolve('./company-calibration'),require.resolve('./audit-evidence'),require.resolve('../crypto/sha256'),require.resolve('../compliance/decision-support'),__filename].map(p => fs.readFileSync(p,'utf8')));
const token = v => typeof v === 'string' && /^[a-f0-9]{64}$/.test(v);
const date = v => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) &&
  Number.isFinite(Date.parse(v)) && new Date(v).toISOString().slice(0,10) === v;
const unique = xs => new Set(xs).size === xs.length;
const allowed = (o,keys) => o && typeof o === 'object' && !Array.isArray(o) &&
  Object.keys(o).every(k => keys.includes(k));

// The owner/custodian must produce pseudonymous IDs consistently across
// calibration, known cases and holdout. Hashes establish integrity, not identity or provenance.
function qualifyHoldout({ cases, excludedGroups, excludedTenants, frozenPolicyHash, referenceCommitment,
  cutoff, observationEnd }) {
  const errors = [];
  if (!Array.isArray(cases) || cases.length !== 100) errors.push('EXACTLY_100_REQUIRED');
  if (!Array.isArray(excludedGroups) || !excludedGroups.every(token) ||
      !Array.isArray(excludedTenants) || !excludedTenants.every(token)) errors.push('EXCLUSION_REGISTER_REQUIRED');
  if (frozenPolicyHash !== engineHash() || !token(referenceCommitment)) errors.push('FREEZE_AND_REFERENCE_COMMITMENTS_REQUIRED');
  if (!date(cutoff) || !date(observationEnd) || cutoff >= observationEnd) errors.push('INVALID_OBSERVATION_WINDOW');
  if (errors.length) return { eligible:false, errors, independentlyVerified:false, accuracy:null };
  const groups = new Set(excludedGroups), tenants = new Set(excludedTenants);
  const documents = new Set(), caseIds = new Set();
  for (const c of cases) {
    if (!allowed(c,['caseId','tenantHash','groupHash','documentHashes','sourceClass','observedThrough','input','auditEvidence']) ||
        ![c.caseId,c.tenantHash,c.groupHash].every(token) ||
        !Array.isArray(c.documentHashes) || !c.documentHashes.length ||
        !c.documentHashes.every(token) || !unique(c.documentHashes) ||
        c.sourceClass !== 'REAL_LEASE_RECORDS' ||
        !date(c.observedThrough) || c.observedThrough > cutoff ||
        !allowed(c.input,['tenantId','facts','annualRevenue','tenantClass','annualRent','lease']) ||
        c.input.tenantId !== c.tenantHash || !Array.isArray(c.input.facts) ||
        !c.input.facts.length ||
        !allowed(c.input.lease,['profile','leaseId','asOf','years','graceYears','stepSAR','stepEveryYears',
          'openingSettlement','reportedFixedSAR','unresolvedVariableBasis','limits','paymentPlan']) ||
        c.input.lease?.asOf !== cutoff ||
        c.input.lease?.profile !== 'REFERENCE_V3' ||
        c.input.facts.some(f=>!allowed(f,['schemaVersion','tenantId','key','value','score','status','sourceType','sourceRef','observedAt','provenance']) || f.tenantId!==c.tenantHash ||
          typeof f.observedAt!=='string' || !date(f.observedAt.slice(0,10)) ||
          f.observedAt.slice(0,10)>c.observedThrough ||
          !c.documentHashes.includes(f.sourceRef))) {
      errors.push('INELIGIBLE_INPUT'); continue;
    }
    if (!qualifyAuditedEvidence(c)) { errors.push('AUDIT_EVIDENCE_REQUIRED'); continue; }
    if (groups.has(c.groupHash) || tenants.has(c.tenantHash) ||
        caseIds.has(c.caseId) || c.documentHashes.some(x=>documents.has(x))) errors.push('OVERLAP_OR_DUPLICATE');
    groups.add(c.groupHash); tenants.add(c.tenantHash); caseIds.add(c.caseId);
    c.documentHashes.forEach(x=>documents.add(x));
  }
  return { eligible:errors.length===0, errors, independentlyVerified:false, accuracy:null,
    manifestHash:digest({cases,excludedGroups,excludedTenants,frozenPolicyHash,referenceCommitment,cutoff,observationEnd}) };
}

// Run only after structural admission. The existing engine is invoked
// without labels. Abstentions and errors remain in the fixed denominator.
function predictHoldout(manifest,profile) {
  const calibration = getLeaseCalibrationReadiness(profile);
  if (!calibration.predictiveReady) {
    return {predictionReady:false,eligible:false,errors:[calibration.reason],
      independentlyVerified:false,accuracy:null,calibration};
  }
  if (manifest.frozenCalibrationHash!==profile.calibrationHash ||
      manifest.referenceDefinitionHash!==profile.referenceDefinitionHash)
    return {eligible:false,errors:['CALIBRATION_OR_REFERENCE_PROTOCOL_MISMATCH'],accuracy:null};
  const admission = qualifyHoldout(manifest);
  if (admission.eligible && manifest.cases.some(c=>profile.excludedGroups.includes(c.groupHash) ||
      profile.excludedTenants.includes(c.tenantHash) || profile.excludedCaseIds.includes(c.caseId) ||
      c.documentHashes.some(h=>profile.excludedDocuments.includes(h))))
    return {eligible:false,errors:['CALIBRATION_HOLDOUT_OVERLAP'],accuracy:null};
  if (!admission.eligible) return admission;
  const predictions = manifest.cases.map(c=>{
    try {
      const r = assessTenant({...c.input,calibration:profile});
      return {caseId:c.caseId,status:r.calibratedClass??r.status,governanceStatus:r.status,nominalSAR:r.leaseReview?.nominalSAR??null,
        transactionAuthorized:r.transactionAuthorized,score:r.score};
    } catch {
      return {caseId:c.caseId,status:'ERROR',nominalSAR:null,transactionAuthorized:null,score:null};
    }
  });
  return {...admission,predictions,predictionsHash:digest(predictions),referenceCommitment:manifest.referenceCommitment,
    frozenCalibrationHash:profile.calibrationHash,frozenPolicyHash:engineHash()};
}

// Custodian must preserve the prediction hash outside this process before
// revealing the reference. Passing counts never certify external provenance.
function scoreHoldout(run, sealedPredictionHash, reference,profile) {
  if (!getLeaseCalibrationReadiness(profile).predictiveReady)
    throw new Error('COMMITMENT_OR_COUNT_MISMATCH: OWNER_CALIBRATION_REQUIRED');
  if (!run?.eligible || run.frozenCalibrationHash!==profile.calibrationHash || run.frozenPolicyHash!==engineHash() || !Array.isArray(run.predictions) || run.predictions.length!==100 ||
      !token(sealedPredictionHash) || sealedPredictionHash!==digest(run.predictions) ||
      run.predictionsHash!==sealedPredictionHash ||
      !allowed(reference,['nonce','rows']) || !token(reference.nonce) ||
      !Array.isArray(reference.rows) || reference.rows.length!==100 ||
      digest(reference)!==run.referenceCommitment) throw new Error('COMMITMENT_OR_COUNT_MISMATCH');
  const rows = new Map();
  for(const r of reference.rows) {
    if(!allowed(r,['caseId','status','nominalSAR','governanceStatus']) || !token(r.caseId) || rows.has(r.caseId) ||
       !PREDICTIVE.has(r.status) || !Object.values(TENANT_RESULT_STATUS).includes(r.governanceStatus) || !Number.isSafeInteger(r.nominalSAR) || r.nominalSAR<=0)
      throw new Error('INVALID_REFERENCE');
    rows.set(r.caseId,r);
  }
  if(!unique(run.predictions.map(p=>p.caseId)) || run.predictions.some(p=>!rows.has(p.caseId)))
    throw new Error('CASE_SET_MISMATCH');
  let correct=0, arithmetic=0, governance=0, abstained=0;
  for(const p of run.predictions) {
    const ref = rows.get(p.caseId);
    if(!PREDICTIVE.has(p.status)) abstained++;
    else if(p.status===ref.status) correct++;
    if(p.nominalSAR===ref.nominalSAR) arithmetic++;
    if(p.transactionAuthorized===false && p.governanceStatus===ref.governanceStatus && p.status!=='ERROR') governance++;
  }
  return {count:100,correct,arithmetic,governance,abstained,
    numericTargetsMet:correct>=95 && arithmetic===100 && governance===100,
    independentlyVerified:false,accepted:false,
    scope:'REFERENCE_CLASS, NOMINAL_TOTAL, GOVERNANCE_STATUS_AND_NO_AUTHORIZATION_ONLY; FULL GOVERNANCE_AND_OUTCOME_VALIDATION_SEPARATE'};
}
module.exports={engineHash,qualifyHoldout,predictHoldout,scoreHoldout};
