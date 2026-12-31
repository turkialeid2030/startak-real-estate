'use strict';
const {strictCalendarDateMs}=require('../validation/strict-calendar-instant');
const {key,scope}=require('./study-scope');
const {money,moneySub}=require('../engines/financial/precision');
const validRef=v=>key(v).length>=2&&/[\p{N}\p{L}]/u.test(key(v))&&!/^(?:0+|none|null|unknown|غير محدد|غير متاح|بدون|n\/a)$/.test(key(v));
const day=v=>typeof v==='string'&&v.length===10&&Number.isFinite(strictCalendarDateMs(v));
const routes={
 identity:['title'],sales:['market','valuation'],rights:['audit'],outlier:['market','risk'],
 reading:['audit','report'],income:['income','contracts'],yield:['valuation'],operation:['income','risk'],
 access:['geo'],services:['development'],zoning:['planning','hbu'],budget:['investment','financing','auction'],
 reconcile:['valuation','audit'],funding:['portfolio','financing'],cost:['development'],price:['investment'],
 contract:['contracts'],documents:['hbu'],risk:['risk'],cash:['investment','portfolio']
};
function actionsFor(x,r,packet,screen){
 const m=x.market||{},a=r.range,items=[];
 const add=(code,priority,rows=[])=>items.push({code,priority,rows,agents:routes[code]});
 if(scope(x).length||r.issues.includes('scope')||!(Number.isFinite(x.area)&&x.area>0)||a.holds.includes('area'))add('identity',1);
 const rights=[],excluded=[],unusual=[];
 r.checks.forEach((v,j)=>{
  if(v!=='eligible'){excluded.push(j+1);return;}
  const s=m.sales[j];
  if(s.rightsConfirmed!==true||!day(s.knownOn)||s.knownOn<s.date||s.knownOn>=x.asOf){rights.push(j+1);return;}
  if(r.low!==null){
   const rate=s.amount/s.area,fence=1.5*(r.high-r.low);
   if(rate<r.low-fence||rate>r.high+fence)unusual.push(j+1);
  }
 });
 if(rights.length)add('rights',1,rights);
 if(excluded.length||r.datedIndication===null)add('sales',r.datedIndication===null?1:3,excluded);
 if(unusual.length)add('outlier',2,unusual);
 if(r.audit.issues.length||r.issues.includes('same')||m.value&&r.value===null)add('reading',1);
 if(a.active){
  if(a.evidence.collection!=='observed'||a.evidence.contract!=='matched')add('income',1);
  if(a.evidence.cap!=='dated'||a.capValue===null)add('yield',1);
  if(a.holds.some(k=>['dispersion','needScope','shared'].includes(k))||a.risks.includes('spread'))add('reconcile',a.bounds?2:1);
  if(a.risks.some(k=>['highIncome','lowExpense','unpaid','expiry'].includes(k)))add('operation',1);
 }
 const site={};
 for(const code of ['access','services','zoning']){
  const state=m[code+'State'],source=m[code+'Source'],date=m[code+'Date'];
  const documented=validRef(source)&&day(date)&&day(x.asOf)&&date<=x.asOf;
  site[code]=state==='restricted'?'restricted':documented&&state==='checked'?'recorded':'missing';
  if(site[code]!=='recorded')add(code,state==='restricted'?1:2);
 }
 if(r.price===null)add('price',3);
 if(r.cost===null||packet?.holds?.includes('COST'))add('cost',2);
 if(!packet||packet.holds?.some(k=>['CAPITAL','DOWNSIDE'].includes(k)))add('funding',2);
 if(!packet||packet.holds?.some(k=>['LEASES','RENEWAL'].includes(k)))add('contract',2);
 const alternatives=screen?.cases.flatMap(c=>c.alternatives)??[];
 const held=k=>alternatives.some(p=>p.holds.includes(k));
 if(held('documents'))add('documents',1);
 if(held('ledger'))add('cash',1);
 if(held('renewal')||held('negative')||held('irr'))add('risk',1);
 if(!Number.isFinite(x.limit)||x.limit<=0||!Number.isFinite(m.safety)||m.safety<0||m.safety>=100||
  (a.active&&(!Number.isFinite(m.fees)||m.fees<0))||screen?.rows.some(row=>row.results.some(v=>v.decision?.ceiling?.holds.some(h=>['aboveLimit','noBudget'].includes(h)))))add('budget',1);
 // Compare collected operating cash with the plan; never replace accrued NOI.
 const b=x.recordBasis,o=b?.observed;
 let cashCheck=null;
 if(a.active&&a.gaps&&b.area===x.area&&[o?.current,o?.expenses,b.noi].every(Number.isFinite)){
  const net=moneySub(o.current,o.expenses),difference=moneySub(net,b.noi);
  const impact=a.cap>0&&a.bounds?difference*100/a.cap:null;
  cashCheck={net,difference,capitalizationSensitivity:Number.isFinite(impact)&&Math.abs(impact)<=1e12?money(impact):null};
 }
 return {cashCheck,items:items.sort((a,b)=>a.priority-b.priority),site,eligible:r.count,supported:r.supported,
  additionalSalesNeeded:Math.max(0,5-r.supported),externalProviderCallAuthorized:false,sourceAuthenticated:false,transactionAuthorized:false};
}
// A change of inputs is observational. Never infer a missing price or a causal gain.
function snapshot(r,screen){
 const points={sales:r.datedIndication,income:r.range.active?r.range.capValue:null,low:r.range.bounds?.low??null,high:r.range.bounds?.high??null,
  spread:r.range.gapPct,supported:r.supported};
 const scenarios=[];
 screen?.rows.forEach((row,i)=>row.results.forEach((v,j)=>{
  if(v.decision)scenarios.push({index:i,caseIndex:j,price:v.price,npv:v.npv,irr:v.annualIrr===null?null:100*v.annualIrr,
   ceiling:v.decision.ceiling?.unit??null,held:screen.cases[j].alternatives.find(a=>a.index===i)?.holds.length!==0});
 }));
 return {points,scenarios};
}
function changes(before,after){
 return Object.keys(after).map(k=>({key:k,before:before[k],after:after[k],
  delta:Number.isFinite(before[k])&&Number.isFinite(after[k])?money(after[k]-before[k]):null}));
}
module.exports={actionsFor,snapshot,changes};
