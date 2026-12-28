'use strict';
const {ref,key}=require('./study-scope');
const {strictCalendarDateMs}=require('../validation/strict-calendar-instant');
const dated=v=>typeof v==='string'&&v.length===10&&Number.isFinite(strictCalendarDateMs(v));

// Keep manually entered amounts visible as drafts, but require a fresh date
// and reference before reusing any evidence for another location or interest.
function changeMarketScope(previous,next){
 if(previous.location===next.location&&previous.right===next.right)return next;
 const draft={...next,indicator:null,capDate:'',capRef:'',compareIncome:false};
 for(const key of ['price','value','cost']){
  const item=next[key];
  if(item)draft[key]={kind:item.kind,amount:item.amount,source:'',date:''};
 }
 for(const field of ['access','services','zoning']){
  for(const suffix of ['State','Source','Date'])draft[field+suffix]='';
 }
 draft.sales=(next.sales||[]).map(row=>({...row,matched:false,rightsConfirmed:false}));
 return draft;
}

function journey(file){
 const {market,holding,holds,sources}=file;
 const actions=market.evidenceActions;
 if(!dated(file.asOf)||!dated(sources.date)||sources.date>file.asOf||
    !ref(file.propertyRef)||!ref(sources.property)||!ref(sources.terms))throw Error('IDENTITY');
 if(!Array.isArray(holds)||!holds.includes('AUTH_PENDING')||file.decision!=='HOLD_NOT_AUTHORIZED'||
    actions.sourceAuthenticated!==false||actions.transactionAuthorized!==false||
    actions.externalProviderCallAuthorized!==false||market.audit.authenticated===true)throw Error('AUTHORITY');
 for(const key of ['price','value','cost']){
  const item=sources[key];
  if(market[key]===null){if(item!==null)throw Error('SOURCE');continue;}
  if(!Number.isFinite(market[key])||market[key]<=0||!ref(item?.source)||item.date!==file.asOf||
    !({price:['offer','sale','bid'],value:['market'],cost:['construction','replacement','total']})[key].includes(item.kind))
   throw Error('SOURCE');
 }
 const count=market.supportedSales;
 if(!Number.isSafeInteger(count)||count<0||count!==actions.supported||
    !Number.isSafeInteger(actions.eligible)||actions.eligible<count||
    actions.additionalSalesNeeded!==Math.max(0,5-count)||
    market.priceKind!==(sources.price?.kind??null))throw Error('SOURCE');
 const audit=market.audit;
 const incomplete=market.value===null||!ref(audit.checkRef)||!Number.isFinite(audit.readback);
 const conflict=market.value!==null&&(market.issues.includes('same')||
  audit.issues.some(issue=>issue!=='reading')||
  (!incomplete&&(audit.readback!==market.value||key(audit.checkRef)===key(sources.value.source))));
 const report=conflict?'CONFLICT':incomplete||audit.issues.length?'MISSING':'READ_BACK';
 const gaps=holding.annualCoverage.filter(y=>y.afterReserve!==null&&y.afterReserve<1);
 const alternatives=file.cases.flatMap(c=>c.alternatives);
 return {version:1,report,supportedSales:count,additionalSalesNeeded:actions.additionalSalesNeeded,
  priorityActions:actions.items.filter(a=>a.priority===1).length,
  debtShortfallYears:gaps.map(y=>y.year),partnerFundingDifference:holding.fundingDifference,
  alternativesHeld:alternatives.filter(a=>a.holds.length>0).length,
  alternativesTotal:alternatives.length,decision:'HOLD_NOT_AUTHORIZED',transactionAuthorized:false};
}
module.exports={journey,changeMarketScope};
