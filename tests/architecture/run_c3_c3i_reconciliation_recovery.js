'use strict';
const assert=require('node:assert/strict');
const c=require('../../src/valuation-reconciliation/valuation-reconciliation-governance'),i=require('../../src/valuation-reconciliation/c3i-c2s-governed-reconciliation'),r=require('../../src/valuation-reconciliation/canonical-method-replay');
const scope={caseId:'SYNTH-C',propertyRef:'SYNTH-P',valuationDate:'2026-09-01',asOf:'2026-09-10'};
for(const v of [null,[],{},scope,{...scope,asOf:'2026-02-30'},{...scope,methodIndications:[],methodInputPacketsByIndicationId:{}}]){
 for(const fn of [c.evaluateValuationReconciliation,i.evaluateC3IC2SGovernedReconciliation]){
  const o=fn(v);assert.equal(o.decisionReady,false);assert.equal(o.status,'HOLD_EVIDENCE');assert.equal(o.analyticalValueIndicationSar,null);assert.equal(o.candidateWeightedValueSar,null);assert.equal(o.transactionAuthorized,false);
 }
 assert.equal(r.evaluateCanonicalMethodReplay(v).status,'HOLD_METHOD_REPLAY');
}
const fake={...scope,methodIndications:[{id:'M',sourceResult:{caseId:scope.caseId,propertyRef:scope.propertyRef,valuationDate:scope.valuationDate,modelVersion:'DIRECT_CAPITALIZATION_1.0',valueIndicationSar:1000000}}],methodInputPacketsByIndicationId:{M:{caseId:scope.caseId,propertyRef:scope.propertyRef,valuationDate:scope.valuationDate,preparedAt:'2026-09-02'}}};
assert.equal(r.evaluateCanonicalMethodReplay(fake).status,'HOLD_METHOD_REPLAY');
assert.ok(c.evaluateValuationReconciliation(fake).blockers.includes('C3_CANONICAL_METHOD_REPLAY_REQUIRED'));
let reads=0;const malformed=Object.defineProperty({},'propertyRef',{enumerable:true,get(){reads++;return 'P';}});
assert.equal(c.evaluateValuationReconciliation(malformed).status,'HOLD_EVIDENCE');assert.equal(i.evaluateC3IC2SGovernedReconciliation(malformed).status,'HOLD_EVIDENCE');assert.equal(r.evaluateCanonicalMethodReplay(malformed).status,'HOLD_METHOD_REPLAY');assert.equal(reads,0);
assert.equal(i.evaluateC3IC2SGovernedReconciliation({...scope,sourceProvenance:{records:[]}}).status,'HOLD_EVIDENCE');
const sr=require('../../src/valuation-reconciliation/source-input-replay');
for(const v of [null,[],{},scope,fake,malformed]){const o=sr.evaluateSourceInputReplay(v);assert.equal(o.status,'HOLD_SOURCE_INPUT_REPLAY');assert.equal(o.decisionReady,false);assert.equal(o.traces.length,0);}
assert.equal(reads,0);
// Valid plain JSON can contain noncoercible objects or arrays which alias
// a registered model key. Neither may enter arithmetic or source replay.
let modelTypeChecks=0;
for(const version of [null,false,0,{}, {toString:null,valueOf:null},Object.create(null),[],['DIRECT_CAPITALIZATION_1.0'],['DIRECT_CAPITALIZATION_1.0','COST_APPROACH_1.0'],'',' DIRECT_CAPITALIZATION_1.0','DIRECT_CAPITALIZATION_1.0 ','unknown','toString']){
 const input={...fake,methodIndications:[{...fake.methodIndications[0],sourceResult:{...fake.methodIndications[0].sourceResult,modelVersion:version}}],sourceRebuildsByIndicationId:{M:{}}};
 const direct=r.evaluateCanonicalMethodReplay(input);
 assert.equal(direct.status,'HOLD_METHOD_REPLAY');assert.ok(direct.blockers.includes('C3_REPLAY_PACKET_OR_MODEL_REQUIRED:M'));assert.deepEqual(direct.traces,[]);assert.equal(direct.decisionReady,false);assert.equal(direct.transactionAuthorized,false);modelTypeChecks+=5;
 const source=sr.evaluateSourceInputReplay(input);
 assert.equal(source.status,'HOLD_SOURCE_INPUT_REPLAY');assert.ok(source.blockers.includes('C3_REPLAY_PACKET_OR_MODEL_REQUIRED:M'));assert.deepEqual(source.traces,[]);assert.equal(source.decisionReady,false);modelTypeChecks+=4;
 const governed=c.evaluateValuationReconciliation(input);
 assert.equal(governed.status,'HOLD_EVIDENCE');assert.ok(governed.blockers.includes('C3_CANONICAL_METHOD_REPLAY_REQUIRED'));assert.ok(governed.blockers.includes('C3_REPLAY_PACKET_OR_MODEL_REQUIRED:M'));assert.equal(governed.analyticalValueIndicationSar,null);assert.equal(governed.transactionAuthorized,false);modelTypeChecks+=5;
}
console.log('C3_CANONICAL_MODEL_TYPE_BOUNDARY=PASS cases=14 checks='+modelTypeChecks+' synthetic=true');
console.log('C3_C3I_RECONCILIATION_RECOVERY=PASS synthetic=true sourceAuthority=false');
