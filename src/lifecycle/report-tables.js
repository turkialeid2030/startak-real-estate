'use strict';
const {money}=require('../engines/financial/precision');
const {numericCell}=require('./report-audit');
const {strictCalendarDateMs}=require('../validation/strict-calendar-instant');

function reportDate(label){
 const normalized=label?.replace(/[٠-٩۰-۹]/g,c=>String(c.charCodeAt(0)&15))
  .replace(/[ً-ْـ]/g,'').replace(/تاريخ (?:التقدير|القيمة)/,'تاريخ التقييم');
 const local=normalized?.match(/تاريخ التقييم\s*[:：]?\s*(\d{1,2})[/-](\d{1,2})[/-](\d{4})\s*(?:م)?$/);
 if(local){
  const iso=local[3]+'-'+local[2].padStart(2,'0')+'-'+local[1].padStart(2,'0');
  return Number.isFinite(strictCalendarDateMs(iso))&&+local[3]>=1900?iso:null;
 }
 const s=normalized?.split(/Date of Valuation|تاريخ التقييم/i)[1];
 const matches=s?.match(/\b(?:\d{1,2} [A-Za-z]+ \d{4}|\d{4}-\d\d-\d\d)\b/g);
 if(matches?.length!==1)return null;
 const [day,month,year]=matches[0].split(' ');
 const m='january february march april may june july august september october november december'.split(' ').indexOf(month?.toLowerCase())+1;
 const iso=month?year+'-'+String(m).padStart(2,'0')+'-'+day.padStart(2,'0'):day;
 return Number.isFinite(strictCalendarDateMs(iso))&&+iso.slice(0,4)>=1900?iso:null;
}

// A proposal is for review only. Never apply inferred values to a cash ledger.
function detectTables(parts){
 if(!Array.isArray(parts)||parts.length>10000)return [];
 const rows=[];
 for(const p of [...parts].sort((a,b)=>a.y-b.y||a.x-b.x)){
  if(!p.str.trim())continue;
  if(!rows.length||p.y-rows.at(-1).y>2)rows.push({y:p.y,items:[]});
  rows.at(-1).items.push(p);
 }
 for(const row of rows){
  row.items.sort((a,b)=>a.x-b.x);
  const arabic=row.items.some(i=>/[ء-ي]/.test(i.str));
  const ordered=arabic?[...row.items].reverse():row.items;
  row.label=ordered.map(i=>i.str.trim()).join(' ').replace(/\s+/g,' ').replace(/[ً-ْـ]/g,'')
   .replace(/تاريخ (?:التقدير|القيمة)/g,'تاريخ التقييم').replace(/العام/g,'السنة')
   .replace(/القيمة (?:النهائية|المتبقية)/g,'قيمة التخارج').replace(/إجمالي الدخل الإيجاري/g,'إجمالي الإيجار')
   .replace(/صافي الدخل من التشغيل/g,'صافي الدخل التشغيلي').replace(/نسبة الخصم/g,'معدل الخصم')
   .replace(/معدل الرسملة عند التخارج/g,'معدل التخارج').replace(/المصاريف التشغيلية/g,'المصروفات');
  row.nums=row.items.filter(i=>i.ref&&numericCell(i.str));
 }
 const out=[];
 for(const [i,h] of rows.entries()){
  if(!/\bYear\b|السنة/i.test(h.label)||!/Exit Value|قيمة التخارج/i.test(h.label))continue;
  const rtl=h.nums.length>1&&h.nums[0].value>h.nums.at(-1).value;
  const sequence=row=>rtl?[...row.nums].reverse():row.nums;
  const header=sequence(h);
  const years=header.map(v=>v.value),n=years.length,start=years[0];
  if(n<2||n>10||![0,1].includes(start)||years.some((v,k)=>v!==start+k))continue;
  const block=[];
  for(const row of rows.slice(i+1,i+23)){
   if(/Date of Valuation|تاريخ التقييم|Exit Value|قيمة التخارج/i.test(row.label))break;
   block.push({...row,nums:sequence(row)});
   if(/Fair Value|Market Value|القيمة العادلة|القيمة السوقية/i.test(row.label))break;
  }
  function unique(re){
   const found=block.filter(r=>re.test(r.label));
   return found.length===1?found[0]:null;
  }
  const net=unique(/Net Current Rent|Net Operating Income|صافي (?:الإيجار|الدخل التشغيلي)/i);
  const passing=unique(/Gross Passing Rent|إجمالي الإيجار/i);
  const gross=passing||unique(/Estimated Rental Value|القيمة الإيجارية المقدرة/i);
  const discount=unique(/Discount Rate|معدل الخصم/i);
  const cap=unique(/Exit Yield|معدل التخارج/i);
  const price=unique(/Fair Value|Market Value|القيمة العادلة|القيمة السوقية/i);
  const aligned=(row,size)=>row?.nums.length===size&&row.nums.every((v,k)=>!v.percent&&
   (k===n?(rtl?v.x<header.at(-1).x-20:v.x>header.at(-1).x+20):Math.abs(v.x-header[k].x)<38));
  const single=(r,pct)=>r?.nums.length===1&&r.nums[0].percent===pct&&r.nums[0].value>0&&(!pct||r.nums[0].value<=100);
  if(!aligned(net,n+1)||!aligned(gross,n)||!single(discount,true)||!single(cap,true)||!single(price,false))continue;
  if(!/\bSAR\b|ريال/i.test(price.label))continue;
  const prior=rows.slice(0,i).reverse().find(r=>/Date of Valuation|تاريخ التقييم|Exit Value|قيمة التخارج/i.test(r.label));
  const date=reportDate(prior?.label);
  const fields={gross:gross.nums,net:net.nums.slice(0,n),terminal:net.nums.slice(n),discount:discount.nums,cap:cap.nums,amount:price.nums};
  const costs=block.filter(r=>/Operational Cost|Management (Expenses|Services)|Void Costs|المصروفات|تكاليف التشغيل/i.test(r.label));
  const complete=costs.length>0&&costs.every(r=>aligned(r,n)&&r.nums.every(c=>c.value>=0));
  if(complete)costs.forEach((r,k)=>{fields['expense'+k]=r.nums;});
  const expenses=complete?years.map((_,k)=>money(costs.reduce((s,r)=>s+r.nums[k].value,0))):null;
  out.push({start,estimated:!passing,date,
   fields,expenses,refs:Object.values(fields).flat().map(c=>c.ref)});
 }
 return out;
}

function summarize(t){
 const values=k=>t.fields[k].map(c=>c.value);
 return {amountRef:t.fields.amount[0].ref,estimated:t.estimated,date:t.date,start:t.start,gross:values('gross'),net:values('net'),expenses:t.expenses,
  terminal:values('terminal')[0],discount:values('discount')[0],cap:values('cap')[0],amount:values('amount')[0],refs:t.refs};
}
function basis(record,study,asset){
 if(!study||!asset)return null;
 const months=record.months.slice(0,12);
 const observed=months.length===12&&months.every(m=>[m.due,m.expenses,m.receipts,m.advance,m.arrearsCollected].every(Number.isFinite));
 const sum=k=>months.reduce((s,m)=>s+m[k],0);
 return {date:record.asOf,area:record.area,cap:record.cap,expiring:asset.leases?.some(l=>l.renewalReview)===true,contract:asset.complete?money(record.leases.reduce((s,l)=>s+l.rent,0)):null,
  income:study.base.egiSar,expenses:record.expenses,noi:study.annual[0].noi,
  observed:observed?{due:money(sum('due')),current:money(sum('receipts')-sum('advance')-sum('arrearsCollected')),expenses:money(sum('expenses'))}:null};
}
function explain(a,b){
 if(a.start!==b.start||a.net.length!==b.net.length||a.date!==b.date||!a.date)return null;
 const rent=(t,d)=>t.net.reduce((s,v,i)=>s+v/(1+d/100)**(t.start+i),0);
 const exit=(t,d)=>t.terminal/(1+d/100)**(t.start+t.net.length-1);
 const income=money(rent(b,a.discount)-rent(a,a.discount));
 const disposal=money(exit(b,a.discount)-exit(a,a.discount));
 const discount=money(rent(b,b.discount)+exit(b,b.discount)-rent(b,a.discount)-exit(b,a.discount));
 const gap=money(b.amount-a.amount);
 return {gap,income,disposal,discount,residual:money(gap-income-disposal-discount)};
}
function crossReview(item,base,issues){
 const a=item.table,b=item.otherTable;
 if(!a)return null;
 const output={table:a,otherTable:b||null,authenticated:false};
 if(!base||!a.date||a.date!==base.date||a.date!==item.date||a.amount!==item.amount||
  !item.cells?.amount||a.amountRef!==item.cells.amount.ref){
  issues.push('tableScope');return output;
 }
 const diff=(n,m)=>Number.isFinite(n)&&Number.isFinite(m)?money(n-m):null;
 const cost=a.expenses?.[0];
 const gaps={contract:a.estimated?null:diff(a.gross[0],base.contract),income:diff(a.gross[0],base.income),
  expense:diff(cost,base.expenses),noi:diff(a.net[0],base.noi)};
 if(a.start===1&&base.observed){
  gaps.due=diff(a.gross[0],base.observed.due);
  gaps.current=diff(a.gross[0],base.observed.current);
  gaps.paid=diff(cost,base.observed.expenses);
 }
 if(Object.values(gaps).includes(null))issues.push('tableMissing');
 if(Object.values(gaps).some(v=>v!==null&&v!==0))issues.push('tableGap');
 if(item.discount!=null&&item.discount!==a.discount||item.cap!=null&&item.cap!==a.cap||
   item.annual&&(item.start!==a.start||item.terminal!==a.terminal||item.annual.length!==a.net.length||
   a.net.some((v,i)=>v!==item.annual[i])))issues.push('tableGap');
 const differences=a.expenses?a.net.map((v,i)=>money(a.gross[i]-a.expenses[i]-v)):null;
 if(differences?.some(v=>v!==0))issues.push('tableMath');
 if(b){
  if(!item.cells?.peer||b.amountRef!==item.cells.peer.ref||b.amount!==item.peer||
   a.amountRef.slice(0,64)===b.amountRef.slice(0,64)||!(output.bridge=explain(a,b)))issues.push('tableScope');
 }
 return {...output,gaps,differences};
}
module.exports={reportDate,detectTables,summarize,basis,explain,crossReview};
