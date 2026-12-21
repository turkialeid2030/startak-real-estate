import {parseMonetaryInteger as parseConfiguredInteger} from './_money-budget.mjs';
const SNAPSHOT_TOKEN_PATTERN = /^[A-Za-z0-9_.:*+\-/]{1,200}$/;
const SNAPSHOT_LIMITS = Object.freeze({ maxBytes: 16384, maxDepth: 8, maxNodes: 2000, maxStringLength: 200 });

function fail(code, path = null) { return Object.freeze({ ok: false, code, path }); }

function enforceSnapshotDataDiscipline(snapshot, limits = SNAPSHOT_LIMITS) {
  let serialized;
  try { serialized = JSON.stringify(snapshot); } catch (_) { return fail('SNAPSHOT_NOT_SERIALIZABLE'); }
  if (typeof serialized !== 'string') return fail('SNAPSHOT_NOT_SERIALIZABLE');
  if (new TextEncoder().encode(serialized).length > limits.maxBytes) return fail('SNAPSHOT_EXCEEDS_DATA_BUDGET');
  let nodes = 0;
  const stack = [{ value: snapshot, depth: 0, path: '' }];
  while (stack.length) {
    const { value, depth, path } = stack.pop();
    nodes += 1;
    if (nodes > limits.maxNodes) return fail('SNAPSHOT_EXCEEDS_NODE_BUDGET', path);
    if (depth > limits.maxDepth) return fail('SNAPSHOT_EXCEEDS_DEPTH_BUDGET', path);
    if (value === null || typeof value === 'boolean') continue;
    if (typeof value === 'number') {
      if (!Number.isFinite(value)) return fail('SNAPSHOT_NON_FINITE_NUMBER', path);
      if(Number.isInteger(value)&&!Number.isSafeInteger(value))return fail('SNAPSHOT_UNSAFE_INTEGER',path);
      continue;
    }
    if (typeof value === 'string') {
      if (value.length > limits.maxStringLength) return fail('SNAPSHOT_STRING_TOO_LONG', path);
      if (!SNAPSHOT_TOKEN_PATTERN.test(value)) return fail('SNAPSHOT_FREE_TEXT_NOT_PERMITTED', path);
      continue;
    }
    if (Array.isArray(value)) {
      value.forEach((item, index) => stack.push({ value: item, depth: depth + 1, path: `${path}[${index}]` }));
      continue;
    }
    if (typeof value === 'object') {
      for (const [key, child] of Object.entries(value)) {
        if(['__proto__','prototype','constructor'].includes(key))return fail('SNAPSHOT_KEY_NOT_PERMITTED',path);
        if (!SNAPSHOT_TOKEN_PATTERN.test(key)) return fail('SNAPSHOT_KEY_NOT_PERMITTED', path ? `${path}.${key}` : key);
        stack.push({ value: child, depth: depth + 1, path: path ? `${path}.${key}` : key });
      }
      continue;
    }
    return fail('SNAPSHOT_UNSUPPORTED_VALUE_TYPE', path);
  }
  return Object.freeze({ ok: true, nodes, bytes: new TextEncoder().encode(serialized).length });
}


// Explicit structural contract; string tokens are still untrusted and must pass
// data-discipline and external privacy controls. This is not a DLP classifier.
const scalarTypes=Object.freeze({token:'token',number:'number',count:'count',boolean:'boolean',date:'date',false:'false',true:'true'});
const fields=(tokens='',numbers='',counts='',booleans='')=>Object.fromEntries([
 ...tokens.split(' ').filter(Boolean).map(k=>[k,'token']),
 ...numbers.split(' ').filter(Boolean).map(k=>[k,'number']),
 ...counts.split(' ').filter(Boolean).map(k=>[k,'count']),
 ...booleans.split(' ').filter(Boolean).map(k=>[k,'boolean'])
]);
const list=(item,max=8)=>({list:item,max});
const issue={code:'token',field:'token'};
const SNAPSHOT_SCHEMA=Object.freeze({
 schemaVersion:'count',capability:'token',asOfDate:'date',readinessStatus:'token',
 summary:fields('','','unitCount leaseCount tenantCount evidenceLineageCount'),
 readiness:{...fields('','','blockerCount evidenceGapCount dueDiligenceCount'),blockers:list(issue),evidenceGaps:list(issue)},
 strategicEvidence:{...fields('status','evidenceCoverage','strategicInputCount adoptedInputCount usableAdoptedInputCount'),issueCodes:list('token')},
 acquisitionScore:{...fields('status','score scoreCoverage evidenceConfidence'),redFlags:list({code:'token',severity:'token'}),components:list(fields('key status','score weight'),64)},
 lifecycle:fields('status','weightedConditionScore replacementCapexWithin3y replacementCapexWithin5y','criticalComponentsDueWithin3y'),
 location:fields('status','currentLocationScore evidenceCoverage'),
 forwardAttraction:fields('status direction','score','catalystCount'),
 upside:fields('status','','eligibleCatalystCount verifiedFeasibleCount regulatoryVerificationRequiredCount prohibitedCount'),
 subdivision:{...fields('status','evidenceCoverage','checkCount verifiedCheckCount passCount failCount missingCount','scenarioTestingEligible'),missingCheckTypes:list('token'),failedCheckTypes:list('token'),dueDiligenceCheckTypes:list('token'),authorityApprovalInferred:'false',automaticFinancializationAllowed:'false'},
 pricing:fields('outcome bindingConstraint','purchasePrice maximumJustifiedPurchasePrice priceHeadroom'),
 exitComparison:fields('benchmarkScenarioId highestModeledNpvScenarioId','highestModeledNpv','scenarioCount'),
 scenarioReview:{...fields('status','','','reviewRequired automaticFinancializationApplied'),issueCodes:list('token')},
 governance:{deterministicScoreRemainsAuthoritative:'true',automaticInvestmentRecommendationAllowed:'false',legalConclusionAllowed:'false',transactionAuthorizationAllowed:'false',rawOperatingCaseIncluded:'false',tenantNamesIncluded:'false',evidenceDocumentTextIncluded:'false'},
 signals:fields('readinessStatus','','evidenceCount')
});
function enforceSnapshotSchema(snapshot){
 const visit=(value,shape,depth=0)=>{
  if(depth>8)return false;
  if(value===null)return depth===1&&typeof shape==='object'&&!Object.hasOwn(shape,'list') || ['token','number','count','date'].includes(shape);
  if(typeof shape==='string'){
   if(shape==='token')return typeof value==='string'&&SNAPSHOT_TOKEN_PATTERN.test(value);
   if(shape==='number')return typeof value==='number'&&Number.isFinite(value)&&(!Number.isInteger(value)||Number.isSafeInteger(value));
   if(shape==='count')return Number.isSafeInteger(value)&&value>=0;
   if(shape==='boolean')return typeof value==='boolean';
   if(shape==='false')return value===false;
   if(shape==='true')return value===true;
   if(shape==='date')return typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value)&&Number.isFinite(Date.parse(value))&&new Date(value+'T00:00:00Z').toISOString().slice(0,10)===value;
   return false;
  }
  if(Object.hasOwn(shape,'list'))return Array.isArray(value)&&value.length<=shape.max&&value.every(item=>item!==null&&visit(item,shape.list,depth+1));
  if(!value||typeof value!=='object'||Array.isArray(value))return false;
  return Object.keys(value).every(key=>Object.hasOwn(shape,key)&&visit(value[key],shape[key],depth+1));
 };
 return visit(snapshot,SNAPSHOT_SCHEMA)?Object.freeze({ok:true}):fail('SNAPSHOT_SCHEMA_FIELD_OR_TYPE_INVALID');
}

const RATE_LIMIT_DEFAULTS = Object.freeze({ perSubjectPerMinute: 6, perSubjectPerDay: 60, globalPerDay: 2000, ttlSeconds: 90000 });
function resolveRateLimitConfig(env = {}) {
  const fields={perSubjectPerMinute:'RIAI_AI_RATE_PER_MINUTE',perSubjectPerDay:'RIAI_AI_RATE_PER_DAY',globalPerDay:'RIAI_AI_RATE_GLOBAL_PER_DAY',ttlSeconds:'RIAI_AI_RATE_TTL_SECONDS'};
  const config={};
  for(const [name,key] of Object.entries(fields)){
    const raw=env[key];
    const value=raw===undefined?RATE_LIMIT_DEFAULTS[name]:parseConfiguredInteger(raw);
    if(!Number.isSafeInteger(value)||value<=0)return Object.freeze({error:'AI_RATE_LIMIT_CONFIG_INVALID'});
    config[name]=value;
  }
  return Object.freeze(config);
}
// Legacy KV admission is intentionally disabled: callers must use the atomic namespace.
async function checkAndConsumeRateLimit({ store } = {}) {
  return Object.freeze({ allowed:false,status:503,code:store?'AI_ATOMIC_QUOTA_REQUIRED':'AI_RATE_LIMIT_STORE_UNAVAILABLE' });
}

async function sha256Hex(text) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(text)));
  return Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function buildAuditRecord({ subjectKey, subjectSalt, snapshot, model, outcome, reasonCode = null, tokenLimit = null, accessMode = null, latencyMs = null, resultSummary = null, invocationId = null, now = Date.now() } = {}) {
  const subjectHash = await sha256Hex(`${subjectSalt || ''}:${subjectKey || ''}`);
  const snapshotHash = await sha256Hex(JSON.stringify(snapshot === undefined ? null : snapshot));
  const resultHash = resultSummary == null ? null : await sha256Hex(JSON.stringify(resultSummary));
  return Object.freeze({ schemaVersion: 1, recordType: 'RIAI_AI_ASSIST_INVOCATION', eventId: crypto.randomUUID(), invocationId, timestamp: new Date(now).toISOString(), subjectHash, snapshotHash, resultHash, model: model || null, accessMode, outcome, reasonCode, tokenLimit, latencyMs, payloadStored: false });
}

async function writeAuditRecord({ store, record, ttlSeconds = 34560000, timeoutMs = 3000 } = {}) {
  if (!store || typeof store.put !== 'function') return Object.freeze({ written: false, code: 'AI_AUDIT_STORE_UNAVAILABLE' });
  if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) return Object.freeze({ written: false, code: 'AI_AUDIT_INVALID_TIMEOUT' });
  const key = `audit:${record.timestamp}:${record.snapshotHash.slice(0, 12)}:${crypto.randomUUID()}`;
  let timer;
  try {
    await Promise.race([
      Promise.resolve().then(() => store.put(key, JSON.stringify(record), { expirationTtl: ttlSeconds })),
      new Promise((_, reject) => { timer = setTimeout(() => reject(Object.assign(new Error('audit timeout'), { code: 'AI_AUDIT_WRITE_TIMEOUT' })), timeoutMs); }),
    ]);
    return Object.freeze({ written: true, key });
  }
  catch (error) { return Object.freeze({ written: false, code: error?.code === 'AI_AUDIT_WRITE_TIMEOUT' ? error.code : 'AI_AUDIT_WRITE_FAILED' }); }
  finally { clearTimeout(timer); }
}

export { SNAPSHOT_TOKEN_PATTERN, SNAPSHOT_LIMITS, enforceSnapshotDataDiscipline, enforceSnapshotSchema, RATE_LIMIT_DEFAULTS, resolveRateLimitConfig, checkAndConsumeRateLimit, sha256Hex, buildAuditRecord, writeAuditRecord };
