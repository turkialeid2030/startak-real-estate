'use strict';
const {reconcileOperatingIncome}=require('./operating-settlement');
const {matchedAccount,matchedPartition,reviewCollections}=require('../income/multi-tenant-review');
const {roundDiv}=require('../engines/financial/precision');
const {toHalalas}=require('../validation/governed-sar-halala');
const {evaluatePortfolioDecision}=require('../valuation-intelligence/portfolio-decision-cockpit');
const {xnpv,solveDatedXirr}=require('../valuation-intelligence/dated-returns');
const {fee,digits}=require('../income/acquisition-financing');
const {normalized}=require('../income/lease-period-review');
const {terms,allocations}=require('./partner-distributions');
const {statement,reconcile}=require('./shared-statements');
const {landStudy}=require('./portfolio-land');
const {optimizeCapital,MAX_ASSETS}=require('./capital-allocation');
const PROJECTS=['RENOVATE','REHAB','EXPAND','REDEVELOP'];
const {controls,checkIncome}=require('./field-evidence');
const snapshots=new WeakMap();
function check(ok,code='INPUT'){if(!ok)throw Error(code);}
function safe(n){check(Number.isSafeInteger(n)&&Math.abs(n)<=1e14,'RANGE');return n;}
const sum=(xs,f)=>xs.reduce((n,x)=>safe(n+safe(f(x))),0);
function key(s){
 check(typeof s==='string'&&s.length<=160&&s.trim(),'REFERENCE');
 const k=normalized(s).replace(/\s+/g,' ');
 check(!['unknown','null','none','غير محدد','__proto__','constructor','prototype'].includes(k),'REFERENCE');
 return k;
}
function parse(s,code,positive=true){
 const v=digits(s??'');
 check(/^\d{1,11}(\.\d{1,2})?$/.test(v),code);
 const [a,b='']=v.split('.'),n=Number(a+b.padEnd(2,'0'));
 check(!positive||n>0,code);return n;
}
function freeze(x){
 if(x&&typeof x==='object'&&!Object.isFrozen(x)){Object.values(x).forEach(freeze);Object.freeze(x);}
 return x;
}
function validate(items){
 check(items.length>0&&items.length<=MAX_ASSETS,'SIZE');
 const sets=new Map(),first=items[0];
 const unique=(k,v)=>{
  const seen=sets.get(k)??new Set(),id=key(v);
  check(!seen.has(id),k);seen.add(id);sets.set(k,seen);
 };
 for(const a of items){
  check(snapshots.has(a),'SOURCE');
  check(['caseId','asOf','start','basis'].every(k=>a[k]===first[k])&&
   a.dates.length===first.dates.length&&a.dates.every((d,i)=>d===first.dates[i]),'PERIOD');
  for(const k of ['property','title','packet','roll','actualRef'])unique(k,a[k]);
  if(a.debt)unique('loan',a.loan);
  for(const l of a.leases)unique('lease',l.hash);
 }
 return reconcile(items,key);
}
// The only entry point for the in-memory portfolio is a reviewed property.
// Only the optional encrypted archive retains source inputs for revalidation.
function captureAsset(items,out,report,rows,raw){
 try{
  const st=report?.strategies,f=out?.forecast;
  check(out?.cash?.matched&&out.status==='REVIEW'&&f&&report?.identity===out.identity&&report.status==='REVIEW'&&
   st?.status==='REVIEW'&&st.options.some(o=>o.code==='HOLD'),'SOURCE');
  const {caseId,propertyRef,asOfDate,incomeEvidencePacketHashSha256,rentRollHashSha256}=out.identity;
  const index=new Map(rows.map(r=>[r.leaseId,r]));
  const leases=out.lines.filter(l=>l.leaseId).map(l=>{
   const r=index.get(l.leaseId);
   check(r?.leaseEvidenceHashSha256===l.leaseEvidenceHashSha256&&r.tenantId===l.tenantId&&r.propertyRef===propertyRef,'SOURCE');
   return {tenant:key(r.tenantId),rent:safe(toHalalas(r.annualRent)),hash:r.leaseEvidenceHashSha256};
  });
  check(raw.confirmed===true,'CONFIRM');
  const value=parse(raw.value,'VALUE');
  const options=st.options.filter(o=>o.code==='HOLD'||PROJECTS.includes(o.code)).map(o=>({
   code:o.code,ref:o.ref,initial:o.initial,settlement:o.settlement,netSale:o.netSale,
   terminal:o.terminal??f.scenarios.find(s=>s.code==='BASE').terminal.noi,cap:o.capBps??f.assumptions.exitBps,
   years:o.schedule.map(y=>({date:y.date,noi:y.noi,operating:y.operating,reserve:y.reserve,capex:y.capex,payment:y.payment}))
  }));
  const snapshot=freeze({caseId,terms:terms(raw.terms,key,parse),
   statement:statement(raw.shared,raw.shared&&matchedPartition(out),key,parse),account:matchedAccount(out),property:propertyRef,title:key(raw.title),city:key(raw.city),sector:key(raw.sector),
   asOf:asOfDate,start:report.scope.periodStart,basis:key(report.scope.measurementBasisRef),value,valueRef:key(raw.valueRef),
   debt:st.principal,loan:st.current.ref,actualRef:report.actual.ref,actual:report.actual.noi,cash:out.cash.cash,
   overdue:out.cash.overdue,packet:incomeEvidencePacketHashSha256,roll:rentRollHashSha256,leases,
   flags:report.warnings.map(w=>w.code),dates:f.annual.map(y=>y.date),options,
   saleCost:f.assumptions.saleCostBps,sell:st.options.find(o=>o.code==='SELL')?.pv??null,
   excluded:st.held.map(v=>v.code)});
  snapshots.set(snapshot,freeze({...controls(out,report.actual,matchedPartition(out)),
   collectionReports:reports=>reviewCollections(out,reports,snapshot)}));
  validate([...items,snapshot]);
  return {status:'REVIEW',snapshot};
 }catch(e){return {status:'HOLD',field:e.message};}
}
function policy(raw){
 const p={ref:key(raw.ref),capital:parse(raw.capital,'capital',false),floor:parse(raw.floor,'floor',false)};
 check(p.floor<=p.capital,'floor');
 for(const k of ['discount','incomeLoss','costRise','exitRise','asset','city','sector','tenant','dscr']){
  const n=parse(raw[k],k);
  check(n<=10000&&(k!=='dscr'||n>=100),k);p[k]=n;
 }
 return p;
}
function shares(entries){
 const totals=new Map();
 for(const [label,n] of entries)totals.set(label,safe((totals.get(label)??0)+n));
 const total=sum(entries,x=>x[1]);check(total>0,'VALUE');
 return [...totals].map(([name,amount])=>({name,amount,weight:amount/total}))
  .sort((a,b)=>b.amount-a.amount||a.name.localeCompare(b.name));
}
function pv(date,rows,rate){
 return safe(Math.round(xnpv(rate/10000,[{date,amount:0},...rows.map(y=>({date:y.date,amount:y.flow}))])));
}
function project(a,o,p,stress){
 // A common downside applies simultaneously to each asset. Debt is fixed.
 const exitRate=o.cap+(stress?p.exitRise:0);check(exitRate<=10000,'exitRise');
 const terminal=o.terminal-(stress?fee(o.terminal,p.incomeLoss):0);
 const gross=safe(Number(roundDiv(BigInt(terminal)*10000n,BigInt(exitRate))));
 const sale=gross-fee(gross,a.saleCost);
 if(!stress)check(sale===o.netSale,'SOURCE');
 const netSale=safe(sale-o.settlement);
 let carried=0,reserve=0,dscr=null,breach=false;
 const years=o.years.map((y,i)=>{
  const revenue=safe(y.noi+y.operating+y.reserve);check(revenue>=0,'SOURCE');
  const noi=safe(y.noi-(stress?fee(revenue,p.incomeLoss)+fee(y.operating,p.costRise):0));
  if(y.payment){
   dscr=Math.min(dscr??Infinity,noi/y.payment);
   if(BigInt(noi)*100n<BigInt(y.payment)*BigInt(p.dscr))breach=true;
  }
  const cash=safe(noi-y.capex-y.payment);
  carried=safe(carried+cash);
  reserve=Math.max(reserve,-carried);
  const payout=Math.max(0,carried);carried-=payout;
  return {date:y.date,noi,service:y.payment,cash,flow:safe(payout+(i===o.years.length-1?netSale:0))};
 });
 return {years,netSale,reserve,carried,dscr,breach};
}
function measure(a,o,p){
 const base=project(a,o,p,false),stress=project(a,o,p,true);
 const reserve=Math.max(base.reserve,stress.reserve),cost=safe(o.initial+reserve);
 for(const x of [base,stress]){
  const last=x.years.at(-1);
  last.flow=safe(last.flow+reserve+x.carried);
  x.pv=safe(pv(a.asOf,x.years,p.discount)-cost);
 }
 const holds=[];
 if(base.breach||stress.breach)holds.push('DSCR');
 if(base.netSale<0||stress.netSale<0)holds.push('EXIT');
 return {property:a.property,code:o.code,ref:o.ref,upfront:o.initial,reserve,cost,base,stress,holds};
}
function aggregate(items,selection,keyName,p,equity){
 const date=items[0].asOf,cost=sum(selection,m=>m.cost);
 const years=items[0].dates.map((date,i)=>{
  const rows=selection.map(m=>m[keyName].years[i]);
  const noi=sum(rows,y=>y.noi),service=sum(rows,y=>y.service);
  return {date,noi,service,dscr:service?noi/service:null,cash:sum(rows,y=>y.cash),flow:sum(rows,y=>y.flow)};
 });
 const initial=safe(equity+cost);
 const irr=initial>0?solveDatedXirr({cashflows:[{date,amount:-initial/100},...years.map(y=>({date:y.date,amount:y.flow/100}))]}).xirr:null;
 return {years,initial,xirr:irr,npv:safe(pv(date,years,p.discount)-initial)};
}
function reviewPortfolio(items,raw){
 const guards={transactionAuthorized:false,spendingAuthorized:false,sourceVerified:false,valuationUpdated:false};
 try{
  const statements=validate(items);
  if(statements.some(x=>!x.complete))return {...guards,status:'HOLD',field:'INCOMPLETE',statements};
  const land=landStudy(items,raw.land,key);
  const p=policy(raw),assets=[...items].sort((a,b)=>key(a.property).localeCompare(key(b.property)));
  const value=sum(assets,a=>a.value),debt=sum(assets,a=>a.debt),equity=value-debt;
  const weights={asset:shares(assets.map(a=>[a.property,a.value])),city:shares(assets.map(a=>[a.city,a.value])),
   sector:shares(assets.map(a=>[a.sector,a.value])),tenant:shares(assets.flatMap(a=>a.leases.map(l=>[l.tenant,l.rent])))};
  const warnings=Object.keys(weights).filter(k=>weights[k][0].weight>p[k]/10000);
  const groups=assets.map(a=>{
   const list=a.options.map(o=>measure(a,o,p));
   const hold=list.find(m=>m.code==='HOLD');
   for(const m of list){
    m.baseDelta=safe(m.base.pv-hold.base.pv);m.stressDelta=safe(m.stress.pv-hold.stress.pv);
    m.score=Math.min(m.baseDelta,m.stressDelta);
    if(m.code!=='HOLD'&&m.score<=0)m.holds.push('RETURN');
   }
   return list;
  });
  const current=groups.map(g=>g.find(m=>m.code==='HOLD'));
  const cockpit=evaluatePortfolioDecision({assets:assets.map((a,i)=>({id:a.property,city:a.city,assetType:a.sector,
   valueSar:a.value/100,noiSar:current[i].base.years[0].noi/100,annualDebtServiceSar:current[i].base.years[0].service/100})),
   limits:{maxSingleAssetWeight:p.asset/10000,maxCityWeight:p.city/10000,maxAssetTypeWeight:p.sector/10000,minPortfolioDscr:p.dscr/100}});
  const flags=assets.map((a,i)=>({property:a.property,flags:a.flags,excluded:a.excluded,hold:current[i],
   saleDelta:a.sell===null?null:safe(a.sell-current[i].base.pv),debt:a.debt,value:a.value,source:a.valueRef,actualRef:a.actualRef,loan:a.loan}));
  const options=groups.flat().filter(m=>m.code!=='HOLD').sort((a,b)=>b.score-a.score);
  const budget=p.capital-p.floor;
  const allocation=optimizeCapital(groups,budget);
  const gates=[...warnings];
  if(cockpit.status==='HOLD')gates.push('COCKPIT');
  if(!allocation.best)gates.push('INFEASIBLE');
  const best=gates.length?null:allocation.best;
  const summary={value,debt,equity,ltv:debt/value,actual:sum(assets,a=>a.actual),cash:sum(assets,a=>a.cash),
   annualRent:sum(assets,a=>sum(a.leases,l=>l.rent)),reserve:sum(current,m=>m.reserve)};
  const metrics=selection=>({base:aggregate(assets,selection,'base',p,equity),stress:aggregate(assets,selection,'stress',p,equity)});
  return {...guards,status:'REVIEW',policy:p,asOf:assets[0].asOf,summary,weights,flags,options,gates,
   statements,land,partnership:{baseline:allocations(assets,current),after:best?allocations(assets,best.selected):null},
   cockpit,baseline:metrics(current),budget,best,after:best?metrics(best.selected):null,examined:allocation.examined};
 }catch(e){return {...guards,status:'HOLD',field:e.message};}
}
function portfolioLinks(items){
 const statements=validate(items);
 const pending=new Set(statements.filter(s=>!s.complete).flatMap(s=>s.properties));
 return items.map(a=>({property:a.property,title:a.title,asOf:a.asOf,caseId:a.caseId,
  matchesRent:(hash,minor)=>a.leases.some(l=>l.hash===hash&&l.rent===minor),
  collectionReports:snapshots.get(a).collectionReports,
  settlement:proof=>reconcileOperatingIncome(proof,a,snapshots.get(a)),
  reviewProof:proof=>checkIncome(proof,a,snapshots.get(a)),
  valueRef:a.valueRef,actualRef:a.actualRef,statementComplete:!pending.has(a.property)}));
}
module.exports={captureAsset,reviewPortfolio,portfolioLinks};
