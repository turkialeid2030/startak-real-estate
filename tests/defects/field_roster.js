'use strict';
const assert=require('node:assert/strict');
const {sample,scope}=require('../fixtures/synthetic-field-roster');
const {property}=require('../fixtures/synthetic-portfolio');
const {partnership}=require('../fixtures/synthetic-partnership');
const {inspectRoster,template,MAX_BYTES}=require('../../src/portfolio/field-roster');
const {marketReview}=require('../../src/lifecycle/price-value-cost');
const inspect=(input,items=[])=>inspectRoster(JSON.stringify(input),scope,items);
const empty=inspect(template());
assert.equal(empty.cards.length,23);
assert(empty.cards.every(c=>c.issues.includes('propertyRef')&&!c.methods.length));
assert(empty.plans.every(p=>!p.results.length));
for(const bad of ['[]','{',' '.repeat(MAX_BYTES+1),'{"__proto__":{}}'])assert.throws(()=>inspectRoster(bad,scope));
assert.throws(()=>inspect({...sample(),assets:[]}));
assert.throws(()=>inspect({...sample(),plans:Array(4).fill({})}));
const items=Array.from({length:22},(_,i)=>property(i+1).capture().snapshot);
const file=sample(),review=inspect(file,items);
assert.deepEqual(review.counts,{identified:23,documented:23,incomeLinks:22,unlisted:0,marketChecks:1,plans:5});
assert.equal(review.finalValue,null);
assert(!review.independentlyVerified&&!review.transactionAuthorized);
assert(!JSON.stringify(review).includes('SYNTH-PROPERTY'));
assert.throws(()=>inspect(file,[{...items[0]}]));
const a=partnership(1),b=partnership(2),one=a.add().snapshot,two=b.add([one]).snapshot;
assert(inspect(file,[one]).cards[0].issues.includes('statement'));
assert.equal(inspect(file,[one,two]).counts.incomeLinks,2);
assert.equal(inspect({...file,caseId:'OTHER'},items).counts.documented,0);
const edit=fn=>{const x=sample();fn(x);return inspect(x,items);};
for(const [k,v] of Object.entries({propertyRef:'SYNTH-PROPER\u00adTY-٢',title:'TITLE-٢',actualRef:'OTHER',valueRef:'  ',
 rightsChecked:false,identityChecked:1,sourceDate:'2026-11-01',asOf:'2026-10-30',area:-5,kind:'unknown',locationEvidence:'غير محدد'})){
 const r=edit(x=>x.assets[0][k]=v);
 assert(r.cards[0].issues.length,k);
 assert.equal(r.cards[2].issues.length,0);
 if(['propertyRef','title'].includes(k)){
  assert(r.cards[1].issues.includes('duplicate'));assert.equal(r.counts.plans,0);
 }
}
assert.equal(edit(x=>x.plans[0].conflict=true).counts.plans,4);
assert.equal(template().plans[0].conflict,null);
assert.equal(edit(x=>x.plans[0].conflict=template().plans[0].conflict).counts.plans,4);
assert.equal(edit(x=>x.taiba.discount=0).counts.plans,0);
assert.equal(edit(x=>x.taiba.market.sales[0].propertyRef=x.assets[0].propertyRef).cards[22].market.reason,'overlap');
const base=marketReview(file.taiba);
assert.equal(base.balance.reason,null);
assert.equal(base.balance.projects.value,1010000);
const modify=fn=>{const x=sample().taiba;fn(x.market.sales,x);return marketReview(x);};
assert.equal(modify((s,x)=>s[0].source=x.source).checks[0],'self');
assert.equal(modify((s,x)=>s[0].source='test-file-٢٣').checks[0],'self');
assert.equal(modify(s=>s[0].rightsOn=scope.asOf).balance.reason,'evidence');
assert.equal(modify(s=>delete s[1].projectRef).balance.reason,'project');
assert.equal(modify(s=>s[0].date=s[1].date).balance.reason,'thin');
assert.equal(modify(s=>s[1].projectRef='project-٠').balance.reason,'thin');
assert.equal(modify(s=>s[0].kind='offer').balance.reason,'evidence');
const surge=s=>{
 for(let i=0;i<9;i++)s.push({...s[0],propertyRef:'OTHER-'+i,amount:1500000+i*1000,source:'OTHER-TRANS-'+i});
};
const crowded=modify(surge),reverse=modify(s=>{surge(s);s.reverse();});
assert.equal(crowded.balance.reason,'unstable');
assert.equal(crowded.balance.days.value,1015000);
assert.deepEqual(crowded.balance,reverse.balance);
assert.equal(crowded.balance.finalValue,null);
console.log('Synthetic roster, identity isolation, income links, shared accounts, land and grouped sale sensitivity verified');
