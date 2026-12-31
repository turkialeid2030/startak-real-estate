'use strict';
const {key}=require('./study-scope');
const {check,number,amount,rate}=require('./investment');
const {money,moneyAdd:add}=require('../engines/financial/precision');
const {strictCalendarDateMs:date}=require('../validation/strict-calendar-instant');
// Compare the plan only with months actually reported inside the holding
// period. Scheduled instalments are not evidence of payments or exit proceeds.
function reconcileMonths(months){
 const observed=months.filter(m=>m.actual!==null&&m.inHorizon);
 if(!observed.length)return null;
 const sum=k=>add(...observed.map(m=>m[k]));
 const net=sum('net'),service=sum('scheduledService');
 const bridge=add(sum('actual'),-sum('unpaid'),sum('arrears'),sum('advance'),-sum('capex'));
 check(bridge===net,'CASH_BRIDGE');
 return {count:observed.length,plan:sum('plan'),accrued:sum('actual'),variance:sum('variance'),
  unpaid:sum('unpaid'),arrears:sum('arrears'),advance:sum('advance'),capex:sum('capex'),
  currentAfterService:sum('currentAfterService'),
  currentShortfallMonths:observed.filter(m=>m.currentAfterService<0).map(m=>m.month),
  net,service,afterService:add(net,-service),shortfallMonths:observed.filter(m=>m.afterService<0).map(m=>m.month)};
}
function assets(x,study){
 const area=number(x.area,.01),cap=rate(x.cap),targetCap=rate(x.targetCap);
 check(cap&&targetCap,'CAP');
 const current=study.annual[0].noi,target=amount(x.targetNoi);
 const value=current>0?money(current/cap):null;
 const goal=target>0?money(target/targetCap):null;
 const uplift=money((target-current)/cap);
 const cost=add(amount(x.improvement),amount(x.downtime)),delta=amount(x.increment);
 const occupied=rate(x.occupancy),goalOccupancy=rate(x.targetOccupancy);
 const occupancyOnly=occupied?money(study.base.egiSar*goalOccupancy/occupied-x.expenses):null;
 check(Array.isArray(x.months)&&x.months.length===24,'PLAN');
 let actualCount=0;
 const months=x.months.map((m,i)=>{
  const values=[m.due,m.receipts,m.arrearsCollected,m.advance,m.expenses,m.capex,m.occupied,m.collected];
  const empty=values.every(v=>v===null);
  check(empty||values.every(Number.isFinite),'PARTIAL_MONTH');
  const plan=money(number(m.plan,-1e12));
  if(empty)return {month:i+1,plan,actual:null};
  actualCount++;
  const applied=add(amount(m.receipts),-amount(m.arrearsCollected),-amount(m.advance));
  const due=amount(m.due);
  check(applied>=0&&applied<=due,'CASH_ALLOCATION');
  const actual=add(due,-amount(m.expenses));
  const capex=amount(m.capex),net=add(m.receipts,-m.expenses,-capex);
  const scheduledService=study.scheduledService[i]??null;
  return {month:i+1,plan,actual,variance:add(actual,-plan),unpaid:add(due,-applied),net,
    arrears:amount(m.arrearsCollected),advance:amount(m.advance),capex,scheduledService,
    // Current rent collected only, excluding arrears, advances and one-off capex.
    currentAfterService:scheduledService===null?null:add(applied,-m.expenses,-scheduledService),
    inHorizon:scheduledService!==null,afterService:scheduledService===null?null:add(net,-scheduledService),
    occupancy:rate(m.occupied),collection:rate(m.collected),collectionMismatch:due?Math.abs(applied/due-rate(m.collected))>.0001:m.collected!==0};
 });
 check(Array.isArray(x.leases)&&x.leases.length<=500,'LEASES');
 const tenants=new Map(),ids=new Set();
 let rented=0,total=0,rentTime=0,areaTime=0;
 // Clamp a leap-day anniversary to the last day of February.
 const saleYear=Number(x.asOf.slice(0,4))+x.years;
 const saleDay=Math.min(Number(x.asOf.slice(8)),new Date(Date.UTC(saleYear,Number(x.asOf.slice(5,7)),0)).getUTCDate());
 const sale=Date.UTC(saleYear,Number(x.asOf.slice(5,7))-1,saleDay);
 const leases=x.leases.map(l=>{
  check(typeof l.id==='string'&&key(l.id)&&!ids.has(key(l.id))&&typeof l.tenant==='string'&&key(l.tenant),'LEASE_ID');
  ids.add(key(l.id));
  const days=(date(l.end)-date(x.asOf))/86400000;
  check(l.end.length===10&&Number.isInteger(days)&&days>0,'EXPIRED');
  const rent=amount(l.rent),size=number(l.area,.01);
  total=add(total,rent);rented+=size;rentTime+=days*rent;areaTime+=days*size;
  tenants.set(key(l.tenant),add(tenants.get(key(l.tenant))||0,rent));
  return {id:l.id,days,renewalReview:days<=180,expiresBeforeSale:date(l.end)<sale,expiresOnSale:date(l.end)===sale,marketGap:add(amount(l.marketRent),-rent)};
 });
 check(rented<=area+1e-6,'LEASE_AREA');
 const complete=leases.length>0&&Math.abs(rented-area*occupied)<.01&&
   Math.abs(total-(study.base.gpiSar-study.base.vacancyLossSar))<.01;
 return {observed:reconcileMonths(months),months,actualCount,leases,complete,wale:total?rentTime/total/365.2425:null,walt:rented?areaTime/rented/365.2425:null,
  concentration:total?Math.max(...tenants.values())/total:null,value,goal,occupancyOnly,
  gap:occupancyOnly===null?null:add(target,-occupancyOnly),uplift,
  repricing:value&&goal?add(goal,-value,-uplift):null,incrementalYield:cost?delta/cost:null,
  payback:delta&&cost?cost/delta:null,netCreation:add(money(delta/targetCap),-cost)};
}
module.exports={assets};
