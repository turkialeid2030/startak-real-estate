'use strict';
const {normalizedNoiWaterfall,directCapitalizationValue,dscr}=require('../engines/financial/financial-integrity');
const {monthlyAmortizationSchedule}=require('../engines/financial/monthly-debt');
const {money,moneyAdd:add,moneyMulRate:mul,allocateMoney}=require('../engines/financial/precision');
const {reviewMonthlySeries}=require('../engines/financial/finance-v2-review');
const {resolveExitTransactionCostRate}=require('../engines/valuation/exit-transaction-cost-resolver');
function check(ok,code){if(!ok)throw new Error(code);}
function number(x,min=0,max=1e12){
 check(Number.isFinite(x)&&x>=min&&x<=max,'NUMBER');return x;
}
function rate(x,min=0){return number(x,min,100)/100;}
function amount(x){return money(number(x));}
function costBridge(x){
 const detailed=add(amount(x.price),amount(x.works),amount(x.purchaseFees),amount(x.other));
 const declared=amount(x.total);
 check(detailed>0&&declared>0,'COST');
 const scenario=x.scenario===undefined?'development':x.scenario;
 check(['hold','development'].includes(scenario),'SCENARIO');
 if(scenario==='hold')return {detailed,variance:add(declared,-detailed),cases:[]};
 const sales=amount(x.sales);
 return {detailed,variance:add(declared,-detailed),cases:[declared,detailed].flatMap((basis,i)=>
  [[0,0],[x.salesDrop,0],[0,x.overrun],[x.salesDrop,x.overrun]].map(([drop,rise])=>{
   const cost=add(basis,mul(x.works,rate(rise))),revenue=mul(sales,1-rate(drop)),profit=add(revenue,-cost);
   return {basis:i?'DETAIL':'DECLARED',drop,rise,cost,revenue,profit,margin:revenue?profit/revenue:null,roi:profit/cost};
  }))};
}
function income(x){
 const rent=amount(x.rent),occupancy=rate(x.occupancy),collected=rate(x.collection);
 check(['contract','potential'].includes(x.rentBasis),'RENT_BASIS');
 const occupied=x.rentBasis==='potential'?mul(rent,occupancy):rent;
 check(occupancy>0||occupied===0,'OCCUPANCY');
 const loss=add(occupied,-mul(occupied,collected));
 return normalizedNoiWaterfall({potentialBaseRentSar:rent,vacancyLossSar:add(rent,-occupied),
   collectionLossSar:loss,otherOperatingExpensesSar:amount(x.expenses)});
}
function investment(x){
 const bridge=costBridge(x),base=income(x);
 const price=amount(x.price),years=number(x.years,1,10);
 check(price>0&&Number.isInteger(years),'HORIZON');
 check(['price','cost'].includes(x.loanBasis),'LOAN_BASIS');
 const loan=mul(x.loanBasis==='price'?price:bridge.detailed,rate(x.leverage));
 check(loan<bridge.detailed,'EQUITY');
 const debtRate=rate(x.interest),tenor=number(x.tenor,0,50);
 check(Number.isInteger(tenor)&&(!loan||tenor>0),'TENOR');
 const schedule=loan?monthlyAmortizationSchedule(loan,debtRate,tenor).schedule:[];
 const saleRate=resolveExitTransactionCostRate({exitTransferFeeRate:rate(x.exitFee)},{assumptionModelVersion:'V2'}).value;
 const cap=rate(x.exitCap),growth=rate(x.valueGrowth,-100),reserve=amount(x.reserve);
 const rentGrowth=rate(x.rentGrowth,-100),expensesGrowth=rate(x.expenseGrowth,-100);
 const noi=y=>add(money(base.egiSar*(1+rentGrowth)**y),-money(x.expenses*(1+expensesGrowth)**y));
 const forward=noi(years);
 const byIncome=cap>0&&forward>0?money(directCapitalizationValue(forward,cap)):null;
 const byGrowth=money(price*(1+growth)**years);
 check(['income','growth'].includes(x.exitMethod),'EXIT_METHOD');
 const sale=x.exitMethod==='income'?byIncome:byGrowth;
 check(sale!==null,'EXIT');
 const net=add(sale,-mul(sale,saleRate));
 const project=Array(121).fill(0),equity=Array(121).fill(0),annual=[];
 project[0]=-bridge.detailed;equity[0]=add(project[0],loan);
 const scheduledService=[];
 let balance=loan;
 for(let y=0;y<years;y++){
  const annualNoi=noi(y),monthly=allocateMoney(add(annualNoi,-reserve),12);
  let service=0;
  for(let j=0;j<12;j++){
   const m=y*12+j+1,d=schedule[m-1],paid=d?.totalPayment??0;
   scheduledService.push(paid);
   balance=d?.balance??0;service=add(service,paid);
   const exit=m===years*12;
   project[m]=add(monthly[j],exit?net:0);
   equity[m]=add(project[m],-paid,exit?-balance:0);
  }
  annual.push({year:y+1,noi:annualNoi,service,dscr:service?dscr(annualNoi,service):null,
   afterReserve:service?dscr(add(annualNoi,-reserve),service):null});
 }
 const discount=rate(x.discount);
 const exitAfterDebt=add(net,-balance);
 return {exitAfterDebt,exitGap:Math.max(0,-exitAfterDebt),finalEquity:equity[years*12],
   bridge,base,scheduledService,loan,balance,byIncome,byGrowth,net,annual,project,equity,
   projectReturn:reviewMonthlySeries(project,discount),equityReturn:reviewMonthlySeries(equity,rate(x.equityDiscount))};
}
module.exports={check,number,rate,amount,investment};
