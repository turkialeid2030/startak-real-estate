'use strict';
// Recompute both studies from their own inputs. Never add alternatives,
// financing proceeds or partnership distributions to the project ledger.
const {auditDecision,digest,fingerprint:inputsDigest}=require('./decision-consistency');
const {assess}=require('./review');
const {portfolio}=require('./portfolio');
const {scope,ref}=require('./study-scope');
const {marketReview}=require('./price-value-cost');
const {screenUses}=require('./use-screen');
const {linkedReview}=require('./academy');
const {check}=require('./investment');
const {money}=require('../engines/financial/precision');

// Index 0 is acquisition. Disclose only the active horizon and the two
// separate SAR ledgers, never lease identities, documents or vote records.
function ledger(project,equity,months,projectPct,equityPct){
 const series=(cash,discountPct)=>cash?{discountPct,cash:cash.slice(0,months+1)}:null;
 return {project:series(project,projectPct),equity:series(equity,equityPct)};
}

function decisionFile(record,x,plans,caseId){
 check(record.caseId===caseId&&x.caseId===caseId&&record.propertyRef===x.propertyRef&&
   record.asOf===x.asOf&&!scope(x).length,'FILE_SCOPE');
 check(ref(x.termsSource),'FILE_TERMS');
 check(Array.isArray(plans)&&plans.length>0&&plans.length<=5,'FILE_PLANS');
 const packet=assess(record,caseId);
 const {study,asset,partnership,holds,fingerprint}=packet;
 x={...x,recordBasis:require('./report-tables').basis(record,study,asset)};
 const market=marketReview(x),screen=screenUses(x,plans);
 const ratios=study.annual.filter(y=>y.service>0).map(y=>y.afterReserve);
 let contribution=null;
 if(asset.complete&&packet.reconciliation.balanced&&!holds.includes('COST')){
  try{contribution=portfolio([record],caseId).summary;}
  catch{ /* A workspace restriction must not suppress the separate study. */ }
 }
 const citation=field=>{
  const item=x.market?.[field];
  return market[field]===null?null:{source:item.source,date:item.date,kind:item.kind};
 };
 const cases=screen.cases.map((c,j)=>({
  unitPrice:c.price??null,comparable:c.comparable,leaders:c.leaders,
  alternatives:c.alternatives.map(a=>{
   const p=plans[a.index];
   const base={ceiling:screen.rows[a.index].results[j]?.decision?.ceiling??null,index:a.index,name:p.name??null,basis:p.basis??null,method:p.method??null,
    months:p.months??null,legalRef:p.legalRef??null,physicalRef:p.physicalRef??null,holds:a.holds};
   const risk=screen.rows[a.index].results[j]?.decision?.risk??null;
   if(a.holds.length)return {...base,risk,analysis:null};
   const r=screen.rows[a.index].results[j];
   const link=linkedReview(x,p,c.price,record);
   return {...base,risk,analysis:{
    ledger:ledger(r.cash,link.debt?.equity,p.months,x.discount,x.discount),
    assumptions:{works:p.works,reserve:p.reserve,annualExpenses:p.expenses,delayMonths:p.delay,
     exit:p.exit,annualRevenue:r.revenue,...(p.method==='sale'?{}:{
      capacity:p.capacity,rate:p.rate,occupancyPct:p.occupancy})},
    projectNpv:a.npv,annualIrr:r.annualIrr,
    targetUnitPrice:r.target,ownerCeiling:r.negotiation,decisionHolds:r.decision.holds,
    capitalization:link.capitalized,loan:link.debt?.loan??null,
    equityAnnualIrr:link.debt?.annualIrr??null,equityNpv:link.debt?.npv??null,distribution:link.distribution}};
  })
 }));
 const file={returnReviewVersion:1,schema:'PROPERTY_DECISION_1',currency:'SAR',caseId,propertyRef:x.propertyRef,asOf:x.asOf,
  fingerprint,specialists:packet.specialists,holds,reconciliation:packet.reconciliation,decision:packet.decision,sourceAuthenticated:false,transactionAuthorized:false,
  productionAuthorized:false,externalProviderCallAuthorized:false,finalValue:null,
  assetKind:x.kind,use:x.use,
  sources:{property:x.source,date:x.sourceDate,terms:x.termsSource,scenario:x.scenarioSource??null,
   price:citation('price'),value:citation('value'),cost:citation('cost')},
  market:{evidenceActions:require('./evidence-actions').actionsFor(x,market,packet,screen),range:market.range,audit:market.audit,price:market.price,priceKind:market.price===null?null:x.market.price.kind,
   value:market.value,cost:market.cost,issues:market.issues,
   supportedSales:screen.supported,datedIndication:screen.datedIndication,sensitivity:market.sensitivity},
  holding:{
   ledger:ledger(study.project,study.equity,record.years*12,record.discount,record.equityDiscount),
   annualCoverage:study.annual.map(({year,noi,service,afterReserve})=>({
    year,noi,service,reserve:money(record.reserve),afterReserve})),
   rentableArea:record.area,acquisitionPrice:record.price,detailedCost:study.bridge.detailed,
   projectDiscountPct:record.discount,equityDiscountPct:record.equityDiscount,
   annualIrr:study.projectReturn.annualIrr,equityAnnualIrr:study.equityReturn.annualIrr,
   projectNpv:study.projectReturn.npv,equityNpv:study.equityReturn.npv,
   partnerCapital:partnership.capital,netExit:study.net,exitDebt:study.balance,
   loan:study.loan,minimumCoverageAfterReserve:ratios.length?Math.min(...ratios):null,
   exitAfterDebt:study.exitAfterDebt,firstYearNoi:study.annual[0].noi,
   capitalized:asset.value,observed:asset.observed,leasesReconciled:asset.complete,
   fundingDifference:partnership.fundingDifference,distributionBasis:partnership.cashBasis,
   availableForPartners:partnership.available},
  contribution,acquisitionArea:x.area??null,scenarioDiscountPct:x.discount??null,cases};
 // Bind the full set of scenario inputs without exporting raw sale rows.
 file.market.confidence=screen.quality;
 const indicator=x.market?.indicator;
 if(screen.quality.rent==='STALE')throw Error('INDICATOR_SCOPE');
 file.market.indicator=indicator?{
  segment:indicator.segment,source:indicator.source,row:indicator.row,observed:indicator.observed,
  period:indicator.period,status:indicator.status,coverage:indicator.coverage
 }:null;
 file.inputFingerprint=inputsDigest([x,plans]);
 file.liquidityReview=require('./liquidity-review').liquidityReview(file.holding);
 file.journey=require('./property-journey').journey(file);
 file.integration=auditDecision(file);
 file.decisionFingerprint=digest(file);
 return file;
}
module.exports={decisionFile};
