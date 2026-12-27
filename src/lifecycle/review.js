'use strict';
const {assertPlainJson}=require('../validation/plain-json-boundary');
const {strictCalendarDateMs}=require('../validation/strict-calendar-instant');
const {sha256Hex}=require('../crypto/sha256');
const {specialists}=require('../ai/specialists');
const {investment,check,number}=require('./investment');
const {assets}=require('./assets');
const {partner,clauses}=require('./partnership');
const dates=v=>typeof v==='string'&&v.length===10&&Number.isFinite(strictCalendarDateMs(v));
const filled=v=>typeof v==='string'&&v.trim().length>0;
// Syntax screening is not authentication. Require a traceable reference
// and keep evidence under human review even when every field is populated.
const reference=v=>filled(v)&&/[\p{L}\p{N}].*[\p{L}\p{N}].*[\p{L}\p{N}]/u.test(v.trim())&&!/^(.)\1+$|^(?:n\/?a|none|null|test|غير متاح)$/iu.test(v.trim());
const matters=['sale','borrowing','newPartner','changeManager','capital','strategy','majorContract','operations'];
const routes={
 valuation:'value',market:'marketGap',investment:'returns',development:'bridge',hbu:'alternatives',
 planning:'permits',auction:'cost',title:'ownership',contracts:'leases',income:'noi',
 portfolio:'concentration',financing:'coverage',risk:'stress',geo:'location',audit:'evidence',report:'memo'
};
function assess(input,caseId){
 assertPlainJson(input);
 const x=input;
 check(x.schema==='LIFE_1'&&x.caseId===caseId&&filled(caseId)&&dates(x.asOf)&&filled(x.propertyRef),'SCOPE');
 const study=investment(x),asset=assets(x,study),partnership=partner(x,study);
 // Local references never authenticate the source, even when all fields are filled.
 const holds=['AUTH_PENDING'];
 const reconciliation=require('./cash-audit').cashAudit(x,study,partnership);
 if(!reconciliation.balanced)holds.push('RECONCILIATION');
 if(study.exitGap>0)holds.push('EXIT_GAP');
 if(study.finalEquity<0)holds.push('FINAL_EQUITY');
 if(partnership.unpaidPreference>0)holds.push('PREFERENCE');
 if(partnership.cashBasis==='independent')holds.push('CASH_SOURCE');
 if(asset.observed?.currentShortfallMonths.length)holds.push('CURRENT_RENT');
 const normalize=v=>v.normalize('NFKC').trim().replace(/\s+/gu,' ').toLowerCase();
 const refs=Object.values(x.evidence).filter(reference).map(normalize);
 if(new Set(refs).size<refs.length)holds.push('REFERENCE_SCOPE');
 if(reference(x.minutes)&&reference(x.consent)&&normalize(x.minutes)===normalize(x.consent))holds.push('VOTE');
 if(study.bridge.variance!==0)holds.push('COST');
 if(asset.observed?.shortfallMonths.length)holds.push('LIQUIDITY');
 if(asset.months.some(m=>m.inHorizon===false))holds.push('HORIZON');
 if(asset.months.some(m=>m.collectionMismatch))holds.push('CASH');
 if(asset.leases.some(l=>l.expiresBeforeSale||l.expiresOnSale)&&!reference(x.evidence.renewal))holds.push('ROLLOVER');
 if(!asset.complete)holds.push('LEASES');
 if(asset.leases.some(l=>l.renewalReview))holds.push('RENEWAL');
 if(!asset.value||!asset.goal)holds.push('VALUE');
 if(partnership.fundingDifference!==0||partnership.shortfall)holds.push('CAPITAL');
 if(partnership.band===null||partnership.score===null||partnership.band==='review')holds.push('SCORE');
 if(partnership.missing.length||![...clauses,'financial','technical','legal','reputation','market','permits','alternatives','terms','budget','incomeSource'].every(k=>reference(x.evidence[k])))holds.push('EVIDENCE');
 if(x.conflict!==false)holds.push('CONFLICT');
 check(Array.isArray(x.risks)&&x.risks.length<=500,'RISKS'); if(!x.risks.length)holds.push('RISK');
 const risks=x.risks.map(r=>{
  const factors=[r.probability,r.impact,r.residualProbability,r.residualImpact];
  const complete=factors.every(v=>Number.isInteger(v)&&v>=1&&v<=5)&&filled(r.name)&&filled(r.owner)&&filled(r.remedy)&&dates(r.due);
  if(!complete||r.due<x.asOf||r.residualProbability*r.residualImpact>=15)holds.push('RISK');
  return {inherent:complete?r.probability*r.impact:null,residual:complete?r.residualProbability*r.residualImpact:null};
 });
 check(matters.includes(x.matter),'MATTER');
 const reserved=x.matter!=='operations'||x.inBudget!==true;
 const quorum=number(x.quorum,0,100),support=number(x.support,0,100);
 if(!quorum||support<quorum||!reference(x.minutes)||(reserved&&!reference(x.consent)))holds.push('VOTE');
 if(!x.scores.every((_,i)=>reference(x.evidence['score'+i])))holds.push('EVIDENCE');
 if(partnership.band==='conditional'&&x.proposal==='go')holds.push('SCORE');
 if(x.deadlock!==false)holds.push('DEADLOCK');
 if(!['go','conditional','decline'].includes(x.proposal)||!filled(x.rationale))holds.push('MEMO');
 if(x.proposal==='conditional'&&(!filled(x.condition)||!filled(x.responsible)||!dates(x.deadline)||x.deadline<x.asOf))holds.push('CONDITION');
 if(x.proposal==='conditional'&&!filled(x.closure))holds.push('CONDITION');
 if(x.matter==='sale'&&(!reference(x.valuationRef)||!filled(x.objection)))holds.push('EVIDENCE');
 if(x.matter==='operations'&&(!Number.isFinite(x.authorityLimit)||!Number.isFinite(x.commitment)||x.commitment<0||x.authorityLimit<x.commitment)&&!reference(x.consent))holds.push('VOTE');
 if(study.bridge.cases.some(c=>c.profit<0))holds.push('DEVELOPMENT');
 if(partnership.unrecovered>0||study.annual.some(a=>a.afterReserve!==null&&a.afterReserve<1))holds.push('DOWNSIDE');
 const result={reconciliation,evidenceAuthenticated:false,scenario:x.scenario??'development',study,asset,partnership,risks,reserved,holds:[...new Set(holds)],
  specialists:specialists.map(({id,engine})=>({id,engine,topic:routes[id]})),
  decision:'HOLD_NOT_AUTHORIZED',transactionAuthorized:false,productionAuthorized:false,externalProviderCallAuthorized:false};
 assertPlainJson(result);
 return {...result,fingerprint:sha256Hex(JSON.stringify([input,result]))};
}
function blank(caseId){
 return {scenario:'development',schema:'LIFE_1',caseId,asOf:'',propertyRef:'',rentBasis:'contract',loanBasis:'price',
  exitMethod:'income',method:'fixed',card:'separate',scores:Array(8).fill(null),
  months:Array.from({length:24},()=>({plan:null,due:null,arrearsCollected:null,advance:null,receipts:null,expenses:null,capex:null,occupied:null,collected:null})),
  evidence:{},leases:[],risks:[],matter:'sale',proposal:'',conflict:null,deadlock:null,inBudget:null};
}
module.exports={assess,blank,matters};
