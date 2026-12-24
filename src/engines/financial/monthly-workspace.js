'use strict';
const {assertPlainJson}=require('../../validation/plain-json-boundary');
const {strictCalendarDateMs}=require('../../validation/strict-calendar-instant');
const {reconcileFlows,scenario}=require('./monthly-scenario');
const {reviewMonthlySeries}=require('./finance-v2-review');
const {overlay}=require('./contractual-overlay');
const {moneyAdd}=require('./precision');

function check(ok){if(!ok)throw Error('INVALID_FINANCE_WORKSPACE');}
function exact(v,keys){
 check(v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).sort().join('|')===keys.split(' ').sort().join('|')&&keys.split(' ').every(k=>Object.hasOwn(v,k)));
}
function ref(v){check(typeof v==='string'&&/^[A-Za-z0-9_.:-]{1,128}$/.test(v));}
function prepareWorkspace(input,caseId){
 assertPlainJson(input);
 if(Array.isArray(input))return reconcileFlows(input);
 exact(input,'schema caseId currency asOf assets');
 check(input.schema==='LOCAL_MONTHLY_ASSETS_1'&&input.currency==='SAR'&&input.caseId===caseId);
 ref(caseId);
 check(typeof input.asOf==='string'&&input.asOf.length===10&&Number.isFinite(strictCalendarDateMs(input.asOf)));
 check(Array.isArray(input.assets)&&input.assets.length>0&&input.assets.length<=32);
 const seen=new Set();
 const rows=reconcileFlows(input.assets.map(asset=>{
  const hasReview=Object.hasOwn(asset,'reviewHolds');
  exact(asset,'assetId sourceRef flow plan'+(hasReview?' reviewHolds':''));
  if(hasReview)check(Array.isArray(asset.reviewHolds)&&asset.reviewHolds.length<=32&&
    asset.reviewHolds.every(v=>typeof v==='string'&&/^[A-Z_]{1,32}$/.test(v)));
  ref(asset.assetId);ref(asset.sourceRef);
  check(!seen.has(asset.assetId));seen.add(asset.assetId);
  exact(asset.flow,'id rate cf');
  check(asset.flow.id===asset.assetId+'-project'&&asset.flow.rate===input.assets[0].flow.rate);
  return asset.flow;
 }));
 const adjusted=rows.map((row,i)=>{
  const {plan}=input.assets[i];
  exact(plan,'basis contracts charges units');
  const contract=overlay(row,plan);
  return {...row,reviewHolds:input.assets[i].reviewHolds??['UNREVIEWED'],comparison:'UNVERIFIED_INPUT',contract,cf:contract.cf};
 });
 if(adjusted.length>1){
  const cf=Array.from({length:121},(_,m)=>moneyAdd(...adjusted.map(r=>r.cf[m])));
  const rate=rows[0].rate;
  adjusted.push({id:'PORTFOLIO',reviewHolds:[...new Set(adjusted.flatMap(r=>r.reviewHolds))],rate,cf,comparison:'UNVERIFIED_INPUT',base:reviewMonthlySeries(cf,rate)});
 }
 return adjusted;
}
function evaluateRow(row,values){
 check(Array.isArray(values)&&values.length===4&&Array.from(values).every(v=>typeof v==='string'&&v.length<=32&&/^\d+(?:\.\d+)?$/.test(v)));
 const [loss,liquidity,preference,sponsorShare]=values.map(Number);
 const terms={loss:loss/100,liquidity,preference:preference/100,sponsorShare:sponsorShare/100};
 const result=scenario(row,terms);
 const annualNetSar=Array.from({length:10},(_,i)=>moneyAdd(...row.cf.slice(1+i*12,13+i*12)));
 return {terms,result,openingSar:row.cf[0],annualNetSar};
}
module.exports={prepareWorkspace,evaluateRow};
