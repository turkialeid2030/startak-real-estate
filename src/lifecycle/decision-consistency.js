'use strict';
const {sha256Hex}=require('../crypto/sha256');
const {moneyAdd:add}=require('../engines/financial/precision');
const {assertPlainJson}=require('../validation/plain-json-boundary');
const {analyzeIRR}=require('../engines/financial/irr-diagnostics');
const {specialists}=require('../ai/specialists');
const {reconcile}=require('./use-screen');

// Normalize object order and omit the digest itself. This is a change detector,
// never a signature or proof of origin. Preserve array order and nulls.
function fingerprint(payload){
 return sha256Hex(JSON.stringify(payload,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)?
  Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v));
}
function digest(file){
 const {decisionFingerprint,...payload}=file;
 return fingerprint(payload);
}
// Use the same 120-month solver horizon as the originating monthly engines.
// An indeterminate or multiple-root IRR must stay null, including on export.
function verifyReturn(cash,reported){
 if(!Array.isArray(cash)||cash.length<2||cash.length>121||!cash.every(Number.isFinite))return false;
 const result=analyzeIRR(cash.concat(Array(121-cash.length).fill(0)),{strictSolver:true});
 if(result.reliability!=='RELIABLE'||result.irr<=-1)return reported===null;
 const annual=Math.expm1(12*Math.log1p(result.irr));
 if(!Number.isFinite(annual))return reported===null;
 return Number.isFinite(reported)&&Math.abs(reported-annual)<=1e-10*Math.max(1,Math.abs(annual));
}
function auditDecision(file){
 const issues=new Set();
 let returnsChecked=0,unresolvedReturns=0,seriesCount=0,held=0,analyzed=0;
 const verify=(ok,code)=>{if(!ok)issues.add(code);};
 const near=(a,b)=>Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<=.005+Number.EPSILON*16*Math.abs(a);
 function ledger(v,months,projectRate,equityRate){
  const {project,equity}=v.ledger;
  if(!Number.isInteger(months)||months<1||months>120){issues.add('SERIES');return;}
  if(equity===null&&file.returnReviewVersion===1)verify(v.equityAnnualIrr===null,'IRR');
  for(const [stream,amount,rate] of [[project,v.projectNpv,projectRate],[equity,v.equityNpv,equityRate]]){
   if(stream===null){verify(stream===equity&&amount===null&&v.loan===null,'DEBT');continue;}
   const {discountPct,cash}=stream;
   if(!Number.isFinite(rate)||rate<0||rate>100||discountPct!==rate||!Array.isArray(cash)||
     cash.length!==months+1||!cash.every(Number.isFinite)){issues.add('SERIES');continue;}
   const npv=cash.reduce((s,n,i)=>s+n/(1+rate/100)**(i/12),0);
   verify(near(npv,amount),'NPV');
   if(file.returnReviewVersion===1){
    const rateReported=stream===project?v.annualIrr:v.equityAnnualIrr;
    verify(verifyReturn(cash,rateReported),'IRR');
    returnsChecked++;
    if(rateReported===null)unresolvedReturns++;
   }
   seriesCount++;
  }
  if(equity)verify(Number.isFinite(v.loan)&&v.loan>=0&&near(add(project.cash[0],v.loan),equity.cash[0]),'DEBT');
 }
 try{
  if(Object.hasOwn(file,'journey')){
   try{
    const summary=require('./property-journey').journey(file);
    verify(fingerprint(summary)===fingerprint(file.journey)&&Object.hasOwn(file,'liquidityReview'),'JOURNEY');
   }catch{issues.add('JOURNEY');}
  }
  if(Object.hasOwn(file.market,'confidence')||Object.hasOwn(file.market,'indicator')){
   const {indicator,confidence:q}=file.market;
   const rent=indicator?.status??'UNLINKED';
   const held=indicator!==null&&rent!=='COMPLETE';
   verify(require('../reporting/indicator-quality').consistent(indicator,file.asOf)&&
    (!indicator||require('../reporting/indicator-quality').matchesUse({kind:file.assetKind,use:file.use},indicator.segment[3],indicator.segment[4]))&&
    q.rent===rent&&q.leaseHold===held&&q.transactionAuthorized===false&&q.sourceAuthenticated===false&&
    q.income===(rent==='COMPLETE'?'CONTEXT_ONLY':'INSUFFICIENT')&&
    q.valuation===(Number.isFinite(file.market.datedIndication)&&file.market.datedIndication>0&&file.market.supportedSales>=5?'INDICATIVE':'INSUFFICIENT')&&
    file.cases.every(c=>c.alternatives.every(a=>a.holds.includes('incomeQuality')===
      (held&&['lease','unit'].includes(a.method)))),'QUALITY');
  }
  const routes=new Map(file.specialists.map(s=>[s.id,s]));
  verify(specialists.every(s=>routes.get(s.id)?.engine===s.engine),'ROUTING');
  verify(routes.size===16&&file.specialists.length===16&&file.specialists.every(s=>s.topic&&s.engine)&&
   file.market.evidenceActions.items.every(a=>a.agents.length&&a.agents.every(id=>routes.has(id))),'ROUTING');
  verify(file.decision==='HOLD_NOT_AUTHORIZED'&&file.schema==='PROPERTY_DECISION_1'&&file.currency==='SAR'&&file.finalValue===null&&
    [file.transactionAuthorized,file.productionAuthorized,file.externalProviderCallAuthorized,file.sourceAuthenticated].every(v=>v===false),'AUTHORITY');
  const h=file.holding,years=h.annualCoverage.length;
  // Legacy exports predate the liquidity section. Verify it whenever present.
  if(Object.hasOwn(file,'liquidityReview')){
   try{
    const expected=require('./liquidity-review').liquidityReview(h);
    verify(fingerprint(expected)===fingerprint(file.liquidityReview),'LIQUIDITY');
   }catch{issues.add('LIQUIDITY');}
  }
  verify(years>=1&&years<=10,'SERIES');
  ledger(h,12*years,h.projectDiscountPct,h.equityDiscountPct);
  const {project,equity}=h.ledger;
  verify(near(project.cash[0],-h.detailedCost)&&near(add(equity.cash[0],h.partnerCapital),h.fundingDifference),'FUNDING');
  const ratios=[];
  h.annualCoverage.forEach(({year,noi,reserve,service,afterReserve},i)=>{
   const start=1+12*i,end=start+12,final=i===years-1;
   const gross=add(...project.cash.slice(start,end)),net=add(...equity.cash.slice(start,end));
   verify(year===i+1&&near(gross,add(noi,-reserve,final?h.netExit:0)),'OPERATIONS');
   verify(Number.isFinite(service)&&service>=0&&near(net,add(gross,-service,final?-h.exitDebt:0)),'SERVICE');
   const ratio=service?(add(noi,-reserve)/service):null;
   verify(service?Number.isFinite(afterReserve)&&Math.abs(ratio-afterReserve)<1e-8:afterReserve===null,'COVERAGE');
   if(service)ratios.push(afterReserve);
  });
  verify(near(h.firstYearNoi,h.annualCoverage[0]?.noi),'OPERATIONS');
  verify(h.minimumCoverageAfterReserve===(ratios.length?Math.min(...ratios):null),'COVERAGE');
  verify(near(add(h.netExit,-h.exitDebt),h.exitAfterDebt),'EXIT');
  if(file.contribution)verify(file.contribution.transactionAuthorized===false&&file.contribution.finalValue===null&&file.contribution.assetCount===1&&near(file.contribution.projectNpv,h.projectNpv),'PORTFOLIO');
  if(file.cases.length!==2||file.cases.some(c=>!Array.isArray(c.alternatives)||c.alternatives.length>5))throw Error('SCENARIO');

  for(const c of file.cases){
   const indexes=new Set(),eligible=[];
   for(const a of c.alternatives){
    verify(!indexes.has(a.index)&&Number.isInteger(a.index)&&a.index>=0&&a.index<5,'SCENARIO');
    indexes.add(a.index);
    const v=a.analysis;
    if(a.holds.length){held++;verify(v===null,'HELD');continue;}
    analyzed++;eligible.push(a);
    ledger(v,a.months,file.scenarioDiscountPct,file.scenarioDiscountPct);
    const p=v.assumptions;
    verify(reconcile({area:file.acquisitionArea,discount:file.scenarioDiscountPct},{
     method:a.method,months:a.months,works:p.works,reserve:p.reserve,delay:p.delayMonths,
     capacity:p.capacity,rate:p.rate,occupancy:p.occupancyPct,expenses:p.annualExpenses,exit:p.exit
    },{cash:v.ledger.project.cash,price:c.unitPrice,revenue:p.annualRevenue,npv:v.projectNpv}),'SCENARIO');
   }
   const comparable=eligible.length>=2&&new Set(eligible.map(a=>a.months)).size===1;
   const best=comparable?Math.max(...eligible.map(a=>a.analysis.projectNpv)):null;
   const leaders=comparable?eligible.filter(a=>a.analysis.projectNpv===best).map(a=>a.index):[];
   verify(c.comparable===comparable&&JSON.stringify(c.leaders)===JSON.stringify(leaders),'RANKING');
  }
 }catch{issues.add('STRUCTURE');}
 return {issues:[...issues],returnsChecked,unresolvedReturns,seriesCount,analyzed,held,transactionAuthorized:false};
}
function compareDecision(candidate,current){
 try{
  assertPlainJson(candidate,{maxDepth:32,maxNodes:50000});
  if(candidate.schema!=='PROPERTY_DECISION_1')return 'invalid';
  if(!candidate.decisionFingerprint)return 'legacy';
  if(candidate.returnReviewVersion!==undefined&&candidate.returnReviewVersion!==1)return 'invalid';
  if(candidate.decisionFingerprint!==digest(candidate))return 'invalid';
  const checked=auditDecision(candidate);
  if(checked.issues.length)return 'invalid';
  if(Object.hasOwn(candidate,'liquidityReview')&&fingerprint(checked)!==fingerprint(candidate.integration))return 'invalid';
  return candidate.decisionFingerprint===current.decisionFingerprint&&digest(current)===current.decisionFingerprint?'same':'different';
 }catch{return 'invalid';}
}
module.exports={verifyReturn,fingerprint,auditDecision,digest,compareDecision};
