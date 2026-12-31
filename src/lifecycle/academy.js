'use strict';
const {marketReview,decision}=require('./price-value-cost');
const {routes,key,ref,scope}=require('./study-scope');
const {reviewMonthlySeries}=require('../engines/financial/finance-v2-review');
const {directCapitalizationValue}=require('../engines/financial/financial-integrity');
const {monthlyAmortizationSchedule}=require('../engines/financial/monthly-debt');
const {partner}=require('./partnership');
const {money,moneyAdd:add,moneyMulRate,allocateMoney}=require('../engines/financial/precision');

const valid=(v,min=0,max=1e10)=>Number.isFinite(v)&&v>=min&&v<=max;
const boundary={transactionAuthorized:false,finalValue:null,sourceAuthenticated:false};
// A stable authorized property reference is required. Retain every row on
// collision for reconciliation, including the separately supplied property.
function roster(rows){
 const seen=new Map();
 for(const x of rows){
  const k=key(x.propertyRef);
  seen.set(k,(seen.get(k)||0)+1);
 }
 return rows.map(x=>{
  const issues=scope(x);
  if(ref(x.propertyRef)&&seen.get(key(x.propertyRef))>1)issues.push('duplicate');
  return {...boundary,issues,methods:issues.length?[]:routes[x.kind]};
 });
}
function missing(x,p){
 const a=scope(x);
 if(!ref(p.name))a.push('name');
 if(p.conflict===true)a.push('conflict');
 if(!ref(p.basis))a.push('basis');
 if(!Object.hasOwn(routes,x.kind)||!routes[x.kind].includes(p.method))a.push('method');
 if(!valid(p.months,1,120)||!Number.isInteger(p.months))a.push('months');
 for(const k of ['works','reserve','exit','expenses'])if(!valid(p[k]))a.push(k);
 if(!valid(p.delay,0,120)||!Number.isInteger(p.delay)||p.delay>p.months)a.push('delay');
 if(p.method!=='sale'&&!a.includes('method')){
  if(!valid(p.capacity,0.01)||(['room','unit','pallet'].includes(p.method)&&!Number.isInteger(p.capacity)))a.push('capacity');
  if(!valid(p.rate,0.01))a.push('rate');
  if(!valid(p.occupancy,0,100))a.push('occupancy');
 }
 if(!valid(x.area,0.01))a.push('area');
 if(!valid(x.discount,0,100))a.push('discount');
 if(!ref(x.scenarioSource))a.push('scenarioSource');
 return a;
}
// Unlevered sensitivity only. Rate is annual per rentable m², monthly per
// pallet/unit, nightly per room, or contribution per litre of monthly volume.
// Exit is net of disposal costs. No terminal rent capitalization is added.
function scenario(x,p,price){
 const issues=missing(x,p);
 if(!valid(price,0.01))issues.push('price');
 if(issues.length)return {...boundary,issues};
 try{
  const factors={lease:1,pallet:12,room:365,litre:12,unit:12};
  const revenue=p.method==='sale'?0:money(p.capacity*p.rate*factors[p.method]*p.occupancy/100);
  const initial=money(x.area*price),cost=add(p.works,p.reserve);
  if(!valid(revenue,0,1e12)||!valid(initial,0.01,1e12))throw Error();
  const cash=Array(121).fill(0),income=allocateMoney(revenue,12),expenses=allocateMoney(p.expenses,12);
  cash[0]=-add(initial,cost);
  for(let m=1;m<=p.months;m++)cash[m]=add(m>p.delay?income[(m-p.delay-1)%12]:0,-expenses[(m-1)%12]);
  cash[p.months]=add(cash[p.months],p.exit);
  const {npv,annualIrr,reliability}=reviewMonthlySeries(cash,x.discount/100);
  // The purchase price only enters at month zero. Round DOWN to a feasible halala.
  const budget=npv+initial;
  let target=budget>=0?Math.floor(budget/x.area*100)/100:null;
  if(target!==null&&money(target*x.area)>budget+1e-7)target=money(target-0.01);
  return {...boundary,issues:[],price,revenue,initial,cost,cash:cash.slice(0,p.months+1),npv,
   annualIrr,reliability,target,negotiation:valid(x.limit,0.01)?x.limit:null};
 }catch{return {...boundary,issues:['range']};}
}
function compare(x,plans){
 const market=marketReview(x);
 const names=plans.map(p=>key(p.name));
 return plans.map((p,i)=>{
  const issues=missing(x,p);
  if(ref(p.name)&&names.indexOf(names[i])!==names.lastIndexOf(names[i]))issues.push('duplicate');
  if(issues.length)return {...boundary,issues,results:[]};
  return {...boundary,issues,results:[x.first,x.second].map(price=>{
   const r=scenario(x,p,price);
   return r.issues.length?r:{...r,decision:decision(x,p,r,market)};
  })};
 });
}
// One variable at a time. The scenario packet remains independent of observed ledgers.
function sensitivity(x,p,price){
 const changes=[['reserve',0],['works',money(p.works*1.1)],['expenses',money(p.expenses*1.1)],['exit',money(p.exit*.9)]];
 if(p.method!=='sale')changes.push(['occupancy',Math.max(0,p.occupancy-10)]);
 return changes.map(([field,value])=>({field,value,result:scenario(x,{...p,[field]:value},price)}));
}
// Optional explicit linkage. Each calculation fails independently. No inferred debt terms.
function linkedReview(x,p,price,record){
 const out={...boundary,capitalized:null,debt:null,distribution:null};
 if(record.propertyRef!==x.propertyRef||record.asOf!==x.asOf||!ref(x.termsSource))return out;
 const r=scenario(x,p,price);
 if(r.issues.length)return out;
 const noi=add(r.revenue,-p.expenses);
 if(['lease','unit'].includes(p.method)&&noi>0&&valid(record.exitCap,0.01,100))
  out.capitalized=money(directCapitalizationValue(noi,record.exitCap/100));
 if(!valid(record.leverage,0,100)||!['cost','price'].includes(record.loanBasis))return out;
 try{
  const loan=moneyMulRate(record.loanBasis==='price'?r.initial:-r.cash[0],record.leverage/100);
  if(loan>=-r.cash[0])return out;
  if(loan&&(!valid(record.interest,0,100)||!Number.isInteger(record.tenor)||!valid(record.tenor,1,50)))return out;
  const payments=loan?monthlyAmortizationSchedule(loan,record.interest/100,record.tenor).schedule:[];
  const balance=payments[p.months-1]?.balance??0;
  const equity=r.cash.map((v,i)=>i?add(v,-(payments[i-1]?.totalPayment??0),i===p.months?-balance:0):add(v,loan));
  const result=reviewMonthlySeries(equity.concat(Array(121-equity.length).fill(0)),x.discount/100);
  out.debt={loan,balance,equity,npv:result.npv,annualIrr:result.annualIrr};
  if(record.cashBasis==='exit'&&p.months%12===0&&p.exit>=balance){
   const distribution=partner(record,{annual:Array(p.months/12),equity,exitAfterDebt:add(p.exit,-balance)});
   if(!distribution.fundingDifference&&!distribution.shortfall&&!distribution.missing.length)
    out.distribution={owner:distribution.ownerPaid,developer:distribution.developerPaid};
  }
 }catch{ /* Incomplete linked terms never invalidate unlevered scenarios. */ }
 return out;
}
module.exports={linkedReview,sensitivity,scope,roster,scenario,compare,routes};
