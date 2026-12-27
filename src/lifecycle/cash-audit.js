'use strict';
// Cross-check ledger arithmetic against independently aggregated flows.
// A balanced ledger provides no evidence of source authenticity.
function cashAudit(x,s,p){
 const issues=new Set();
 const cents=v=>Math.round(v*100);
 const close=(a,b)=>Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<.01;
 const end=12*x.years;
 const cash=(kind,m)=>s[kind][m];
 const equal=(a,b,k)=>{if(!Number.isSafeInteger(a)||!Number.isSafeInteger(b)||a!==b)issues.add(k);};
 equal(cents(s.project[0]),-[x.price,x.works,x.purchaseFees,x.other].reduce((sum,n)=>sum+cents(n),0),'COST');
 equal(cents(s.equity[0]),cents(s.project[0])+cents(s.loan),'LOAN');
 for(let y=0;y<x.years;y++){
  let operating=0,debt=0;
  for(let m=y*12+1;m<=(y+1)*12;m++){
   const service=cents(s.scheduledService[m-1]);
   debt+=service;
   operating+=cents(cash('project',m))-(m===end?cents(s.net):0);
   equal(cents(cash('equity',m)),cents(cash('project',m))-service-(m===end?cents(s.balance):0),'SERVICE');
  }
  equal(operating,cents(s.annual[y].noi)-cents(x.reserve),'NOI');
  equal(debt,cents(s.annual[y].service),'SERVICE');
 }
 for(const [name,rate] of [['project',x.discount],['equity',x.equityDiscount]]){
  const series=s[name];
  if(series.slice(end+1).some(v=>v!==0))issues.add('HORIZON');
  const value=series.slice(0,end+1).reduce((pv,n,m)=>pv+n/(1+rate/100)**(m/12),0);
  if(!close(value,s[name+'Return'].npv))issues.add('NPV');
 }
 if(p.cashBasis==='exit')equal(cents(p.cash),Math.max(0,cents(s.net)-cents(s.balance)),'EXIT');
 equal(cents(p.cash)+cents(p.shortfall),cents(x.claims)+cents(x.retained)+cents(p.ownerPaid)+cents(p.developerPaid),'WATERFALL');
 equal(cents(p.ownerProfit)+cents(p.developerProfit),cents(p.profit),'PROFIT');
 return {months:end,issues:[...issues],balanced:!issues.size,independentlyVerified:false};
}
module.exports={cashAudit};
