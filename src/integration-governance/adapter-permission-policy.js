'use strict';
const {isPlainJson}=require('../validation/plain-json-boundary');

const {
  INTEGRATION_OPERATION,
  INTEGRATION_WRITE_TARGET,
  createIntegrationEnvelope,
} = require('./integration-envelope');

function deepFreeze(value) {
  if (!value || typeof value !== 'object' || Object.isFrozen(value)) return value;
  for (const child of Object.values(value)) deepFreeze(child);
  return Object.freeze(value);
}

function requireString(value, field) {
  if (typeof value !== 'string' || value.trim() === '') throw new TypeError(`${field} must be a non-empty string`);
  return value.trim();
}

function normalizeUniqueEnumArray(value, enumObject, field, { allowEmpty = false } = {}) {
  if (!Array.isArray(value)) throw new TypeError(`${field} must be an array`);
  if (!allowEmpty && value.length === 0) throw new TypeError(`${field} must not be empty`);
  const allowed = new Set(Object.values(enumObject));
  const normalized = [];
  for (const item of value) {
    if (!allowed.has(item)) throw new TypeError(`${field} contains unsupported value: ${item}`);
    if (!normalized.includes(item)) normalized.push(item);
  }
  return Object.freeze(normalized);
}

function normalizeStringArray(value, field) {
  if (value == null) return Object.freeze([]);
  if (!Array.isArray(value)) throw new TypeError(`${field} must be an array`);
  return Object.freeze([...new Set(value.map((item) => requireString(String(item), field)))]);
}

function createAdapterPermissionPolicy({
  policyId,
  adapterId,
  allowedOperations,
  allowedReadDomains = [],
  allowedWriteTargets = [],
  allowedSourceSystems = [],
  caseScope = null,
  projectScope = null,
  requireHumanApprovalForProposedWrites = true,
} = {}) {
  const operations = normalizeUniqueEnumArray(allowedOperations, INTEGRATION_OPERATION, 'allowedOperations');
  const writeTargets = normalizeUniqueEnumArray(allowedWriteTargets, INTEGRATION_WRITE_TARGET, 'allowedWriteTargets', { allowEmpty: true });

  if (operations.includes(INTEGRATION_OPERATION.PROPOSE_WRITE) && !requireHumanApprovalForProposedWrites) {
    const error = new Error('PROPOSE_WRITE permission must require human approval');
    error.code = 'HUMAN_APPROVAL_POLICY_REQUIRED';
    throw error;
  }

  if (!operations.includes(INTEGRATION_OPERATION.PROPOSE_WRITE) && writeTargets.length > 0) {
    throw new TypeError('allowedWriteTargets requires PROPOSE_WRITE in allowedOperations');
  }

  return deepFreeze({
    schemaVersion: 1,
    policyId: requireString(policyId, 'policyId'),
    adapterId: requireString(adapterId, 'adapterId'),
    allowedOperations: operations,
    allowedReadDomains: normalizeStringArray(allowedReadDomains, 'allowedReadDomains'),
    allowedWriteTargets: writeTargets,
    allowedSourceSystems: normalizeStringArray(allowedSourceSystems, 'allowedSourceSystems'),
    caseScope: caseScope == null ? null : requireString(caseScope, 'caseScope'),
    projectScope: projectScope == null ? null : requireString(projectScope, 'projectScope'),
    requireHumanApprovalForProposedWrites: true,
    directWriteAuthorized: false,
    transactionAuthorized: false,
  });
}

function evaluateAdapterPermission(input = {}) {
  const denied=()=>deepFreeze({allowed:false,reasonCodes:['INTEGRATION_PERMISSION_INPUT_INVALID'],adapterId:null,operation:null,caseId:null,projectId:null,writeTarget:null,humanApprovalStillRequired:true,directWriteAuthorized:false,transactionAuthorized:false});
  if(!input||typeof input!=='object'||Array.isArray(input)||!isPlainJson(input))return denied();
  const {policy,envelope,domain=null}=input;
  try{
    if(!policy||!envelope||policy.schemaVersion!==1||envelope.schemaVersion!==1||
      policy.directWriteAuthorized!==false||policy.transactionAuthorized!==false||
      envelope.directWriteAuthorized!==false||envelope.transactionAuthorized!==false)return denied();
    const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
    const canonicalPolicy=createAdapterPermissionPolicy(policy);
    const canonicalEnvelope=createIntegrationEnvelope(envelope);
    // Key-order independent top-level comparison; constructors preserve the
    // exact validated payload and normalize policy arrays.
    const match=(a,b)=>Object.keys(a).length===Object.keys(b).length&&Object.keys(b).every(k=>Object.hasOwn(a,k)&&same(a[k],b[k]));
    if(!match(policy,canonicalPolicy)||!match(envelope,canonicalEnvelope))return denied();
  }catch{return denied();}
  if (!policy || typeof policy !== 'object') throw new TypeError('policy must be an object');
  if (!envelope || typeof envelope !== 'object') throw new TypeError('envelope must be an object');

  const reasonCodes = [];

  if (policy.adapterId !== envelope.adapterId) reasonCodes.push('ADAPTER_ID_MISMATCH');
  if (!policy.allowedOperations.includes(envelope.operation)) reasonCodes.push('OPERATION_NOT_ALLOWED');
  if (policy.caseScope && policy.caseScope !== envelope.caseId) reasonCodes.push('CASE_SCOPE_NOT_ALLOWED');
  if (policy.projectScope && policy.projectScope !== envelope.projectId) reasonCodes.push('PROJECT_SCOPE_NOT_ALLOWED');
  if (policy.allowedSourceSystems.length > 0 && !policy.allowedSourceSystems.includes(envelope.sourceSystem)) {
    reasonCodes.push('SOURCE_SYSTEM_NOT_ALLOWED');
  }

  if (envelope.operation === INTEGRATION_OPERATION.PROPOSE_WRITE) {
    if (!policy.allowedWriteTargets.includes(envelope.writeTarget)) reasonCodes.push('WRITE_TARGET_NOT_ALLOWED');
    if (envelope.humanApprovalRequired !== true || policy.requireHumanApprovalForProposedWrites !== true) {
      reasonCodes.push('HUMAN_APPROVAL_REQUIRED');
    }
  }

  if ([INTEGRATION_OPERATION.READ, INTEGRATION_OPERATION.EXPORT].includes(envelope.operation) && policy.allowedReadDomains.length>0) {
    if(typeof domain!=='string'||!domain.trim())reasonCodes.push('DOMAIN_REQUIRED');
    else if(!policy.allowedReadDomains.includes(domain.trim()))reasonCodes.push('DOMAIN_NOT_ALLOWED');
  }

  return deepFreeze({
    allowed: reasonCodes.length === 0,
    reasonCodes,
    adapterId: envelope.adapterId,
    operation: envelope.operation,
    caseId: envelope.caseId,
    projectId: envelope.projectId,
    writeTarget: envelope.writeTarget || null,
    humanApprovalStillRequired: envelope.operation === INTEGRATION_OPERATION.PROPOSE_WRITE,
    directWriteAuthorized: false,
    transactionAuthorized: false,
    semantics: 'Permission evaluation only determines whether an adapter operation may proceed to the next governed step. It never grants direct write authority or transaction authority.',
  });
}

module.exports = {
  createAdapterPermissionPolicy,
  evaluateAdapterPermission,
};