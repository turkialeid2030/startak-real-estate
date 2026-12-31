'use strict';
const {money,allocateMoney}=require('../engines/financial/precision');
const {ref,key}=require('./study-scope');
const {auditReport}=require('./report-audit');

const valid=(v,max)=>Number.isFinite(v)&&v>0&&v<=max;
const {crossReview}=require('./report-tables');
function readings(item,base){
 if(!item)return {issues:[]};
 const issues=[];
 const amountOk=v=>valid(v,1e12)&&v>=.01&&Math.abs(money(v)-v)<1e-6;
 const distinct=ref(item.source)&&ref(item.checkRef)&&key(item.source)!==key(item.checkRef);
 if(!distinct||!amountOk(item.amount)||!amountOk(item.readback))issues.push('reading');
 else if(money(item.amount)!==money(item.readback))issues.push('amountConflict');
 const rates={};
 for(const field of ['discount','cap']){
  const a=item[field],b=item[field+'Check'];
  if(!item.dcf&&a==null&&b==null)continue;
  if(!valid(a,100)||!valid(b,100))issues.push('rateMissing');
  else{
   rates[field]={table:a,summary:b,deltaBps:Math.round((a-b)*1e6)/1e4};
   if(a!==b)issues.push(field+'Conflict');
  }
 }
 return {...auditReport(item,issues),cross:crossReview(item,base,issues),issues:[...new Set(issues)],rates,checkRef:distinct?item.checkRef:null,
  readback:amountOk(item.readback)?item.readback:null,authenticated:false};
}

// Stress the same monthly ledger. Keep expenses, occupancy, delay and disposal
// proceeds unchanged when isolating the effect of a replacement rent.
function stress(x,p,r,roundPV=money){
 const pv=m=>1/(1+x.discount/100)**(m/12);
 const exitPV=money(p.exit)*pv(p.months);
 const noExit=r.npv-exitPV;
 const inflows=r.npv+r.initial+r.cost;
 const result={exitPV:money(exitPV),exitShare:inflows>0?100*exitPV/inflows:null,
  noExit:money(noExit),lowerExit:roundPV(r.npv-.1*exitPV),issues:[]};
 if(p.exit>0&&r.npv>=0&&result.lowerExit<0)result.issues.push('exitRisk');
 if(!['lease','unit'].includes(p.method))return result;
 if(!Number.isInteger(p.remaining)||p.remaining<0||p.remaining>1200){
  result.issues.push('termMissing');
  return result;
 }
 result.remaining=p.remaining;
 if(p.remaining>=p.months)return result;
 if(!valid(p.renewRate,1e10)){
  result.issues.push('renewMissing');
  return result;
 }
 const annual=p.capacity*p.renewRate*(p.method==='unit'?12:1)*p.occupancy/100;
 if(!valid(annual,1e12)&&annual!==0){
  result.issues.push('renewMissing');
  return result;
 }
 const current=allocateMoney(r.revenue,12),next=allocateMoney(money(annual),12);
 let delta=0;
 for(let m=Math.max(p.delay,p.remaining)+1;m<=p.months;m++){
  const i=(m-p.delay-1)%12;
  delta+=(next[i]-current[i])*pv(m);
 }
 result.renewRate=p.renewRate;
 result.renewal=money(r.npv+delta);
 result.combined=roundPV(r.npv+delta-.1*exitPV);
 if(!ref(p.renewRef))result.issues.push('renewAssumed');
 else result.renewRef=p.renewRef;
 if(r.npv>=0&&result.combined<0)result.issues.push('combinedRisk');
 return result;
}
module.exports={readings,stress};
