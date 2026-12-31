'use strict';
const assert=require('node:assert/strict');
const {evaluateMarketEvidenceBundle:evaluate}=require('../../src/market/market-evidence-governance');
const {MARKET_EVIDENCE_TYPE:T}=require('../../src/contracts/market-evidence');
const type=T.CLOSED_SALE_TRANSACTION;
const base={marketContextId:'test-case',geographyKey:'test-city',assetType:'RESIDENTIAL',evidenceRecords:[],asOf:'2026-09-29T00:00:00Z',requiredEvidenceTypes:[type],minimumCountPolicyId:'policy',governedMinimumCountPolicies:{policy:{[type]:1}}};
let checks=0,reads=0;
function held(registry){const r=evaluate({...base,governedMinimumCountPolicies:registry});assert.equal(r.decisionReady,false);assert.ok(r.blockers.some(b=>b.includes('POLICY')||b.includes('MINIMUM_COUNT_REQUIRED')));checks++;}
const inherited=Object.create({[type]:1});held({policy:inherited});
const getterPolicy={};Object.defineProperty(getterPolicy,type,{enumerable:true,get(){reads++;return 1;}});held({policy:getterPolicy});
const getterRegistry={};Object.defineProperty(getterRegistry,'policy',{enumerable:true,get(){reads++;return {[type]:1};}});held(getterRegistry);
assert.equal(reads,0,'policy getters must not execute');checks++;
for(const value of [0,-1,1.5,Number.MAX_SAFE_INTEGER+1,NaN,Infinity,'1',null])held({policy:{[type]:value}});
const good=evaluate(base);assert.equal(good.minimumCountPolicy.minimumByEvidenceType[type],1);assert.equal(good.decisionReady,false);checks++;
console.log('C2_POLICY_INPUT_BOUNDARY=PASS checks='+checks);
