'use strict';
const assert = require('node:assert/strict');
const {engineHash,qualifyHoldout,predictHoldout,scoreHoldout} = require('../../src/tenant-intelligence/blind-evaluation');
// Structural checks only. These placeholders are intentionally not real records.
const token = n => n.toString(16).padStart(64,'0');
const manifest = {cases:[],excludedGroups:[],excludedTenants:[],frozenPolicyHash:engineHash(),
  referenceCommitment:token(3),cutoff:'2025-01-01',observationEnd:'2026-01-01'};
assert.equal(qualifyHoldout(manifest).eligible,false);
assert.equal(predictHoldout(manifest).accuracy,null);
assert.ok(qualifyHoldout({...manifest,frozenPolicyHash:token(1)}).errors.includes('FREEZE_AND_REFERENCE_COMMITMENTS_REQUIRED'));
assert.ok(qualifyHoldout({...manifest,excludedGroups:null}).errors.includes('EXCLUSION_REGISTER_REQUIRED'));
assert.ok(qualifyHoldout({...manifest,observationEnd:'2024-12-31'}).errors.includes('INVALID_OBSERVATION_WINDOW'));
assert.throws(()=>scoreHoldout({},token(1),{}),/COMMITMENT/);
const cases=Array.from({length:100},(_,i)=>({caseId:token(100+i),tenantHash:token(300+i),
  groupHash:token(500+i),documentHashes:[token(700+i)],sourceClass:'SYNTHETIC',
  observedThrough:'2024-12-31',input:{tenantId:token(300+i),facts:[],lease:{profile:'REFERENCE_V3',asOf:'2025-01-01'}}}));
const check=qualifyHoldout({...manifest,cases});
assert.equal(check.eligible,false);
assert.equal(check.errors.length,100);
assert.equal(check.independentlyVerified,false);
console.log('9 admission controls passed; no actual holdout evaluated');
