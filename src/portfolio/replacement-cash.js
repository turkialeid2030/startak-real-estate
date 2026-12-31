'use strict';
const {money,allocateMoney,preciseNPV,preciseIRR}=require('../engines/financial/precision');
const {periodicNpv}=require('../valuation-intelligence/monte-carlo-risk');
const years=10;
const pv=(rate,flows)=>preciseNPV(rate,flows);
const round=n=>Math.round(n*100)/100;
const cents=n=>Math.round(100*n);

// Unlevered incremental SAR, not the value of the whole site. Capital is
// committed separately. Rent lost during works is already in the NOI delta.
function project(b,p,shock=null,full=false){
 const {discount,noi,holdCap,repairs}=b;
 const end=p.wait+p.works+(shock?.delay??0);
 const spend=round(p.cost*(1+(shock?.cost??0)));
 const share=p.share/100;
 const rate=discount/100;
 const oldTerminal=noi*100/holdCap;
 const price=p.gross*(1-(shock?.rent??0));
 const income=occ=>round(price*Math.max(0,occ-(shock?.vacancy??0))/100*(1-p.expenses/100)*share);
 const stable=income(p.occupancy);
 const terminal=round(stable*100/p.cap-oldTerminal-p.displaced*100/holdCap);
 const count=Math.max(1,p.works);
 const first=count===1?spend:round(spend*p.upfront/100);
 const installments=count===1?[first]:[first,...allocateMoney(round(spend-first),count-1)];
 const flows=[],ledger=[];
 let cumulative=0,lowest=0,shortMonth=null,lost=0;
 for(let t=0;t<=years;t++){
  const before=t<=p.wait,building=!before&&t<=end;
  const hold=t?noi:0;
  const operating=!t?0:before?noi:building?round(noi*p.retained/100):t===end+1?income(p.first):stable;
  const displacement=t>end?p.displaced:0;
  const avoidedRepairs=t===b.repairYear&&t>p.wait?repairs:0;
  const cost=installments[t-p.wait]??0;
  const proceeds=t===0?p.netSale:0;
  const residual=t===years?terminal:0;
  const flow=round(operating-hold-displacement+avoidedRepairs-cost+proceeds+residual);
  if(building)lost+=hold-operating;
  flows.push(flow);
  if(shock&&!full)continue;
  // Distributions cannot be financed with terminal value or ring-fenced capex.
  if(t){
   const parts=allocateMoney(round(operating-displacement),12);
   for(let i=0;i<12;i++){
    const m=(t-1)*12+i;
    cumulative+=cents(b.monthlyNet[m])+cents(parts[i]);
    if(i===0&&t===b.repairYear&&before)cumulative-=cents(repairs);
    if(cumulative<lowest)lowest=cumulative;
    if(shortMonth===null&&cumulative < -cents(b.reserve))shortMonth=m+1;
   }
  }
  ledger.push({year:t,hold,operating,displacement,avoidedRepairs,cost,proceeds,residual,flow});
 }
 if(shock&&!full)return periodicNpv(rate,flows);
 const npv=pv(rate,flows);
 const sign=flows.filter(Boolean).map(Math.sign);
 const changes=sign.filter((s,i)=>i&&s!==sign[i-1]).length;
 const irr=changes===1&&sign[0]<0?preciseIRR(flows):NaN;
 const costPV=pv(rate,ledger.map(x=>x.cost));
 const multiplier=pv(rate,ledger.map(x=>{
  const t=x.year;
  if(t<=end)return 0;
  const occ=t===end+1?p.first:p.occupancy;
  return (occ/100+(t===years?p.occupancy/p.cap:0))*(1-p.expenses/100)*share*1000000;
 }))/1000000;
 const required=multiplier>0?Math.max(0,round(p.gross-npv/multiplier)):null;
 const lostPV=periodicNpv(rate,ledger.map(x=>x.hold-x.operating+x.displacement-x.avoidedRepairs));
 const independently=-lostPV-costPV+p.netSale+terminal/(1+rate)**years;
 if(Math.abs(npv-independently)>.065||ledger.reduce((s,x)=>s+cents(x.cost),0)!==cents(spend)||
    !Number.isSafeInteger(cents(npv))||!Number.isSafeInteger(lowest))throw Error('audit');
 const annualGain=round(stable-noi-p.displaced);
 const opening=ledger.slice(1).find(x=>x.year>end);
 const pvFactor=costPV>0?costPV/spend:0;
 return {ledger,npv,firstOperationalYear:opening.year,irr:Number.isFinite(irr)?irr:null,stable,annualGain,lost:round(lost),terminal,
  yieldOnCost:spend+lost>0?annualGain/(spend+lost):null,
  costLimit:pvFactor?round(spend+npv/pvFactor):null,requiredGross:required,
  requiredOccupancy:required!==null&&p.gross>0?required*p.occupancy/p.gross:null,
  reserveNeeded:-lowest/100,shortMonth,capitalGap:Math.max(0,round(spend-p.netSale-b.capital)),
  beforeTerminal:money(npv-terminal/(1+rate)**years)};
}

// Seed and draws are shared across plans, so changing plan order has no effect.
// Independent one-sided uniform stress ranges, not empirical probabilities.
function stress(b,p){
 const r=b.stress,draws=256;
 let state=146,loss=0;
 const sample=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296);
 const runs=[];
 for(let i=0;i<draws;i++){
  const n=project(b,p,{cost:r.cost*sample()/100,rent:r.rent*sample()/100,
   vacancy:r.vacancy*sample(),delay:Math.floor(sample()*(r.delay+1))});
  if(!Number.isFinite(n))throw Error('audit');
  runs.push(n);
  if(n<-.005)loss++;
 }
 runs.sort((x,y)=>x-y);
 const worst=project(b,p,{cost:r.cost/100,rent:r.rent/100,vacancy:r.vacancy,delay:r.delay},true);
 return {worstNPV:worst.npv,worstReserve:worst.reserveNeeded,worstCapitalGap:worst.capitalGap,
  draws,lossRate:loss/draws,p10:round(runs[25]),median:round((runs[127]+runs[128])/2),p90:round(runs[230])};
}

function holdLiquidity(b){
 let balance=0,min=0;
 const parts=allocateMoney(b.noi,12);
 for(let m=0;m<120;m++){
  balance+=cents(b.monthlyNet[m])+cents(parts[m%12]);
  if(m===12*(b.repairYear-1))balance-=cents(b.repairs);
  min=Math.min(balance,min);
 }
 return -min/100;
}
module.exports={project,stress,holdLiquidity};
