'use strict';
const {buildMonthlyDebtPlan}=require('../engines/financial/monthly-debt');
const {roundDiv}=require('../engines/financial/precision');
const {toHalalas}=require('../validation/governed-sar-halala');
const {operatingIncome}=require('../engines/valuation/income-arithmetic');
const {xnpv,solveDatedXirr}=require('../valuation-intelligence/dated-returns');
const {fee}=require('./acquisition-financing');
const {normalized}=require('./lease-period-review');
function safe(n){
 if(!Number.isSafeInteger(n)||Math.abs(n)>1e14)throw Error('RANGE');
 return n;
}
const minor=n=>safe(toHalalas(n));
const cap=(noi,bps)=>safe(Number(roundDiv(BigInt(noi)*10000n,BigInt(bps))));
function reviewStrategies(out,raw,{check,value,reference}){
 const result={status:'HOLD',options:[],held:[],loanApproved:false,spendingAuthorized:false,
  transactionAuthorized:false,finalValuationConclusionEstablished:false};
 const option=(code,fn)=>{
  try{result.options.push(fn());}
  catch(e){result.held.push({code,field:e.message});}
 };
 try{
  const {assumptions:p,scenarios}=out.forecast,base=scenarios.find(s=>s.code==='BASE');
  const date=out.identity.asOfDate;
  const rate=(s,key,positive=false)=>{
   const bps=value(s,key);
   check(bps<=10000&&(!positive||bps>0),key);return bps;
  };
  const target=rate(raw.target,'target',true);
  const principal=value(raw.balance,'balance');
  const terms=(entry)=>{
   const ref=reference(entry.ref,'ref');
   if(!principal)return {ref,payments:[],balance:0,settlement:0,payoffNow:0};
   const term=value(entry.months,'months')/100,annual=rate(entry.rate,'rate'),penalty=rate(entry.payoff,'payoff');
   check(Number.isInteger(term)&&term>0&&term<=360,'months');
   const plan=buildMonthlyDebtPlan(principal/100,annual/10000,term/12);
   const held=plan.annualSchedule.slice(0,base.years.length);
   const balance=minor(held.at(-1).balance);
   return {ref,term,annual,penalty,payments:held.map(a=>minor(a.payment)),balance,
    settlement:safe(balance+fee(balance,penalty)),payoffNow:safe(principal+fee(principal,penalty))};
  };
  const current=terms(raw);
  Object.assign(result,{status:'REVIEW',target,principal,current,date});
  if(raw.sale){
   option('SELL',()=>{
    const ref=reference(raw.sale.ref,'sale');
    const proceeds=value(raw.sale.net,'sale');check(proceeds>0,'sale');
    return {code:'SELL',ref,netBeforeDebt:proceeds,settlement:current.payoffNow,pv:proceeds-current.payoffNow};
   });
  }
  if(!base.sale||!base.dcf||base.terminal.noi<=0){result.held.push({code:'HOLD',field:'EXIT'});return result;}
  function evaluate(code,ref,debt,initial,years,netSale){
   const flows=[{date,amount:-initial}];
   const schedule=years.map((y,i)=>{
    const payment=debt.payments[i]??0;
    const afterDebt=safe(y.flow-payment);
    const sale=i===years.length-1?netSale-debt.settlement:0;
    const cash=safe(afterDebt+sale);
    flows.push({date:y.date,amount:cash});
    return {...y,payment,afterDebt,sale,cash,dscr:payment?y.noi/payment:null};
   });
   const pv=safe(Math.round(xnpv(target/10000,flows)));
   const coverage=schedule.map(y=>y.dscr).filter(x=>x!==null);
   return {code,ref,initial,pv,schedule,settlement:debt.settlement,netSale,
    minDscr:coverage.length?Math.min(...coverage):null,exitDeficit:debt.settlement>netSale,
    deficits:schedule.filter(y=>y.afterDebt<0).map(y=>y.date)};
  }
  // A current owner compares net sale proceeds with the PV of remaining
  // distributions. No second acquisition price or draw of the existing debt.
  const hold=evaluate('HOLD',p.marketRef,current,0,base.years,base.sale);
  result.options.push(hold);
  if(raw.refi)option('REFI',()=>{
   check(principal>0,'balance');
   const replacement=terms(raw.refi);
   check(normalized(replacement.ref)!==normalized(current.ref),'ref');
   const charges=value(raw.refi.fees,'fees');
   const switchCost=safe(current.payoffNow-principal+charges);
   return {...evaluate('REFI',replacement.ref,replacement,switchCost,base.years,base.sale),replacement,charges};
  });
  const ids=new Set();
  for(const code of ['RENOVATE','REHAB','EXPAND','REDEVELOP']){
   const x=raw[code];if(!x)continue;
   option(code,()=>{
    const ref=reference(x.ref,'ref'),rights=reference(x.rights,'rights');
    check(!ids.has(normalized(ref))&&normalized(ref)!==normalized(rights),'ref');
    const upfront=value(x.upfront,'upfront'),capBps=rate(x.cap,'cap',true);
    const terminal=value(x.terminal,'terminal');
    check(terminal>0,'terminal');
    check(Array.isArray(x.years)&&x.years.length===base.years.length,'years');
    const years=x.years.map((a,i)=>{
     const row={date:base.years[i].date};
     for(const k of ['revenue','downtime','operating','reserve','capex'])row[k]=value(a[k],k);
     check(row.downtime<=row.revenue,'downtime');
     const noi=operatingIncome(row.revenue-row.downtime,row.operating,row.reserve).after;
     return {...row,noi:safe(noi),flow:safe(noi-row.capex)};
    });
    check(upfront>0||years.some((a,i)=>a.capex>base.years[i].capex),'upfront');
    const sale=cap(terminal,capBps),sameRate=cap(terminal,p.exitBps);
    const netSale=sale-fee(sale,p.saleCostBps);
    const proposal=evaluate(code,ref,current,upfront,years,netSale);
    const future=years.map((y,i)=>({date:y.date,amount:safe(y.flow+(i===years.length-1?netSale:0))}));
    const dcf=safe(Math.round(xnpv(p.discountBps/10000,[{date,amount:-upfront},...future])));
    const incremental=[{date,amount:-upfront},...proposal.schedule.map((y,i)=>({date:y.date,amount:safe(y.cash-hold.schedule[i].cash)}))];
    const irr=solveDatedXirr({cashflows:incremental.map(y=>({...y,amount:y.amount/100}))});
    ids.add(normalized(ref));
    return {...proposal,rights,terminal,capBps,dcf,dcfChange:safe(dcf-base.dcf),incomeEffect:sameRate-base.grossSale,
     capEffect:sale-sameRate,grossExitChange:sale-base.grossSale,incrementalXirr:irr.xirr,irrHolds:irr.blockers??[]};
   });
  }
  const sell=result.options.find(o=>o.code==='SELL');
  for(const o of result.options){
   o.deltaHold=safe(o.pv-hold.pv);
   o.deltaSell=sell?safe(o.pv-sell.pv):null;
  }
 }catch(e){result.status='HOLD';result.field=e.message;result.options=[];}
 return result;
}
module.exports={reviewStrategies};
