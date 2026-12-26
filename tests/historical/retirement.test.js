'use strict';
const assert=require('node:assert/strict');
const {retirementReview}=require('../../tools/historical-retirement-review.cjs');
const head='a'.repeat(40);
const review=missingEvidenceIds=>retirementReview({checkoutHead:head,missingEvidenceIds},head);
const blank=review([]);
assert.equal(blank.items.length,11);
assert.equal(new Set(blank.items.map(x=>x.path)).size,11);
assert(!blank.retirementApproved&&!blank.custodyCertified&&!blank.productionAuthorized);
assert(blank.items.every(x=>!x.functionalParity&&x.missing.length===0));
for(const item of blank.items)for(const id of item.requests){
 const row=review([id]).items.find(i=>i.id===item.id);
 assert.deepEqual(row.missing,[id]);
}
assert.throws(()=>retirementReview({checkoutHead:'b'.repeat(40),missingEvidenceIds:[]},head));
assert.equal(blank.items.filter(i=>i.contractTest).length,11);
for(const i of blank.items){
 assert.equal(Boolean(i.contractTest),Boolean(i.localSource));
 assert(i.limitation.length>20);
}
const {sha256Hex}=require('../../src/crypto/sha256');
const {createHash}=require('node:crypto');
for(const text of ['','مراجعة أصل عقاري','A\nB','🏢','a'.repeat(512)])
 assert.equal(sha256Hex(text),createHash('sha256').update(text,'utf8').digest('hex'));
