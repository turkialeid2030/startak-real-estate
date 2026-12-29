'use strict';
const {strictCalendarDateMs}=require('../validation/strict-calendar-instant');
const {toHalalas}=require('../validation/governed-sar-halala');

const DAY=86400000;
function requireTerm(ok,code='TERMS'){if(!ok)throw Error(code);}
function date(value){
 const ms=strictCalendarDateMs(value);
 requireTerm(Number.isFinite(ms)&&/^\d{4}-\d{2}-\d{2}(?:T00:00:00\.000Z)?$/.test(value),'DATE');
 return ms;
}
const iso=t=>new Date(t).toISOString().slice(0,10);
function addMonths(start,n){
 requireTerm(Number.isSafeInteger(n)&&n>=0&&n<=1200);
 const a=new Date(start),y=a.getUTCFullYear(),m=a.getUTCMonth()+n;
 const ms=Date.UTC(y,m,Math.min(a.getUTCDate(),new Date(Date.UTC(y,m+1,0)).getUTCDate()));
 requireTerm(new Date(ms).getUTCFullYear()<10000);
 return ms;
}
function amount(value){
 const v=toHalalas(value);requireTerm(v!=null,'AMOUNT');return v;
}
function safe(v){
 requireTerm(v>=0n&&v<=BigInt(Number.MAX_SAFE_INTEGER),'AMOUNT');
 return Number(v);
}
function ref(v){return typeof v==='string'&&!!v.trim()&&v.length<=500;}
function keys(v,allowed){
 requireTerm(v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).every(k=>allowed.includes(k)));
}
// Use cumulative rounded calendar-month accrual at both boundaries. This
// keeps adjacent windows additive, including leap years and mid-month steps.
function accrued(annualMinor,start,end){
 const annual=BigInt(annualMinor);
 function through(ms){
  const d=new Date(ms),year=d.getUTCFullYear(),month=d.getUTCMonth();
  const days=BigInt(new Date(Date.UTC(year,month+1,0)).getUTCDate());
  const elapsed=BigInt(month)*days+BigInt(d.getUTCDate()-1);
  return BigInt(year)*annual+(annual*elapsed+6n*days)/(12n*days);
 }
 return safe(through(end)-through(start));
}
function rentSteps(terms,start,end){
 const e=terms.escalation;
 const steps=[{at:start,annual:amount(terms.baseAnnualRentSar),source:terms.sourceRef}];
 if(e.type==='NONE')return steps;
 requireTerm(ref(e.evidenceRef));
 if(e.type==='STEP_SCHEDULE'){
  requireTerm(e.schedule.length&&e.schedule.length<=1200);
  for(const item of e.schedule){
   const at=date(item.effectiveAt);
   requireTerm(at>=start&&at<end&&ref(item.evidenceRef)&&
    (at>steps.at(-1).at||(steps.length===1&&at===start)),'STEP_DATE');
   steps.push({at,annual:amount(item.annualRentSar),source:item.evidenceRef});
  }
 }else{
  requireTerm(['PERCENT','FIXED_AMOUNT'].includes(e.type)&&Number.isSafeInteger(e.intervalMonths)&&e.intervalMonths>0);
  const rate=e.type==='PERCENT'?Math.round(e.rate*1e8):0;
  if(e.type==='PERCENT')requireTerm(rate>=0&&rate<=1e8&&rate/1e8===e.rate);
  const fixed=e.type==='FIXED_AMOUNT'?BigInt(amount(e.amountSar)):0n;
  for(let n=e.intervalMonths;n<=1200;n+=e.intervalMonths){
   const at=addMonths(start,n);if(at>=end)break;
   const previous=BigInt(steps.at(-1).annual);
   const annual=safe((previous*(100000000n+BigInt(rate))+50000000n)/100000000n+fixed);
   steps.push({at,annual,source:e.evidenceRef});
  }
 }
 return steps;
}
function exemptions(terms,review,start,end){
 const incentives=terms.incentives.filter(x=>x.type!=='NONE');
 const entries=review.rentFree??[];
 requireTerm(Array.isArray(entries)&&entries.length===incentives.length&&entries.length<=120,'FREE_DATES');
 const seen=new Set();
 const periods=incentives.map(item=>{
  requireTerm(item.type==='RENT_FREE'&&item.months>0&&item.amountSar===0&&ref(item.evidenceRef)&&!seen.has(item.evidenceRef),'INCENTIVE');
  seen.add(item.evidenceRef);
  const r=entries.find(x=>x?.evidenceRef===item.evidenceRef);
  requireTerm(r&&ref(r.dateSourceRef),'FREE_DATES');
  keys(r,['evidenceRef','start','dateSourceRef']);
  const from=date(r.start),to=addMonths(from,item.months);
  requireTerm(from>=start&&to<=end,'FREE_DATES');
  return {from,to,source:item.evidenceRef,dateSource:r.dateSourceRef};
 }).sort((a,b)=>a.from-b.from);
 requireTerm(periods.every((p,i)=>!i||p.from>=periods[i-1].to),'FREE_OVERLAP');
 return periods;
}
function reviewTerms(row,cutoff,from,to,review={}){
 const terms=row.terms,start=date(row.start),end=date(row.expiry)+DAY;
 const out={status:'HELD',options:[],segments:[],amountMinor:null,optionsExercised:false};
 try{
  keys(review,['rentFree','unexercisedBreakRefs','reviewRef','renewalScenario']);
  requireTerm(end<=addMonths(start,1200)&&end<=date('9999-12-31'));
  const choices=[...terms.breakOptions,...terms.renewalOptions];
  requireTerm(choices.length<=60&&new Set(choices.map(x=>x.evidenceRef)).size===choices.length);
  const pending=review.unexercisedBreakRefs??[];
  requireTerm(Array.isArray(pending)&&new Set(pending).size===pending.length&&pending.every(x=>
   terms.breakOptions.some(b=>b.evidenceRef===x&&date(b.optionDate)<=cutoff)));
  out.options=choices.map(o=>{
   const at=date(o.optionDate),deadline=at-o.noticeDays*DAY;
   requireTerm(at>=start&&at<end&&deadline>=date('1000-01-01')&&ref(o.evidenceRef),'OPTION_DATE');
   return {type:o.type,date:iso(at),noticeBy:iso(deadline),source:o.evidenceRef,noticeElapsed:deadline<cutoff};
  });
  requireTerm(row.fixedRent||terms.escalation.type!=='NONE'||terms.incentives.length||choices.length,'MANUAL');
  requireTerm(terms.recoveries.type==='NONE','RECOVERIES');
  requireTerm(terms.breakOptions.every(o=>date(o.optionDate)>cutoff||
   (pending.includes(o.evidenceRef)&&ref(review.reviewRef))),'BREAK_STATUS');
  const steps=rentSteps(terms,start,end);
  const active=t=>steps.findLast(s=>s.at<=t);
  requireTerm(active(cutoff).annual===amount(row.annualRent),'RENT_MISMATCH');
  const free=exemptions(terms,review,start,end);
  const points=[...new Set([start,end,...steps.map(x=>x.at),...free.flatMap(x=>[x.from,x.to])])].sort((a,b)=>a-b);
  function split(a,b){
   const segments=[];
   for(let i=1;i<points.length;i++){
    const left=Math.max(a,points[i-1]),right=Math.min(b,points[i]);
    if(left>=right)continue;
    const step=active(left),waiver=free.find(x=>x.from<=left&&left<x.to);
    segments.push({start:iso(left),through:iso(right-DAY),annualMinor:step.annual,
     amountMinor:waiver?0:accrued(step.annual,left,right),source:step.source,
     exemption:waiver?.source??null,dateSource:waiver?.dateSource??null});
   }
   return segments;
  }
  const total=segments=>safe(segments.reduce((n,s)=>n+BigInt(s.amountMinor),0n));
  const segments=split(from,to);
  out.amountMinor=total(segments);out.segments=segments;out.status='ESTIMATED';
  // Optional alternatives never change contractual accrual or effective dates.
  for(const o of out.options){
   if(o.type==='BREAK'&&date(o.date)>cutoff){
    try{o.rentForgoneMinor=total(split(date(o.date),end));}catch{o.scenarioHeld=true;}
   }
  }
  if(review.renewalScenario!==undefined){
   try{
    const r=review.renewalScenario;
    keys(r,['evidenceRef','annualRentSar','months','quoteRef']);
    const o=out.options.find(x=>x.type==='RENEWAL'&&x.source===r.evidenceRef);
    requireTerm(o&&ref(r.quoteRef)&&Number.isInteger(r.months)&&r.months>0&&r.months<=120);
    const until=addMonths(end,r.months),annual=amount(r.annualRentSar);
    requireTerm(annual>0);
    o.renewal={from:iso(end),through:iso(until-DAY),annualMinor:annual,
     totalMinor:accrued(annual,end,until),quoteRef:r.quoteRef};
   }catch{out.renewalHeld=true;}
  }
 }catch(e){out.reason=e.message;}
 return out;
}
module.exports={reviewTerms,accrued,addMonths};
