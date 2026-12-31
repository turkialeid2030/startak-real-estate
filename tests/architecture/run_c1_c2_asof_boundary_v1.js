'use strict';
const assert=require('node:assert/strict');
const {evaluateGeospatialEvidenceBundle:g}=require('../../src/geospatial/geospatial-evidence-governance');
const {evaluateMarketEvidenceBundle:m}=require('../../src/market/market-evidence-governance');
const geo={subjectId:'S',evidenceRecords:[],requiredEvidenceTypes:[]};
const market={marketContextId:'M',geographyKey:'G',assetType:'LAND',evidenceRecords:[],requiredEvidenceTypes:[],minimumCountPolicyId:'P',governedMinimumCountPolicies:{P:{}}};
const ms=Date.parse('2026-09-29T00:00:00Z');
let checks=0,reads=0;
const coercion={valueOf(){reads++;return ms;},toString(){reads++;return '2026-09-29';}};
const date=new Date(ms);
Object.defineProperty(date,'getTime',{get(){reads++;throw Error('unexpected accessor');}});
for(const [fn,base] of [[g,geo],[m,market]]){
 for(const asOf of ['2026-02-30','2025-02-29','2026-09-29T00:00:00','2026-09-29T24:00:00Z','2026-09-29T00:00:00.0001Z','09/29/2026','',null,true,[],coercion,NaN,Infinity,ms+0.25,new Date(NaN)]){
  assert.throws(()=>fn({...base,asOf}),/asOf must be a valid date/);checks++;
 }
 for(const asOf of ['2026-09-29','2026-09-29T00:00:00Z','2026-09-29T03:00:00+03:00',ms,new Date(ms),date]){
  const r=fn({...base,asOf});assert.equal(r.asOf,'2026-09-29T00:00:00.000Z');assert.equal(r.transactionAuthorized,false);checks+=2;
 }
 const r=fn(base);assert.ok(Number.isFinite(Date.parse(r.asOf)));assert.equal(r.transactionAuthorized,false);checks+=2;
}
assert.equal(reads,0);checks++;
console.log('C1_C2_ASOF_BOUNDARY=PASS checks='+checks);
