'use strict';
const {createHash}=require('node:crypto');
const {reviewFinanceCase}=require('./finance-specialist-review');
const {inspectRoster}=require('../portfolio/field-roster');
const {key}=require('../lifecycle/study-scope');

// Trusted local host only. Never take an uploaded engine result, specialist
// binding or a caller's claimed NPV as evidence of an approved opportunity.
function reviewReplacement(scope,text,assets,slot,code,context,packets){
 const roster=inspectRoster(text,scope,assets);
 if(!Number.isInteger(slot)||slot<1||slot>23)throw Error('SLOT');
 const input=JSON.parse(text),row=slot===23?input.taiba:input.assets[slot-1];
 const r=roster.cards[slot-1].replacement;
 const plan=r?.options.find(p=>p.code===code);
 if(!plan?.ledger||plan.reason||r.issues.length||key(row.propertyRef)!==key(scope.propertyRef))throw Error('HELD');
 // Annual end-of-period flows map to months 0,12,...,120. Monthly reserves
 // have a different purpose and are never treated as investment distributions.
 const cf=Array(121).fill(0);
 for(const item of plan.ledger)cf[item.year*12]=item.flow;
 const flows=[{id:code,rate:row.replacement.discount/100,cf,npv:plan.npv,irr:plan.irr}];
 const finance=reviewFinanceCase(scope,context,flows,
  {loss:0,liquidity:0,preference:0,sponsorShare:0},packets);
 if(Math.abs(finance.results[0].base.npv-plan.npv)>.065)throw Error('CROSS_CHECK');
 const digest=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
 const studyHash=digest([scope,slot,code,row,r,finance.financeHash]);
 const reviews=finance.reviews.map(v=>({...v,binding:v.binding?digest([studyHash,v.binding]):null}));
 return {studyHash,reviews,decision:finance.decision,externalProviderCallAuthorized:false,
  independentlyVerified:false,productionAuthorized:false,transactionAuthorized:false};
}
module.exports={reviewReplacement};
