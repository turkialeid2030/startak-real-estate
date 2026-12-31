'use strict';
const assert = require('node:assert/strict');
const {evaluatePdplEngineeringControls: evaluate, REQUIRED_CONTROL_KEYS: keys, PDPL_ENGINEERING_STATUS: status} = require('../../src/compliance/pdpl-engineering-controls');
const controls = Object.fromEntries(keys.map(k => [k, true]));
const evidenceRefs = Object.fromEntries(keys.map(k => [k, 'SYNTHETIC:' + k]));
let cases = 0, getterReads = 0;
function check(name, fn) { fn(); cases++; console.log('PDPL_INPUT_CASE_PASS=' + name); }
function noAuthority(result) {
  assert.equal(result.legalComplianceEstablished, false);
  assert.equal(result.legalApprovalEstablished, false);
  assert.equal(result.humanLegalReviewRequired, true);
  assert.equal(result.transactionAuthorized, false);
}
function rejected(input) {
  const result = evaluate(input);
  noAuthority(result);
  assert.equal(result.readyForEngineeringReleaseGate, false);
  assert.equal(result.status, status.HOLD_MISSING_ENGINEERING_CONTROLS);
  assert.deepEqual(result.reasons, ['PDPL_ENGINEERING_INPUT_INVALID']);
  assert.equal(Object.keys(result.controls).length, 0);
  assert.equal(Object.keys(result.evidenceRefs).length, 0);
}
const getter = () => { getterReads++; return controls; };
for (const [name,input] of [
  ['inherited-controls',{controls:Object.create(controls),evidenceRefs}],
  ['inherited-evidence',{controls,evidenceRefs:Object.create(evidenceRefs)}],
  ['inherited-packet',Object.create({controls,evidenceRefs})],
  ['packet-getter',{get controls(){return getter();},evidenceRefs}],
  ['control-getter',{controls:{...controls,get tenantIsolation(){getterReads++;return true;}},evidenceRefs}],
  ['evidence-getter',{controls,evidenceRefs:{...evidenceRefs,get tenantIsolation(){getterReads++;return 'SYNTHETIC';}}}],
  ['numeric-cross-border',{controls,evidenceRefs,crossBorderTransfer:0}],
  ['string-cross-border',{controls,evidenceRefs,crossBorderTransfer:'false'}],
  ['invalid-control-type',{controls:{...controls,tenantIsolation:1},evidenceRefs}],
  ['invalid-evidence-type',{controls,evidenceRefs:{...evidenceRefs,tenantIsolation:true}}],
  ['unknown-control',{controls:{...controls,legalApprovalEstablished:true},evidenceRefs}],
  ['unknown-evidence',{controls,evidenceRefs:{...evidenceRefs,unexpected:'SYNTHETIC-PRIVATE'}}],
  ['unknown-packet',{controls,evidenceRefs,transactionAuthorized:true}],
  ['invalid-cross-border-ref',{controls,evidenceRefs,crossBorderTransfer:true,crossBorderReviewEvidenceRef:42}],
  ['null',null],
  ['array',[]],
  ['null-controls',{controls:null,evidenceRefs}],
  ['cyclic',(()=>{const x={};x.controls=x;return x;})()],
  ['own-proto-key',JSON.parse('{"__proto__":{"tenantIsolation":true}}')],
  ['explicit-undefined',{controls:undefined,evidenceRefs}],
]) check(name,()=>rejected(input));
check('getters-not-invoked',()=>assert.equal(getterReads,0));
check('missing-default',()=>{const r=evaluate();noAuthority(r);assert.equal(r.readyForEngineeringReleaseGate,false);assert.deepEqual(r.reasons,['PDPL_ENGINEERING_EVIDENCE_INCOMPLETE']);});
check('partial',()=>{const r=evaluate({controls:{tenantIsolation:true},evidenceRefs:{tenantIsolation:'SYNTHETIC'}});noAuthority(r);assert.equal(r.readyForEngineeringReleaseGate,false);assert.ok(!r.missingControls.includes('tenantIsolation'));});
check('complete-synthetic',()=>{const r=evaluate({controls,evidenceRefs});noAuthority(r);assert.equal(r.status,status.ENGINEERING_CONTROLS_PRESENT);assert.equal(r.readyForEngineeringReleaseGate,true);});
check('cross-border-missing',()=>{const r=evaluate({controls,evidenceRefs,crossBorderTransfer:true});noAuthority(r);assert.equal(r.status,status.HOLD_CROSS_BORDER_REVIEW);assert.equal(r.readyForEngineeringReleaseGate,false);});
check('cross-border-structural-only',()=>{const r=evaluate({controls,evidenceRefs,crossBorderTransfer:true,crossBorderReviewEvidenceRef:'SYNTHETIC-REVIEW'});noAuthority(r);assert.equal(r.readyForEngineeringReleaseGate,true);});
check('null-prototype-valid',()=>{const r=evaluate(Object.assign(Object.create(null),{controls:Object.assign(Object.create(null),controls),evidenceRefs}));noAuthority(r);assert.equal(r.readyForEngineeringReleaseGate,true);});
console.log('PDPL_ENGINEERING_INPUT_BOUNDARY=PASS cases='+cases+' legal_approval=false production_authority=false');
