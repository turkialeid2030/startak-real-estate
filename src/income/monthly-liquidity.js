'use strict';
const {accrued,addMonths}=require('./lease-terms');
const {reviewFinancing,parseTerms,fee,digits}=require('./acquisition-financing');
const {buildMonthlyDebtPlan}=require('../engines/financial/monthly-debt');
const {roundDiv}=require('../engines/financial/precision');
const {toHalalas}=require('../validation/governed-sar-halala');
const {xnpv,solveDatedXirr}=require('../valuation-intelligence/dated-returns');
const {ceiling}=require('./multi-tenant-projection');
const DAY=86400000;
const iso=t=>new Date(t).toISOString().slice(0,10);
function check(ok,code='CALC'){if(!ok)throw Error(code);}
function safe(x){check(Number.isSafeInteger(x)&&Math.abs(x)<=1e14);return x;}
const minor=x=>safe(toHalalas(x));
function integer(s,max,key){
 const v=digits(s??'');
 check(/^\d{1,3}$/.test(v)&&+v>=1&&+v<=max,key);
 return +v;
}
const portion=(n,i,total)=>total?safe(Number(roundDiv(BigInt(n)*BigInt(i),BigInt(total)))):0;
const split=(n,i)=>portion(n,i+1,12)-portion(n,i,12);
function timing(out,raw){
 const {forecast:f}=out,count=f.annual.length*12;
 check(typeof raw.ref==='string'&&raw.ref.trim()&&raw.ref.length<=160,'ref');
 const delay=integer(raw.delay,12,'delay');
 const repairMonth=integer(raw.repairMonth,count,'repairMonth');
 const repair=digits(raw.repair??'');
 check(/^\d{1,11}(\.\d{1,2})?$/.test(repair)&&Number(repair)>0,'repair');
 const capexMonth=integer(raw.capexMonth,12,'capexMonth');
 const leases=out.lines.filter(l=>l.leaseId);
 check(Array.isArray(raw.cycles)&&raw.cycles.length===leases.length,'cycles');
 const cycles=new Map(raw.cycles.map(c=>{
  check([1,3,6,12].includes(c.months)&&['START','END'].includes(c.when),'cycles');
  return [c.leaseId,c];
 }));
 check(leases.every(l=>cycles.has(l.leaseId)),'cycles');
 return {count,ref:raw.ref.trim(),cycles,capexMonth,delay,repairMonth,repair:minor(Number(repair))};
}
// Keep original lease steps, rent-free days and market release boundaries.
// Cash groups are anchored to the first forecast month, never to a renewal.
function calendar(out,t){
 const anchor=Date.parse(out.identity.asOfDate);
 const months=Array.from({length:t.count},(_,i)=>({
  start:addMonths(anchor,i)+DAY,end:addMonths(anchor,i+1)+DAY,
  advance:0,arrears:0,topAdvance:0,topArrears:0,market:0
 }));
 const top=new Set(out.lines.filter(l=>l.tenantId===out.largestTenant).map(l=>l.leaseId));
 for(const [i,y] of out.forecast.annual.entries()){
  const year=months.slice(i*12,i*12+12);
  for(const m of year)m.market=accrued(y.vacantAnnual,m.start,m.end);
  for(const l of y.lines){
   const c=t.cycles.get(l.leaseId),expiry=Date.parse(l.expiry)+DAY;
   const key=c.when==='START'?'advance':'arrears';
   const topKey=c.when==='START'?'topAdvance':'topArrears';
   let billed=0,released=0;
   for(const [j,m] of year.entries()){
    const from=Math.max(m.start,expiry);
    const available=from<m.end?accrued(l.marketAnnual,from,m.end):0;
    released+=available;m.market+=available;
    if(m.start>=expiry)continue;
    const begin=Math.floor(j/c.months)*c.months;
    if(j!==begin)continue;
    const last=Math.min(begin+c.months-1,11);
    const through=Math.min(expiry,year[last].end);
    const due=c.when==='START'?m:year.find(x=>x.start<through&&x.end>=through);
    for(const s of l.segments){
     const a=Math.max(m.start,Date.parse(s.start)),b=Math.min(through,Date.parse(s.through)+DAY);
     if(s.exemption||a>=b)continue;
     const n=accrued(s.annualMinor,a,b);
     due[key]+=n;billed+=n;
     if(top.has(l.leaseId))due[topKey]+=n;
    }
   }
   check(billed===l.rent&&released===l.released,'SCHEDULE');
  }
  check(year.reduce((n,m)=>n+m.market,0)===y.unlet,'SCHEDULE');
 }
 return months;
}
// Reconcile each annual vacancy and credit allowance exactly once by using
// cumulative rounded allocations. Delay is a timing change, not a new loss.
function rents(months,scenario,delay){
 const rows=months.map(()=>({advance:0,arrears:0,due:0}));
 let outside=0;
 for(const [i,y] of scenario.years.entries()){
  const def=scenario.code==='TENANT'&&i===0;
  const billed=y.contract+y.unlet-y.vacancy;
  let market=0,gross=0;
  for(let j=i*12;j<i*12+12;j++){
   const m=months[j];
   const loss=portion(y.vacancy,market+m.market,y.unlet)-portion(y.vacancy,market,y.unlet);
   market+=m.market;
   for(const [key,v] of [['advance',m.advance-(def?m.topAdvance:0)],
      ['arrears',m.arrears-(def?m.topArrears:0)+m.market-loss]]){
    const n=v-(portion(y.credit,gross+v,billed)-portion(y.credit,gross,billed));
    gross+=v;rows[j].due+=n;
    if(j+delay<rows.length)rows[j+delay][key]+=n;
    else outside=safe(outside+n);
   }
  }
  check(gross===billed,'SCHEDULE');
 }
 return {rows,outside};
}
function plan(t,shock,loan=t.loan){
 return buildMonthlyDebtPlan(loan/100,(t.rate+shock)/10000,t.years).schedule;
}
function debt(t,shock,count,refi){
 const original=plan(t,shock);
 let schedule=original,refiCost=0,rolled=0,rate=t.payoff;
 if(refi){
  const {after,terms}=refi;
  rolled=minor(original[after-1].balance);check(rolled>0,'REFI');
  check(BigInt(rolled)*10000n<=BigInt(terms.value)*BigInt(terms.ltv),'COLLATERAL');
  refiCost=safe(fee(rolled,t.payoff)+fee(rolled,terms.origination)+terms.fixedFee);
  schedule=original.slice(0,after).concat(plan(terms,shock,rolled));
  rate=terms.payoff;
 }
 const balance=minor(schedule[count-1]?.balance??0);
 return {schedule,refiCost,rolled,balance,settlement:safe(balance+fee(balance,rate))};
}
function path(out,finance,t,months,refi,code,source,late,repair){
 const f=out.forecast,terms=finance.terms;
 const state=finance.scenarios.find(s=>s.code===source);
 const asset=f.scenarios.find(s=>s.code===({RATE:'BASE',COMBINED:'VACANCY'}[source]??source));
 const rent=rents(months,asset,late?t.delay:0);
 const d=debt(terms,state.rate-terms.rate,t.count,refi);
 const holds=new Set();
 if(terms.loan>finance.valueCap)holds.add('VALUE');
 const sale=(asset.sale??0)-d.settlement;
 if(!asset.sale||sale<0)holds.add('EXIT');
 let cash=0,low=0,peakMonth=null,service=0,minDscr=null;
 const rows=[],flows=[];
 for(const [i,m] of months.entries()){
  const j=i%12,y=asset.years[Math.floor(i/12)],r=rent.rows[i];
  const costs=split(y.operating,j)+split(y.reserve,j)+(j+1===t.capexMonth?y.capex:0);
  const emergency=repair&&i+1===t.repairMonth?t.repair:0;
  const payment=minor(d.schedule[i]?.totalPayment??0);
  const refinance=refi?.after===i+1?d.refiCost:0;
  // Beginning expenses precede advances. Debt precedes end-period rent.
  const opening=cash-costs-emergency;
  const beforeReceipt=opening+r.advance-payment-refinance;
  const trough=safe(Math.min(opening,beforeReceipt));
  if(trough<low){low=trough;peakMonth=i+1;}
  cash=safe(beforeReceipt+r.arrears);service=safe(service+payment);
  // Distribute only surpluses above the initial liquidity buffer each year.
  const distribution=j===11?Math.max(0,cash):0;
  cash-=distribution;
  rows.push({month:i+1,from:iso(m.start),through:iso(m.end-DAY),...r,costs,emergency,payment,refinance,
   balance:minor(d.schedule[i]?.balance??0),trough,cash,distribution});
  if(j===11){
   if(service>0){
    const dscr=y.noi/service;
    minDscr=minDscr===null?dscr:Math.min(minDscr,dscr);
    if(BigInt(y.noi)*100n<BigInt(service)*BigInt(terms.dscr))holds.add('DSCR');
   }
   if(y.flow<service)holds.add('CASH');
   if(!refi)check(service===state.years[Math.floor(i/12)].service,'SCHEDULE');
   flows.push({date:y.date,amount:distribution});
   service=0;
  }
 }
 if(minDscr===null)holds.add('DSCR');
 return {code,rows,flows,required:-low,peakMonth,outside:rent.outside,closing:cash,sale,hasExit:!!asset.sale,
  rolled:d.rolled,refiCost:d.refiCost,balance:d.balance,settlement:d.settlement,minDscr,holds:[...holds]};
}
function evaluate(out,finance,t,months,refi,code){
 const terms=finance.terms;
 const cases=finance.scenarios.map(s=>[s.code,s.code,false,false]);
 cases.push(['DELAY','BASE',true,false],['REPAIR','BASE',false,true],['STRESS','COMBINED',true,true]);
 const scenarios=cases.map(args=>path(out,finance,t,months,refi,...args));
 const worst=scenarios.reduce((a,b)=>a.required>=b.required?a:b);
 const buffer=worst.required,available=Math.max(0,terms.budget-finance.equity);
 const initial=safe(finance.equity+buffer);
 for(const s of scenarios){
  s.firstShortfall=s.rows.find(m=>m.trough+available<0)?.month??null;
  s.shortfall=Math.max(0,s.required-available);
  s.limit=null;s.xirr=null;s.npv=null;
  if(!s.hasExit)continue;
  // Release only remaining liquidity, not the original buffer a second time.
  const last=s.flows.at(-1);
  last.amount=safe(last.amount+s.sale+buffer+s.closing);
  const date=out.identity.asOfDate;
  const pv=xnpv(terms.target/10000,[{date,amount:0},...s.flows]);
  s.npv=safe(Math.round(pv-initial));
  s.xirr=solveDatedXirr({cashflows:[{date,amount:-initial/100},...s.flows.map(f=>({...f,amount:f.amount/100}))]}).xirr;
  if(!s.holds.length){
   const limit=ceiling(Math.min(terms.budget,pv)-buffer+finance.netDraw,out.forecast.assumptions);
   if(limit&&limit.price>=finance.priceFloor)s.limit=limit;
   else s.holds.push('NO_RANGE');
  }
 }
 const binding=scenarios.every(s=>s.limit)?scenarios.reduce((a,b)=>a.limit.price<=b.limit.price?a:b):null;
 return {code,status:'REVIEW',quoteRef:refi?.terms.quoteRef??terms.quoteRef,terms,refinance:refi,
  scenarios,buffer,available,initial,additionalEquity:Math.max(0,initial-terms.budget),reserveDriver:worst.code,
  price:binding?.limit.price??null,priceDriver:binding?.code??null,floor:finance.priceFloor};
}
function reviewLiquidity(out,base,raw){
 const boundary={transactionAuthorized:false,loanApproved:false,externalSubmission:false,actualScheduleVerified:false};
 try{
  check(out?.forecast&&out.cash?.matched&&!out.blockers.length&&base?.status==='REVIEW'&&base.identity===out.identity,'PROPERTY');
  const t=timing(out,raw),months=calendar(out,t);
  const options=[evaluate(out,base,t,months,null,'CURRENT')];
  const refs=new Set([base.terms.quoteRef,base.terms.valueRef].map(v=>digits(v).normalize('NFKC').toLowerCase()));
  for(const [code,option] of [['OFFER',raw.offer],['REFI',raw.refinance]]){
   if(option==null)continue;
   try{
    const isRefi=code==='REFI';
    const allowed=['quoteRef','rate','years','fixedFee','origination','payoff'];
    if(isRefi)allowed.push('after','value','valueRef');
    check(Object.keys(option).length===allowed.length&&allowed.every(k=>typeof option[k]==='string'),'QUOTE');
    const original=base.terms;
    const {after,...changed}=option;
    const input={loan:String(original.loan/100),budget:String(original.budget/100),value:String(original.value/100),
     valueRef:original.valueRef,ltv:String(original.ltv/100),dscr:String(original.dscr/100),
     target:String(original.target/100),shock:String(original.shock/100),...changed};
    const terms=parseTerms(input),key=digits(terms.quoteRef).normalize('NFKC').toLowerCase();
    check(!refs.has(key),'QUOTE');refs.add(key);
    if(isRefi){
     const cut=integer(after,Math.min(t.count,original.years*12)-1,'after');
     delete terms.loan; // Replacement principal is the actual balance in each scenario.
     options.push(evaluate(out,base,t,months,{after:cut,terms},code));
    }else{
     const alt=reviewFinancing(out,input);check(alt.status==='REVIEW','QUOTE');
     options.push(evaluate(out,alt,t,months,null,code));
    }
   }catch(e){options.push({code,status:'HOLD',field:e.message});}
  }
  return {...boundary,status:'REVIEW',identity:out.identity,assumptions:{...t,cycles:[...t.cycles.values()]},options};
 }catch(e){return {...boundary,status:'HOLD',field:e.message};}
}
module.exports={reviewLiquidity};
