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

const villaFile=sample();
const villa=villaFile.assets[0];
villa.kind='villa';
villa.market=structuredClone(villaFile.taiba.market);
const beforeScope=inspectRoster(JSON.stringify(villaFile));
assert.equal(beforeScope.cards[0].villa,true);
assert(beforeScope.cards.every(c=>!c.identityClear&&!c.linked&&c.issues.includes('caseId')));
assert.equal(beforeScope.counts.plans,0);
assert.equal(inspect({...villaFile,caseId:'OTHER'},items).cards[0].linked,false);
assert.deepEqual(inspect(villaFile,items).cards[0].methods,['unit']);
assert.equal(inspect(villaFile,items).cards[0].market.exclusions.saleClass,5);
for(const sale of villa.market.sales)sale.saleClass='villa';
assert.equal(inspect(villaFile,items).cards[0].market.count,5);
villa.market.sales[0].kind='offer';
assert.equal(marketReview(villa).datedIndication,null);
villa.market.sales=villa.market.sales.map(({propertyRef,source,date,amount,area,matched})=>
 ({propertyRef,source,date,amount,area,matched,kind:'sale'}));
assert.equal(marketReview(villa).count,0);
assert.equal(marketReview(villa).indication,null);
console.log('Synthetic roster, identity isolation, income links, villas and grouped sale sensitivity verified');

// Matching references alone must never count as reconciliation.
assert.equal(review.controlsMatched,0);
assert.equal(beforeScope.controlsMatched,0);
const fixture=property(1);
fixture.raw.actual.expenses='150000.01';
const exact=fixture.capture().snapshot;
const {periodStart,bankRentStatement:bank,costs}=fixture.payload;
const withProof=sample();
const first=withProof.assets[0];
first.proof={propertyRef:first.propertyRef,title:first.title,deedRef:'DEED-1',areaSqm:first.area,
 recordedOn:scope.asOf,periodStart,asOf:scope.asOf,currency:'SAR',reviewRef:'REVIEW',bankRef:'BANK',costRef:'COSTS',
 leases:fixture.rows.map(r=>({leaseId:r.leaseId,hash:r.leaseEvidenceHashSha256})),
 entries:bank.entries.map(({reference,date,direction,amountMinor})=>({reference,date,direction,amountMinor})).reverse(),
 ...bank.balances,costs};
const compareProof=mutate=>{
 const data=structuredClone(withProof);
 mutate(data.assets[0].proof,data);
 return inspect(data,[exact]);
};
const complete=compareProof(()=>{});
assert.equal(complete.controlsMatched,1);
assert.equal(complete.cards[0].reconciled,true);
assert(!JSON.stringify(complete).includes('SYNTH-BANK'));
assert(inspect(withProof,[items[0]]).cards[0].proofGaps.includes('expenseGap'));
for(const [code,change] of [
 ['deed',p=>p.areaSqm++],['deed',p=>p.recordedOn='2027-01-01'],
 ['deed',p=>p.title='other'],['deed',(_,data)=>data.assets[1].proof={deedRef:'DEED-١'}],
 ['period',p=>p.periodStart='2026-01-01'],['period',p=>p.reviewRef='bank'],
 ['period',p=>p.currency='USD'],['contracts',p=>p.leases.pop()],
 ['contracts',p=>p.leases[1]=p.leases[0]],['contracts',p=>p.leases[0].hash='OTHER'],
 ['collections',p=>p.closingMinor++],['collections',p=>p.entries[0].date='2025-01-01'],
 ['collections',p=>p.entries[0].direction='DEBIT'],
 ['collections',p=>{p.entries[0].amountMinor++;p.entries[1].amountMinor--;}],
 ['costs',p=>p.costs[0].kind='RESERVE'],['costs',p=>p.costs[1].leaseId=null],
 ['costs',p=>{p.costs[0].amountMinor++;p.costs[1].amountMinor--;}],['costs',p=>p.costs=null]
]){
 const result=compareProof(change);
 assert(result.cards[0].proofGaps.includes(code),code);
 assert.equal(result.controlsMatched,0);
 assert.equal(result.counts.incomeLinks,0);
 assert.equal(result.counts.unlisted,1);
 assert.equal(result.finalValue,null);
}
console.log('Deed, lease, bank movement and expense controls verified with synthetic inputs');

function registry(p,priorTitle='PRIOR-1'){
 Object.assign(p,{priorTitle,planRef:'PLAN-1',parcelRef:'LOT-1'});
 p.registry={sourceRef:'REGISTER-1',currentTitle:p.title,propertyRef:p.propertyRef,
  priorTitle,planRef:p.planRef,parcelRef:p.parcelRef,checkedOn:scope.asOf,areaSqm:p.areaSqm};
}
assert.equal(compareProof(p=>registry(p)).controlsMatched,1);
for(const change of [
 r=>r.areaSqm++,r=>r.checkedOn='2027-01-01',r=>r.currentTitle='OTHER',
 r=>r.sourceRef='DEED-١',r=>r.priorTitle=r.currentTitle,r=>r.parcelRef='OTHER'
]){
 const result=compareProof(p=>{registry(p);change(p.registry);});
 assert(result.cards[0].issues.includes('registry'));
 assert.equal(result.counts.plans,0);
 assert.equal(result.controlsMatched,0);
}
const crossed=compareProof((p,data)=>registry(p,data.assets[1].title));
assert(crossed.cards.slice(0,2).every(c=>!c.identityClear&&c.issues.includes('registry')));
assert(crossed.cards[2].identityClear);
assert.equal(compareProof((p,d)=>d.assets[0].identityConflict=true).counts.incomeLinks,0);

{
 const other=property(2);
 other.raw.actual.expenses='150000.01';
 const pair=[exact,other.capture().snapshot];
 const owners=structuredClone(withProof);
 const second=owners.assets[1];
 second.proof={...structuredClone(first.proof),propertyRef:second.propertyRef,title:second.title,
  areaSqm:second.area,deedRef:'DEED-2',leases:other.rows.map(r=>({leaseId:r.leaseId,hash:r.leaseEvidenceHashSha256}))};
 for(const {proof:p} of owners.assets.slice(0,2)){
  p.sharedLeases=[{leaseId:p.leases[0].leaseId,contractRef:'MASTER',basisRef:'SCHEDULE',assetCount:2,
   propertyRefs:owners.assets.slice(0,2).map(row=>row.propertyRef),
   annualMinor:120000000,shareMinor:60000000}];
 }
 const result=inspect(owners,pair);
 assert.equal(result.controlsMatched,2,JSON.stringify(result.cards.slice(0,2)));
 assert(!JSON.stringify(result).includes('MASTER'));
 for(const change of [
  p=>p.shareMinor--,p=>p.assetCount=3,p=>p.annualMinor++,p=>p.leaseId='MISSING',
  p=>p.basisRef='OTHER',p=>p.contractRef='OTHER',(_,a)=>a.identityConflict=true,
  (_,a)=>delete a.proof.sharedLeases,
  (_,a,b)=>{registry(a.proof);registry(b.proof,'PRIOR-2');},
  (p,a,b)=>{p.shareMinor++;b.proof.sharedLeases[0].shareMinor--;}
 ]){
  const d=structuredClone(owners),[a,b]=d.assets;
  change(a.proof.sharedLeases[0],a,b);
  const result=inspect(d,pair);
  assert.equal(result.controlsMatched,0,String(change));
  assert.equal(result.counts.incomeLinks,0);
  assert.equal(result.counts.unlisted,2);
  assert(result.cards[2].identityClear);
 }
}
