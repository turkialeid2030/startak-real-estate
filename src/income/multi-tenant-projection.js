'use strict';
const {xnpv,solveDatedXirr}=require('../valuation-intelligence/dated-returns');
const {divScaled}=require('../engines/financial/precision');
const {operatingIncome}=require('../engines/valuation/income-arithmetic');
const {accrued,reviewTerms}=require('./lease-terms');
const DAY=86400000,iso=t=>new Date(t).toISOString().slice(0,10);
const check=ok=>{if(!ok)throw Error('INPUT');};
function safe(v){check(Number.isSafeInteger(v)&&Math.abs(v)<=1e14);return v;}
function nonnegative(v){check(v>=0);return safe(v);}
function ratio(v,positive=false){check(Number.isInteger(v)&&v>=(positive?1:0)&&v<=10000);return v;}
function mul(v,bps){return safe(Number(divScaled(BigInt(v),10000n,BigInt(bps))));}
function cap(noi,bps){return safe(Number(divScaled(BigInt(noi),BigInt(bps),10000n)));}
function fields(o,names){
 check(o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).every(k=>names.includes(k)));
}
function ref(s){check(typeof s==='string'&&!!s.trim()&&s.length<=500);}
function anniversary(when,i){
 const d=new Date(when),y=d.getUTCFullYear()+i,m=d.getUTCMonth();
 check(y<10000);
 return Date.UTC(y,m,Math.min(d.getUTCDate(),new Date(Date.UTC(y,m+1,0)).getUTCDate()));
}
// Vacancy applies only to unlet potential. Credit loss applies to remaining
// billable rent once. Current contracts cease at expiry, even with options.
function economics(contract,unlet,p,shock=0){
 const vacancy=mul(unlet,Math.min(10000,p.vacancyBps+shock));
 const billed=safe(contract+unlet-vacancy);
 const credit=mul(billed,p.collectionLossBps);
 const income=operatingIncome(billed-credit,p.operatingMinor,p.reserveMinor);
 return {contract,unlet,vacancy,credit,operating:p.operatingMinor,reserve:p.reserveMinor,noi:safe(income.after)};
}
function checkedEconomics(p){
 ref(p.sourceRef);ratio(p.vacancyBps);ratio(p.collectionLossBps);
 nonnegative(p.operatingMinor);nonnegative(p.reserveMinor);
}
function listed(p){
 fields(p,['potentialMinor','vacancyBps','collectionLossBps','operatingMinor','reserveMinor','sourceRef']);
 checkedEconomics(p);nonnegative(p.potentialMinor);
}
function forecastYear(rows,terms,cutoff,emptyUnits,largest,y,i){
 fields(y,['marketRentPerSqmMinor','vacancyBps','collectionLossBps','operatingMinor','reserveMinor','capexMinor','sourceRef']);
 checkedEconomics(y);nonnegative(y.marketRentPerSqmMinor);nonnegative(y.capexMinor);
 const start=anniversary(cutoff,i)+DAY,end=anniversary(cutoff,i+1)+DAY;
 const potential=units=>safe(Number(divScaled(BigInt(y.marketRentPerSqmMinor),1000000n,BigInt(units))));
 const partial=(units,from)=>from>=end?0:accrued(potential(units),Math.max(start,from),end);
 let contract=0,largestRent=0,unlet=partial(emptyUnits,start);
 const lines=rows.map((r,j)=>{
  const expiry=Date.parse(r.expiry)+DAY;
  let rent=0,segments=[];
  if(expiry>start){
   const review=reviewTerms(r,cutoff,start,Math.min(expiry,end),terms[j]);
   rent=review.amountMinor;segments=review.segments;
   nonnegative(rent);
  }
  const released=partial(Math.round(r.areaSqm*1e6),expiry);
  contract=safe(contract+rent);unlet=safe(unlet+released);
  if(r.tenantId===largest)largestRent=safe(largestRent+rent);
  return {leaseId:r.leaseId,rent,released,segments,expiry:r.expiry,
   marketAnnual:expiry<end?potential(Math.round(r.areaSqm*1e6)):0};
 });
 return {year:i+1,date:iso(end-DAY),sourceRef:y.sourceRef,contract,largestRent,unlet,lines,vacantAnnual:potential(emptyUnits)};
}
function allIn(price,p){return safe(price+mul(price,p.buyCostBps)+p.fixedBuyMinor);}
// Dated forward flows are independent of price. Prove the maximum on the
// halala grid only when the cash flow has a single sign change at acquisition.
function ceiling(present,p){
 if(!Number.isFinite(present)||present<=p.fixedBuyMinor||present>1e14)return null;
 let lo=0,hi=Math.floor(present)+1;
 while(hi-lo>1){
  const mid=Math.floor((lo+hi)/2);
  if(allIn(mid,p)<=present)lo=mid;else hi=mid;
 }
 if(!lo)return null;
 const slack=present-allIn(lo,p),next=present-allIn(lo+1,p);
 check(slack>=0&&next<0);
 return {price:lo,slackMinor:slack,nextMinor:next};
}
function projectProperty(rows,terms,asOfDate,emptyUnits,largest,p){
 fields(p,['asOfDate','marketRef','reviewRef','contractBasis','discountBps','targetBps','capBps',
  'exitBps','saleCostBps','buyCostBps','fixedBuyMinor','offerMinor','vacancyShockBps','exitShockBps',
  'years','stabilized','exit']);
 check(p.asOfDate===asOfDate&&p.contractBasis==='THROUGH_EXPIRY_NO_RENEWAL');
 ref(p.marketRef);ref(p.reviewRef);check(p.marketRef.trim()!==p.reviewRef.trim());
 for(const k of ['targetBps','capBps','exitBps','discountBps','vacancyShockBps','exitShockBps'])ratio(p[k],true);
 ratio(p.saleCostBps);ratio(p.buyCostBps);check(p.saleCostBps<10000&&p.exitBps+p.exitShockBps<=10000);
 nonnegative(p.fixedBuyMinor);nonnegative(p.offerMinor);check(p.offerMinor>0);
 check(Array.isArray(p.years)&&p.years.length>0&&p.years.length<=10);
 listed(p.stabilized);listed(p.exit);
 const cutoff=Date.parse(asOfDate);
 const annual=p.years.map((y,i)=>forecastYear(rows,terms,cutoff,emptyUnits,largest,y,i));
 const initial=allIn(p.offerMinor,p);
 function scenario(code){
  const shock=code==='VACANCY'?p.vacancyShockBps:0;
  const exitRate=p.exitBps+(code==='EXIT'?p.exitShockBps:0);
  const years=annual.map((a,i)=>{
   const y=p.years[i];
   // A one-year tenant default is temporary and does not change exit income.
   const rent=a.contract-(code==='TENANT'&&i===0?a.largestRent:0);
   const e=economics(rent,a.unlet,y,shock);
   return {...e,year:a.year,date:a.date,capex:y.capexMinor,flow:safe(e.noi-y.capexMinor)};
  });
  const stabilized=economics(0,p.stabilized.potentialMinor,p.stabilized,shock);
  const terminal=economics(0,p.exit.potentialMinor,p.exit,shock);
  const direct=stabilized.noi>0?cap(stabilized.noi,p.capBps):null;
  const summary={code,years,stabilized,terminal,direct,exitRate,dcf:null,limit:null,xirr:null,npv:null};
  if(terminal.noi<=0)return summary;
  const grossSale=cap(terminal.noi,exitRate),sale=safe(grossSale-mul(grossSale,p.saleCostBps));
  const future=years.map((y,i)=>({date:y.date,amount:safe(y.flow+(i===years.length-1?sale:0))}));
  const flows=[{date:asOfDate,amount:0},...future];
  const pv=safe(Math.round(xnpv(p.discountBps/10000,flows)));
  const target=xnpv(p.targetBps/10000,flows);
  const ret=solveDatedXirr({cashflows:[{date:asOfDate,amount:-initial/100},...future.map(f=>({...f,amount:f.amount/100}))]});
  return {...summary,grossSale,sale,dcf:pv,npv:safe(Math.round(target-initial)),xirr:ret.xirr,
   limit:future.every(f=>f.amount>=0)?ceiling(target,p):null};
 }
 return {annual,initial,assumptions:p,offer:p.offerMinor,targetBps:p.targetBps,discountBps:p.discountBps,capBps:p.capBps,
  marketRef:p.marketRef,reviewRef:p.reviewRef,vacancyShockBps:p.vacancyShockBps,exitShockBps:p.exitShockBps,
  scenarios:['BASE','TENANT','VACANCY','EXIT'].map(scenario),dayBasis:'ACT/365.2425',
  transactionAuthorized:false,automaticUnderwritingAdoption:false,finalValuationConclusionEstablished:false};
}
module.exports={projectProperty,ceiling,allIn};
