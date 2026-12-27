'use strict';
const assert=require('node:assert/strict');
const {fixture}=require('./lifecycle_review');
const {decisionFile}=require('../../src/lifecycle/decision-file');
const {compareDecision,auditDecision,digest}=require('../../src/lifecycle/decision-consistency');
const x=fixture();
const s={propertyRef:x.propertyRef,caseId:x.caseId,asOf:x.asOf,kind:'land',use:'warehouse',source:'property-register',
 sourceDate:'2025-12-31',termsSource:'finance-terms',area:1200,first:110,second:100,scenarioSource:'offer-source',discount:12};
const p={name:'development',basis:'estimate',method:'sale',months:12,delay:0,works:10000,reserve:1000,exit:200000,expenses:100,legalRef:'plan-1',physicalRef:'survey-1'};
const build=(patch={},record=x,plans=[p])=>decisionFile(record,{...s,...patch},plans,x.caseId);
const a=build(),b=build({first:109});
assert.deepEqual(a.integration.issues,[]);
assert.equal(a.integration.seriesCount,6);
assert.equal(a.fingerprint,b.fingerprint);
assert.notEqual(a.decisionFingerprint,b.decisionFingerprint);
assert.equal(compareDecision(JSON.parse(JSON.stringify(a)),a),'same');
assert.equal(compareDecision(a,b),'different');
assert.equal(compareDecision({...a,decisionFingerprint:null},a),'legacy');
assert.equal(compareDecision({...a,transactionAuthorized:true},a),'invalid');
assert.equal(compareDecision(null,a),'invalid');
for(const [code,edit] of [
 ['IRR',f=>f.holding.annualIrr=.999],['IRR',f=>f.cases[0].alternatives[0].analysis.equityAnnualIrr=.999],
 ['ROUTING',f=>f.specialists[0].engine='changed'],
 ['ROUTING',f=>f.specialists.pop()],['NPV',f=>f.holding.equityNpv+=.01],['COVERAGE',f=>f.holding.minimumCoverageAfterReserve++],
 ['SERVICE',f=>f.holding.annualCoverage[0].service++],['DEBT',f=>f.holding.loan++],
 ['EXIT',f=>f.holding.netExit++],['FUNDING',f=>f.holding.partnerCapital++],
 ['PORTFOLIO',f=>f.contribution.projectNpv++],['RANKING',f=>f.cases[0].leaders.push(0)],
 ['SCENARIO',f=>f.cases[0].alternatives[0].analysis.assumptions.works++],
 ['SERIES',f=>f.holding.ledger.equity.cash.pop()],['AUTHORITY',f=>f.productionAuthorized=true]
]){
 const copy=structuredClone(a);edit(copy);
 assert(auditDecision(copy).issues.includes(code),code);
 copy.decisionFingerprint=digest(copy);
 assert.equal(compareDecision(copy,a),'invalid');
}
for(const f of [build({},{...x,leverage:0}),build({},{...x,years:1,tenor:1}),
 build({},x,[p,{...p,name:'second',exit:220000}]),build({},x,[{...p,conflict:true}]),
 build({market:{accessState:'restricted'}})])assert.deepEqual(f.integration.issues,[]);
console.log('Decision export, series reconciliation, held scenarios, ranking, debt, portfolio and stale-file comparison verified.');

const refs=require('../../src/lifecycle/review').assess({...x,minutes:'A١۲',consent:'a12',evidence:{sale:'مستند١٢',terms:'مستند\u200b12'}},x.caseId);
assert(refs.holds.includes('REFERENCE_SCOPE')&&refs.holds.includes('VOTE'));
assert.equal(a.specialists.length,16);
