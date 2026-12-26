'use strict';
// Explicit, non-destructive review of the historical acquisition-cost fields.
// Produces a proposed canonical record, not authorization, automatic import,
// legal tax determination, or proof that a cited document is authentic.
const {strictCalendarDateMs}=require('../validation/strict-calendar-instant');
const {assertPlainJson}=require('../validation/plain-json-boundary');
const {validateEngineInputs}=require('../validation/numeric-safety');
const {validateSavedDealRecord}=require('../validation/saved-deal-schema');
const {recordInputProvenance}=require('../app/input-provenance');
const {sha256Hex}=require('../crypto/sha256');
const {toMoney}=require('../engines/financial/precision');
const FIELDS=Object.freeze([
 'rettRate','rettAmount','rettStatutoryLiableParty','rettEconomicBearer','rettBuyerShare','rettIncludedInAcquisitionBasis',
 'brokerageRate','brokerageAmount','brokeragePayer','brokerageBuyerShare','brokerageIncludedInAcquisitionBasis',
]);
const fail=code=>{throw Object.assign(new Error(code),{code});};
const own=(o,k)=>Object.hasOwn(o,k);
const rate=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<=1;
const money=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<=Number.MAX_SAFE_INTEGER;
const validDate=d=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(strictCalendarDateMs(d))&&new Date(d).toISOString().slice(0,10)===d;
const hash=o=>sha256Hex(JSON.stringify(o));
function allocation(inputs,price,{prefix,payerKey,rateField},evidence,asOf){
 const payer=inputs[payerKey],shareKey=prefix+'BuyerShare',includeKey=prefix+'IncludedInAcquisitionBasis';
 const r=inputs[prefix+'Rate'],a=inputs[prefix+'Amount'];
 if((r==null&&a==null)||(r!=null&&!rate(r))||(a!=null&&!money(a)))fail('INCIDENCE_AMOUNT_OR_RATE_REQUIRED');
 const gross=a??price*r;
 if(!money(gross)||gross>price)fail('INCIDENCE_AMOUNT_UNSUPPORTED');
 if(r!=null&&a!=null&&Math.abs(a-price*r)>.01)fail('INCIDENCE_RATE_AMOUNT_CONFLICT');
 let share;
 if(payer==='BUYER')share=1;
 else if(['SELLER','CONTRACTUAL_OTHER','OTHER'].includes(payer))share=0;
 else if(payer==='SHARED'&&rate(inputs[shareKey]))share=inputs[shareKey];
 else fail('INCIDENCE_BEARER_UNRESOLVED');
 if(payer!=='SHARED'&&inputs[shareKey]!=null&&inputs[shareKey]!==share)fail('INCIDENCE_SHARE_CONFLICT');
 if(own(inputs,includeKey)&&typeof inputs[includeKey]!=='boolean')fail('INCIDENCE_INCLUSION_INVALID');
 const buyerAmount=gross*share;
 // A nonzero buyer obligation excluded from basis may belong to a different
 // cashflow or already be included in price; canonical rates cannot infer it.
 if(inputs[includeKey]===false&&buyerAmount!==0)fail('INCIDENCE_EXCLUDED_BUYER_COST_UNRESOLVED');
 if(!evidence||!validDate(evidence.sourceDate)||evidence.sourceDate>asOf)fail('INCIDENCE_EVIDENCE_DATE_INVALID');
 if(typeof evidence.documentDigestSha256!=='string'||!/^[a-f0-9]{64}$/.test(evidence.documentDigestSha256)||!['sourceReference','location','reviewerRef'].every(k=>typeof evidence[k]==='string'&&evidence[k].trim()))fail('INCIDENCE_EVIDENCE_REQUIRED');
 // A monetary-only obligation has no documented proportional pricing rule.
 // Turning it into a percentage changes the cost in sensitivity and
 // maximum-purchase-price calculations. Zero buyer liability is representable.
 if(r==null&&buyerAmount!==0)fail('INCIDENCE_FIXED_BUYER_COST_REQUIRES_REVIEW');
 const buyerRate=r==null?0:r*share;
 if(!rate(buyerRate))fail('INCIDENCE_RATE_UNSUPPORTED');
 return {field:rateField,grossAmount:gross,economicBearer:payer,buyerShare:share,buyerAmount,buyerRate,
  sourceReference:evidence.sourceReference,sourceDate:evidence.sourceDate,documentDigestSha256:evidence.documentDigestSha256,
  previousCanonicalRate:inputs[rateField]??null,sourceVerifiedIndependently:false};
}
function prepareAcquisitionIncidenceReview({record,evidenceByCost,asOf,recordedAt}={}){
 assertPlainJson({record,evidenceByCost,asOf,recordedAt});
 // The review panel derives its reporting day in UTC. Compare instants
 // so an offset cannot put a review before the beginning of that day.
 const time=strictCalendarDateMs(recordedAt);
 if(!validDate(asOf)||!Number.isFinite(time)||time<strictCalendarDateMs(asOf))fail('INCIDENCE_REVIEW_DATE_INVALID');
 validateSavedDealRecord(record);
 const inputs=record.inputs;
 if(!FIELDS.some(k=>own(inputs,k)))fail('INCIDENCE_LEGACY_FIELDS_ABSENT');
 const building=record.mode==='building';
 const price=building?inputs.buildingPrice:inputs.landLength*inputs.landWidth*inputs.landPricePerSqm;
 if(!money(price)||price<=0||(!building&&![inputs.landLength,inputs.landWidth,inputs.landPricePerSqm].every(v=>typeof v==='number'&&Number.isFinite(v)&&v>0)))fail('INCIDENCE_PRICE_INVALID');
 // The retired adapter preferred an explicit landMarketValue, while the
 // current land engine prices the parcel from dimensions and unit price.
 // A review must not silently change the basis of tax or brokerage.
 if(!building&&own(inputs,'landMarketValue')){
  const declared=inputs.landMarketValue;
  if(!money(declared)||declared<=0||toMoney(declared)!==toMoney(price))
   fail('INCIDENCE_LAND_BASIS_CONFLICT');
 }
 const definitions=[
  {prefix:'rett',payerKey:'rettEconomicBearer',rateField:building?'transferFeeRate':'landTransferFeeRate'},
  {prefix:'brokerage',payerKey:'brokeragePayer',rateField:building?'commissionRate':'landCommissionRate'},
 ];
 const proposals=[];
 for(const def of definitions){
  const relevant=FIELDS.filter(k=>k.startsWith(def.prefix));
  if(relevant.some(k=>own(inputs,k)))proposals.push(allocation(inputs,price,def,evidenceByCost[def.prefix],asOf));
 }
 // The legacy building engine otherwise reuses acquisition transfer rate
 // at exit. Migration must not change exit economics as a side effect.
 if(building&&proposals.some(p=>p.field==='transferFeeRate')&&!rate(inputs.exitTransferFeeRate))fail('INCIDENCE_EXPLICIT_EXIT_RATE_REQUIRED');
 const next=JSON.parse(JSON.stringify(record));
 const originalInputsSha256=hash(inputs);
 for(const field of FIELDS)delete next.inputs[field];
 for(const proposal of proposals){
  next.inputs[proposal.field]=proposal.buyerRate;
  const evidence=evidenceByCost[proposal.field===definitions[0].rateField?'rett':'brokerage'];
  next.inputProvenance=recordInputProvenance({mode:record.mode,inputs:next.inputs,current:next.inputProvenance??null,field:proposal.field,
   unit:'DECIMAL_RATE',sourceKind:'DOCUMENT_REFERENCE',sourceReference:evidence.sourceReference,sourceDate:evidence.sourceDate,
   location:evidence.location,reviewerRef:evidence.reviewerRef,documentDigestSha256:evidence.documentDigestSha256,recordedAt});
 }
 validateEngineInputs(next.inputs);
 validateSavedDealRecord(next);
 return {status:'REVIEW_REQUIRED',originalInputsSha256,proposedInputsSha256:hash(next.inputs),proposedRecord:next,
  allocations:proposals,statutoryLiabilityClaim:inputs.rettStatutoryLiableParty??null,
  sourceVerifiedIndependently:false,legalAuthorityVerified:false,automaticallyPersisted:false,
  financialDecisionAuthorized:false,transactionAuthorized:false};
}
module.exports={prepareAcquisitionIncidenceReview};
