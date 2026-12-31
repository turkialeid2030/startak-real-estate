'use strict';
const {money}=require('../engines/financial/precision');
const {ref,key}=require('./study-scope');
const {marketReview}=require('./price-value-cost');
const {compare}=require('./academy');

// A second calculation discounts the delivered cash ledger directly and
// reconciles its undiscounted total against the operating assumptions.
function reconcile(x,p,r){
 const factor={lease:1,pallet:12,unit:12,room:365,litre:12,sale:0}[p.method];
 const gross=factor?money(p.capacity*p.rate*factor*p.occupancy/100):0;
 const outlay=money(x.area*r.price)+money(p.works)+money(p.reserve);
 if(r.cash.length!==p.months+1||Math.abs(r.cash[0]+outlay)>.005||gross!==r.revenue)return false;
 const npv=r.cash.reduce((a,v,i)=>a+v/(1+x.discount/100)**(i/12),0);
 // Annual cents are allocated to the earliest months of each cycle.
 function accrued(v,n){
  const cents=Math.round(v*100);
  return (Math.floor(n/12)*cents+(n%12)*Math.floor(cents/12)+Math.min(n%12,cents%12))/100;
 }
 for(let m=1;m<=p.months;m++){
  const n=m-p.delay;
  const net=(n>0?accrued(gross,n)-accrued(gross,n-1):0)
   -accrued(p.expenses,m)+accrued(p.expenses,m-1)+(m===p.months?money(p.exit):0);
  if(Math.abs(net-r.cash[m])>=.005)return false;
 }
 const total=money(p.exit)-outlay+accrued(gross,p.months-p.delay)-accrued(p.expenses,p.months);
 return Math.abs(total-r.cash.reduce((a,v)=>a+v,0))<.005&&Math.abs(npv-r.npv)<.005;
}
function screenUses(x,plans){
 const rows=compare(x,plans);
 const evidence=marketReview(x);
 const {supported,datedIndication}=evidence;
 const quality=require('../reporting/indicator-quality').confidence(x,evidence);
 const salesHold=(evidence.checks.length>0||evidence.issues.includes('size'))&&datedIndication===null;
 const siteHold=['access','services','zoning'].some(k=>x.market?.[k+'State']==='restricted');
 const cases=[x.first,x.second].map((price,j)=>{
  const alternatives=rows.map((row,i)=>{
   const p=plans[i],r=row.results[j],holds=[];
   if(!ref(p.name)&&!p.method)return null;
   if(quality.leaseHold&&['lease','unit'].includes(p.method))holds.push('incomeQuality');
   if(salesHold)holds.push('salesHold');
   if(siteHold)holds.push('siteHold');
   if(!ref(p.legalRef)||!ref(p.physicalRef)||key(p.legalRef)===key(p.physicalRef))holds.push('documents');
   if(!r||r.issues.length)holds.push('inputs');
   else{
    if(evidence.audit.issues.some(k=>k.startsWith('table')))holds.push('cross');
    if(evidence.audit.issues.length||evidence.issues.includes('same')||
     (x.market?.value&&evidence.value===null))holds.push('valuation');
    if(r.decision.risk.issues.some(k=>['renewMissing','renewAssumed'].includes(k)))holds.push('renewal');
    if(r.decision.ceiling?.holds.length)holds.push('rangeHold');
    if(!reconcile(x,p,r))holds.push('ledger');
    if(r.npv<0)holds.push('negative');
    if(r.annualIrr===null)holds.push('irr');
   }
   return {index:i,months:p.months,holds,npv:holds.length?null:money(r.npv)};
  }).filter(Boolean);
  const feasible=alternatives.filter(a=>!a.holds.length);
  const sameHorizon=new Set(feasible.map(a=>a.months)).size===1;
  const comparable=feasible.length>=2&&sameHorizon;
  const best=comparable?Math.max(...feasible.map(a=>a.npv)):null;
  return {price,alternatives,comparable,sameHorizon,leaders:comparable?
   feasible.filter(a=>a.npv===best).map(a=>a.index):[],best};
 });
 return {quality,rows,cases,supported,datedIndication,transactionAuthorized:false,finalValue:null,sourceAuthenticated:false};
}
module.exports={screenUses,reconcile};
