'use strict';
const assert=require('node:assert/strict');
const {sanitizeEnvelope,ALLOWED_ENVELOPE_FIELDS}=require('../../src/observability/report-runtime-error');
const privateText='SYNTHETIC_PRIVATE_DOCUMENT_AND_FINANCIAL_DATA';
const data={category:privateText,message:privateText,surface:privateText,locale:privateText,appVersion:privateText,buildHash:privateText,timestamp:privateText,userAgent:privateText,extra:{raw:privateText}};
const safe=sanitizeEnvelope(data);
assert.deepEqual(Object.keys(safe).sort(),[...ALLOWED_ENVELOPE_FIELDS].sort());
assert.equal(safe.category,'unknown');assert.equal(safe.surface,'unknown');assert.equal(safe.locale,'unknown');
assert.equal(safe.message,'STARTAK runtime error');assert.ok(!JSON.stringify(safe).includes(privateText));
assert.ok(!Object.hasOwn(safe,'userAgent'));
for(const [category,message] of [['window_error','Runtime error'],['unhandled_rejection','Unhandled rejection'],['workspace-unavailable','Supplementary workspace unavailable']]){
 const e=sanitizeEnvelope({...data,category,surface:'global',locale:'ar-SA'});
 assert.equal(e.category,category);assert.equal(e.message,message);assert.equal(e.surface,'global');assert.equal(e.locale,'ar-SA');assert.ok(!JSON.stringify(e).includes(privateText));
}
for(const input of [null,undefined,{}, {category:'__proto__',surface:{value:privateText},locale:[privateText]}, {category:'constructor'}]){
 const e=sanitizeEnvelope(input);assert.equal(e.category,'unknown');assert.ok(!JSON.stringify(e).includes(privateText));
}
let chartChecks=0;
for(const surface of ['cashflow-chart','sensitivity-chart']){
 const e=sanitizeEnvelope({...data,category:'workspace-unavailable',surface,locale:'en'});
 assert.equal(e.surface,surface);chartChecks++;
 assert.equal(e.message,'Supplementary workspace unavailable');chartChecks++;
 assert.ok(!JSON.stringify(e).includes(privateText));chartChecks++;
}
console.log('CHART_TELEMETRY_SURFACE=PASS checks='+chartChecks);
// Only own, inert field values may reach the provider envelope.
let reads=0;
const dynamic={};
for(const key of ['category','surface','locale']) {
  Object.defineProperty(dynamic,key,{get(){reads++;return privateText;}});
}
for(const source of [dynamic,Object.create({category:'window_error',surface:'global',locale:'en'})]){
 const envelope=sanitizeEnvelope(source);
 for(const field of ['category','surface','locale'])assert.equal(envelope[field],'unknown');
 assert.equal(envelope.message,'STARTAK runtime error');
}
assert.equal(reads,0);
console.log('RUNTIME_TELEMETRY_VALUE_MINIMIZATION=PASS synthetic_only=true');
